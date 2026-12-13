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
//  MoneyAI — server.js : BLOCO 4/4 — SERVIDOR HTTP (final)
// ═══════════════════════════════════════════════════════════
const http = require('http');

const PORT = process.env.PORT || 3000;

const ADMIN = {
  user: process.env.ADMIN_USER || 'admin',
  pass: process.env.ADMIN_PASS || 'moneyai',
};

// ---------- PÁGINA PRONTA (HTML + script do cliente) ----------
const PAGINA = UI_HTML.replace(
  '<!--UI_SCRIPT-->',
  '<scr' + 'ipt>' + UI_JS + '</scr' + 'ipt>'
);

// ---------- SESSÕES (memória) ----------
const SESSOES = new Set();
function novoToken() { return crypto.randomBytes(24).toString('hex'); }

function parseCookies(hdr) {
  const out = {};
  if (!hdr) return out;
  hdr.split(';').forEach(function (p) {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}
function ehAutenticado(req) {
  const tok = parseCookies(req.headers.cookie)['sess'];
  return Boolean(tok && SESSOES.has(tok));
}

// ---------- HELPERS DE RESPOSTA ----------
function json(res, code, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(corpo);
}

function readBody(req) {
  return new Promise(function (resolve) {
    let buf = '';
    req.on('data', function (c) {
      buf += c;
      if (buf.length > 65536) { req.destroy(); resolve(null); }
    });
    req.on('end', function () {
      try { resolve(buf ? JSON.parse(buf) : {}); }
      catch (e) { resolve(null); }
    });
  });
}

// ---------- ROTAS ----------
async function roteador(req, res) {
  const cam = req.url.split('?')[0];
  const aut = ehAutenticado(req);

  // ---- página (pública) ----
  if (req.method === 'GET' && cam === '/') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(PAGINA);
    return;
  }

  // ---- login (público) ----
  if (req.method === 'POST' && cam === '/api/login') {
    const b = await readBody(req);
    if (b && b.user === ADMIN.user && b.pass === ADMIN.pass) {
      const tok = novoToken();
      SESSOES.add(tok);
      if (SESSOES.size > 500) SESSOES.delete(SESSOES.values().next().value);
      res.writeHead(200, {
        'Set-Cookie': 'sess=' + tok + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400',
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('{"ok":true}');
    } else {
      json(res, 401, { ok: false, erro: 'credenciais inválidas' });
    }
    return;
  }

  // ---- daqui para baixo: exige sessão ----
  if (!aut) { json(res, 401, { ok: false, erro: 'não autenticado' }); return; }

  if (req.method === 'POST' && cam === '/api/logout') {
    const tok = parseCookies(req.headers.cookie)['sess'];
    if (tok) SESSOES.delete(tok);
    res.writeHead(200, {
      'Set-Cookie': 'sess=; HttpOnly; Path=/; Max-Age=0',
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end('{"ok":true}');
    return;
  }

  if (req.method === 'GET' && cam === '/api/state') {
    json(res, 200, {
      par: CONFIG.INST_ID,
      preco: state.preco,
      rsi: state.rsi,
      pos: state.posicao,
      realizado: Number(state.realizado.toFixed(2)),
      ciclos: state.ciclos,
      botLigado: state.botLigado,
      modoReal: state.modoReal,
      ultimaMsg: state.ultimaMsg,
      serie: state.Serie,
    });
    return;
  }

  if (req.method === 'GET' && cam === '/api/trades') {
    json(res, 200, { trades: tradeHistory });
    return;
  }

  if (req.method === 'GET' && cam === '/api/logs') {
    json(res, 200, { logs: botLogs });
    return;
  }

  if (req.method === 'POST' && cam === '/api/power') {
    const b = await readBody(req);
    if (b && typeof b.on === 'boolean') {
      state.botLigado = b.on;
      log('INFO', b.on ? 'Bot LIGADO pelo painel' : 'Bot DESLIGADO pelo painel');
      json(res, 200, { ok: true, botLigado: state.botLigado });
    } else {
      json(res, 400, { ok: false, erro: 'campo "on" (boolean) obrigatório' });
    }
    return;
  }

  json(res, 404, { ok: false, erro: 'rota inexistente' });
}

// ---------- SERVIDOR ----------
const srv = http.createServer(function (req, res) {
  roteador(req, res).catch(function (e) {
    log('ERRO', 'HTTP: ' + (e && e.message));
    try { json(res, 500, { ok: false, erro: 'erro interno' }); } catch (e2) { /* já respondeu */ }
  });
});

srv.listen(PORT, function () {
  console.log('✅ MoneyAI no ar → porta ' + PORT);
});

process.on('unhandledRejection', function (e) {
  log('ERRO', 'Promise rejeitada: ' + (e && e.message));
});

// ═══════════ LIGA O MOTOR ═══════════
startEngine();
// ═══════════ FIM DO ARQUIVO ═══════════
