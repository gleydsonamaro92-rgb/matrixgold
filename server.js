// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — MOTOR DE TRADING (OKX + RSI)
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
//  MoneyAI — server.js : BLOCO 2/4 — INTERFACE VISUAL (HTML/CSS)
// ═══════════════════════════════════════════════════════════
const UI_HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MoneyAI — Robô de Trading</title>
<style>
:root{--bg:#0a0f1c;--card:#111827;--line:#22304a;--tx:#e5e7eb;--mut:#8fa3c0;
--up:#22c55e;--dn:#ef4444;--gold:#f59e0b;--az:#3b82f6}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
background:var(--bg);color:var(--tx);min-height:100vh}
.hide{display:none!important}
.wrap{max-width:1080px;margin:0 auto;padding:16px}
header{display:flex;align-items:center;gap:12px;padding:14px 0;flex-wrap:wrap}
header svg{width:40px;height:40px;flex:none}
h1{font-size:22px;letter-spacing:1px}
h1 b{color:var(--gold)}
.chip{font-size:12px;background:var(--card);border:1px solid var(--line);
border-radius:999px;padding:4px 10px;color:var(--mut)}
.chip.on{color:var(--up)}
.spacer{flex:1}
button{font-family:inherit;cursor:pointer;border:none;border-radius:8px;font-size:14px}
.btn{background:var(--az);color:#fff;padding:10px 18px;font-weight:600}
.btn.sair{background:#1f2a3d;color:var(--mut);border:1px solid var(--line)}
.btn.danger{background:var(--dn)}
.btn.ok{background:var(--up)}
#ultimaMsg{background:var(--card);border:1px solid var(--line);border-radius:10px;
padding:10px 14px;margin:8px 0;font-size:14px;color:var(--gold)}
nav#tabs{display:flex;gap:8px;margin:14px 0;flex-wrap:wrap}
nav#tabs button{background:var(--card);color:var(--mut);padding:9px 16px;border:1px solid var(--line)}
nav#tabs button.on{background:var(--az);color:#fff;border-color:var(--az);font-weight:600}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
.card h3{font-size:12px;text-transform:uppercase;letter-spacing:1px;color:var(--mut);margin-bottom:8px}
.card .val{font-size:22px;font-weight:700}
.card .val.pos{color:var(--up)}
.card .val.neg{color:var(--dn)}
.card .sub{font-size:12px;color:var(--mut);margin-top:4px}
canvas{width:100%;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px}
.chart-box{margin:14px 0}
.chart-box h3{font-size:13px;color:var(--mut);margin-bottom:6px}
table{width:100%;border-collapse:collapse;background:var(--card);
border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:13px}
th{background:#16213a;padding:10px;text-align:left;color:var(--mut);
font-size:11px;text-transform:uppercase;letter-spacing:1px}
td{padding:9px 10px;border-top:1px solid var(--line)}
tr.BUY td:first-child{color:var(--up);font-weight:700}
tr.SELL td:first-child{color:var(--dn);font-weight:700}
ul#logsList{list-style:none;display:flex;flex-direction:column;gap:6px}
ul#logsList li{background:var(--card);border:1px solid var(--line);border-radius:8px;
padding:8px 12px;font-size:13px;color:var(--mut)}
ul#logsList li b{color:var(--tx)}
ul#logsList li.ERRO{border-color:var(--dn)}
ul#logsList li.TRADE{border-color:var(--gold)}
footer{text-align:center;color:var(--mut);font-size:12px;padding:26px 0}
.x{color:var(--up)}
/* LOGIN */
#loginWrap{position:fixed;inset:0;background:rgba(6,10,20,.92);display:flex;
align-items:center;justify-content:center;z-index:50}
.login-box{background:var(--card);border:1px solid var(--line);border-radius:16px;
padding:28px;width:min(360px,92vw);text-align:center}
.login-box svg{width:56px;height:56px;margin-bottom:8px}
.login-box h2{margin-bottom:4px;font-size:20px}
.login-box p{color:var(--mut);font-size:13px;margin-bottom:18px}
.login-box input{width:100%;padding:11px 12px;margin-bottom:10px;backgrouoid:var(--bg);
background:var(--bg);border:1px solid var(--line);border-radius:8px;color:var(--tx);font-size:14px}
.login-box input:focus{outline:1px solid var(--az)}
#loginErro{color:var(--dn);font-size:13px;min-height:18px;margin-bottom:6px}
</style>
</head>
<body>
<div id="loginWrap" class="hide">
  <div class="login-box">
    <svg viewBox="0 0 64 64"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#f59e0b"/>
    </linearGradient></defs>
    <polygon points="32,2 58,17 58,47 32,62 6,47 6,17" fill="none" stroke="url(#g1)" stroke-width="3"/>
    <path d="M36 13 L21 36 L30 36 L27 51 L44 27 L33 27 Z" fill="\u0023fff"/></svg>
    <h2>Money<b style="color:var(--gold)">AI</b></h2>
    <p>Painel do robô de trading — acesso restrito</p>
    <form id="loginForm">
      <input id="loginUser" placeholder="Usuário" autocomplete="username" required>
      <input id="loginPass" type="password" placeholder="Senha" autocomplete="current-password" required>
      <div id="loginErro"></div>
      <button class="btn" type="submit" style="width:100%">Entrar</button>
    </form>
  </div>
