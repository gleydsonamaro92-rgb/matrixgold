// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — MOTOR + RADAR v2.0
//  v2.0 — cérebro próprio (SCORE 0-100) · entrada e saída
//         automáticas com alvo e corte de perda
// ═══════════════════════════════════════════════════════════
'use strict';
const crypto = require('crypto');

// ---------- CONFIG (v2 — tudo ajustável pelo Environment) ----------
const CONFIG = {
  RADAR_PARES:  Number(process.env.RADAR_PARES  || 40),
  RSI_PERIOD:   14,
  TRADE_USDT:   Number(process.env.TRADE_USDT   || 1),   // entrada de 1 USDT
  CICLO_MS:     Number(process.env.CICLO_MS     || 300000), // varre a cada 5 min
  LOSS_MAX:     Number(process.env.LOSS_MAX      || 2),   // 2 losses seguidos = pausa
  SCORE_COMPRA: Number(process.env.SCORE_COMPRA  || 65),  // nota p/ entrar
  SCORE_VENDA:  Number(process.env.SCORE_VENDA   || 45),  // nota mínima p/ continuar
  TAKE_PROFIT:  Number(process.env.TAKE_PROFIT   || 2),   // % de lucro → vende
  STOP_LOSS:    Number(process.env.STOP_LOSS     || 3),   // % de perda → corta
};

const OKX = {
  KEY:    process.env.OKX_API_KEY        || '',
  SECRET: process.env.OKX_API_SECRET     || '',
  PASS:   process.env.OKX_API_PASSPHRASE || '',
  BASE:   'https://www.okx.com',
};

const MODO_REAL = Boolean(OKX.KEY && OKX.SECRET && OKX.PASS);

// ---------- ESTADO GLOBAL v2 ----------
const state = {
  botLigado: true,
  pausado:   false,     // true = se pausou sozinho (2 losses seguidos)
  modoReal:  MODO_REAL,
  preco:     null,
  rsi:       null,
  melhor:    null,      // { par, preco, rsi, score }
  posicao:   null,      // { par, entrada, qtd, abertura }
  realizado: 0,
  wins:      0,
  losses:    0,
  lossesSeguidos: 0,
  ciclos:    0,
  ultimaMsg: 'inicializando…',
  Serie:     [],
  radar:     [],        // [{ par, preco, rsi, score }] — melhor nota primeiro
};

const tradeHistory = [];
const botLogs = [];

function log(nivel, msg) {
  botLogs.unshift({ t: Date.now(), nivel, msg });
  if (botLogs.length > 300) botLogs.length = 300;
  console.log(`[${nivel}] ${msg}`);
}

