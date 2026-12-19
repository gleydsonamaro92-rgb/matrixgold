// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js · BLOCO 1/4 — v3.0 "EQUIPE DE IAs"
//  PARTE 1 de 2 — do CONFIG até o RADAR COMPARTILHADO
//  🧮 MATRIX · 🔥 VULCAN · 🦅 FALCON — 1 radar, 3 mentes
// ═══════════════════════════════════════════════════════════
'use strict';
const crypto = require('crypto');

// ---------- CONFIG (tudo ajustável por Environment na Render) ----------
const CONFIG = {
  RADAR_PARES:  Number(process.env.RADAR_PARES || 40),
  RSI_PERIOD:   14,
  TRADE_USDT:   Number(process.env.TRADE_USDT  || 1),
  CICLO_MS:     Number(process.env.CICLO_MS     || 180000), // ciclo de 3 min
  LOSS_MAX:     Number(process.env.LOSS_MAX     || 2),
  // MATRIX 🧮 (pullback na tendência de alta)
  SCORE_COMPRA: Number(process.env.SCORE_COMPRA || 55),
  SCORE_VENDA:  Number(process.env.SCORE_VENDA  || 40),
  TAKE_PROFIT:  Number(process.env.TAKE_PROFIT  || 2),
  STOP_LOSS:    Number(process.env.STOP_LOSS    || 3),
  // VULCAN 🔥 (compra pânico esticado no primeiro sinal de vida)
  VULCAN_RSI:    Number(process.env.VULCAN_RSI    || 25),
  VULCAN_COMPRA: Number(process.env.VULCAN_COMPRA || 55),
  VULCAN_TP:     Number(process.env.VULCAN_TP     || 1.5),
  VULCAN_SL:     Number(process.env.VULCAN_SL     || 2),
  // FALCON 🦅 (caça rampas recém-nascidas: EMA20 cruza pra cima da EMA50)
  FALCON_COMPRA: Number(process.env.FALCON_COMPRA || 60),
  FALCON_TP:     Number(process.env.FALCON_TP      || 4),
  FALCON_SL:     Number(process.env.FALCON_SL      || 2.5),
};

const OKX = {
  KEY:    process.env.OKX_API_KEY        || '',
  SECRET: process.env.OKX_API_SECRET     || '',
  PASS:   process.env.OKX_API_PASSPHRASE || '',
  BASE:   'https://www.okx.com',
};
const CHAVES_OK = Boolean(OKX.KEY && OKX.SECRET && OKX.PASS);

// ---------- ESTADO GLOBAL (visão agregada do time pro painel) ----------
const state = {
  botLigado: true,
  chavesOk: CHAVES_OK,
  modoReal: false,          // 🔒 SEMPRE acorda em SIMULADO — real só pelo painel
  pausado: false,
  preco: null, rsi: null, melhor: null, posicao: null,
  realizado: 0, wins: 0, losses: 0, ciclos: 0,
  ultimaMsg: 'inicializando…', Serie: [], radar: [],
};

const tradeHistory = [];
const botLogs = [];
function log(nivel, msg) {
  botLogs.unshift({ t: Date.now(), nivel, msg });
  if (botLogs.length > 300) botLogs.length = 300;
  console.log('[' + nivel + '] ' + msg);
}

