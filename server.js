// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — MOTOR DE TRADING (OKX + RSI)
//  v1.1 — msg de status atualiza a cada ciclo
// ═══════════════════════════════════════════════════════════
'use strict';
const crypto = require('crypto');

// ---------- CONFIG (variáveis de ambiente do Render) ----------
const CONFIG = {
  INST_ID:    process.env.OKX_INST || 'BTC-USDT',
  BAR:        process.env.OKX_BAR  || '15m',
  RSI_PERIOD: 14,
  RSI_VENDA:  70,   // RSI acima disso → fecha a posição
  RSI_COMPRA: 30,   // RSI abaixo disso → abre posição
  TRADE_USDT: Number(process.env.TRADE_USDT || 100),
  CICLO_MS:   Number(process.env.CICLO_MS  || 60000),
};

const OKX = {
  KEY:    process.env.OKX_API_KEY        || '',
  SECRET: process.env.OKX_API_SECRET     || '',
  PASS:   process.env.OKX_API_PASSPHRASE || '',
  BASE:   'https://www.okx.com',
};

const MODO_REAL = Boolean(OKX.KEY && OKX.SECRET && OKX.PASS);

// ---------- ESTADO GLOBAL (compartilhado com Bloco 4) ----------
const state = {
  botLigado: true,
  modoReal:  MODO_REAL,
  preco:     null,
  rsi:       null,
  posicao:   null,      // { entrada, qtd, abertura }
  realizado: 0,
  ciclos:    0,
  abertoEm:  Date.now(),
  ultimaMsg: 'inicializando…',
  Serie:     [],
};

const tradeHistory = [];  // { t, tipo:'BUY'|'SELL', preco, qtd, motivo, pnl }
const botLogs = [];       // { t, nivel, msg }

function log(nivel, msg) {
  botLogs.unshift({ t: Date.now(), nivel, msg });
  if (botLogs.length > 300) botLogs.length = 300;
  console.log(`[${nivel}] ${msg}`);
}

// ---------- INDICADOR: RSI (suavização de Wilder) ----------
function calculateRSI(closes, period = CONFIG.RSI_PERIOD) {
  if (!Array.isArray(closes) || closes.length < period + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d; else l -= d;
  }
  let medG = g / period, medL = l / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    medG = (medG * (period - 1) + Math.max(d, 0)) / period;
    medL = (medL * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (medL === 0) return 100;
  return 100 - 100 / (1 + medG / medL);
}

// ---------- OKX: candles (API pública, sem chave) ----------
async function fetchCandles(limit = 100) {
  const path = `/api/v5/market/candles?instId=${CONFIG.INST_ID}&bar=${CONFIG.BAR}&limit=${limit}`;
  const res = await fetch(OKX.BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data)) {
    throw new Error('OKX ' + json.code + ': ' + (json.msg || 'erro desconhecido'));
  }
  // OKX retorna do mais novo → mais antigo; invertemos
  return { closes: json.data.map(c => Number(c[4])).reverse() };
}