// ---------- INDICADORES ----------
// RSI (clássico, suavização de Wilder) — vira SÓ uma das peças do score
function calcularRSI(closes, period = CONFIG.RSI_PERIOD) {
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

// EMA — média móvel exponencial
function calcularEMA(vals, periodo) {
  if (!Array.isArray(vals) || vals.length < periodo) return null;
  const k = 2 / (periodo + 1);
  let ema = vals.slice(0, periodo).reduce((a, b) => a + b, 0) / periodo;
  for (let i = periodo; i < vals.length; i++) ema = vals[i] * k + ema * (1 - k);
  return ema;
}

// ---------- ⭐ O CÉREBRO v2.0 — SCORE de 0 a 100 ----------
function calcularScore(closes) {
  if (!Array.isArray(closes) || closes.length < 55) return 0;
  const n = closes.length;
  const preco = closes[n - 1];
  const ema20 = calcularEMA(closes.slice(-40), 20);
  const ema50 = calcularEMA(closes.slice(-60), 50);
  if (!ema20 || !ema50) return 0;

  let pts = 0;

  // 1) TENDÊNCIA (até 40): média rápida acima da lenta = alta
  const tendenciaPct = ((ema20 - ema50) / ema50) * 100;
  if (tendenciaPct > 0) pts += Math.min(40, tendenciaPct * 4);

  // 2) DESCONTO (até 30): caiu um pouco abaixo da média rápida
  //    em alta = pullback (trambolim de desconto pra comprar mais barato)
  const descontoPct = ((ema20 - preco) / ema20) * 100;
  if (descontoPct >= 0) pts += Math.min(30, descontoPct * 15);
  else pts += 10; // tocando acima da média: forte, sem desconto

  // 3) MOMENTO (até 30): RSI saudável de compra (barato mas vivo)
  const rsi = calcularRSI(closes);
  if (rsi != null) {
    if (rsi < 30)      pts += 30; // baratinho
    else if (rsi < 45) pts += 20; // zona boa
    else if (rsi < 55) pts += 10; // neutro-forte
    // acima de 55: já subiu demais, sem pontos
  }

  return Math.round(Math.min(100, pts));
}

// 🏁 FIM BLOCO 1 PARTE A → cole a PARTE B EMBAIXO DESTA LINHA
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — PARTE B (radar + decisões)
// ═══════════════════════════════════════════════════════════

// ---------- filtro de moedas (só spot em USDT, sem stable nem tokens alavancados) ----------
function parValido(par) {
  if (!par.endsWith('-USDT')) return false;
  const base = par.slice(0, -5);
  const estaveis = ['USDC','TUSD','DAI','FDUSD','USD1','USDE','USDD','PYUSD','EURT','AEUR','BFUSD'];
  if (estaveis.includes(base)) return false;
  if (/(3L|3S)$/.test(base)) return false;   // BTC3L, ETH3S...
  return true;
}

// ---------- OKX: candles (API pública, sem chave) ----------
async function fetchCloses(par, bar = '15m', limit = 100) {
  const path = `/api/v5/market/candles?instId=${par}&bar=${bar}&limit=${limit}`;
  const res = await fetch(OKX.BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data) || json.data.length < 50) {
    throw new Error('OKX ' + (json.msg || json.code || 'sem dados'));
  }
  return json.data.map(c => Number(c[4])).reverse();
}

// ---------- OKX: ordem assinada (só usado em modo REAL) ----------
async function okxRequest(method, path, body = '') {
  const ts = new Date().toISOString();
  const sign = crypto.createHmac('sha256', OKX.SECRET).update(ts + method + path + body).digest('base64');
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

async function enviarOrdemOKX(par, side, qtd) {
  return okxRequest('POST', '/api/v5/trade/order', JSON.stringify({
    instId: par, tdMode: 'cash', side, ordType: 'market', sz: String(qtd),
  }));
}

// ---------- RADAR: varre as N mais negociadas e dá nota a cada uma ----------
async function varrerRadar() {
  const res = await fetch(OKX.BASE + '/api/v5/market/tickers?instType=SPOT');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data)) throw new Error('OKX ' + json.code);

  const pares = json.data
    .filter(t => parValido(t.instId))
    .sort((a, b) => Number(b.volCcy24h) - Number(a.volCcy24h))
    .slice(0, CONFIG.RADAR_PARES);

  const achados = [];
  for (const t of pares) {
    try {
      const closes = await fetchCloses(t.instId);
      achados.push({
        par:   t.instId,
        preco: closes[closes.length - 1],
        rsi:   calcularRSI(closes),
        score: calcularScore(closes),
      });
      await new Promise(r => setTimeout(r, 120));  // respeita a API
    } catch (e) { /* moeda sem dados: pula */ }
  }
  achados.sort((a, b) => b.score - a.score);
  return achados;
}

// ---------- REGISTRO DE TRADES ----------
function registrarTrade(tipo, par, preco, qtd, motivo, pnl) {
  tradeHistory.unshift({ t: Date.now(), tipo, par, preco, qtd, motivo,
    pnl: pnl === undefined ? null : pnl });
  if (tradeHistory.length > 200) tradeHistory.length = 200;
}

// ---------- ABRIR POSIÇÃO (entrada automática) ----------
async function abrirPosicao(alvo) {
  const qtd = CONFIG.TRADE_USDT / alvo.preco;
  if (MODO_REAL) await enviarOrdemOKX(alvo.par, 'buy', qtd);
  state.posicao = { par: alvo.par, entrada: alvo.preco, qtd,
    abertura: Date.now(), scoreEntrada: alvo.score };
  registrarTrade('BUY', alvo.par, alvo.preco, qtd, 'nota ' + alvo.score + '/100');
  state.ultimaMsg = 'COMPRA automática: ' + alvo.par + ' @ ' + alvo.preco + ' (nota ' + alvo.score + ')';
  log('TRADE', 'COMPRA ' + alvo.par + ' @ ' + alvo.preco + ' — nota ' + alvo.score + '/100');
}