</div>

<div class="wrap" id="app" class="hide">
  <header>
    <svg viewBox="0 0 64 64"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#f59e0b"/>
    </linearGradient></defs>
    <polygon points="32,2 58,17 58,47 32,62 6,47 6,17" fill="none" stroke="url(#g2)" stroke-width="3"/>
    <path d="M36 13 L21 36 L30 36 L27 51 L44 27 L33 27 Z" fill="\u0023fff"/></svg>
    <h1>Money<b>AI</b></h1>
    <span class="chip" id="vModo">—</span>
    <span class="chip" id="vAtivo">—</span>
    <span class="spacer"></span>
    <button class="btn" id="btnLigar">Bot: ?</button>
    <button class="btn sair" id="btnSair">Sair</button>
  </header>

  <div id="ultimaMsg">Conectando…</div>

  <nav id="tabs">
    <button data-tab="painel" class="on">Painel</button>
    <button data-tab="graficos">Gráficos</button>
    <button data-tab="hist">Histórico</button>
    <button data-tab="logs">Logs</button>
  </nav>

  <section id="tab-painel">
    <div class="cards">
      <div class="card"><h3>Preço (USDT)</h3><div class="val" id="vPreco">—</div>
        <div class="sub" id="vPar">—</div></div>
      <div class="card"><h3>RSI</h3><div class="val" id="vRsi">—</div>
        <div class="sub" id="vSinal">—</div></div>
      <div class="card"><h3>Posição</h3><div class="val" id="vPos">—</div>
        <div class="sub" id="vPosDet">—</div></div>
      <div class="card"><h3>P&amp;L realizado</h3><div class="val" id="vPnl">—</div>
        <div class="sub">USDT acumulado</div></div>
      <div class="card"><h3>Ciclos</h3><div class="val" id="vCiclos">—</div>
        <div class="sub">execuções do motor</div></div>
    </div>
  </section>

  <section id="tab-graficos" class="hide">
    <div class="chart-box"><h3>Cotação (últimos ciclos)</h3>
      <canvas id="chartPreco" height="230"></canvas></div>
    <div class="chart-box"><h3>RSI — zonas de compra/venda</h3>
      <canvas id="chartRSI" height="150"></canvas></div>
  </section>

  <section id="tab-hist" class="hide">
    <table>
      <thead><tr><th>Tipo</th><th>Hora</th><th>Preço</th>
      <th>Qtd</th><th>Motivo</th><th>P&amp;L (USDT)</th></tr></thead>
      <tbody id="tblTrades"></tbody>
    </table>
  </section>

  <section id="tab-logs" class="hide">
    <ul id="logsList"></ul>
  </section>

  <footer>MoneyAI · RSI v2 (Wilder) · par <span id="fPar">—</span> · ciclo automático</footer>