// ---------- INDICADORES ----------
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
function calcularEMA(vals, periodo) {
  if (!Array.isArray(vals) || vals.length < periodo) return null;
  const k = 2 / (periodo + 1);
  let ema = vals.slice(0, periodo).reduce((a, b) => a + b, 0) / periodo;
  for (let i = periodo; i < vals.length; i++) ema = vals[i] * k + ema * (1 - k);
  return ema;
}
function serieEMA(vals, periodo) { // série de EMA por vela (o FALCON acha cruzamentos)
  const k = 2 / (periodo + 1);
  const out = [];
  let ema = vals.slice(0, periodo).reduce((a, b) => a + b, 0) / periodo;
  out[periodo - 1] = ema;
  for (let i = periodo; i < vals.length; i++) {
    ema = vals[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

// ---------- MENTE 1: MATRIX 🧮 (nota composta — pullback em tendência de alta) ----------
function calcularScore(closes) {
  if (!Array.isArray(closes) || closes.length < 55) return 0;
  const n = closes.length;
  const preco = closes[n - 1];
  const ema20 = calcularEMA(closes.slice(-40), 20);
  const ema50 = calcularEMA(closes.slice(-60), 50);
  if (!ema20 || !ema50) return 0;
  let pts = 0;
  const tendenciaPct = ((ema20 - ema50) / ema50) * 100;   // tendência: até 40 pts
  if (tendenciaPct > 0) pts += Math.min(40, tendenciaPct * 4);
  const descontoPct = ((ema20 - preco) / ema20) * 100;    // desconto: até 30 pts
  if (descontoPct >= 0) pts += Math.min(30, descontoPct * 15);
  else pts += 10;
  const rsi = calcularRSI(closes);                        // momento: até 30 pts
  if (rsi != null) {
    if (rsi < 30) pts += 30;
    else if (rsi < 45) pts += 20;
    else if (rsi < 55) pts += 10;
  }
  return Math.round(Math.min(100, pts));
}

// ---------- MENTE 2: VULCAN 🔥 (comprador de pânico) ----------
function calcularScoreVulcan(closes) {
  if (!Array.isArray(closes) || closes.length < 55) return 0;
  const n = closes.length;
  const preco = closes[n - 1];
  const ema20 = calcularEMA(closes.slice(-40), 20);
  if (!ema20) return 0;
  const rsi = calcularRSI(closes);
  if (rsi == null || rsi >= CONFIG.VULCAN_RSI) return 0;      // exige medo extremo
  const quedaPct = ((preco - ema20) / ema20) * 100;
  if (quedaPct > -0.8) return 0;                             // exige sangria esticada
  if (!(closes[n - 1] > closes[n - 2])) return 0;            // exige 1º sinal de vida
  let pts = 30;                                              // 3 portões cumpridos
  pts += Math.min(35, (-quedaPct) * 10);                    // quanto mais pânico, mais pontos
  pts += rsi < 15 ? 35 : 20;
  return Math.round(Math.min(100, pts));
}

// ---------- MENTE 3: FALCON 🦅 (caçador de rampas) ----------
function calcularScoreFalcon(closes) {
  if (!Array.isArray(closes) || closes.length < 60) return 0;
  const e20 = serieEMA(closes, 20);
  const e50 = serieEMA(closes, 50);
  const n = closes.length;
  let cruzou = false;
  for (let i = n - 6; i < n; i++) {                          // cruzou nos últimos ~1h30?
    if (i > 0 && e20[i - 1] != null && e50[i - 1] != null &&
        e20[i - 1] <= e50[i - 1] && e20[i] > e50[i]) cruzou = true;
  }
  if (!cruzou) return 0;
  let pts = 50;
  const tend = ((e20[n - 1] - e50[n - 1]) / e50[n - 1]) * 100;
  pts += Math.min(30, tend * 20);
  const rsi = calcularRSI(closes);
  if (rsi != null && rsi < 65) pts += 15;                    // força sem exagero
  return Math.round(Math.min(100, pts));
}
function metricasDe(closes) {
  return { score: calcularScore(closes),
           vulcan: calcularScoreVulcan(closes),
           falcon: calcularScoreFalcon(closes) };
}

// ---------- OKX ----------
function parValido(par) {
  if (!par.endsWith('-USDT')) return false;
  const base = par.slice(0, -5);
  const estaveis = ['USDC','TUSD','DAI','FDUSD','USD1','USDE','USDD','PYUSD','EURT','AEUR','BFUSD'];
  if (estaveis.includes(base)) return false;
  if (/(3L|3S)$/.test(base)) return false;
  return true;
}
async function fetchCloses(par, bar = '15m', limit = 100) {
  const path = '/api/v5/market/candles?instId=' + par + '&bar=' + bar + '&limit=' + limit;
  const res = await fetch(OKX.BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data) || json.data.length < 50) {
    throw new Error('OKX ' + (json.msg || json.code || 'sem dados'));
  }
  return json.data.map(c => Number(c[4])).reverse();
}
async function okxRequest(method, path, body = '') {
  const ts = new Date().toISOString();
  const sign = crypto.createHmac('sha256', OKX.SECRET).update(ts + method + path + body).digest('base64');
  const res = await fetch(OKX.BASE + path, {
    method,
    headers: {
      'OK-ACCESS-KEY': OKX.KEY, 'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': ts, 'OK-ACCESS-PASSPHRASE': OKX.PASS,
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

// ---------- RADAR COMPARTILHADO (1 varredura por ciclo para todo o time) ----------
let radarCloses = new Map();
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
  radarCloses = new Map();
  for (const t of pares) {
    try {
      const closes = await fetchCloses(t.instId);
      radarCloses.set(t.instId, closes);
      const m = metricasDe(closes);
      achados.push({ par: t.instId, preco: closes[closes.length - 1],
                     rsi: calcularRSI(closes), ...m });
      await new Promise(r => setTimeout(r, 120));
    } catch (e) { /* moeda sem dados: pula */ }
  }
  achados.sort((a, b) => b.score - a.score);
  return achados;
}

// ─── FIM DA PARTE 1 de 2 · A PARTE 2 cola LOGO ABAIXO ───
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js · BLOCO 1/4 — v3.0 "EQUIPE DE IAs"
//  PARTE 2 de 2 — TIME, TRADES, CICLO e BOOT
// ═══════════════════════════════════════════════════════════

// ---------- 🤖 O TIME: nome, missão, gatilhos e ficha individual ----------
const TIME = [
  {
    nome: 'MATRIX', emoji: '🧮',
    missao: 'Compro desconto em moeda forte — pullback na tendência de alta.',
    metrica: 'score', compra: CONFIG.SCORE_COMPRA, venda: CONFIG.SCORE_VENDA,
    take: CONFIG.TAKE_PROFIT, stop: CONFIG.STOP_LOSS,
    usdt: Number(process.env.MATRIX_USDT || CONFIG.TRADE_USDT),
  },
  {
    nome: 'VULCAN', emoji: '🔥',
    missao: 'Compro pânico esticado no primeiro sinal de reação — repique rápido.',
    metrica: 'vulcan', compra: CONFIG.VULCAN_COMPRA, venda: 25, // medo passou
    take: CONFIG.VULCAN_TP, stop: CONFIG.VULCAN_SL,
    usdt: Number(process.env.VULCAN_USDT || CONFIG.TRADE_USDT),
  },
  {
    nome: 'FALCON', emoji: '🦅',
    missao: 'Caço rampas recém-nascidas: EMA20 acabou de cruzar pra cima da EMA50.',
    metrica: 'falcon', compra: CONFIG.FALCON_COMPRA, venda: 30, // perdeu força
    take: CONFIG.FALCON_TP, stop: CONFIG.FALCON_SL,
    usdt: Number(process.env.FALCON_USDT || CONFIG.TRADE_USDT),
  },
].map(ia => ({ ...ia, posicao: null, realizado: 0, wins: 0, losses: 0,
               lossesSeguidos: 0, pausado: false }));

// ---------- Agrega a ficha do time pro painel (compatível com o formato v2) ----------
function sincronizar() {
  const ativos = TIME.filter(i => i.posicao);
  state.posicao   = ativos.length ? { par: ativos[0].posicao.par, entrada: ativos[0].posicao.entrada } : null;
  state.realizado = TIME.reduce((s, i) => s + i.realizado, 0);
  state.wins      = TIME.reduce((s, i) => s + i.wins, 0);
  state.losses    = TIME.reduce((s, i) => s + i.losses, 0);
  state.pausado   = TIME.some(i => i.pausado);
}
function despausarTime() {
  TIME.forEach(i => {
    if (i.pausado) {
      i.pausado = false; i.lossesSeguidos = 0;
      log('INFO', i.nome + ': pausa de losses cancelada — de volta ao jogo');
    }
  });
}

// ---------- TRADES (o nome da IA vai gravado no motivo) ----------
function registrarTrade(tipo, par, preco, qtd, motivo, pnl, nome) {
  tradeHistory.unshift({ t: Date.now(), tipo, par, preco, qtd, motivo,
    pnl: pnl === undefined ? null : pnl, nome });
  if (tradeHistory.length > 200) tradeHistory.length = 200;
}
async function abrirPosicao(ia, alvo) {
  const qtd = ia.usdt / alvo.preco;
  if (state.modoReal) await enviarOrdemOKX(alvo.par, 'buy', qtd);
  ia.posicao = { par: alvo.par, entrada: alvo.preco, qtd,
                 abertura: Date.now(), scoreEntrada: alvo[ia.metrica] };
  registrarTrade('BUY', alvo.par, alvo.preco, qtd,
    '[' + ia.nome + '] nota ' + alvo[ia.metrica] + '/100', undefined, ia.nome);
  log('TRADE', ia.emoji + ' ' + ia.nome + ' 📈 COMPRA ' + alvo.par + ' @ ' +
      alvo.preco + ' — nota ' + alvo[ia.metrica] + '/100' +
      (state.modoReal ? ' · REAL 🔴' : ''));
}
async function fecharPosicao(ia, preco, razao) {
  const p = ia.posicao;
  const pnl = (preco - p.entrada) * p.qtd;
  if (state.modoReal) await enviarOrdemOKX(p.par, 'sell', p.qtd);
  const ganhou = pnl >= 0;
  if (ganhou) { ia.wins++; ia.lossesSeguidos = 0; }
  else {
    ia.losses++; ia.lossesSeguidos++;
    if (ia.lossesSeguidos >= CONFIG.LOSS_MAX) {
      ia.pausado = true;
      log('WARN', ia.nome + ': ' + CONFIG.LOSS_MAX + ' losses seguidos — pausa de segurança (ON no painel destrava)');
    }
  }
  ia.realizado += pnl;
  registrarTrade('SELL', p.par, preco, p.qtd, '[' + ia.nome + '] ' + razao, pnl, ia.nome);
  log('TRADE', ia.emoji + ' ' + ia.nome + (ganhou ? ' ✅ VENDA ' : ' ❌ VENDA ') +
      p.par + ' @ ' + preco + ' — ' + razao + ' · P&L ' + pnl.toFixed(4) + ' USDT');
  ia.posicao = null;
  sincronizar();
}

// ---------- CICLO PRINCIPAL (1 radar · cada IA decide e gerencia sozinha) ----------
async function ciclo() {
  try {
    if (!state.botLigado) return;
    state.ciclos++;
    const achados = await varrerRadar();
    if (!achados.length) { state.ultimaMsg = 'radar sem dados — tento de novo no próximo ciclo'; return; }

    const top = achados[0];
    state.melhor = { par: top.par, score: top.score, rsi: top.rsi, preco: top.preco };
    state.preco = top.preco;
    state.rsi = top.rsi;
    if (state.Serie.length > 480) state.Serie.shift();
    state.Serie.push({ t: Date.now(), p: top.preco });
    state.radar = achados;
    state.ultimaMsg = 'Vigiando ' + CONFIG.RADAR_PARES + ' moedas · melhor: ' +
                      top.par + ' nota ' + top.score + '/100';

    // 1ª PASSADA — cada IA gerencia a POSIÇÃO ABERTA dela
    for (const ia of TIME) {
      if (!ia.posicao) continue;
      const closes = radarCloses.get(ia.posicao.par);
      if (!closes) continue;
      const preco  = closes[closes.length - 1];
      const nota   = metricasDe(closes)[ia.metrica];
      const varPct = ((preco - ia.posicao.entrada) / ia.posicao.entrada) * 100;
      try {
        if (varPct >= ia.take)      await fecharPosicao(ia, preco, 'alvo +' + varPct.toFixed(2) + '%');
        else if (varPct <= -ia.stop) await fecharPosicao(ia, preco, 'corte ' + varPct.toFixed(2) + '%');
        else if (nota < ia.venda)    await fecharPosicao(ia, preco, 'nota caiu pra ' + nota);
      } catch (e) { log('ERRO', ia.nome + ' falhou ao vender: ' + e.message); }
    }

    // 2ª PASSADA — IAs livres caçam novas entradas (exclusão mútua de moedas)
    const ocupadas = new Set(TIME.filter(i => i.posicao).map(i => i.posicao.par));
    for (const ia of TIME) {
      if (ia.posicao || ia.pausado) continue;
      const alvo = achados.filter(a => !ocupadas.has(a.par))
                          .sort((a, b) => b[ia.metrica] - a[ia.metrica])[0];
      if (alvo && alvo[ia.metrica] >= ia.compra) {
        try { await abrirPosicao(ia, alvo); ocupadas.add(alvo.par); }
        catch (e) { log('ERRO', ia.nome + ' falhou ao comprar: ' + e.message); }
      }
    }
    sincronizar();
  } catch (e) {
    log('ERRO', 'ciclo: ' + e.message);
    state.ultimaMsg = 'erro no ciclo: ' + e.message;
  }
}

// ---------- BOOT ----------
log('INFO', 'MoneyAI v3.0 — EQUIPE DE IAs no ar: ' + TIME.map(i => i.emoji + ' ' + i.nome).join(' · '));
log('INFO', 'Chaves OKX: ' + (CHAVES_OK ? 'cadastradas ✅ — REAL liberado pelo painel' : 'ausentes 🎮 — operando em SIMULADO'));
log('INFO', 'Modo: SIMULADO 🔒 (real só pelo painel, e cada restart volta pra cá) · Radar: ' +
            CONFIG.RADAR_PARES + ' moedas · ciclo ' + (CONFIG.CICLO_MS / 60000) + ' min' +
            ' · USDT por IA: ' + TIME.map(i => i.usdt).join('/'));
state.ultimaMsg = 'v3.0 no ar — primeira varredura em andamento…';
ciclo();
setInterval(ciclo, CONFIG.CICLO_MS);

// 🏁 FIM DO BLOCO 1/4 — motor v3 completo (Blocos 2, 3 e 4 seguem abaixo, intocados)
    // ── Botão ON/OFF: liga/desliga e destrava pausas individuais do time ──
    if (rota === '/api/power' && req.method === 'POST') {
      const body = await lerBody(req);
      state.botLigado = body.on !== false;
      if (body.on === true) despausarTime();
      log('INFO', state.botLigado ? 'Bot LIGADO pelo painel' : 'Bot DESLIGADO pelo painel');
      mandarJSON(200, { ok: true });
      return;
    }

    // ── DEMO ↔ REAL: a alavanca com trava tripla ──
    if (rota === '/api/modo' && req.method === 'POST') {
      const body = await lerBody(req);
      const temPos = TIME.some(i => i.posicao);
      if (body.real === true && temPos && body.forcar !== true) {
        mandarJSON(409, { precisaForcar: true,
          erro: 'Há posições abertas — serão encerradas antes da troca. Confirme de novo.' });
        return;
      }
      if (body.real === true && temPos) {
        for (const ia of TIME) {
          if (!ia.posicao) continue;
          const c = radarCloses.get(ia.posicao.par);
          const preco = c ? c[c.length - 1] : ia.posicao.entrada;
          try { await fecharPosicao(ia, preco, 'encerrada pela troca de modo'); }
          catch (e) { log('ERRO', ia.nome + ' ao encerrar: ' + e.message); }
        }
      }
      if (body.real === true && !CHAVES_OK) {
        mandarJSON(400, { erro: 'Chaves OKX ausentes na Render (OKX_API_KEY / OKX_API_SECRET / OKX_API_PASSPHRASE) — cadastre no Environment e reinicie.' });
        return;
      }
      state.modoReal = Boolean(body.real);
      log('WARN', state.modoReal
        ? '🔴 MODO REAL ATIVADO pelo painel — daqui pra frente é dinheiro de verdade'
        : '🎮 MODO SIMULADO reativado pelo painel');
      mandarJSON(200, { ok: true, modoReal: state.modoReal });
      return;
    }

    // ── Fichas do time (o painel MT5 vai beber daqui) ──
    if (rota === '/api/time' && req.method === 'GET') {
      mandarJSON(200, TIME.map(ia => ({
        nome: ia.nome, emoji: ia.emoji, missao: ia.missao, pausado: ia.pausado,
        posicao: ia.posicao ? { par: ia.posicao.par, entrada: ia.posicao.entrada } : null,
        wins: ia.wins, losses: ia.losses, realizado: Number(ia.realizado.toFixed(6)),
      })));
      return;
    }