// ---------- FECHAR POSIÇÃO (conta win/loss + pausa nos 2 losses) ----------
async function fecharPosicao(preco, razao) {
  const p = state.posicao;
  const pnl = (preco - p.entrada) * p.qtd;
  if (MODO_REAL) await enviarOrdemOKX(p.par, 'sell', p.qtd);
  state.posicao = null;
  state.realizado += pnl;
  registrarTrade('SELL', p.par, preco, p.qtd, razao, pnl);

  if (pnl >= 0) {
    state.wins++;
    state.lossesSeguidos = 0;
    state.ultimaMsg = 'Venda com lucro +' + pnl.toFixed(2) + ' USDT (' + razao + ')';
  } else {
    state.losses++;
    state.lossesSeguidos++;
    state.ultimaMsg = 'Venda com perda ' + pnl.toFixed(2) + ' USDT (' + razao + ')';
    if (state.lossesSeguidos >= CONFIG.LOSS_MAX) {
      state.pausado = true;
      log('WARN', state.lossesSeguidos + ' losses SEGUIDOS — entradas PAUSADAS (radar continua vigiando)');
    }
  }
  log('TRADE', 'VENDA ' + p.par + ' @ ' + preco + ' — ' +
    (pnl >= 0 ? '+' : '') + pnl.toFixed(2) + ' USDT (' + razao + ')');
}

// ---------- preço da moeda que estou comprado (dentro ou fora do radar) ----------
async function precoDaPosicao(radar) {
  const meu = radar.find(r => r.par === state.posicao.par);
  if (meu) return meu;
  const closes = await fetchCloses(state.posicao.par);
  return { par: state.posicao.par, preco: closes[closes.length - 1],
    rsi: calcularRSI(closes), score: calcularScore(closes) };
}

// ---------- MOTOR v2 — o ciclo que pensa sozinho ----------
let engineTimer = null;

async function engineCycle() {
  if (!state.botLigado) return;
  try {
    const radar = await varrerRadar();
    state.ciclos++;
    if (!radar.length) {
      state.ultimaMsg = 'radar sem dados — tenta de novo no próximo ciclo';
      return;
    }
    state.radar = radar;
    const top = radar[0];
    state.melhor = top;
    state.preco = top.preco;
    state.rsi = top.rsi;
    state.Serie.push({ t: Date.now(), par: top.par, preco: top.preco,
      rsi: top.rsi, score: top.score });
    if (state.Serie.length > 240) state.Serie.shift();

    // 1) pausado (2 losses): só vigia, não opera
    if (state.pausado) {
      state.ultimaMsg = 'PAUSADO por ' + CONFIG.LOSS_MAX + ' losses seguidos · radar vigiando ' +
        radar.length + ' moedas · melhor agora: ' + top.par + ' nota ' + top.score;
      return;
    }

    // 2) comprado: vigia as SAÍDAS automáticas
    if (state.posicao) {
      const meu = await precoDaPosicao(radar);
      const pct = ((meu.preco - state.posicao.entrada) / state.posicao.entrada) * 100;
      if (pct >= CONFIG.TAKE_PROFIT) {
        await fecharPosicao(meu.preco, 'alvo +' + pct.toFixed(1) + '%');
      } else if (pct <= -CONFIG.STOP_LOSS) {
        await fecharPosicao(meu.preco, 'corte de perda ' + pct.toFixed(1) + '%');
      } else if (meu.score != null && meu.score < CONFIG.SCORE_VENDA) {
        await fecharPosicao(meu.preco, 'nota caiu pra ' + meu.score);
      } else {
        state.ultimaMsg = 'Em posição ' + state.posicao.par + ' @ ' + state.posicao.entrada +
          ' · variação ' + pct.toFixed(2) + '% · alvo +' + CONFIG.TAKE_PROFIT + '% / corte -' + CONFIG.STOP_LOSS + '%';
      }
      return;
    }

    // 3) sem posição: entra sozinho na melhor nota
    if (top.score >= CONFIG.SCORE_COMPRA) {
      await abrirPosicao(top);
    } else {
      state.ultimaMsg = 'Vigiando ' + radar.length + ' moedas · melhor: ' + top.par +
        ' nota ' + top.score + '/100 — entra quando nota ≥ ' + CONFIG.SCORE_COMPRA;
    }
  } catch (e) {
    log('ERRO', e.message);
  }
}