</div>
<!--UI_SCRIPT-->
</body>
</html>`;
// ═══════════ FIM DO BLOCO 2/4 ═══════════
// → Cole o BLOCO 3/4 EXATAMENTE ABAIXO desta linha.
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 3/4 — SCRIPT DO CLIENTE
// ═══════════════════════════════════════════════════════════
const UI_JS = `'use strict';
(function(){
  var $=function(id){return document.getElementById(id);};
  var loginWrap=$('loginWrap'), app=$('app'), form=$('loginForm'),
      lUser=$('loginUser'), lPass=$('loginPass'), lErro=$('loginErro'),
      vModo=$('vModo'), vAtivo=$('vAtivo'), btnLigar=$('btnLigar'), btnSair=$('btnSair'),
      msg=$('ultimaMsg'),
      vPreco=$('vPreco'), vPar=$('vPar'), vRsi=$('vRsi'), vSinal=$('vSinal'),
      vPos=$('vPos'), vPosDet=$('vPosDet'), vPnl=$('vPnl'), vCiclos=$('vCiclos'),
      tbl=$('tblTrades'), logsList=$('logsList'), fPar=$('fPar'),
      cPreco=$('chartPreco'), cRSI=$('chartRSI');
  var S=null, aba='painel', timer=null;

  function esc(s){return String(s==null?'':s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function fmt(n,d){
    if(n==null||isNaN(n)) return '—';
    return Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
  }
  function hora(t){return new Date(t).toLocaleTimeString('pt-BR');}

  // ---------- LOGIN ----------
  function mostraLogin(){ app.classList.add('hide'); loginWrap.classList.remove('hide'); }
  function escondeLogin(){ loginWrap.classList.add('hide'); app.classList.remove('hide'); }

  form.addEventListener('submit',function(ev){
    ev.preventDefault(); lErro.textContent='';
    fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({user:lUser.value,pass:lPass.value})})
      .then(function(r){ if(!r.ok) throw 0; return r.json(); })
      .then(function(){ lPass.value=''; escondeLogin(); startPoll(); })
      .catch(function(){ lErro.textContent='Usuário ou senha inválidos.'; });
  });

  btnSair.addEventListener('click',function(){
    fetch('/api/logout',{method:'POST'}).finally(function(){ stopPoll(); mostraLogin(); });
  });

  // ---------- ABAS ----------
  document.querySelectorAll('#tabs button').forEach(function(b){
    b.addEventListener('click',function(){
      aba=b.dataset.tab;
      document.querySelectorAll('#tabs button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      ['painel','graficos','hist','logs'].forEach(function(k){
        $('tab-'+k).classList.toggle('hide',k!==aba);
      });
      if(aba==='hist') loadTrades();
      if(aba==='logs') loadLogs();
    });
  });

  // ---------- LIGAR/DESLIGAR ----------
  btnLigar.addEventListener('click',function(){
    if(!S) return;
    fetch('/api/power',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({on:!S.botLigado})})
      .then(function(r){return r.json();})
      .then(puxa)
      .catch(function(){});
  });

  // ---------- POLLING DO ESTADO ----------
  function puxa(){
    fetch('/api/state',{cache:'no-store'})
      .then(function(r){
        if(r.status===401){ stopPoll(); mostraLogin(); return Promise.reject('auth'); }
        return r.json();
      })
      .then(render)
      .catch(function(e){ if(e!=='auth') msg.textContent='⚠ Conexão perdida — reconectando…'; });
  }
  function startPoll(){ puxa(); if(timer) clearInterval(timer); timer=setInterval(puxa,4000); }
  function stopPoll(){ if(timer){ clearInterval(timer); timer=null; } }

  // ---------- RENDER ----------
  function render(s){
    if(!s) return; S=s;
    vPar.textContent=s.par; fPar.textContent=s.par;
    if(s.preco!=null) vPreco.textContent=fmt(s.preco,2);
    vRsi.textContent = s.rsi!=null ? fmt(s.rsi,1) : '—';
    vSinal.textContent=sinalTexto(s);
    if(s.pos){
      vPos.textContent='ABERTA';
      vPosDet.textContent='entrada '+fmt(s.pos.entrada,2)+' · '+fmt(s.pos.qtd,6)+' un';
    }else{ vPos.textContent='—'; vPosDet.textContent='fora do mercado'; }
    vPnl.textContent=(s.realizado>=0?'+':'')+fmt(s.realizado,2);
    vPnl.className='val '+(s.realizado>=0?'pos':'neg');
    vCiclos.textContent=s.ciclos;
    msg.textContent=s.ultimaMsg||'—';
    vModo.textContent=s.modoReal?'MODO REAL ⚠':'MODO SIMULADO';
    vAtivo.textContent=s.botLigado?'● operando':'○ pausado';
    vAtivo.className='chip '+(s.botLigado?'on':'');
    btnLigar.textContent='Bot: '+(s.botLigado?'ON':'OFF');
    btnLigar.className='btn '+(s.botLigado?'ok':'danger');
    drawPreco(s.serie||[]);
    drawRSI(s.serie||[]);
    if(aba==='hist') loadTrades();
    if(aba==='logs') loadLogs();
  }
  function sinalTexto(s){
    if(s.pos) return 'em posição — sai com RSI ≥ 70';
    if(s.rsi==null) return '—';
    if(s.rsi<=30) return 'zona de COMPRA';
    if(s.rsi>=70) return 'zona de VENDA';
    return 'neutro';
  }

  // ---------- TABELA / LOGS ----------
  function loadTrades(){
    fetch('/api/trades',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){
      var linhas=(d.trades||[]).map(function(t){
        return '<tr class="'+(t.tipo==='BUY'?'BUY':'SELL')+'"><td>'+t.tipo+'</td>'+
          '<td>'+hora(t.t)+'</td><td>'+fmt(t.preco,2)+'</td><td>'+fmt(t.qtd,6)+'</td>'+
          '<td>'+esc(t.motivo)+'</td><td>'+
          (t.pnl==null?'—':(t.pnl>=0?'+':'')+fmt(t.pnl,2))+'</td></tr>';
      }).join('');
      tbl.innerHTML=linhas||'<tr><td colspan="6" style="text-align:center;color:var(--mut)">Nenhuma operação ainda.</td></tr>';
    }).catch(function(){});
  }
  function loadLogs(){
    fetch('/api/logs',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){
      logsList.innerHTML=(d.logs||[]).map(function(l){
        return '<li class="'+esc(l.nivel)+'"><b>'+hora(l.t)+'</b> · '+esc(l.msg)+'</li>';
      }).join('')||'<li>Sem logs.</li>';
    }).catch(function(){});
  }

  // ---------- GRAFICOS (canvas) ----------
  function prep(canvas){
    var dpr=window.devicePixelRatio||1,
        w=canvas.clientWidth||300, h=canvas.clientHeight||150;
    canvas.width=w*dpr; canvas.height=h*dpr;
    var ctx=canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return {ctx:ctx,w:w,h:h};
  }
  function grade(ctx,w,h){
    ctx.strokeStyle='rgba(143,163,192,.15)'; ctx.lineWidth=1;
    for(var k=1;k<4;k++){ var y=h*k/4;
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
  }
  function drawPreco(serie){
    var p=prep(cPreco), ctx=p.ctx, w=p.w, h=p.h, n=serie.length;
    ctx.clearRect(0,0,w,h); grade(ctx,w,h);
    if(n<2){ ctx.fillStyle='#8fa3c0'; ctx.font='13px system-ui';
      ctx.fillText('aguardando dados…',w/2-60,h/2); return; }
    var ps=serie.map(function(o){return o.preco;}),
        mn=Math.min.apply(null,ps), mx=Math.max.apply(null,ps),
        pad=(mx-mn)*0.08||mx*0.001||1; mn-=pad; mx+=pad;
    var X=function(i){return 8+(w-16)*i/(n-1);},
        Y=function(v){return h-12-(h-24)*(v-mn)/(mx-mn);};
    ctx.strokeStyle='#f59e0b'; ctx.lineWidth=2; ctx.beginPath();
    for(var i=0;i<n;i++){ i?ctx.lineTo(X(i),Y(serie[i].preco)):ctx.moveTo(X(i),Y(serie[i].preco)); }
    ctx.stroke();
    var ult=serie[n-1].preco;
    ctx.fillStyle='#f59e0b'; ctx.font='12px system-ui';
    ctx.fillText(ult.toLocaleString('pt-BR',{maximumFractionDigits:2}),10,Y(ult)-6);
  }
  function drawRSI(serie){
    var p=prep(cRSI), ctx=p.ctx, w=p.w, h=p.h;
    ctx.clearRect(0,0,w,h);
    var Y=function(v){return h-8-(h-16)*v/100;};
    ctx.fillStyle='rgba(239,68,68,.10)'; ctx.fillRect(0,Y(100),w,Y(70)-Y(100));
    ctx.fillStyle='rgba(34,197,94,.10)'; ctx.fillRect(0,Y(30),w,Y(0)-Y(30));
    ctx.strokeStyle='rgba(143,163,192,.5)'; ctx.setLineDash([4,3]); ctx.lineWidth=1;
    [30,70].forEach(function(v){ ctx.beginPath(); ctx.moveTo(0,Y(v)); ctx.lineTo(w,Y(v)); ctx.stroke(); });
    ctx.setLineDash([]);
    var pts=serie.filter(function(o){return o.rsi!=null;});
    if(pts.length<2) return;
    ctx.strokeStyle='#3b82f6'; ctx.lineWidth=2; ctx.beginPath();
    for(var i=0;i<pts.length;i++){
      var x=8+(w-16)*i/(pts.length-1);
      i?ctx.lineTo(x,Y(pts[i].rsi)):ctx.moveTo(x,Y(pts[i].rsi));
    }
    ctx.stroke();
  }
  window.addEventListener('resize',function(){
    if(S){ drawPreco(S.serie||[]); drawRSI(S.serie||[]); }
  });

  // ---------- BOOT ----------
  fetch('/api/state',{cache:'no-store'})
    .then(function(r){ if(!r.ok) throw 0; return r.json(); })
    .then(function(s){ render(s); escondeLogin(); startPoll(); })
    .catch(function(){ mostraLogin(); });
})();
`;
// ═══════════ FIM DO BLOCO 3/4 ═══════════
// → Cole o BLOCO 4/4 EXATAMENTE ABAIXO desta linha.
// ═══════════════════════════════════════════════════════════
// ─────────── BLOCO 4 — SERVIDOR HTTP + ROTAS ───────────
const http=require('http');
const fs=require('fs');
const PORT=process.env.PORT||3000;
var SYSLOG=[];
function slog(m){var l='['+new Date().toLocaleTimeString('pt-BR')+'] '+m;SYSLOG.push(l);if(SYSLOG.length>80)SYSLOG.shift();console.log(l);}
function qs(req){return new URL(req.url,'http://localhost');}
function clean(s){return String(s==null?'':s).replace(/[^\w.-]/g,'').slice(0,24);}
function send(res,obj){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
function bad(res,msg){res.writeHead(401,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({err:msg}));}
function rdBody(req){return new Promise(function(r){var b='';req.on('data',function(c){b+=c;if(b.length>64e3){req.destroy();r({});}});req.on('end',function(){try{r(JSON.parse(b||'{}'));}catch(e){r({});}});req.on('error',function(){r({});});});}
function users(){return (typeof DB!=='undefined'&&DB&&DB.users)?DB.users:{};}
function saveDB(){try{if(typeof save==='function'){save();}else if(typeof DB!=='undefined'){fs.writeFileSync('data.json',JSON.stringify(DB));}}catch(e){slog('⚠️ save falhou: '+e.message);}}
function defCfg(){return{m15:0,rsiPeriod:9,rsiBuy:32,rsiPump:70,rsiPartial:38,rsiTarget:48,maxPos:3,tradeValue:50,stopWickPct:.5,maxTradesDay:12,hourStart:7,hourEnd:22,timeStopBars:2,lossStreak:3,coolDownMin:60};}
function symbols(){return (typeof SYMBOLS!=='undefined'&&SYMBOLS&&SYMBOLS.length)?SYMBOLS.slice():['BTCUSDT','ETHUSDT'];}
function mkt(){return (typeof getMkt==='function')?(getMkt()||{}):((typeof MKT!=='undefined')?(MKT||{}):{});}
function priceOf(sym){var m=mkt();return (sym&&m[sym]&&m[sym].price)||null;}
function ms(t){t=+t;if(t&&t>0&&t<1e11)return t*1000;return t;}
function pick(o){var ks=[],i;for(i=1;i<arguments.length;i++)ks.push(arguments[i]);
 for(i=0;i<ks.length;i++){var v=o[ks[i]];if(v!=null&&v!==''&&!isNaN(+v))return +v;}return null;}
function rsiSeries(cl,per){per=+per||9;var out=[],i;
 for(i=0;i<cl.length;i++)out.push(null);
 if(cl.length<=per)return out;
 var up=0,dn=0;
 for(i=1;i<=per;i++){var d=cl[i]-cl[i-1];if(d>0)up+=d;else dn-=d;}
 var au=up/per,ad=dn/per;
 out[per]=100-100/(1+au/(ad||1e-9));
 for(i=per+1;i<cl.length;i++){var d2=cl[i]-cl[i-1];au=(au*(per-1)+Math.max(d2,0))/per;ad=(ad*(per-1)+Math.max(-d2,0))/per;
  out[i]=100-100/(1+au/(ad||1e-9));}
 return out;}
function u2s(us){if(!us.cfg)us.cfg=defCfg();if(!us.pos)us.pos=[];if(!Array.isArray(us.pos))us.pos=[];if(!us.trades)us.trades=[];if(!us.stats)us.stats={w:0,l:0,usdt:0};if(!us.logs)us.logs=[];if(!us.events)us.events=[];return us;}
function auth(u,p){var us=users()[u];return (us&&p&&us.p===p)?u2s(us):null;}
function num(v,def){v=+v;return (v==null||isNaN(v)||v<=0)?def:v;}
function snap(us){var cfg=u2s(us).cfg,m=mkt();
 var pos=(us.pos||[]).map(function(p){var now=p.now||((m[p.sym]&&m[p.sym].price)||0)||p.entry;var pnl=(now&&p.entry)?((now-p.entry)/p.entry*100):null;
  return{sym:p.sym,qty:p.qty,entry:p.entry,now:now,stop:p.stop,pnl:pnl,partial:!!p.partial};});
 var mkt2=symbols().map(function(s){var mi=m[s]||{};return{sym:s,price:mi.price,rsi:mi.rsi};}).filter(function(x){return x.price!=null;});
 return{cfg:cfg,bal:us.bal||0,eq:(us.eq!=null?us.eq:(us.bal||0)),stats:us.stats||{w:0,l:0,usdt:0},pos:pos,
  trades:(us.trades||[]).slice().reverse().slice(0,20),mkt:mkt2,pause:us.pause||0,run:!!us.run,
  logs:(us.logs||[]).slice(-30),sys:SYSLOG.slice(-30)};}
function modCfg(us,c){var g=u2s(us).cfg;
 g.m15=c.m15?1:0;g.rsiPeriod=num(c.rsiPeriod,9);g.rsiBuy=num(c.rsiBuy,32);g.rsiPump=num(c.rsiPump,70);
 g.rsiPartial=num(c.rsiPartial,38);g.rsiTarget=num(c.rsiTarget,48);
 g.maxPos=Math.max(1,Math.min(6,num(c.maxPos,3)));g.tradeValue=num(c.tradeValue,50);
 g.stopWickPct=num(c.stopWickPct,.5);g.maxTradesDay=num(c.maxTradesDay,12);
 g.hourStart=Math.max(0,Math.min(23,num(c.hourStart,7)));g.hourEnd=Math.max(1,Math.min(24,num(c.hourEnd,22)));
 g.timeStopBars=Math.max(1,Math.min(10,num(c.timeStopBars,2)));g.lossStreak=num(c.lossStreak,3);g.coolDownMin=num(c.coolDownMin,60);return g;}
function chartData(us,sym){var cd=[];
 try{if(typeof getCandles==='function')cd=getCandles(sym)||[];}catch(e){}
 if(!cd.length&&typeof CANDLES!=='undefined'&&CANDLES&&CANDLES[sym])cd=CANDLES[sym].slice();
 if(!cd.length&&typeof SERIES!=='undefined'&&SERIES&&SERIES[sym])cd=SERIES[sym].slice();
 var candles=cd.slice(-500).map(function(c){
  var t=ms(pick(c,'time','t','T','timestamp','openTime'));
  var o=pick(c,'open','o'),h=pick(c,'high','h'),l=pick(c,'low','l'),cl=pick(c,'close','c','price');
  if(cl!=null){if(o==null)o=cl;if(h==null)h=cl;if(l==null)l=cl;}
  else if(o!=null)cl=o;else if(h!=null)cl=h;else if(l!=null)cl=l;
  return{time:t,open:o,high:h,low:l,close:cl,rsi:(c.rsi!=null)?+c.rsi:null};})
  .filter(function(c){return c.time>0&&c.close!=null;});
 candles.sort(function(a,b){return a.time-b.time;});
 var per=+(((us&&us.cfg&&us.cfg.rsiPeriod)||9));
 if(candles.length){var rs=rsiSeries(candles.map(function(c){return c.close;}),per);
  candles=candles.map(function(c,i){if(c.rsi==null)c.rsi=rs[i];return c;});}
 var evs=[],src=((us&&us.events)||[]);
 src.filter(function(e){return !e.sym||e.sym===sym;}).forEach(function(e){evs.push({t:ms(e.t||0),type:e.type,pnl:e.pnl});});
 if(!evs.length&&us){(us.trades||[]).forEach(function(tr){
  if(tr.sym!==sym&&tr.sym)return;
  evs.push({t:ms(tr.ts||tr.t||tr.time||Date.now()),type:'stop',pnl:tr.pnl});});}
 return{candles:candles.slice(-500),events:evs.slice(-200)};}
const srv=http.createServer(function(req,res){
 var q=qs(req),path=q.pathname,u=clean(q.searchParams.get('u')),p=q.searchParams.get('p')||'';
 if(path==='/'||path==='/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(PAGE);return;}
 if(path==='/favicon.ico'){res.writeHead(204);res.end();return;}
 if(path==='/api/symbols'){send(res,{symbols:symbols()});return;}
 if(path==='/api/chart'){var sym=clean(q.searchParams.get('symbol'))||symbols()[0]||'BTCUSDT';send(res,chartData(users()[u],sym));return;}
 if(path==='/api/login'){
  rdBody(req).then(function(o){
   var uu=clean(o.u),pp=String(o.p||'');
   if(!uu||uu.length<2)return bad(res,'usuário inválido (mín. 2 caracteres)');
   if(pp.length<4)return bad(res,'senha inválida (mín. 4 caracteres)');
   var U=users();
   if(o.novo){
    if(U[uu])return bad(res,'usuário já existe — entre sem "criar conta"');
    U[uu]=u2s({p:pp,bal:300,eq:300,run:false,pause:0});
    saveDB();slog('🆕 conta criada: '+uu);return send(res,{ok:true});}
   var al=U[uu];
   if(!al||al.p!==pp){slog('🚫 login NEGADO p/ "'+uu+'"');return bad(res,'usuário ou senha errados');}
   u2s(al);slog('🔓 login ok: '+uu);send(res,{ok:true});});return;}
 if(path.indexOf('/api/')!==0){send(res,{err:'rota desconhecida'});return;}
 var us=auth(u,p);
 if(!us){bad(res,'auth');return;}
 if(path==='/api/state'){send(res,snap(us));return;}
 if(path==='/api/run'){
  rdBody(req).then(function(o){us.run=!!o.on;
   us.logs.push(us.run?'▶ robô INICIADO':'⏹ robô PARADO');us.logs=us.logs.slice(-40);
   saveDB();slog((us.run?'▶ ':'⏹ ')+'usuário '+u);send(res,{ok:true});});return;}
 if(path==='/api/cfg'){
  rdBody(req).then(function(o){modCfg(us,o||{});saveDB();
   us.logs.push('⚙️ config salva');us.logs=us.logs.slice(-40);
   send(res,{ok:true});});return;}
 if(path==='/api/close'){
  rdBody(req).then(function(o){var sym=clean(o.sym);
   if(typeof closePos==='function'){closePos(u,sym);}
   else{var i=(us.pos||[]).findIndex(function(x){return x.sym===sym;});
    if(i>=0){var pos=us.pos.splice(i,1)[0],now=priceOf(sym)||pos.entry;
     var pnl=pos.entry?((now-pos.entry)/pos.entry*100):0;
     us.bal=(us.bal||0)+((pos.qty||0)*(now||pos.entry||0));
     us.trades.push({sym:sym,pnl:+(pnl||0).toFixed(2),reason:'manual'});
     us.stats.usdt=(us.stats.usdt||0)+((pos.qty||0)*((now||pos.entry||0)-(pos.entry||0)));
     if(pnl>=0)us.stats.w++;else us.stats.l++;
     us.events.push({t:Date.now(),type:'stop',pnl:+(pnl||0).toFixed(2),sym:sym});}}
   us.logs.push('❌ posição '+sym+' fechada manualmente');us.logs=us.logs.slice(-40);
   saveDB();send(res,{ok:true});});return;}
 bad(res,'rota inválida');});
srv.listen(PORT,'0.0.0.0',function(){slog('✅ MoneyAI no ar → porta '+PORT);});
process.on('uncaughtException',function(e){slog('💥 não crashei (uncaught): '+e.message);});
process.on('unhandledRejection',function(e){slog('💥 não crashei (rejection): '+(e&&e.message?e.message:e));});
// ⛔ FIM DO BLOCO 4 — ARQUIVO COMPLETO 🏁