// ---------- OKX: requisição assinada (ordens reais) ----------
async function okxRequest(method, path, body = '') {
  const ts = new Date().toISOString();
  const pre = ts + method + path + body;
  const sign = crypto.createHmac('sha256', OKX.SECRET).update(pre).digest('base64');
  const res = await fetch(OKX.BASE + path, {
    method,
    headers: {
      'OK-ACCESS-KEY': OKX.KEY,
      'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': ts,
      'OK-ACCESS-PASSPHRASE': OKX.PASS,
      'Content-Type': 'application/json',
    },
    body: body || undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (json.code !== '0') throw new Error('OKX ordem: ' + (json.msg || json.code));
  return json;
}

async function enviarOrdemOKX(side, qtd) {
  return okxRequest('POST', '/api/v5/trade/order', JSON.stringify({
    instId: CONFIG.INST_ID,
    tdMode: 'cash',
    side,            // 'buy' | 'sell'
    ordType: 'market',
    sz: String(qtd),
  }));
}

// ---------- REGISTRO DE TRADES ----------
function registrarTrade(tipo, preco, qtd, motivo, pnl) {
  tradeHistory.unshift({ t: Date.now(), tipo, preco, qtd, motivo, pnl: pnl === undefined ? null : pnl });
  if (tradeHistory.length > 200) tradeHistory.length = 200;
}

// ---------- ABRIR / FECHAR POSIÇÃO ----------
async function abrirPosicao(preco) {
  const qtd = CONFIG.TRADE_USDT / preco;
  if (MODO_REAL) await enviarOrdemOKX('buy', qtd);
  state.posicao = { entrada: preco, qtd, abertura: Date.now() };
  registrarTrade('BUY', preco, qtd, `RSI ${state.rsi} ≤ ${CONFIG.RSI_COMPRA}`);
  state.ultimaMsg = `Compra de ${CONFIG.TRADE_USDT} USDT executada @ ${preco}`;
  log('TRADE', `COMPRA ${qtd.toFixed(8)} ${CONFIG.INST_ID} @ ${preco} (RSI ${state.rsi.toFixed(1)})`);
}

async function fecharPosicao(preco, motivo) {
  const p = state.posicao;
  const pnl = (preco - p.entrada) * p.qtd;
  if (MODO_REAL) await enviarOrdemOKX('sell', p.qtd);
  state.posicao = null;
  state.realizado += pnl;
  registrarTrade('SELL', preco, p.qtd, motivo, pnl);
  state.ultimaMsg = `Venda executada: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USDT (${motivo})`;
  log('TRADE', `VENDA @ ${preco} — resultado ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USDT (${motivo})`);
}

// ---------- MOTOR PRINCIPAL (ciclo de decisão) ----------
let engineTimer = null;

async function engineCycle() {
  if (!state.botLigado) return;
  try {
    const { closes } = await fetchCandles();
    const preco = closes[closes.length - 1];
    const rsi = calculateRSI(closes);
    state.preco = preco;
    state.rsi = rsi;
    state.ciclos++;
    state.Serie.push({ t: Date.now(), preco, rsi });
    if (state.Serie.length > 240) state.Serie.shift();
    if (rsi === null) { log('WARN', 'Candles insuficientes para RSI'); return; }

    // ⭐ v1.1 — mensagem viva de status (a cada ciclo)
    state.ultimaMsg = state.posicao
      ? `Em posição @ ${state.posicao.entrada} — vende com RSI ≥ ${CONFIG.RSI_VENDA}`
      : `Vigilando: compra quando RSI ≤ ${CONFIG.RSI_COMPRA} · RSI atual ${rsi.toFixed(1)}`;

    if (state.posicao) {
      if (rsi >= CONFIG.RSI_VENDA) await fecharPosicao(preco, `RSI ${rsi.toFixed(1)} ≥ ${CONFIG.RSI_VENDA}`);
    } else if (rsi <= CONFIG.RSI_COMPRA) {
      await abrirPosicao(preco);
    }
  } catch (e) {
    log('ERRO', e.message);
  }
}

function startEngine() {
  if (engineTimer) return;
  engineCycle();
  engineTimer = setInterval(engineCycle, CONFIG.CICLO_MS);
  log('INFO', `Motor iniciado — ${CONFIG.INST_ID} ${CONFIG.BAR} | modo ${MODO_REAL ? 'REAL (ordens na OKX)' : 'SIMULADO (papel)'}`);
}

// ═══════════ FIM DO BLOCO 1/4 ═══════════
// → Cole o BLOCO 2/4 EXATAMENTE ABAIXO desta linha.
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 2/4 — VISUAL — PARTE A
// ═══════════════════════════════════════════════════════════
const PAINEL_HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MoneyAI — Painel</title>
<style>
  :root{
    --fundo:#0b0e14; --card:#12161f; --borda:#1f2633;
    --texto:#e7ecf3; --cinza:#8b95a7; --verde:#22c55e; --vermelho:#ef4444;
    --amarelo:#eab308;
  }
  *{ box-sizing:border-box; margin:0; padding:0; }
  body{ background:var(--fundo); color:var(--texto);
    font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
    min-height:100vh; }
  .tela{ display:flex; align-items:center; justify-content:center;
    min-height:100vh; padding:20px; }
  .card-login{ background:var(--card); border:1px solid var(--borda);
    border-radius:14px; padding:34px; width:100%; max-width:340px; text-align:center; }
  .card-login h1{ font-size:26px; letter-spacing:.5px; }
  .card-login .sub{ color:var(--cinza); font-size:13px; margin:4px 0 22px; }
  .card-login label{ display:block; text-align:left; font-size:12px;
    color:var(--cinza); text-transform:uppercase; letter-spacing:.8px; margin-top:14px; }
  .card-login input{ width:100%; margin-top:6px; padding:11px 12px; border-radius:8px;
    border:1px solid var(--borda); background:var(--fundo); color:var(--texto);
    font-size:15px; outline:none; }
  .card-login input:focus{ border-color:var(--verde); }
  .erro{ margin-top:14px; background:rgba(239,68,68,.12); color:#fda4af;
    border:1px solid rgba(239,68,68,.4); padding:9px 12px; border-radius:8px;
    font-size:13.5px; }
  .btn{ cursor:pointer; border:none; border-radius:8px; font-size:14.5px;
    font-weight:600; }
  .btn.primario{ width:100%; margin-top:20px; padding:12px;
    background:var(--verde); color:#04150a; }
  .btn.primario:hover{ filter:brightness(1.1); }

  /* ---------- APP ---------- */
  #tela-app{ max-width:900px; margin:0 auto; padding:18px; }
  header{ display:flex; align-items:center; justify-content:space-between;
    flex-wrap:wrap; gap:10px; padding:14px 0; }
  .marca{ display:flex; align-items:center; gap:10px; font-size:20px; font-weight:700; }
  .logo{ display:inline-flex; align-items:center; justify-content:center;
    width:34px; height:34px; background:linear-gradient(135deg,var(--verde),#15803d);
    color:#04150a; border-radius:9px; font-size:18px; font-weight:800; }
  .chip{ font-size:10px; color:var(--cinza); border:1px solid var(--borda);
    padding:4px 8px; border-radius:99px; letter-spacing:1px; }
  .header-dir{ display:flex; align-items:center; gap:10px; }
  .status{ display:flex; align-items:center; gap:7px; color:var(--cinza); font-size:13px; }
  .dot{ width:9px; height:9px; border-radius:99px; background:var(--verde);
    box-shadow:0 0 8px var(--verde); }
  .dot.off{ background:var(--vermelho); box-shadow:0 0 8px var(--vermelho); }
  .btn.mini{ padding:8px 14px; background:var(--verde); color:#04150a; }
  .btn.mini.off{ background:var(--vermelho); color:#fff; }
  .btn.fantasma{ background:transparent; border:1px solid var(--borda); color:var(--cinza); }
    .abas{ display:flex; gap:4px; border-bottom:1px solid var(--borda); margin:16px 0 18px; }
  .aba{ background:none; border:none; color:var(--cinza); font-size:14px;
    padding:10px 14px; cursor:pointer; border-bottom:2px solid transparent; }
  .aba.ativa{ color:var(--texto); border-bottom-color:var(--verde); }
  #app-conteudos .conteudo{ display:none; }
  #app-conteudos .conteudo.ativa{ display:block; }
  .painel{ background:var(--card); border:1px solid var(--borda);
    border-radius:12px; padding:16px; }
  .grid{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; }
  .stat{ background:var(--fundo); border:1px solid var(--borda);
    border-radius:10px; padding:14px; }
  .pos{ color:var(--verde); } .neg{ color:var(--vermelho); } .neutro{ color:var(--amarelo); }
  table{ width:100%; border-collapse:collapse; font-size:13px; }
  th{ text-align:left; color:var(--cinza); font-size:11px; padding:8px 10px; }
  td{ padding:9px 10px; border-top:1px solid var(--borda); }
  canvas{ width:100%; height:240px; background:var(--fundo);
    border:1px solid var(--borda); border-radius:10px; margin-top:10px; }
  .linha-log{ padding:7px 4px; border-bottom:1px solid var(--borda); font-size:12.5px; }
  .hora{ color:var(--cinza); margin-right:8px; }
  .l-INFO{ color:var(--cinza); } .l-TRADE{ color:var(--verde); }
  .l-ERRO{ color:var(--vermelho); } .l-WARN{ color:var(--amarelo); }
  .vazio{ color:var(--cinza); text-align:center; padding:26px; font-size:13px; }
</style>
</head>
<body>

  <!-- TELA DE LOGIN -->
  <div class="tela" id="tela-login">
    <div class="card-login">
      <h1>MoneyAI</h1>
      <div class="sub">painel de monitoramento do robô</div>
      <label>Usuário<input id="inp-user" autocomplete="username"></label>
      <label>Senha<input id="inp-pass" type="password" autocomplete="current-password"></label>
      <button class="btn primario" id="btn-login">Entrar</button>
      <div id="erro-login"></div>
    </div>
  </div>

  <!-- APP -->
  <div id="tela-app" style="display:none">
    <header>
      <div class="marca"><span class="logo">M</span>MoneyAI
        <span class="chip" id="chip-modo">…</span></div>
      <div class="header-dir">
        <div class="status"><span class="dot" id="dot"></span><span id="txt-status">…</span></div>
        <button class="btn mini" id="btn-power">ON</button>
        <button class="btn mini fantasma" id="btn-sair">Sair</button>
      </div>
    </header>

    <div id="app-mensagem">inicializando…</div>

    <div class="abas">
      <button class="aba ativa" data-alvo="painel">Painel</button>
      <button class="aba" data-alvo="graficos">Gráficos</button>
      <button class="aba" data-alvo="historico">Histórico</button>
      <button class="aba" data-alvo="logs">Logs</button>
    </div>
    <div id="app-conteudos">
      <div class="conteudo ativa" id="c-painel">
        <div class="painel"><div class="grid">
          <div class="stat"><div class="rotulo">Preço (USDT)</div>
            <div class="valor" id="v-preco">—</div><div class="nota" id="n-par">BTC-USDT</div></div>
          <div class="stat"><div class="rotulo">RSI</div>
            <div class="valor neutro" id="v-rsi">—</div><div class="nota" id="n-rsi">neutro</div></div>
          <div class="stat"><div class="rotulo">Posição</div>
            <div class="valor" id="v-pos">—</div><div class="nota">estado do robô</div></div>
          <div class="stat"><div class="rotulo">P&amp;L realizado</div>
            <div class="valor" id="v-pnl">0,00</div><div class="nota">USDT acumulado</div></div>
          <div class="stat"><div class="rotulo">Ciclos</div>
            <div class="valor" id="v-ciclos">0</div><div class="nota">execuções do motor</div></div>
        </div></div>
      </div>
      <div class="conteudo" id="c-graficos">
        <div class="painel">
          <div class="rotulo">PREÇO — últimas leituras</div>
          <canvas id="g-preco" width="860" height="240"></canvas>
          <div class="rotulo" style="margin-top:14px">RSI (14) — faixas 30 / 70</div>
          <canvas id="g-rsi" width="860" height="240"></canvas>
        </div>
      </div>
      <div class="conteudo" id="c-historico">
        <div class="painel">
          <table><thead><tr><th>Data</th><th>Tipo</th><th>Preço</th><th>Qtd</th><th>Motivo</th><th>P&amp;L</th></tr></thead>
          <tbody id="corpo-hist"></tbody></table>
          <div class="vazio" id="vazio-hist">Nenhum trade ainda — o robô está esperando o RSI sair da zona neutra.</div>
        </div>
      </div>
      <div class="conteudo" id="c-logs">
        <div class="painel"><div id="lista-logs" class="vazio">sem registros</div></div>
      </div>
    </div>
  </div>

  <script src="/app.js"></script>
</body>
</html>`;
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 3/4 — SCRIPT DO PAINEL — PARTE A
// ═══════════════════════════════════════════════════════════
const APP_JS = `
'use strict';

var $ = function(id){ return document.getElementById(id); };

// ---------- utilidades ----------
function fmtPreco(n){
  return n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}
function fmt2(n){ return (n >= 0 ? '+' : '') + Number(n).toFixed(2).replace('.', ','); }
function hoje(t){ return new Date(t).toLocaleString('pt-BR'); }

function postJSON(url, obj){
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(obj),
  }).then(function(r){
    return r.json().catch(function(){ return { ok: false, msg: 'resposta inválida do servidor' }; });
  });
}

function getJSON(url){
  return fetch(url, { credentials: 'same-origin' })
    .then(function(r){ return r.json().catch(function(){ return null; }); });
}

// ---------- abas ----------
document.querySelectorAll('.aba').forEach(function(btn){
  btn.addEventListener('click', function(){
    document.querySelectorAll('.aba').forEach(function(b){ b.classList.remove('ativa'); });
    document.querySelectorAll('.conteudo').forEach(function(c){ c.classList.remove('ativa'); });
    btn.classList.add('ativa');
    $('c-' + btn.dataset.alvo).classList.add('ativa');
  });
});

// ---------- login ----------
$('btn-login').addEventListener('click', function(){ fazerLogin(); });
$('inp-pass').addEventListener('keydown', function(ev){ if (ev.key === 'Enter') fazerLogin(); });

function erroLogin(msg){ $('erro-login').innerHTML = '<div class="erro">' + msg + '</div>'; }

async function fazerLogin(){
  var r = await postJSON('/api/login', { user: $('inp-user').value.trim(), pass: $('inp-pass').value });
  if (r && r.ok === true){
    $('tela-login').style.display = 'none';
    $('tela-app').style.display = '';
    $('erro-login').innerHTML = '';
    carregar();
  } else {
    erroLogin(r && r.msg ? r.msg : 'Falha no login');
  }
}

// ---------- botões do topo ----------
$('btn-sair').addEventListener('click', async function(){
  await postJSON('/api/logout', {});
  location.reload();
});

var botLigadoLocal = true;
$('btn-power').addEventListener('click', async function(){
  botLigadoLocal = !botLigadoLocal;
  var r = await postJSON('/api/power', { on: botLigadoLocal });
  if (r && r.ok === true){ pintarStatus(); carregar(); }
});
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 3/4 — SCRIPT DO PAINEL — PARTE B
// ═══════════════════════════════════════════════════════════

function pintarStatus(){
  var dot = $('dot');
  if (botLigadoLocal) {
    dot.classList.remove('off');
    $('txt-status').textContent = 'operando';
    $('btn-power').textContent = 'ON';
    $('btn-power').classList.remove('off');
  } else {
    dot.classList.add('off');
    $('txt-status').textContent = 'pausado';
    $('btn-power').textContent = 'OFF';
    $('btn-power').classList.add('off');
  }
}

async function carregar(){
  var r = await getJSON('/api/estado');
  if (!r || r.ok !== true) return;
  var d = r.dados;
  $('chip-modo').textContent = d.modoReal ? 'MODO REAL' : 'MODO SIMULADO';
  botLigadoLocal = d.botLigado;
  pintarStatus();
  $('app-mensagem').textContent = d.msg || '…';
  $('v-preco').textContent = fmtPreco(d.preco);
  $('n-par').textContent = d.par + ' · ' + d.bar;
  $('v-rsi').textContent = d.rsi == null ? '—' : d.rsi.toFixed(1).replace('.', ',');
  var classeRSI = (d.rsi != null && d.rsi <= 30) ? 'pos' : ((d.rsi != null && d.rsi >= 70) ? 'neg' : 'neutro');
  $('v-rsi').className = 'valor ' + classeRSI;
  $('n-rsi').textContent = d.rsi == null ? 'sem dados' :
    (d.rsi <= 30 ? 'sobrevendido' : (d.rsi >= 70 ? 'sobrecomprado' : 'neutro'));
  if (d.pos) { $('v-pos').textContent = 'COMPRADO'; $('v-pos').className = 'valor pos'; }
  else { $('v-pos').textContent = '—'; $('v-pos').className = 'valor'; }
  $('v-pnl').textContent = fmt2(d.pnl);
  $('v-pnl').className = 'valor ' + (d.pnl >= 0 ? 'pos' : 'neg');
  $('v-ciclos').textContent = d.ciclos;
  pintarHistorico(d.hist || []);
  pintarLogs(d.logs || []);
  desenharPreco(d.serie || []);
  desenharRSI(d.serie || []);
}

function pintarHistorico(hist){
  $('vazio-hist').style.display = hist.length ? 'none' : '';
  $('corpo-hist').innerHTML = hist.map(function(t){
    var tipo = t.tipo === 'BUY' ? 'COMPRA' : 'VENDA';
    var pnlTxt = t.pnl == null ? '—' : fmt2(t.pnl);
    var pnlCls = (t.pnl || 0) >= 0 ? 'pos' : 'neg';
    return '<tr><td>' + hoje(t.t) + '</td><td>' + tipo + '</td><td>' + fmtPreco(t.preco) +
      '</td><td>' + (t.qtd != null ? t.qtd.toFixed(8) : '—') + '</td><td>' + (t.motivo || '') +
      '</td><td class="' + pnlCls + '">' + pnlTxt + '</td></tr>';
  }).join('');
}

function pintarLogs(logs){
  $('lista-logs').innerHTML = logs.length ? logs.map(function(l){
    return '<div class="linha-log"><span class="l-' + l.nivel + '">' + l.nivel +
      '</span> <span class="hora">' + hoje(l.t) + '</span> ' + l.msg + '</div>';
  }).join('') : '<div class="vazio">sem registros</div>';
}

function desenharPreco(serie){
  var c = $('g-preco');
  var ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  if (serie.length < 2) return;
  var ps = serie.map(function(s){ return s.preco; });
  var min = Math.min.apply(null, ps);
  var max = Math.max.apply(null, ps);
  if (max === min) max = min + 1;
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (var i = 0; i < ps.length; i++) {
    var x = 10 + (i / (ps.length - 1)) * (c.width - 20);
    var y = c.height - 14 - ((ps[i] - min) / (max - min)) * (c.height - 28);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function desenharRSI(serie){
  var c = $('g-rsi');
  var ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  var util = serie.filter(function(s){ return s.rsi != null; });
  if (util.length < 2) return;
  ctx.strokeStyle = '#39435c';
  ctx.setLineDash([5, 5]);
  [30, 70].forEach(function(nv){
    var y = c.height - 14 - (nv / 100) * (c.height - 28);
    ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(c.width - 10, y); ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (var i = 0; i < util.length; i++) {
    var x = 10 + (i / (util.length - 1)) * (c.width - 20);
    var y = c.height - 14 - (util[i].rsi / 100) * (c.height - 28);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

pintarStatus();
setInterval(carregar, 15000);

// fim do APP_JS
`;
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 4/4 — SERVIDOR + LOGIN (FINAL)
//  v1.1
// ═══════════════════════════════════════════════════════════
const http = require('http');

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'moneyai';

const SESSOES = new Map();

function parseCookies(header) {
  const saida = {};
  if (!header) return saida;
  header.split(';').forEach(function(par){
    const p = par.trim().split('=');
    if (p[0]) saida[p[0]] = p.slice(1).join('=');
  });
  return saida;
}

function sessaoValida(req) {
  const tok = parseCookies(req.headers.cookie)['moneyai_sess'];
  if (!tok || !SESSOES.has(tok)) return null;
  const s = SESSOES.get(tok);
  if (Date.now() - s.t > 7 * 24 * 3600 * 1000) { SESSOES.delete(tok); return null; }
  return tok;
}

function lerBody(req) {
  return new Promise(function(resolve){
    let dados = '';
    req.on('data', function(chunk){
      dados += chunk;
      if (dados.length > 10000) { dados = ''; req.destroy(); }
    });
    req.on('end', function(){
      try { resolve(JSON.parse(dados || '{}')); } catch (e) { resolve({}); }
    });
    req.on('error', function(){ resolve({}); });
  });
}

const server = http.createServer(async function(req, res) {
  const rota = req.url.split('?')[0];

  function mandarJSON(codigo, obj) {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  }

  try {
    // ---------- página principal (HTML do Bloco 2) ----------
    if (rota === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(PAINEL_HTML);
      return;
    }

    // ---------- cérebro do painel (APP_JS do Bloco 3) ----------
    if (rota === '/app.js' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(APP_JS);
      return;
    }

    // ---------- login ----------
    if (rota === '/api/login' && req.method === 'POST') {
      const body = await lerBody(req);
      if (body.user === ADMIN_USER && body.pass === ADMIN_PASS) {
        const token = crypto.randomBytes(24).toString('hex');
        SESSOES.set(token, { t: Date.now(), user: ADMIN_USER });
        res.setHeader('Set-Cookie', 'moneyai_sess=' + token + '; HttpOnly; Path=/; SameSite=Lax');
        log('INFO', 'Login efetuado no painel');
        mandarJSON(200, { ok: true });
      } else {
        await new Promise(function(r){ setTimeout(r, 400); });
        mandarJSON(401, { ok: false, msg: 'Usuário ou senha inválidos.' });
      }
      return;
    }

    // ---------- logout ----------
    if (rota === '/api/logout' && req.method === 'POST') {
      const tok = sessaoValida(req);
      if (tok) SESSOES.delete(tok);
      res.setHeader('Set-Cookie', 'moneyai_sess=; HttpOnly; Path=/; Max-Age=0');
      mandarJSON(200, { ok: true });
      return;
    }

    // ---------- daqui pra baixo: exige sessão ----------
    if (!sessaoValida(req)) { mandarJSON(401, { ok: false, msg: 'não autorizado' }); return; }

    if (rota === '/api/estado' && req.method === 'GET') {
      mandarJSON(200, {
        ok: true,
        dados: {
          modoReal: state.modoReal,
          botLigado: state.botLigado,
          msg: state.ultimaMsg,
          preco: state.preco,
          rsi: state.rsi,
          par: CONFIG.INST_ID,
          bar: CONFIG.BAR,
          pnl: state.realizado,
          ciclos: state.ciclos,
          pos: state.posicao ? { entrada: state.posicao.entrada } : null,
          hist: tradeHistory.slice(0, 50),
          logs: botLogs.slice(0, 60),
          serie: state.Serie.slice(-120),
        },
      });
      return;
    }

    if (rota === '/api/power' && req.method === 'POST') {
      const body = await lerBody(req);
      state.botLigado = body.on !== false;
      log('INFO', state.botLigado ? 'Bot LIGADO pelo painel' : 'Bot DESLIGADO pelo painel');
      mandarJSON(200, { ok: true });
      return;
    }

    mandarJSON(404, { ok: false, msg: 'rota não encontrada' });

  } catch (e) {
    log('ERRO', 'HTTP ' + (e && e.message));
    mandarJSON(500, { ok: false, msg: 'erro interno' });
  }
});

const PORTA = Number(process.env.PORT) || 3000;
server.listen(PORTA, function() {
  log('INFO', 'Servidor no ar na porta ' + PORTA);
  startEngine();
});

// ═══════════ FIM DO ARQUIVO — MoneyAI v1.1 ═══════════