function startEngine() {
  if (engineTimer) return;
  engineCycle();
  engineTimer = setInterval(engineCycle, CONFIG.CICLO_MS);
  log('INFO', 'Motor v2 iniciado — radar de ' + CONFIG.RADAR_PARES + ' moedas · nota ≥ ' +
    CONFIG.SCORE_COMPRA + ' entra · alvo +' + CONFIG.TAKE_PROFIT + '% · corte -' + CONFIG.STOP_LOSS +
    '% | modo ' + (MODO_REAL ? 'REAL (ordens na OKX)' : 'SIMULADO'));
}
// 🏁 FIM DO BLOCO 1/4 (motor v2 completo) → o próximo colado é o BLOCO 2
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 2/4 — VISUAL — PARTE A (v2)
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
  .chip.alerta{ color:#facc15; border-color:rgba(234,179,8,.5); }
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
  .rotulo{ font-size:11px; color:var(--cinza); text-transform:uppercase; letter-spacing:.8px; }
  .valor{ font-size:22px; font-weight:700; margin-top:4px; }
  .nota{ font-size:11px; color:var(--cinza); margin-top:3px; }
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

  /* ---------- RADAR ---------- */
  .barra{ display:inline-block; width:90px; height:6px; border-radius:99px;
    background:var(--borda); overflow:hidden; vertical-align:middle; }
  .barra > i{ display:block; height:100%; background:var(--verde); }
  .tag{ font-size:11px; padding:3px 8px; border-radius:99px;
    border:1px solid var(--borda); color:var(--cinza); white-space:nowrap; }
  .tag.alvo{ color:var(--verde); border-color:rgba(34,197,94,.5); }
  .tag.forte{ color:#facc15; border-color:rgba(234,179,8,.5); }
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
      <button class="aba" data-alvo="radar">Radar</button>
      <button class="aba" data-alvo="historico">Histórico</button>
      <button class="aba" data-alvo="logs">Logs</button>
    </div>
    <div id="app-conteudos">
      <div class="conteudo ativa" id="c-painel">
        <div class="painel"><div class="grid">
          <div class="stat"><div class="rotulo">Preço (USDT)</div>
            <div class="valor" id="v-preco">—</div><div class="nota" id="n-par">radar…</div></div>
          <div class="stat"><div class="rotulo">RSI</div>
            <div class="valor neutro" id="v-rsi">—</div><div class="nota" id="n-rsi">neutro</div></div>
          <div class="stat"><div class="rotulo">Nota do robô</div>
            <div class="valor" id="v-score">—</div><div class="nota" id="n-score">score 0–100</div></div>
          <div class="stat"><div class="rotulo">Posição</div>
            <div class="valor" id="v-pos">—</div><div class="nota">estado do robô</div></div>
          <div class="stat"><div class="rotulo">P&amp;L realizado</div>
            <div class="valor" id="v-pnl">0,00</div><div class="nota">USDT acumulado</div></div>
          <div class="stat"><div class="rotulo">Wins</div>
            <div class="valor pos" id="v-wins">0</div><div class="nota">entradas com lucro</div></div>
          <div class="stat"><div class="rotulo">Losses</div>
            <div class="valor neg" id="v-losses">0</div><div class="nota">entradas com perda</div></div>
          <div class="stat"><div class="rotulo">Ciclos</div>
            <div class="valor" id="v-ciclos">0</div><div class="nota">varreduras do radar</div></div>
        </div></div>
      </div>
      <div class="conteudo" id="c-graficos">
        <div class="painel">
          <div class="rotulo">PREÇO — melhor moeda do radar</div>
          <canvas id="g-preco" width="860" height="240"></canvas>
          <div class="rotulo" style="margin-top:14px">RSI (14) — faixas 30 / 70</div>
          <canvas id="g-rsi" width="860" height="240"></canvas>
        </div>
      </div>
      <div class="conteudo" id="c-radar">
        <div class="painel">
          <table><thead><tr><th>Moeda</th><th>Preço</th><th>RSI</th><th>Nota</th><th>Situação</th></tr></thead>
          <tbody id="corpo-radar"></tbody></table>
          <div class="vazio" id="vazio-radar">varrendo o mercado na primeira passada…</div>
        </div>
      </div>
      <div class="conteudo" id="c-historico">
        <div class="painel">
          <table><thead><tr><th>Data</th><th>Moeda</th><th>Tipo</th><th>Preço</th><th>Motivo</th><th>P&amp;L</th></tr></thead>
          <tbody id="corpo-hist"></tbody></table>
          <div class="vazio" id="vazio-hist">Nenhum trade ainda — o radar está escolhendo a primeira moeda.</div>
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
//  MoneyAI — server.js : BLOCO 3/4 — SCRIPT DO PAINEL — PARTE A (v2)
// ═══════════════════════════════════════════════════════════
const APP_JS = `
'use strict';

var $ = function(id){ return document.getElementById(id); };

// ---------- utilidades ----------
function fmtPreco(n){
  return n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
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
//  MoneyAI — server.js : BLOCO 3/4 — SCRIPT DO PAINEL — PARTE B (v2)
// ═══════════════════════════════════════════════════════════

var pausadoLocal = false;

function pintarStatus(){
  var dot = $('dot');
  var btn = $('btn-power');
  if (!botLigadoLocal) {
    dot.classList.add('off');
    $('txt-status').textContent = 'desligado';
    btn.textContent = 'OFF';
    btn.classList.add('off');
  } else if (pausadoLocal) {
    dot.classList.add('off');
    $('txt-status').textContent = 'pausado (losses)';
    btn.textContent = 'ON';
    btn.classList.remove('off');
  } else {
    dot.classList.remove('off');
    $('txt-status').textContent = 'operando';
    btn.textContent = 'ON';
    btn.classList.remove('off');
  }
}

async function carregar(){
  var r = await getJSON('/api/estado');
  if (!r || r.ok !== true) return;
  var d = r.dados;
  $('chip-modo').textContent = d.modoReal ? 'MODO REAL' : 'MODO SIMULADO';
  botLigadoLocal = d.botLigado;
  pausadoLocal = Boolean(d.pausado);
  pintarStatus();
  $('app-mensagem').textContent = d.msg || '…';
  $('v-preco').textContent = fmtPreco(d.preco);
  $('n-par').textContent = d.pos ? ('em posição: ' + d.pos.par) :
    ((d.melhor && d.melhor.par) ? 'melhor do radar: ' + d.melhor.par : 'radar…');
  $('v-rsi').textContent = d.rsi == null ? '—' : d.rsi.toFixed(1).replace('.', ',');
  var classeRSI = (d.rsi != null && d.rsi <= 30) ? 'pos' : ((d.rsi != null && d.rsi >= 70) ? 'neg' : 'neutro');
  $('v-rsi').className = 'valor ' + classeRSI;
  $('n-rsi').textContent = d.rsi == null ? 'sem dados' :
    (d.rsi <= 30 ? 'sobrevendido' : (d.rsi >= 70 ? 'sobrecomprado' : 'neutro'));
  var nota = (d.melhor && d.melhor.score != null) ? d.melhor.score : '—';
  $('v-score').textContent = nota;
  $('n-score').textContent = 'entra quando nota ≥ ' + (d.limite || 65);
  if (d.pos) { $('v-pos').textContent = 'COMPRADO'; $('v-pos').className = 'valor pos'; }
  else { $('v-pos').textContent = '—'; $('v-pos').className = 'valor'; }
  $('v-pnl').textContent = fmt2(d.pnl);
  $('v-pnl').className = 'valor ' + (d.pnl >= 0 ? 'pos' : 'neg');
  $('v-wins').textContent = d.wins;
  $('v-losses').textContent = d.losses;
  $('v-ciclos').textContent = d.ciclos;
  pintarRadar(d.radar || [], d.pos ? d.pos.par : null);
  pintarHistorico(d.hist || []);
  pintarLogs(d.logs || []);
  desenharPreco(d.serie || []);
  desenharRSI(d.serie || []);
}

function pintarRadar(radar, meuPar){
  var tem = radar && radar.length;
  $('vazio-radar').style.display = tem ? 'none' : '';
  if (!tem) { $('corpo-radar').innerHTML = ''; return; }
  $('corpo-radar').innerHTML = radar.map(function(r, i){
    var sit;
    if (meuPar && r.par === meuPar) sit = '<span class="tag alvo">EM POSIÇÃO</span>';
    else if (i === 0) sit = '<span class="tag forte">MELHOR AGORA</span>';
    else sit = '<span class="tag">—</span>';
    var rsi = r.rsi == null ? '—' : r.rsi.toFixed(1).replace('.', ',');
    var nota = r.score == null ? 0 : r.score;
    return '<tr><td>' + r.par + '</td><td>' + fmtPreco(r.preco) + '</td><td>' + rsi +
      '</td><td><span class="barra"><i style="width:' + Math.max(0, Math.min(100, nota)) +
      '%"></i></span> ' + (r.score == null ? '—' : r.score) + '</td><td>' + sit + '</td></tr>';
  }).join('');
}

function pintarHistorico(hist){
  $('vazio-hist').style.display = hist.length ? 'none' : '';
  $('corpo-hist').innerHTML = hist.map(function(t){
    var tipo = t.tipo === 'BUY' ? 'COMPRA' : 'VENDA';
    var pnlTxt = t.pnl == null ? '—' : fmt2(t.pnl);
    var pnlCls = (t.pnl || 0) >= 0 ? 'pos' : 'neg';
    return '<tr><td>' + hoje(t.t) + '</td><td>' + (t.par || '—') + '</td><td>' + tipo +
      '</td><td>' + fmtPreco(t.preco) + '</td><td>' + (t.motivo || '') +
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
//  MoneyAI — server.js : BLOCO 4/4 — SERVIDOR + LOGIN (v2.0.1)
//  ⭐ v2.0.1: /ping público + rota "/" aceita HEAD (UptimeRobot usa HEAD)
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
    // ---------- ⭐ NOVO (v2.0.1): health check PÚBLICO pro monitor ----------
    // UptimeRobot manda HEAD por padrão — por isso a rota responde a QUALQUER
    // método, sempre com 200 "pong", SEM pedir senha. Primeira rota do arquivo!
    if (rota === '/ping' || rota === '/ping/') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'pong');
      return;
    }

    // ---------- página principal (HTML do Bloco 2) ----------
    // ⭐ mudou (v2.0.1): aceita GET **e** HEAD (antes era só GET — e o
    //    monitor, que usa HEAD, escorregava pro 401 lá embaixo)
    if (rota === '/' && (req.method === 'GET' || req.method === 'HEAD')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : PAINEL_HTML);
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
          pausado:   state.pausado,          // pausa por losses
          msg:       state.ultimaMsg,
          preco:     state.preco,
          rsi:       state.rsi,
          melhor:    state.melhor,          // { par, preco, rsi, score }
          limite:    CONFIG.SCORE_COMPRA,   // nota mínima p/ entrar
          radar:     state.radar.slice(0, 40),
          pos:       state.posicao ? { par: state.posicao.par, entrada: state.posicao.entrada } : null,
          pnl:       state.realizado,
          wins:      state.wins,
          losses:    state.losses,
          ciclos:    state.ciclos,
          hist:      tradeHistory.slice(0, 60),
          logs:      botLogs.slice(0, 60),
          serie:     state.Serie.slice(-120),
        },
      });
      return;
    }

    if (rota === '/api/power' && req.method === 'POST') {
      const body = await lerBody(req);
      state.botLigado = body.on !== false;
      // ligar de novo = tirar a pausa dos losses seguidos
      if (body.on === true && state.pausado) {
        state.pausado = false;
        state.lossesSeguidos = 0;
        log('INFO', 'Pausa de losses cancelada — robô de volta ao jogo');
      }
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
  log('INFO', 'Servidor v2.0.1 no ar na porta ' + PORTA);
  startEngine();
});

// ═══════════ FIM DO ARQUIVO — MoneyAI v2.0.1 ═══════════
