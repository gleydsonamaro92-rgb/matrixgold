// ═══════════════════════════════════════════════════════════
//  MoneyAI v3.0.9.3 "EQUIPE DE IAs" — server.js
//  v3.0.9.3: CORRECAO URGENTE — SyntaxError no JS do painel (aspas
//  dos chips do grafico) matava o script inteiro e o login nem
//  executava. Chips agora usam data-par/this.dataset.par.
//  v3.0.9.2: LOGIN LEVE (/api/login so confere token) + cache de
//  padroes por vela fechada + timeout em TODOS os fetches externos.
//  v3.0.9.1: CORRECAO DE LOGIN — timeouts nas chamadas a OKX (candles/
//  preco/tickers), /api/state nunca espera o grafico por mais de 3s e
//  o login mostra "ENTRANDO..." com erro claro (token x servidor lento).
//  Estrategias intactas (VULCAN idem).
//  v3.0.9: MESA NOVA (decisao do Gleydson apos backtest de padroes em
//  45 dias de velas reais da OKX, 2026-12-27): entram 🔺 TRIANGULO
//  (triangulo simetrico + volume, unico padrao com expectancy positiva
//  no backtest: +0,0021/trade) e 🏳️ BANDEIRA (bull flag, ~empate no
//  backtest), stake 0,5, experimentais em SIMULADO. 🧮 MATRIX nao aposenta:
//  decisao do Gleydson — ela troca de missao e vira FUNDO DUPLO (backtest
//  com volume: -0,0006/trade, praticamente empate; stake 0,5, experimental;
//  MATRIX_ATIVA=0 desliga; posicao aberta da era antiga continua gerida e
//  o placar mistura as duas eras). 👁️ VIGIA DE TOPO: topo duplo
//  confirmado veta entrada de MATRIX/FALCON/TRIANGULO/BANDEIRA (NAO backtestado,
//  so veto — nunca forca venda). 🔥 VULCAN intacta, como sempre.
//  v3.0.8: stablecoins fora do radar (FALCON comprou USDG a 1,0008!) ·
//  porteiro veta moeda que ja caiu forte na ultima hora (stops estouraram
//  -2,5% a -4,12% em BIGTIME/STRN) · topo maximo de cada posicao gravado
//  no historico · painel novo estilo OKX: mesa pixel-art no TOPO, grafico
//  de CANDLES 15m verde-limao/rosa com medias e marcacoes de entrada/saida
//  das IAs. VULCAN intacta, como sempre.
//  v3.0.7: TRAILING STOP na MATRIX e no FALCON (VULCAN intacta):
//  lucro >= TRAILING_ATIVA_PCT arma o trailing; a saida passa a ser
//  cair TRAILING_QUEDA_PCT do topo, sem TP fixo nem saida por nota
//  cortando o ganho no meio do caminho.
//  v3.0.6: MEMORIA — estado persistido (Upstash ou arquivo), placar
//  estatistico (expectancy/drawdown) e resumo diario nas notificacoes.
//  v3.0.5: mesa pixel-art animada no painel (cards + escritorio das IAs).
//  v3.0.4: PORTEIRO pre-compra (volume minimo, spread maximo e veto em
//  tempestade do BTC) pra MATRIX/FALCON; VULCAN isento, como sempre.
//  v3.0.3 (correcoes): cooldown pos-stop · saida FALCON por tendencia (nao
//  pelo cruzamento) com confirmacao · vigia rapido de TP/SL a cada 15s ·
//  P&L liquido de taxa estimada · token do painel sem valor padrao
//  MOTOR A: config, indicadores, mentes, radar
//  🧮 MATRIX FUNDO DUPLO · 🔥 VULCAN · 🦅 FALCON · 🔺 TRIANGULO · 🏳️ BANDEIRA
// ═══════════════════════════════════════════════════════════
'use strict';
const crypto = require('crypto');
const fs = require('fs'); // v3.0.6: persistencia em arquivo (reserva)

// ---------- CONFIG (v3.0.2 — calibragem de fábrica) ----------
const CONFIG = {
  RADAR_PARES:  Number(process.env.RADAR_PARES || 40),
  RSI_PERIOD:   14,
  TRADE_USDT:   Number(process.env.TRADE_USDT  || 1),
  CICLO_MS:     Number(process.env.CICLO_MS     || 180000), // ciclo de 3 min
  LOSS_MAX:     Number(process.env.LOSS_MAX     || 2),
  // v3.0.3 — protecoes novas (todas ajustaveis pelo Environment da Render)
  COOLDOWN_STOP_MIN: Number(process.env.COOLDOWN_STOP_MIN || 240), // par bloqueado 4h apos um corte
  VIGIA_MS:          Number(process.env.VIGIA_MS          || 15000), // checa TP/SL das posicoes a cada 15s
  TAXA_PCT:          Number(process.env.TAXA_PCT          || 0.1),   // taxa estimada por lado (%) no P&L
  SAIDA_CONFIRMACOES: Number(process.env.SAIDA_CONFIRMACOES || 2),    // ciclos seguidos p/ sair por nota
  SAIDA_LUCRO_MIN:    Number(process.env.SAIDA_LUCRO_MIN    || 0.4), // %: acima disso, sai por nota sem esperar
  // v3.0.7 — TRAILING STOP (MATRIX/FALCON): o placar mostrou ganho medio
  // menor que a perda media — o lucro saia cedo, a perda ia ate o fim.
  TRAILING_ATIVA_PCT: Number(process.env.TRAILING_ATIVA_PCT || 1),   // % de lucro que arma o trailing
  TRAILING_QUEDA_PCT: Number(process.env.TRAILING_QUEDA_PCT || 0.5), // % de queda do topo que realiza
  // v3.0.4 — PORTEIRO: qualidade minima pra uma compra ser autorizada.
  // Calibrado com dados reais da OKX em 2026-12-26: no top 40 por volume,
  // o menor volume 24h era ~1,1M USDT e o spread mediano era 0,023%
  // (mas 5 pares passavam de 0,10% — spread assim come o take profit).
  PORTEIRO_VOLUME_MIN: Number(process.env.PORTEIRO_VOLUME_MIN || 750000), // USDT negociados em 24h
  PORTEIRO_SPREAD_MAX: Number(process.env.PORTEIRO_SPREAD_MAX || 0.10),   // % entre bid e ask
  PORTEIRO_BTC_QUEDA_1H: Number(process.env.PORTEIRO_BTC_QUEDA_1H || 1.5), // % de queda do BTC em 1h = tempestade
  // v3.0.8: moeda que ja caiu isso (%) na ultima hora = faca caindo.
  // Justificativa (historico 2026-12-27): stops de -2% executaram a
  // -2,51%/-2,59%/-4,12% (STRN/BIGTIME) — entrar no meio da queda forte
  // faz o preco pular entre checagens do vigia. 4% em 1h e queda anormal
  // pra pullback saudavel (desconto bom e 1-2%); acima disso, espera.
  PORTEIRO_QUEDA_1H_PCT: Number(process.env.PORTEIRO_QUEDA_1H_PCT || 4),
  // MATRIX 🧮 v3.0.2 — nota de elite 62 · alvo > corte (assimetria a favor!)
  SCORE_COMPRA: Number(process.env.SCORE_COMPRA || 35),  // v3.0.3: era 9 (filtro nao filtrava nada)
  SCORE_VENDA:  Number(process.env.SCORE_VENDA  || 21),
  TAKE_PROFIT:  Number(process.env.TAKE_PROFIT || 2.5),    // ⬆ era 2
  STOP_LOSS:    Number(process.env.STOP_LOSS    || 2),     // ⬇ era 3 (o bug!)
  // VULCAN 🔥 — INTACTO: o único no positivo, ninguém mexe em quem tá pagando a conta
  VULCAN_RSI:    Number(process.env.VULCAN_RSI    || 14),
  VULCAN_COMPRA: Number(process.env.VULCAN_COMPRA || 9),
  VULCAN_TP:     Number(process.env.VULCAN_TP     || 1.5),
  VULCAN_SL:     Number(process.env.VULCAN_SL     || 2),
  // FALCON 🦅 v3.0.2 — só rampa SÉRIA, de ceroulas e gravata
  FALCON_COMPRA: Number(process.env.FALCON_COMPRA || 50), // v3.0.3: cruzamento vale 50; 9 nao filtrava
  FALCON_TP:     Number(process.env.FALCON_TP      || 2.5),
  FALCON_SL:     Number(process.env.FALCON_SL      || 2),
  // v3.0.9 — MESA NOVA. MATRIX troca de missao: FUNDO DUPLO (a nota
  // composta antiga arrastava o placar: 5W/9L, -0,1587 em 2026-12-27, e
  // nao previa nada). Ativa por padrao; MATRIX_ATIVA=0 desliga as compras
  // novas (posicao aberta continua gerida, placar fica).
  MATRIX_ATIVA:  process.env.MATRIX_ATIVA !== '0',
  MATRIX_TP:     Number(process.env.MATRIX_TP || 2.5),
  MATRIX_SL:     Number(process.env.MATRIX_SL || 2),
  // 🔺 TRIANGULO / 🏳️ BANDEIRA: detectores do backtest de padroes
  // (45 dias, 20 pares, taxa descontada). Stake 0,5 = experimental.
  TRIANGULO_TP:  Number(process.env.TRIANGULO_TP || 2.5),
  TRIANGULO_SL:  Number(process.env.TRIANGULO_SL || 2),
  BANDEIRA_TP:   Number(process.env.BANDEIRA_TP  || 2.5),
  BANDEIRA_SL:   Number(process.env.BANDEIRA_SL  || 2),
  PADRAO_VOL_MULT: Number(process.env.PADRAO_VOL_MULT || 1.2), // volume do rompimento > 1,2x media 20 (backtest)
  // 👁️ VIGIA DE TOPO: veto por topo duplo confirmado. NAO foi
  // backtestado — por isso so veta entrada, nunca forca venda.
  // VIGIA_TOPO_ATIVO=0 desliga.
  VIGIA_TOPO_ATIVO: process.env.VIGIA_TOPO_ATIVO !== '0',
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
  // v3.0.3 — PORTAO DE TENDENCIA: a missao da MATRIX e "pullback em
  // tendencia de ALTA", mas sem este portao uma moeda em queda livre
  // somava desconto (30) + RSI no chao (30) = nota 60 e ela comprava a
  // faca caindo (foi assim nos stops repetidos de PONS/CORE). Sem
  // tendencia de alta (EMA20 <= EMA50), a nota fica limitada a 20 —
  // abaixo do corte de compra, entao nao entra.
  if (tendenciaPct <= 0) pts = Math.min(pts, 20);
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
  const e9 = serieEMA(closes, 9);
  const e21 = serieEMA(closes, 21);  const n = closes.length;
  let cruzou = false;
  for (let i = n - 6; i < n; i++) {                          // cruzou nos últimos ~1h30?
    if (i > 0 && e9[i - 1] != null && e21[i - 1] != null &&
        e9[i - 1] <= e21[i - 1] && e9[i] > e21[i]) cruzou = true;
  }
  if (!cruzou) return 0;
  let pts = 50;
  const tend = ((e9[n - 1] - e21[n - 1]) / e21[n - 1]) * 100;
  pts += Math.min(30, tend * 9);
  const rsi = calcularRSI(closes);
  // v3.0.3: era "rsi < 14 soma 50" — apos cruzamento pra cima o RSI quase
  // nunca esta abaixo de 14, entao esse bonus nunca disparava (codigo morto).
  if (rsi != null && rsi >= 50 && rsi <= 70) pts += 20;      // força sem exagero
  else if (rsi != null && rsi > 75) pts -= 20;               // rampa esticada demais
  return Math.round(Math.max(0, Math.min(100, pts)));
}
// v3.0.3 — NOTA DE PERMANENCIA do FALCON (saida != entrada):
// a nota de entrada mede um EVENTO (cruzou nas ultimas 6 velas); 7 velas
// depois ela volta a 0 mesmo com a tendencia intacta — era isso que fazia
// o FALCON vender por troco ("nota caiu pra 0"). Pra decidir SAIR, o que
// importa e se a tendencia continua: EMA9 acima da EMA21 = fica.
function notaPermanenciaFalcon(closes) {
  if (!Array.isArray(closes) || closes.length < 60) return 0;
  const e9 = serieEMA(closes, 9);
  const e21 = serieEMA(closes, 21);
  const n = closes.length;
  if (e9[n - 1] == null || e21[n - 1] == null || e9[n - 1] <= e21[n - 1]) return 0;
  const tend = ((e9[n - 1] - e21[n - 1]) / e21[n - 1]) * 100;
  return Math.round(Math.min(100, 50 + Math.min(30, tend * 9)));
}

// ---------- v3.0.9 — DETECTORES DE PADRAO (porte fiel do backtest) ----------
// Definicoes matematicas IDENTICAS as testadas em
// moneyai/backtest-padroes/backtest.py (tri_simetrico / bull_flag /
// filtro de volume). O sinal olha a ultima vela FECHADA (i = n-2; a
// ultima da lista ainda esta formando) e a entrada acontece no preco
// atual — o equivalente ao vivo da "abertura da vela seguinte" do
// backtest. Sem lookahead, sem parametro otimizado.
function pivosPadrao(v, ini, fim, k) {
  k = k || 2;
  const topos = [], fundos = [];
  for (let j = ini + k; j <= fim - k; j++) {
    let ehTopo = true, ehFundo = true;
    for (let d = -k; d <= k; d++) {
      if (!d) continue;
      if (v[j].h < v[j + d].h) ehTopo = false;
      if (v[j].l > v[j + d].l) ehFundo = false;
    }
    if (ehTopo) topos.push([j, v[j].h]);
    if (ehFundo) fundos.push([j, v[j].l]);
  }
  return { topos, fundos };
}
function inclinacaoPadrao(pontos) { // slope da regressao, em fracao do preco medio/vela
  if (pontos.length < 2) return 0;
  const mx = pontos.reduce((a, p) => a + p[0], 0) / pontos.length;
  const my = pontos.reduce((a, p) => a + p[1], 0) / pontos.length;
  let den = 0, num = 0;
  for (const p of pontos) { den += (p[0] - mx) ** 2; num += (p[0] - mx) * (p[1] - my); }
  if (!den || !my) return 0;
  return num / den / my;
}
function retaPadrao(pontos, x) {
  const mx = pontos.reduce((a, p) => a + p[0], 0) / pontos.length;
  const my = pontos.reduce((a, p) => a + p[1], 0) / pontos.length;
  let den = 0, num = 0;
  for (const p of pontos) { den += (p[0] - mx) ** 2; num += (p[0] - mx) * (p[1] - my); }
  const b = den ? num / den : 0;
  return my + b * (x - mx);
}
// 🔺 TRIANGULO simetrico: 48 velas, topos caindo + fundos subindo,
// faixa estreitando >=15%, altura >=2%, rompimento da linha de topos.
function detectaTrianguloSimetrico(v, i) {
  const ini = i - 48, fim = i - 1;
  if (ini < 0) return false;
  const { topos, fundos } = pivosPadrao(v, ini, fim);
  if (topos.length < 2 || fundos.length < 2) return false;
  if (inclinacaoPadrao(topos) >= 0 || inclinacaoPadrao(fundos) <= 0) return false;
  const meio = Math.floor((ini + fim) / 2);
  let max1 = -Infinity, min1 = Infinity, max2 = -Infinity, min2 = Infinity;
  let maxG = -Infinity, minG = Infinity;
  for (let j = ini; j < meio; j++) { max1 = Math.max(max1, v[j].h); min1 = Math.min(min1, v[j].l); }
  for (let j = meio; j <= fim; j++) { max2 = Math.max(max2, v[j].h); min2 = Math.min(min2, v[j].l); }
  for (let j = ini; j <= fim; j++) { maxG = Math.max(maxG, v[j].h); minG = Math.min(minG, v[j].l); }
  const r1 = max1 - min1, r2 = max2 - min2;
  if (r1 <= 0 || r2 > r1 * 0.85) return false; // convergencia
  if (maxG / minG - 1 < 0.02) return false;    // altura minima 2%
  const linha = retaPadrao(topos, i), linhaAnt = retaPadrao(topos, i - 1);
  return v[i - 1].c <= linhaAnt && v[i].c > linha * 1.001;
}
// 🏳️ BANDEIRA (bull flag): mastro de 12 velas subindo >=3% terminando
// perto do topo; bandeira de 12 velas estreita, sem devolver metade da
// subida, plana/caindo leve; rompimento do topo da bandeira.
function detectaBullFlag(v, i) {
  if (i < 25) return false;
  const mastro = v.slice(i - 24, i - 12), bandeira = v.slice(i - 12, i);
  const base = Math.min(...mastro.map(x => x.l));
  const topo = Math.max(...mastro.map(x => x.h));
  if (topo / base - 1 < 0.03) return false;
  if (mastro[mastro.length - 1].c < base + (topo - base) * 0.7) return false;
  const bmax = Math.max(...bandeira.map(x => x.h));
  const bmin = Math.min(...bandeira.map(x => x.l));
  if (bmax - bmin > (topo - base) * 0.5) return false;
  if (bmin < base + (topo - base) * 0.5) return false;
  const pts = bandeira.map((x, j) => [j, x.c]);
  if (inclinacaoPadrao(pts) > 0.0005) return false;
  return v[i - 1].c <= bmax && v[i].c > bmax * 1.001;
}
// 🧮 MATRIX FUNDO DUPLO (v3.0.9, decisao do Gleydson): porte fiel do
// fundo_duplo do backtest — 60 velas, fundos locais fractal k=3, par de
// fundos mais recente no mesmo nivel (+-1%), separados por >=10 velas,
// segundo fundo recente (<=20 velas), pescoco >=2% acima dos fundos e
// rompimento do pescoco. Expectancy no backtest com volume: -0,0006/
// trade (praticamente empate) — experimental, stake 0,5, placar decide.
function detectaFundoDuplo(v, i) {
  const ini = i - 60, fim = i - 1;
  if (ini < 0) return false;
  const { fundos } = pivosPadrao(v, ini, fim, 3);
  if (fundos.length < 2) return false;
  for (let a = fundos.length - 1; a > 0; a--) {
    const j2 = fundos[a][0], l2 = fundos[a][1];
    const j1 = fundos[a - 1][0], l1 = fundos[a - 1][1];
    if (j2 - j1 < 10) continue;
    if (Math.abs(l2 / l1 - 1) > 0.01) continue; // fundos no mesmo nivel
    if (fim - j2 > 20) continue;                 // segundo fundo recente
    let pescoco = -Infinity;
    for (let j = j1; j <= j2; j++) pescoco = Math.max(pescoco, v[j].h);
    if (pescoco / Math.min(l1, l2) - 1 < 0.02) continue; // profundidade 2%
    return v[i - 1].c <= pescoco && v[i].c > pescoco * 1.001;
  }
  return false;
}
// Filtro de volume do backtest: volume da vela de rompimento maior que
// PADRAO_VOL_MULT x a media das 20 velas anteriores.
function volumeConfirmaPadrao(v, i) {
  if (i < 20) return false;
  let soma = 0;
  for (let j = i - 20; j < i; j++) soma += (v[j].v || 0);
  const media = soma / 20;
  return media > 0 && (v[i].v || 0) > media * CONFIG.PADRAO_VOL_MULT;
}
// Nota dos bichinhos de padrao: 100 = rompimento confirmado na ultima
// vela fechada (com volume); 0 = sem padrao. A saida NAO e por nota
// (backtest nao tinha saida por nota): quem manda e TP/SL/trailing.
function scorePadrao(candles, detector) {
  if (!Array.isArray(candles) || candles.length < 55) return 0;
  const i = candles.length - 2; // ultima vela FECHADA
  return (detector(candles, i) && volumeConfirmaPadrao(candles, i)) ? 100 : 0;
}
// 👁️ VIGIA DE TOPO (v3.0.9, NAO backtestado): topo duplo CONFIRMADO —
// dois topos locais (fractal k=3) no mesmo nivel (+-1%), separados por
// >=10 velas, pescoco >=2% abaixo, e o preco ja perdeu o pescoco.
// Espelho do fundo duplo do backtest. So veta entrada; nunca vende.
function detectaTopoDuplo(v) {
  if (!Array.isArray(v) || v.length < 55) return false;
  const i = v.length - 2, ini = i - 60, fim = i;
  if (ini < 0) return false;
  const { topos } = pivosPadrao(v, ini, fim, 3);
  if (topos.length < 2) return false;
  for (let a = topos.length - 1; a > 0; a--) {
    const j2 = topos[a][0], l2 = topos[a][1];
    const j1 = topos[a - 1][0], l1 = topos[a - 1][1];
    if (j2 - j1 < 10) continue;
    if (Math.abs(l2 / l1 - 1) > 0.01) continue;   // topos no mesmo nivel
    if (fim - j2 > 20) continue;                  // segundo topo recente
    let pescoco = Infinity;
    for (let j = j1; j <= j2; j++) pescoco = Math.min(pescoco, v[j].l);
    if (Math.max(l1, l2) / pescoco - 1 < 0.02) continue; // profundidade 2%
    return v[i].c <= pescoco * 1.001;             // perdeu o pescoco = confirmado
  }
  return false;
}

// Nota usada pra decidir saida de cada IA (VULCAN e MATRIX: a propria nota)
function notaDeSaida(ia, closes) {
  if (ia.nome === 'FALCON') return notaPermanenciaFalcon(closes);
  return metricasDe(closes)[ia.metrica];
}
// v3.0.9.2: cache dos detectores por par + timestamp da ultima vela
// FECHADA. O sinal de padrao so muda quando uma vela de 15m fecha, entao
// recalcular no mesmo ciclo/refresh e desperdicio. Matematica identica
// a do backtest — so o resultado e reaproveitado entre IAs e ciclos.
const cachePadroes = new Map(); // par -> { tFechada, triangulo, bandeira, fundoDuplo, vigiaTopo }
function padroesDoPar(par, candles) {
  const tFechada = (Array.isArray(candles) && candles.length >= 2)
    ? candles[candles.length - 2].t : null;
  if (par && tFechada != null) {
    const c = cachePadroes.get(par);
    if (c && c.tFechada === tFechada) return c;
  }
  const r = { tFechada,
              triangulo: scorePadrao(candles, detectaTrianguloSimetrico),
              bandeira: scorePadrao(candles, detectaBullFlag),
              fundoDuplo: scorePadrao(candles, detectaFundoDuplo),
              vigiaTopo: detectaTopoDuplo(candles) };
  if (par && tFechada != null) {
    if (cachePadroes.size > 200) cachePadroes.clear();
    cachePadroes.set(par, r);
  }
  return r;
}
function metricasDe(closes, candles, par) {
  const pad = padroesDoPar(par, candles);
  return { score: calcularScore(closes),
           vulcan: calcularScoreVulcan(closes),
           falcon: calcularScoreFalcon(closes),
           // v3.0.9: padroes precisam das velas OHLC + volume
           triangulo: pad.triangulo,
           bandeira: pad.bandeira,
           fundoDuplo: pad.fundoDuplo };
}

// ---------- OKX ----------
function parValido(par) {
  if (!par.endsWith('-USDT')) return false;
  const base = par.slice(0, -5);
  // v3.0.8: lista ampliada — FALCON comprou USDG-USDT a 1,0008 (stablecoin
  // nao sobe: so paga taxa). Filtro no radar compartilhado; a VULCAN nunca
  // dispararia numa stable (RSI<14 + queda>0,8% abaixo da EMA20 e
  // impossivel num preco cravado em 1), entao a logica dela nao muda.
  const estaveis = ['USDC','TUSD','DAI','FDUSD','USD1','USDE','USDD','PYUSD','EURT','AEUR','BFUSD',
                    'USDG','USDS','BUSD','GUSD','USDP','FRAX','LUSD','SUSD','CRVUSD','RLUSD','XUSD','USDF'];
  if (estaveis.includes(base)) return false;
  if (/(3L|3S)$/.test(base)) return false;
  return true;
}
// v3.0.8: candles OHLC completos (pro grafico de velas do painel),
// com cache curto por par pra nao martelar a OKX a cada refresh de 5s.
const radarCandles = new Map(); // par -> { t: timestamp, candles: [{t,o,h,l,c}] }
// v3.0.9.1: fetch com timeout — rede/OKX travada nao pode pendurar o
// painel (login) nem o ciclo pra sempre.
async function fetchComTimeout(url, opcoes, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 8000);
  try { return await fetch(url, { ...(opcoes || {}), signal: ctrl.signal }); }
  finally { clearTimeout(timer); }
}
async function fetchCandles(par, bar = '15m', limit = 100) {
  const path = '/api/v5/market/candles?instId=' + par + '&bar=' + bar + '&limit=' + limit;
  const res = await fetchComTimeout(OKX.BASE + path, null, 8000);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data) || json.data.length < 50) {
    throw new Error('OKX ' + (json.msg || json.code || 'sem dados'));
  }
  const candles = json.data.map(c => ({ t: Number(c[0]), o: Number(c[1]),
    h: Number(c[2]), l: Number(c[3]), c: Number(c[4]),
    v: Number(c[6]) || 0 })).reverse(); // v3.0.9: volume (volCcy, igual ao backtest)
  radarCandles.set(par, { t: Date.now(), candles });
  return candles;
}
async function fetchCloses(par, bar = '15m', limit = 100) {
  return (await fetchCandles(par, bar, limit)).map(c => c.c);
}
async function buscarPrecoAtual(par) {
  const res = await fetchComTimeout(OKX.BASE + '/api/v5/market/ticker?instId=' + par, null, 8000);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  const last = json && json.data && json.data[0] && Number(json.data[0].last);
  if (!last) throw new Error('ticker sem preco: ' + par);
  return last;
}
async function okxRequest(method, path, body = '') {
  const ts = new Date().toISOString();
  const sign = crypto.createHmac('sha256', OKX.SECRET).update(ts + method + path + body).digest('base64');
  const res = await fetchComTimeout(OKX.BASE + path, {
    method,
    headers: {
      'OK-ACCESS-KEY': OKX.KEY, 'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': ts, 'OK-ACCESS-PASSPHRASE': OKX.PASS,
      'Content-Type': 'application/json',
    },
    body: body || undefined,
  }, 10000);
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
  const res = await fetchComTimeout(OKX.BASE + '/api/v5/market/tickers?instType=SPOT', null, 10000);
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
      const candles = await fetchCandles(t.instId); // v3.0.9: OHLC+volume p/ padroes
      const closes = candles.map(c => c.c);
      radarCloses.set(t.instId, closes);
      const m = metricasDe(closes, candles, t.instId); // v3.0.9.2: com cache por vela
      const bid = Number(t.bidPx), ask = Number(t.askPx);
      const nCl = closes.length;
      achados.push({ par: t.instId, preco: closes[nCl - 1],
                     // v3.0.8: variacao da ultima hora (4 velas de 15m) pro porteiro
                     variacao1h: nCl >= 5 ? ((closes[nCl - 1] - closes[nCl - 5]) / closes[nCl - 5]) * 100 : null,
                     rsi: calcularRSI(closes), ...m,
                     vigiaTopo: padroesDoPar(t.instId, candles).vigiaTopo, // v3.0.9 👁️ (cache v3.0.9.2)
                     volume24h: Number(t.volCcy24h) || 0,
                     spreadPct: (bid > 0 && ask > 0)
                       ? ((ask - bid) / ((ask + bid) / 2)) * 100 : null });
      await new Promise(r => setImmediate(r)); // v3.0.9.2: cede o event loop (login/painel respondem no meio do ciclo)
      await new Promise(r => setTimeout(r, 120));
    } catch (e) { /* moeda sem dados: pula */ }
  }
  achados.sort((a, b) => b.score - a.score);
  return achados;
}

// ─── FIM DA ENTREGA 1 de 6 · A ENTREGA 2 cola IMEDIATAMENTE abaixo disto ───
// ═══════════════════════════════════════════════════════════
//  MoneyAI v3.0 — ENTREGA 2 de 6 — MOTOR B: time, trades, ciclo e boot
// ═══════════════════════════════════════════════════════════

// ---------- 🤖 O TIME: nome, missão, gatilhos e ficha individual ----------
const TIME = [
  {
    // v3.0.9 🧮 nova missao: FUNDO DUPLO (decisao do Gleydson). Saida sem
    // nota antiga: TP/SL/trailing mandam. Posicao aberta da era da nota
    // composta continua gerida pelas mesmas saidas ate fechar. Placar
    // mistura era antiga + fundo duplo (historico preservado).
    nome: 'MATRIX', emoji: '🧮',
    missao: 'FUNDO DUPLO: caço W formado e compro o rompimento do pescoço com volume.',
    metrica: 'fundoDuplo', compra: 100, venda: 0,
    take: CONFIG.MATRIX_TP, stop: CONFIG.MATRIX_SL,
    usdt: Number(process.env.MATRIX_USDT || 0.5),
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
    missao: 'Caço rampas recém-nascidas: EMA9 acabou de cruzar pra cima da EMA21.',
    metrica: 'falcon', compra: CONFIG.FALCON_COMPRA, venda: 30, // perdeu força
    take: CONFIG.FALCON_TP, stop: CONFIG.FALCON_SL,
    usdt: Number(process.env.FALCON_USDT || 0.5),  // meio stake: prova de valor antes do cheio
  },
  {
    // v3.0.9 🔺 experimental: unico padrao positivo no backtest
    // (+0,0021/trade com volume). Saida sem nota: TP/SL/trailing.
    nome: 'TRIANGULO', emoji: '🔺',
    missao: 'Caço rompimento de triângulo simétrico com volume confirmando.',
    metrica: 'triangulo', compra: 100, venda: 0,
    take: CONFIG.TRIANGULO_TP, stop: CONFIG.TRIANGULO_SL,
    usdt: Number(process.env.TRIANGULO_USDT || 0.5),
  },
  {
    // v3.0.9 🏳️ experimental: bull flag empatou no backtest (+0,0003,
    // amostra pequena). Stake pequeno, placar decide em 30-50 trades.
    nome: 'BANDEIRA', emoji: '🏳️',
    missao: 'Caço bandeira altista: impulso forte, pausa curta, rompimento.',
    metrica: 'bandeira', compra: 100, venda: 0,
    take: CONFIG.BANDEIRA_TP, stop: CONFIG.BANDEIRA_SL,
    usdt: Number(process.env.BANDEIRA_USDT || 0.5),
  },
].map(ia => ({ ...ia, posicao: null, realizado: 0, wins: 0, losses: 0,
               lossesSeguidos: 0, pausado: false }));

// v3.0.3 — COOLDOWN POS-STOP: par que tomou corte fica bloqueado por
// COOLDOWN_STOP_MIN minutos pras IAs de tendencia (MATRIX/FALCON). Sem
// isso, o score continuava alto justamente porque a moeda caiu, e o bot
// recomprara a mesma moeda no mesmo ciclo do stop (caso PONS: -2,32% e
// -2,01% na mesma queda). O VULCAN e isento: comprar panico e a missao dele.
const cooldownPares = new Map(); // par -> timestamp em que libera
const porteiroStats = { vetos: 0, ultimoVeto: null, btc1h: null,
                        vigiaVetos: 0, ultimoVetoVigia: null }; // v3.0.5/9: pro painel
function parEmCooldown(par) {
  const ate = cooldownPares.get(par);
  if (!ate) return false;
  if (Date.now() >= ate) { cooldownPares.delete(par); return false; }
  return true;
}

// v3.0.4 — 🚪 PORTEIRO: nenhuma compra da MATRIX/FALCON passa sem ele.
// As mentes escolhem O QUE comprar; o porteiro confere SE o ambiente
// permite: liquidez (volume 24h), custo de entrada (spread) e clima do
// mercado (BTC despencando arrasta todas as altcoins juntas — comprar
// pullback no meio da tempestade e pegar a faca caindo). O VULCAN e
// isento: comprar panico e a missao dele, tempestade e o habitat dele.
function porteiro(ia, alvo, regimeBTC) {
  if (ia.nome === 'VULCAN') return { ok: true };
  if (alvo.volume24h < CONFIG.PORTEIRO_VOLUME_MIN) {
    return { ok: false, motivo: 'volume 24h de ' + Math.round(alvo.volume24h) +
             ' USDT abaixo do minimo de ' + CONFIG.PORTEIRO_VOLUME_MIN };
  }
  if (alvo.spreadPct != null && alvo.spreadPct > CONFIG.PORTEIRO_SPREAD_MAX) {
    return { ok: false, motivo: 'spread de ' + alvo.spreadPct.toFixed(3) +
             '% acima do maximo de ' + CONFIG.PORTEIRO_SPREAD_MAX + '%' };
  }
  // v3.0.8: a propria moeda em queda livre na ultima hora
  if (alvo.variacao1h != null && alvo.variacao1h <= -CONFIG.PORTEIRO_QUEDA_1H_PCT) {
    return { ok: false, motivo: 'faca caindo: ' + alvo.par + ' caiu ' +
             Math.abs(alvo.variacao1h).toFixed(2) + '% na ultima hora (maximo ' +
             CONFIG.PORTEIRO_QUEDA_1H_PCT + '%)' };
  }
  // v3.0.9 👁️ VIGIA DE TOPO: topo duplo confirmado no candidato veta
  // MATRIX/FALCON/TRIANGULO/BANDEIRA (spot nao vende a descoberto: padrao
  // baixista vira veto, nao compra). NAO backtestado — so veto, nunca
  // forca venda. VULCAN isenta (retorna la em cima).
  if (CONFIG.VIGIA_TOPO_ATIVO && alvo.vigiaTopo &&
      ['MATRIX', 'FALCON', 'TRIANGULO', 'BANDEIRA'].includes(ia.nome)) {
    return { ok: false, vigia: true,
             motivo: 'vigia de topo: topo duplo confirmado em ' + alvo.par +
                     ' (preco perdeu o pescoco)' };
  }
  if (regimeBTC && regimeBTC.variacao1h <= -CONFIG.PORTEIRO_BTC_QUEDA_1H) {
    return { ok: false, motivo: 'tempestade: BTC caiu ' +
             Math.abs(regimeBTC.variacao1h).toFixed(2) + '% na ultima hora' };
  }
  return { ok: true };
}
// Clima do mercado: variacao do BTC na ultima hora (4 velas de 15m).
// Se a OKX falhar, devolve null e o porteiro nao veta por clima
// (volume e spread continuam valendo).
async function regimeDoBTC() {
  try {
    const closes = radarCloses.get('BTC-USDT') || await fetchCloses('BTC-USDT');
    if (!closes || closes.length < 5) return null;
    const n = closes.length;
    return { variacao1h: ((closes[n - 1] - closes[n - 5]) / closes[n - 5]) * 100 };
  } catch (e) { return null; }
}


// ═══ v3.0.6 — MEMORIA DO BOT ═══
// O estado (posicoes, placar, historico, vetos, cooldowns, ciclos) e
// salvo a cada trade/veto e restaurado no boot. Dois cofres:
//  1) Upstash Redis (gratuito) se UPSTASH_REDIS_REST_URL e
//     UPSTASH_REDIS_REST_TOKEN estiverem no Environment — sobrevive a
//     deploy, reinicio e sono da instancia Free.
//  2) Arquivo local estado-moneyai.json como reserva — sobrevive a
//     reinicio simples, mas o disco da Render Free e temporario entre
//     deploys. Pra memoria de verdade, configure o Upstash.
const ESTADO = {
  url:   process.env.UPSTASH_REDIS_REST_URL   || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
  chave: process.env.ESTADO_CHAVE || 'moneyai:estado:v1',
  arquivo: process.env.ESTADO_ARQUIVO || 'estado-moneyai.json',
};
const TEM_UPSTASH = Boolean(ESTADO.url && ESTADO.token);
let salvandoEstado = false, salvarDeNovo = false;

function fotoDoEstado() {
  return {
    versao: 1, salvoEm: Date.now(), ciclos: state.ciclos,
    time: TIME.map(ia => ({ nome: ia.nome, posicao: ia.posicao,
      realizado: ia.realizado, wins: ia.wins, losses: ia.losses,
      lossesSeguidos: ia.lossesSeguidos, pausado: ia.pausado })),
    tradeHistory: tradeHistory.slice(0, 1000),
    porteiroStats, cooldowns: [...cooldownPares.entries()],
  };
}
async function salvarEstado() {
  if (salvandoEstado) { salvarDeNovo = true; return; }
  salvandoEstado = true;
  try {
    const foto = JSON.stringify(fotoDoEstado());
    if (TEM_UPSTASH) {
      const r = await fetchComTimeout(ESTADO.url + '/set/' + encodeURIComponent(ESTADO.chave), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + ESTADO.token },
        body: foto,
      }, 8000);
      if (!r.ok) throw new Error('Upstash HTTP ' + r.status);
    } else {
      fs.writeFileSync(ESTADO.arquivo, foto);
    }
  } catch (e) {
    log('AVISO', 'nao consegui salvar o estado: ' + e.message);
  } finally {
    salvandoEstado = false;
    if (salvarDeNovo) { salvarDeNovo = false; salvarEstado(); }
  }
}
async function carregarEstado() {
  try {
    let bruto = null;
    if (TEM_UPSTASH) {
      const r = await fetchComTimeout(ESTADO.url + '/get/' + encodeURIComponent(ESTADO.chave), {
        headers: { Authorization: 'Bearer ' + ESTADO.token },
      }, 8000);
      if (!r.ok) throw new Error('Upstash HTTP ' + r.status);
      const json = await r.json();
      bruto = json && json.result;
    } else if (fs.existsSync(ESTADO.arquivo)) {
      bruto = fs.readFileSync(ESTADO.arquivo, 'utf8');
    }
    if (!bruto) {
      log('INFO', 'Memoria: nenhum estado salvo — comecando do zero (' +
          (TEM_UPSTASH ? 'Upstash' : 'arquivo local') + ')');
      return;
    }
    const foto = JSON.parse(bruto);
    state.ciclos = foto.ciclos || 0;
    for (const salvo of (foto.time || [])) {
      const ia = TIME.find(i => i.nome === salvo.nome);
      if (!ia) continue;
      ia.posicao = salvo.posicao || null;
      ia.realizado = salvo.realizado || 0;
      ia.wins = salvo.wins || 0;
      ia.losses = salvo.losses || 0;
      ia.lossesSeguidos = salvo.lossesSeguidos || 0;
      ia.pausado = Boolean(salvo.pausado);
    }
    tradeHistory.length = 0;
    tradeHistory.push(...(foto.tradeHistory || []));
    if (foto.porteiroStats) Object.assign(porteiroStats, foto.porteiroStats);
    cooldownPares.clear();
    for (const [par, ate] of (foto.cooldowns || [])) {
      if (ate > Date.now()) cooldownPares.set(par, ate);
    }
    // Seguranca: posicao REAL restaurada exige modo real pra ser gerida;
    // sem posicao real, o bot acorda em SIMULADO como sempre.
    const temPosicaoReal = TIME.some(i => i.posicao && i.posicao.modoReal);
    if (temPosicaoReal && CHAVES_OK) {
      state.modoReal = true;
      log('WARN', 'Memoria: posicao REAL restaurada — modo REAL retomado pra gerir a posicao');
    }
    const abertas = TIME.filter(i => i.posicao).map(i => i.nome + ':' + i.posicao.par);
    log('INFO', 'Memoria restaurada (' + (TEM_UPSTASH ? 'Upstash' : 'arquivo local') +
        '): ' + state.ciclos + ' ciclos · ' + tradeHistory.length + ' trades no historico' +
        (abertas.length ? ' · posicoes abertas: ' + abertas.join(', ') : ''));
  } catch (e) {
    log('AVISO', 'nao consegui restaurar o estado (' + e.message + ') — comecando do zero');
  }
}

// Placar de verdade, calculado do historico de vendas realizadas.
function estatisticas(nome) {
  const vendas = tradeHistory
    .filter(t => t.tipo === 'SELL' && t.pnl != null && (!nome || t.nome === nome))
    .slice().reverse(); // cronologico
  const wins = vendas.filter(t => t.pnl > 0);
  const losses = vendas.filter(t => t.pnl < 0);
  const soma = arr => arr.reduce((s, t) => s + t.pnl, 0);
  let acumulado = 0, pico = 0, drawdown = 0, seqLoss = 0, piorSeqLoss = 0;
  for (const t of vendas) {
    acumulado += t.pnl;
    if (acumulado > pico) pico = acumulado;
    if (pico - acumulado > drawdown) drawdown = pico - acumulado;
    seqLoss = t.pnl < 0 ? seqLoss + 1 : 0;
    if (seqLoss > piorSeqLoss) piorSeqLoss = seqLoss;
  }
  const n = vendas.length;
  return {
    trades: n, wins: wins.length, losses: losses.length,
    winrate: n ? Number((wins.length / n * 100).toFixed(1)) : null,
    pnl: Number(soma(vendas).toFixed(6)),
    ganhoMedio: wins.length ? Number((soma(wins) / wins.length).toFixed(6)) : null,
    perdaMedia: losses.length ? Number((soma(losses) / losses.length).toFixed(6)) : null,
    expectancy: n ? Number((soma(vendas) / n).toFixed(6)) : null, // USDT por trade
    drawdownMax: Number(drawdown.toFixed(6)),
    piorSequenciaLoss: piorSeqLoss,
  };
}

// ---------- Agrega a ficha do time pro painel ----------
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
function registrarTrade(tipo, par, preco, qtd, motivo, pnl, nome, extra) {
  // v3.0.8: extra opcional (topoMaxPct na venda) — historico antigo sem o
  // campo continua valido; painel mostra '—' quando nao existe.
  tradeHistory.unshift({ t: Date.now(), tipo, par, preco, qtd, motivo,
    pnl: pnl === undefined ? null : pnl, nome, ...(extra || {}) });
  salvarEstado(); // v3.0.6: memoria atualizada a cada trade
  if (tradeHistory.length > 1000) tradeHistory.length = 1000; // v3.0.6
}
async function abrirPosicao(ia, alvo) {
  const qtd = ia.usdt / alvo.preco;
  if (state.modoReal) await enviarOrdemOKX(alvo.par, 'buy', qtd);
  ia.posicao = { par: alvo.par, entrada: alvo.preco, qtd,
                 abertura: Date.now(), scoreEntrada: alvo[ia.metrica],
                 topo: alvo.preco, topoMaxPct: 0, // v3.0.8: topo maximo flutuando
                 modoReal: state.modoReal }; // v3.0.6
  const motivoCompra = ia.nome === 'MATRIX' ? 'rompimento de fundo duplo + volume'
    : ia.nome === 'TRIANGULO' ? 'rompimento de triangulo simetrico + volume'
    : ia.nome === 'BANDEIRA' ? 'rompimento de bandeira altista + volume'
    : 'nota ' + alvo[ia.metrica] + '/100';
  registrarTrade('BUY', alvo.par, alvo.preco, qtd,
    '[' + ia.nome + '] ' + motivoCompra, undefined, ia.nome);
  log('TRADE', ia.emoji + ' ' + ia.nome + ' 📈 COMPRA ' + alvo.par + ' @ ' +
      alvo.preco + ' — ' + motivoCompra +
      (state.modoReal ? ' · REAL 🔴' : ''));
}
async function fecharPosicao(ia, preco, razao, tipoSaida) {
  const p = ia.posicao;
  if (!p || ia.fechando) return; // vigia e ciclo podem tentar juntos: so um fecha
  ia.fechando = true;
  try {
  // v3.0.3: P&L LIQUIDO da taxa estimada (compra + venda). Sem isso o
  // simulado mostrava lucro que a taxa comeria no real.
  const taxa = (p.entrada + preco) * p.qtd * (CONFIG.TAXA_PCT / 100);
  const pnl = (preco - p.entrada) * p.qtd - taxa;
  if (state.modoReal) await enviarOrdemOKX(p.par, 'sell', p.qtd);
  const ganhou = pnl > 0; // v3.0.3: empate nao conta como win
  if (ganhou) { ia.wins++; ia.lossesSeguidos = 0; }
  else if (pnl < 0) {
    ia.losses++; ia.lossesSeguidos++;
    if (ia.lossesSeguidos >= CONFIG.LOSS_MAX) {
      ia.pausado = true;
      log('WARN', ia.nome + ': ' + CONFIG.LOSS_MAX + ' losses seguidos — pausa de segurança (ON no painel destrava)');
    }
  }
  ia.realizado += pnl;
  registrarTrade('SELL', p.par, preco, p.qtd, '[' + ia.nome + '] ' + razao, pnl, ia.nome,
    { topoMaxPct: (p.topoMaxPct == null ? null : Number(p.topoMaxPct.toFixed(2))) }); // v3.0.8
  log('TRADE', ia.emoji + ' ' + ia.nome + (ganhou ? ' ✅ VENDA ' : ' ❌ VENDA ') +
      p.par + ' @ ' + preco + ' — ' + razao + ' · P&L ' + pnl.toFixed(4) + ' USDT');
  ia.posicao = null;
  ia.saidaPendente = 0;
  // v3.0.3: tomou corte? o par entra em cooldown (VULCAN nao bloqueia ninguem)
  if (tipoSaida === 'corte' && ia.nome !== 'VULCAN') {
    cooldownPares.set(p.par, Date.now() + CONFIG.COOLDOWN_STOP_MIN * 60000);
    log('INFO', p.par + ' em cooldown pos-stop por ' + CONFIG.COOLDOWN_STOP_MIN + ' min');
  }
  sincronizar();
  } finally { ia.fechando = false; }
}


// v3.0.7 — TRAILING STOP: devolve true se a posicao deve fechar agora.
// Arma quando o lucro chega em TRAILING_ATIVA_PCT; depois acompanha o
// topo e realiza se o preco cair TRAILING_QUEDA_PCT a partir dele.
// Enquanto armado, TP fixo e saida por nota NAO cortam a posicao —
// quem manda e o trailing (o corte de perda continua valendo).
// VULCAN fica fora: ninguem mexe em quem ta pagando a conta.
// v3.0.8: registra o topo maximo (% flutuando) de qualquer posicao —
// so MEDICAO pro historico/placar, nao muda decisao de nenhuma IA
// (inclusive a VULCAN: medir nao e mexer).
function registrarTopo(ia, preco) {
  const p = ia.posicao;
  if (!p) return;
  if (!p.topo || preco > p.topo) p.topo = preco;
  const varPct = ((preco - p.entrada) / p.entrada) * 100;
  if (p.topoMaxPct == null || varPct > p.topoMaxPct) p.topoMaxPct = varPct;
}
function trailingMandaFechar(ia, preco) {
  if (!ia.posicao || ia.nome === 'VULCAN') return false;
  const p = ia.posicao;
  registrarTopo(ia, preco);
  const varPct = ((preco - p.entrada) / p.entrada) * 100;
  if (!p.trailingAtivo && varPct >= CONFIG.TRAILING_ATIVA_PCT) {
    p.trailingAtivo = true;
    log('INFO', '🎢 ' + ia.nome + ' ' + p.par + ': trailing ARMADO em +' +
        varPct.toFixed(2) + '% — agora so sai caindo ' +
        CONFIG.TRAILING_QUEDA_PCT + '% do topo');
    salvarEstado();
  }
  if (!p.trailingAtivo) return false;
  const quedaDoTopo = ((p.topo - preco) / p.topo) * 100;
  return quedaDoTopo >= CONFIG.TRAILING_QUEDA_PCT;
}

// ---------- CICLO PRINCIPAL (1 radar · cada IA decide e gerencia sozinha) ----------
let cicloRodando = false;
async function ciclo() {
  if (cicloRodando) return; // v3.0.3: radar lento nao pode empilhar ciclos
  cicloRodando = true;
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
      let closes = radarCloses.get(ia.posicao.par);
      if (!closes) { // v3.0.3: posicao fora do top do radar nao fica orfa
        try { closes = await fetchCloses(ia.posicao.par); }
        catch (e) { continue; }
      }
      const preco  = closes[closes.length - 1];
      registrarTopo(ia, preco); // v3.0.8
      const nota   = notaDeSaida(ia, closes);
      const varPct = ((preco - ia.posicao.entrada) / ia.posicao.entrada) * 100;
      try {
        if (trailingMandaFechar(ia, preco)) {
          await fecharPosicao(ia, preco, 'trailing +' + varPct.toFixed(2) + '% (caiu do topo)', 'trailing');
        } else if (varPct <= -ia.stop) {
          await fecharPosicao(ia, preco, 'corte ' + varPct.toFixed(2) + '%', 'corte');
        } else if (!ia.posicao.trailingAtivo && varPct >= ia.take) {
          await fecharPosicao(ia, preco, 'alvo +' + varPct.toFixed(2) + '%', 'alvo');
        } else if (!ia.posicao.trailingAtivo && nota < ia.venda) {
          // v3.0.3: saida por nota exige confirmacao (SAIDA_CONFIRMACOES
          // ciclos seguidos), exceto pra proteger lucro ja relevante.
          // Antes, um unico ciclo de nota baixa vendia por troco.
          ia.saidaPendente = (ia.saidaPendente || 0) + 1;
          if (varPct >= CONFIG.SAIDA_LUCRO_MIN ||
              ia.saidaPendente >= CONFIG.SAIDA_CONFIRMACOES) {
            await fecharPosicao(ia, preco, 'nota caiu pra ' + nota, 'nota');
          } else {
            log('INFO', ia.nome + ' ' + ia.posicao.par + ': nota ' + nota +
                ' — aguardando confirmacao pra sair (' + ia.saidaPendente +
                '/' + CONFIG.SAIDA_CONFIRMACOES + ')');
          }
        } else {
          ia.saidaPendente = 0; // nota se recuperou: zera a contagem
        }
      } catch (e) { log('ERRO', ia.nome + ' falhou ao vender: ' + e.message); }
    }

    // 2ª PASSADA — IAs livres caçam novas entradas (exclusão mútua de moedas)
    const ocupadas = new Set(TIME.filter(i => i.posicao).map(i => i.posicao.par));
    const regimeBTC = await regimeDoBTC(); // v3.0.4: clima pro porteiro
    porteiroStats.btc1h = regimeBTC ? regimeBTC.variacao1h : null;
    // v3.0.9: bichinhos de padrao cacam PRIMEIRO — o rompimento e raro
    // e tem hora; sem isso o FALCON (generico) ocupava o par do
    // TRIANGULO no mesmo ciclo e o sinal se perdia (exclusao mutua).
    const ordemCaca = [...TIME].sort((a, b) =>
      (['MATRIX', 'TRIANGULO', 'BANDEIRA'].includes(b.nome) ? 1 : 0) -
      (['MATRIX', 'TRIANGULO', 'BANDEIRA'].includes(a.nome) ? 1 : 0));
    for (const ia of ordemCaca) {
      if (ia.posicao || ia.pausado) continue;
      // v3.0.9: MATRIX_ATIVA=0 desliga compras novas da MATRIX (padrao:
      // ligada, missao fundo duplo). Posicao aberta continua gerida.
      if (ia.nome === 'MATRIX' && !CONFIG.MATRIX_ATIVA) continue;
      const candidatos = achados
        .filter(a => !ocupadas.has(a.par) &&
                     (ia.nome === 'VULCAN' || !parEmCooldown(a.par))) // v3.0.3
        .sort((a, b) => b[ia.metrica] - a[ia.metrica]);
      // v3.0.4: desce a lista ate achar um candidato que a mente queira
      // E o porteiro autorize; veto em candidato forte fica registrado.
      for (const alvo of candidatos) {
        if (alvo[ia.metrica] < ia.compra) break; // lista ordenada: acabou
        const veredito = porteiro(ia, alvo, regimeBTC);
        if (!veredito.ok) {
          porteiroStats.vetos++;
          porteiroStats.ultimoVeto = { t: Date.now(), ia: ia.nome,
                                       par: alvo.par, motivo: veredito.motivo };
          if (veredito.vigia) { // v3.0.9 👁️ placar proprio do vigia
            porteiroStats.vigiaVetos = (porteiroStats.vigiaVetos || 0) + 1;
            porteiroStats.ultimoVetoVigia = porteiroStats.ultimoVeto;
          }
          salvarEstado();
          log('INFO', '🚪 PORTEIRO vetou ' + ia.nome + ' em ' + alvo.par +
              ' (nota ' + alvo[ia.metrica] + '): ' + veredito.motivo);
          continue;
        }
        try { await abrirPosicao(ia, alvo); ocupadas.add(alvo.par); }
        catch (e) { log('ERRO', ia.nome + ' falhou ao comprar: ' + e.message); }
        break;
      }
    }
    sincronizar();
    salvarEstado(); // v3.0.6: ciclos e clima tambem sao memoria
  } catch (e) {
    log('ERRO', 'ciclo: ' + e.message);
    state.ultimaMsg = 'erro no ciclo: ' + e.message;
  } finally { cicloRodando = false; }
}

// v3.0.3 — VIGIA RAPIDO: o ciclo de 3 min fazia o stop de -2% virar -2,2%,
// -2,7%... Este vigia olha SO as posicoes abertas a cada VIGIA_MS (15s) e
// fecha no alvo/corte sem esperar o radar. (No modo real, o ideal continua
// sendo ordem stop na propria OKX — fica como proximo passo.)
async function vigiarPosicoes() {
  if (!state.botLigado) return;
  for (const ia of TIME) {
    if (!ia.posicao || ia.fechando) continue;
    try {
      const preco = await buscarPrecoAtual(ia.posicao.par);
      registrarTopo(ia, preco); // v3.0.8
      const varPct = ((preco - ia.posicao.entrada) / ia.posicao.entrada) * 100;
      if (trailingMandaFechar(ia, preco)) {
        await fecharPosicao(ia, preco, 'trailing +' + varPct.toFixed(2) + '% (caiu do topo, vigia)', 'trailing');
      } else if (varPct <= -ia.stop) {
        await fecharPosicao(ia, preco, 'corte ' + varPct.toFixed(2) + '% (vigia)', 'corte');
      } else if (!ia.posicao.trailingAtivo && varPct >= ia.take) {
        await fecharPosicao(ia, preco, 'alvo +' + varPct.toFixed(2) + '% (vigia)', 'alvo');
      }
    } catch (e) { /* ticker falhou: tenta de novo no proximo vigia */ }
  }
}

// ---------- BOOT ----------
log('INFO', 'MoneyAI v3.0.9.3 — EQUIPE DE IAs no ar: ' + TIME.map(i => i.emoji + ' ' + i.nome).join(' · '));
log('INFO', 'Chaves OKX: ' + (CHAVES_OK ? 'cadastradas ✅ — REAL liberado pelo painel' : 'ausentes 🎮 — operando em SIMULADO'));
log('INFO', 'Mesa v3.0.9.3: MATRIX FUNDO DUPLO ' + (CONFIG.MATRIX_ATIVA ? 'ativa' : 'DESLIGADA (MATRIX_ATIVA=0)') +
            ' · VIGIA DE TOPO ' + (CONFIG.VIGIA_TOPO_ATIVO ? 'ligado' : 'desligado'));
log('INFO', 'Modo: SIMULADO 🔒 (real só pelo painel, e cada restart volta pra cá) · Radar: ' +
            CONFIG.RADAR_PARES + ' moedas · ciclo ' + (CONFIG.CICLO_MS / 60000) + ' min' +
            ' · USDT por IA: ' + TIME.map(i => i.usdt).join('/'));
state.ultimaMsg = 'v3.0.9.3 no ar — primeira varredura em andamento…';
(async () => { // v3.0.6: memoria primeiro, operacao depois
  await carregarEstado();
  sincronizar();
  ciclo();
  setInterval(ciclo, CONFIG.CICLO_MS);
  setInterval(vigiarPosicoes, CONFIG.VIGIA_MS); // v3.0.3
})();

// ─── FIM DA ENTREGA 2 de 6 · A ENTREGA 3 cola IMEDIATAMENTE abaixo disto ───
// ═══════════════════════════════════════════════════════════
//  MoneyAI v3.0 — ENTREGA 3 de 6 — SERVIDOR + HELPERS (Parte 3-A)
// ═══════════════════════════════════════════════════════════
const http = require('http');
const PORT      = process.env.PORT || 3000;
// v3.0.3: SEM token padrao. Antes o padrao era uma senha conhecida de quem
// lesse o codigo — e com ela da pra ativar o MODO REAL pelo painel.
// Defina API_TOKEN no Environment da Render; sem ele, a API fica fechada.
const API_TOKEN = process.env.API_TOKEN || '';
if (!API_TOKEN) log('WARN', 'API_TOKEN nao definido — painel/API bloqueados ate definir no Environment');

// ---------- HELPERS DE HTTP ----------
function mandarJSON(res, codigo, obj) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
function lerBody(req) {
  return new Promise(resolve => {
    let d = '';
    req.on('data', ch => { d += ch; if (d.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } });
  });
}
function autorizado(req) {
  if (!API_TOKEN) return false;
  const h = req.headers['authorization'] || '';
  if (h.replace(/^Bearer\s+/i, '') === API_TOKEN) return true;
  const u = new URL(req.url, 'http://x');
  return u.searchParams.get('token') === API_TOKEN;
}

// ---------- FICHA INDIVIDUAL DE CADA IA (o painel bebe daqui) ----------
function fichaDoTime(ia) {
  let pos = null;
  if (ia.posicao) {
    const c = radarCloses.get(ia.posicao.par);
    const p = (c && c.length) ? c[c.length - 1] : ia.posicao.entrada;
    pos = { par: ia.posicao.par, entrada: ia.posicao.entrada, precoAtual: p,
            topoMaxPct: ia.posicao.topoMaxPct == null ? null : Number(ia.posicao.topoMaxPct.toFixed(2)),
            varPct: ((p - ia.posicao.entrada) / ia.posicao.entrada) * 100 };
  }
  return { nome: ia.nome, emoji: ia.emoji, missao: ia.missao, pausado: ia.pausado,
           desligada: ia.nome === 'MATRIX' && !CONFIG.MATRIX_ATIVA, // v3.0.9
           notaPlacar: ia.nome === 'MATRIX' ? 'placar mistura era antiga (nota) + fundo duplo' : null,
           posicao: pos, wins: ia.wins, losses: ia.losses,
           lossesSeguidos: ia.lossesSeguidos, usdt: ia.usdt,
           stats: estatisticas(ia.nome),
           realizado: Number(ia.realizado.toFixed(6)) };
}

// ─── GANCHO DO PAINEL: a ENTREGA 4 (CSS skin MT5) cola IMEDIATAMENTE abaixo disto ───
// ═══ MoneyAI v3.0 — ENTREGA 4 de 6 — PAINEL: CSS (skin MT5, Parte 3-B) ═══
const PAINEL_HEAD = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>MoneyAI · MATRIXGOLD v3</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:#000;color:#d6dce5;font-family:'Consolas','Courier New',monospace;font-size:13px;padding:14px;max-width:1100px;margin:0 auto}
#login{background:#16181d;border:1px solid #3a3f4b;border-radius:4px;padding:26px;max-width:420px;margin:90px auto;text-align:center;box-shadow:inset 0 1px 0 #2a2f3a}
#login h1{color:#f7b32b;letter-spacing:4px;font-size:20px;margin:0 0 4px}
#login p{color:#8b93a3;font-size:11px;margin:0 0 14px}
#login input{width:100%;padding:10px;background:#0d0f13;border:1px solid #3a3f4b;border-radius:3px;color:#fff;font-family:inherit;font-size:13px}
#login button{margin-top:10px;width:100%;padding:10px;background:#2e7fd6;color:#fff;border:none;border-radius:3px;font-family:inherit;font-weight:700;letter-spacing:1px;cursor:pointer}
#app{display:none}
#mt5-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#16181d;border:1px solid #3a3f4b;border-radius:4px;padding:9px 14px;margin-bottom:10px;box-shadow:inset 0 1px 0 #2a2f3a}
#mt5-top .logo{font-weight:800;letter-spacing:3px;color:#f7b32b;font-size:14px}
.mt5-chip{font-size:11px;letter-spacing:1px;color:#8b93a3}
.mt5-chip b{color:#fff}
.mt5-sep{width:1px;height:22px;background:#3a3f4b}
.mt5-toggle{display:flex;border:1px solid #3a3f4b;border-radius:3px;overflow:hidden}
.mt5-btn{padding:7px 20px;font-size:12px;font-weight:700;letter-spacing:1px;border:none;cursor:pointer;background:#23272f;color:#9aa2b1;font-family:inherit;transition:filter .15s}
.mt5-btn:hover{filter:brightness(1.25)}
.mt5-btn.ativo-demo{background:#2e7fd6;color:#fff;box-shadow:inset 0 1px 0 #5a9ee0}
.mt5-btn.ativo-real{background:#d63a3a;color:#fff;box-shadow:inset 0 1px 0 #f07a7a}
.mt5-led{width:10px;height:10px;border-radius:50%;background:#39b54a;box-shadow:0 0 7px #39b54a;flex:none}
.mt5-led.real{background:#ff3b30;box-shadow:0 0 7px #ff3b30;animation:pisca 1s infinite}
@keyframes pisca{50%{opacity:.35}}
.mt5-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-bottom:12px}
.ia-card{background:#16181d;border:1px solid #3a3f4b;border-radius:4px;padding:12px;box-shadow:inset 0 1px 0 #2a2f3a}
.ia-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #2a2f3a;padding-bottom:8px;margin-bottom:8px}
.ia-nome{font-weight:800;letter-spacing:1px;font-size:13px}
.ia-status{font-size:10px;letter-spacing:1px;padding:3px 8px;border-radius:2px;font-weight:700}
.ia-status.cacando{background:#173a5e;color:#7db8ff}
.ia-status.posicionado{background:#14432a;color:#57d979}
.ia-status.pausado{background:#4a3512;color:#f7b32b}
.ia-status.aposentada{background:#2a2f3a;color:#8b93a3}
.ia-grid{font-size:12px;line-height:1.7;color:#9aa2b1}
.ia-grid b{color:#fff}
.abas{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}
.aba{background:#16181d;border:1px solid #3a3f4b;border-radius:4px 4px 0 0;padding:8px 18px;cursor:pointer;font-family:inherit;font-size:12px;letter-spacing:1px;color:#8b93a3;font-weight:700}
.aba.ativa{background:#23272f;color:#f7b32b;border-color:#f7b32b}
.painel{background:#16181d;border:1px solid #3a3f4b;border-radius:4px;padding:14px;margin-bottom:12px;overflow-x:auto}
.painel.oculto{display:none}
.tabela{width:100%;border-collapse:collapse;font-size:12px}
.tabela th{background:#23272f;color:#8b93a3;text-align:left;padding:7px 9px;border:1px solid #2a2f3a;letter-spacing:1px;font-size:11px}
.tabela td{padding:6px 9px;border:1px solid #2a2f3a;color:#9aa2b1}
.tabela tr:nth-child(even) td{background:#12141a}
.num-pos{color:#57d979}
.num-neg{color:#f07a7a}
.grade-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
.campo{background:#12141a;border:1px solid #2a2f3a;border-radius:3px;padding:10px}
.campo .rotulo{font-size:10px;letter-spacing:2px;color:#8b93a3}
.campo .valor{font-size:18px;font-weight:800;color:#fff;margin-top:4px}
#btnPower{padding:7px 16px;font-size:12px;font-weight:700;letter-spacing:1px;border:none;border-radius:3px;cursor:pointer;font-family:inherit}
#btnPower.on{background:#39b54a;color:#0d0f13}
#btnPower.off{background:#d63a3a;color:#fff}
#aviso{display:none;background:#4a3512;color:#f7b32b;border:1px solid #f7b32b;border-radius:3px;padding:8px 12px;font-size:11px;margin-bottom:10px}
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-thumb{background:#2a2f3a;border-radius:5px}
::-webkit-scrollbar-track{background:#0d0f13}

/* v3.0.5 — mesa pixel-art das IAs */
#mesa{background:linear-gradient(#0a0a12 0 46%,#10101c 46% 47%,#16121f 47% 100%);border:1px solid #3a3f4b;border-radius:6px;padding:12px;margin-bottom:12px;overflow:hidden}
#mesaTopo{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#mesaTitulo{font-weight:800;letter-spacing:2px;color:#f7b32b;font-size:12px}
#mesaClima{font-size:11px;color:#8b93a3}
#graficoCaixa{background:#000;border:1px solid #2a2f3a;border-radius:6px;padding:8px;margin:0 auto 12px;max-width:760px}
#graficoRotulo{font-size:11px;letter-spacing:1px;color:#fff;margin-bottom:4px;font-weight:700}
#graficoMesa{width:100%;height:240px;display:block}
#graficoPares{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.chip-par{background:#16181d;border:1px solid #3a3f4b;color:#9aa2b1;border-radius:12px;padding:4px 12px;font-family:inherit;font-size:11px;cursor:pointer}
.chip-par.ativo{background:#A3E635;color:#000;border-color:#A3E635;font-weight:800}
#graficoLegenda{font-size:10px;color:#8b93a3;margin-top:4px}
.mesa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
.posto{text-align:center;position:relative;padding-top:16px}
.bolha{display:inline-block;background:#0d0f13;border:1px solid #3a3f4b;border-radius:8px;padding:2px 8px;font-size:10px;letter-spacing:1px;color:#9aa2b1;min-height:16px;max-width:96%}
.posto.posicionada .bolha{border-color:#39b54a;color:#57d979}
.posto.pausada .bolha{border-color:#f7b32b;color:#f7b32b}
.posto.vetou .bolha{border-color:#d63a3a;color:#f07a7a}
.monitores{display:flex;justify-content:center;gap:4px;margin:8px 0 2px}
.monitor{width:44px;height:30px;background:#0b0e1a;border:2px solid #3a3f4b;border-radius:3px;position:relative;overflow:hidden}
.monitor::after{content:'';position:absolute;left:3px;right:3px;top:14px;height:2px;background:#39b54a;box-shadow:0 -5px 0 -1px #2e7fd6,0 5px 0 -1px #f7b32b;opacity:.75;animation:tela 3s infinite}
@keyframes tela{50%{opacity:.35}}
.tampo{height:8px;background:#3a2f28;border-radius:2px;margin:0 12px;box-shadow:0 3px 0 #241c17}
.bicho{width:46px;height:40px;margin:6px auto 0;border-radius:12px 12px 8px 8px;position:relative;animation:bob 2.6s ease-in-out infinite;image-rendering:pixelated}
.bicho::before{content:'';position:absolute;left:9px;top:13px;width:7px;height:9px;background:#0d0f13;border-radius:2px;box-shadow:21px 0 0 #0d0f13}
.bicho::after{content:'';position:absolute;left:17px;top:27px;width:12px;height:3px;background:#0d0f13;border-radius:2px;opacity:.65}
@keyframes bob{50%{transform:translateY(-3px)}}
.posto.pausada .bicho{animation:none;filter:grayscale(.7) brightness(.75)}
.bicho-matrix{background:#8fd0ff}.bicho-vulcan{background:#ff9d6b}.bicho-falcon{background:#ffe08a}.bicho-porteiro{background:#b8f0c0}.bicho-triangulo{background:#a3e635}.bicho-bandeira{background:#f9a8d4}.bicho-vigia{background:#c4b5fd}
.chapeu{position:absolute;top:-9px;left:50%;transform:translateX(-50%);font-size:15px}
.placa{margin-top:6px;font-weight:800;letter-spacing:2px;font-size:11px}
.placa-matrix{color:#8fd0ff}.placa-vulcan{color:#ff9d6b}.placa-falcon{color:#ffe08a}.placa-porteiro{color:#b8f0c0}.placa-triangulo{color:#a3e635}.placa-bandeira{color:#f9a8d4}.placa-vigia{color:#c4b5fd}
.cadeira{width:30px;height:6px;background:#16181d;border-radius:3px;margin:3px auto 0}
#mesaRodape{text-align:center;font-size:10px;letter-spacing:2px;color:#57d979;margin-top:12px}
</style></head>`;
// ─── FIM DA ENTREGA 4 de 6 · A ENTREGA 5 (HTML do painel) cola IMEDIATAMENTE abaixo ───
// ═══ MoneyAI v3.0 — ENTREGA 5 de 6 — PAINEL: HTML (Parte 3-C) ═══
const PAINEL_CORPO = `<body>
<div id="login">
  <h1>MATRIXGOLD</h1>
  <p>MoneyAI v3.0.9.3 · acesso restrito</p>
  <input id="token" type="password" placeholder="token de acesso" onkeydown="if(event.key==='Enter')entrar()">
  <button id="btnEntrar" onclick="entrar()">ENTRAR</button>
</div>
<div id="app">
  <div id="mt5-top">
    <span class="logo">MATRIXGOLD</span>
    <span class="mt5-led" id="mt5Led"></span>
    <span class="mt5-chip" id="mt5Modo">MODO SIMULADO</span>
    <div class="mt5-toggle">
      <button class="mt5-btn" id="btnDemo" onclick="irModo(false)">DEMO</button>
      <button class="mt5-btn" id="btnReal" onclick="irModo(true)">REAL</button>
    </div>
    <span class="mt5-sep"></span>
    <span class="mt5-chip">CICLOS <b id="mt5Ciclos">—</b></span>
    <span class="mt5-chip">W/L <b id="mt5Wl">—</b></span>
    <span class="mt5-chip">P&amp;L <b id="mt5Pnl">—</b></span>
    <button id="btnPower" class="on" style="margin-left:auto" onclick="power()">—</button>
  </div>
  <div id="mesa">
    <div id="mesaTopo"><span id="mesaTitulo">🖥️ MESA AO VIVO</span><span id="mesaClima">clima do BTC: —</span></div>
    <div id="graficoCaixa"><div id="graficoRotulo">CANDLES 15m</div><div id="graficoPares"></div><canvas id="graficoMesa" width="720" height="240"></canvas><div id="graficoLegenda">▲ entrada da IA · ▼ saída (verde-limão = lucro, rosa = prejuízo) · linhas: EMA9 laranja · EMA21 azul</div></div>
    <div class="mesa-grid">
    <div class="posto" id="posto-MATRIX">
      <span class="bolha" id="bolha-MATRIX">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-matrix"><span class="chapeu">🧮</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-matrix">MATRIX · FUNDO DUPLO</div>
    </div>
    <div class="posto" id="posto-VULCAN">
      <span class="bolha" id="bolha-VULCAN">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-vulcan"><span class="chapeu">🔥</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-vulcan">VULCAN</div>
    </div>
    <div class="posto" id="posto-FALCON">
      <span class="bolha" id="bolha-FALCON">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-falcon"><span class="chapeu">🦅</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-falcon">FALCON</div>
    </div>
    <div class="posto" id="posto-TRIANGULO">
      <span class="bolha" id="bolha-TRIANGULO">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-triangulo"><span class="chapeu">🔺</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-triangulo">TRIÂNGULO</div>
    </div>
    <div class="posto" id="posto-BANDEIRA">
      <span class="bolha" id="bolha-BANDEIRA">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-bandeira"><span class="chapeu">🏳️</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-bandeira">BANDEIRA</div>
    </div>
    <div class="posto" id="posto-VIGIA">
      <span class="bolha" id="bolha-VIGIA">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-vigia"><span class="chapeu">👁️</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-vigia">VIGIA DE TOPO</div>
    </div>
    <div class="posto" id="posto-PORTEIRO">
      <span class="bolha" id="bolha-PORTEIRO">…</span>
      <div class="monitores"><div class="monitor"></div><div class="monitor"></div></div>
      <div class="tampo"></div>
      <div class="bicho bicho-porteiro"><span class="chapeu">🚪</span></div>
      <div class="cadeira"></div>
      <div class="placa placa-porteiro">PORTEIRO</div>
    </div>
    </div>
    <div id="mesaRodape">DESK AO VIVO · SIMULADO</div>
  </div>
  <div class="mt5-cards" id="mt5Cards"></div>
  <div id="aviso"></div>
  <div class="abas">
    <button class="aba ativa" id="abaResumo" onclick="mostrarAba('Resumo')">RESUMO</button>
    <button class="aba" id="abaRadar" onclick="mostrarAba('Radar')">RADAR</button>
    <button class="aba" id="abaHist" onclick="mostrarAba('Hist')">HISTÓRICO</button>
    <button class="aba" id="abaLogs" onclick="mostrarAba('Logs')">LOGS</button>
  </div>
  <div class="painel" id="painelResumo">
    <div class="grade-resumo">
      <div class="campo"><div class="rotulo">STATUS</div><div class="valor" id="campoStatus">—</div></div>
      <div class="campo"><div class="rotulo">MODO</div><div class="valor" id="campoModo">—</div></div>
      <div class="campo"><div class="rotulo">P&amp;L REALIZADO (USDT)</div><div class="valor" id="campoPnl">—</div></div>
      <div class="campo"><div class="rotulo">WINS / LOSSES</div><div class="valor" id="campoWl">—</div></div>
      <div class="campo"><div class="rotulo">MELHOR OPORTUNIDADE</div><div class="valor" id="campoMelhor">—</div></div>
      <div class="campo"><div class="rotulo">CICLOS</div><div class="valor" id="campoCiclos">—</div></div>
      <div class="campo"><div class="rotulo">EXPECTANCY / TRADE</div><div class="valor" id="campoExpectancy">—</div></div>
      <div class="campo"><div class="rotulo">GANHO MÉDIO</div><div class="valor" id="campoGanhoMedio">—</div></div>
      <div class="campo"><div class="rotulo">PERDA MÉDIA</div><div class="valor" id="campoPerdaMedia">—</div></div>
      <div class="campo"><div class="rotulo">DRAWDOWN MÁX</div><div class="valor" id="campoDrawdown">—</div></div>
    </div>
  </div>
  <div class="painel oculto" id="painelRadar">
    <table class="tabela">
      <thead><tr><th>PAR</th><th>PREÇO</th><th>🧮 MATRIX</th><th>🔥 VULCAN</th><th>🦅 FALCON</th><th>🔺 TRIÂNGULO</th><th>🏳️ BANDEIRA</th><th>👁️ TOPO</th><th>RSI</th></tr></thead>
      <tbody id="corpoRadar"></tbody>
    </table>
  </div>
  <div class="painel oculto" id="painelHist">
    <table class="tabela">
      <thead><tr><th>HORA</th><th>IA</th><th>TIPO</th><th>PAR</th><th>PREÇO</th><th>MOTIVO</th><th>TOPO</th><th>P&amp;L</th></tr></thead>
      <tbody id="corpoHist"></tbody>
    </table>
  </div>
  <div class="painel oculto" id="painelLogs">
    <table class="tabela">
      <thead><tr><th>HORA</th><th>NÍVEL</th><th>MENSAGEM</th></tr></thead>
      <tbody id="corpoLogs"></tbody>
    </table>
  </div>
</div>`;
// ─── FIM DA ENTREGA 5 de 6 · A ENTREGA 6 (JS + servidor/rotas) cola IMEDIATAMENTE abaixo ───
// ═══ MoneyAI v3.0 — ENTREGA 6 de 6 — JS do painel + servidor e rotas (Parte 3-D) ═══
const PAINEL_JSEXT = `<script>
var TOKEN = localStorage.getItem('mg_token') || '';
var estado = null;
var parGrafico = ''; // v3.0.8: par escolhido no grafico ('' = automatico)
function $(id){ return document.getElementById(id); }
function H(){ return { Authorization: TOKEN }; }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function fmt(v){ v = Number(v); if(!isFinite(v)) return '--'; if(v>=1000) return v.toFixed(2); if(v>=1) return v.toFixed(4); return v.toFixed(6); }
function sinal(v){ return (v>=0?'+':''); }
function cor(v){ return v>=0 ? 'num-pos' : 'num-neg'; }

function entrar(){
  TOKEN = $('token').value.trim();
  var btn = $('btnEntrar');
  if(btn){ btn.disabled = true; btn.textContent = 'ENTRANDO...'; }
  function liberar(){ if(btn){ btn.disabled = false; btn.textContent = 'ENTRAR'; } }
  // v3.0.9.2: primeiro o /api/login (leve, so confere a senha). Se a
  // senha estiver certa, entra na hora — o estado/grafico carrega
  // depois pelo atualizar(), sem segurar a porta.
  var ctrl = ('AbortController' in window) ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 10000) : null;
  var opcoes = { headers: H() };
  if(ctrl) opcoes.signal = ctrl.signal;
  fetch('/api/login', opcoes).then(function(r){
    if(timer) clearTimeout(timer);
    if(r.status === 401){ liberar(); alert('Token invalido — confere a senha (API_TOKEN da Render).'); return; }
    if(!r.ok){ liberar(); alert('Servidor respondeu com erro ' + r.status + ' — tenta de novo em instantes.'); return; }
    localStorage.setItem('mg_token', TOKEN);
    $('login').style.display = 'none';
    $('app').style.display = 'block';
    liberar();
    atualizar();
  }).catch(function(e){
    if(timer) clearTimeout(timer);
    liberar();
    if(e && e.name === 'AbortError') alert('Servidor demorou demais pra responder (10s). Ele pode estar acordando — espera uns segundos e tenta de novo.');
    else alert('Sem resposta do servidor — confere a internet e tenta de novo.');
  });
}
function power(){
  fetch('/api/power', { method:'POST',
    headers:{ 'Content-Type':'application/json', Authorization: TOKEN },
    body: JSON.stringify({ on: !(estado && estado.botLigado) }) })
    .then(function(r){ return r.json(); }).then(function(){ atualizar(); });
}
function mostrarAba(n){
  ['Resumo','Radar','Hist','Logs'].forEach(function(a){
    $('aba'+a).classList.toggle('ativa', a===n);
    $('painel'+a).classList.toggle('oculto', a!==n);
  });
}
function irModo(real){
  if(estado && estado.modoReal === real) return;
  if(real && !confirm('ATIVAR MODO REAL?\\n\\nDaqui pra frente cada compra usa DINHEIRO DE VERDADE na OKX.\\nConfirmar?')) return;
  var h = { 'Content-Type':'application/json', Authorization: TOKEN };
  fetch('/api/modo', { method:'POST', headers:h, body: JSON.stringify({ real: real }) })
    .then(function(r){ return r.json(); })
    .then(function(res){
      if(res.precisaForcar){
        if(confirm('Ha posicao aberta — ela sera ENCERRADA antes da troca. Confirmar?')){
          fetch('/api/modo', { method:'POST', headers:h,
            body: JSON.stringify({ real: real, forcar: true }) })
            .then(function(r){ return r.json(); })
            .then(function(r2){ if(r2.erro){ alert(r2.erro); } else { location.reload(); } });
        }
        return;
      }
      if(res.erro){ alert(res.erro); return; }
      location.reload();
    });
}
function pintarTopo(s){
  $('mt5Led').className = 'mt5-led' + (s.modoReal ? ' real' : '');
  $('mt5Modo').textContent = s.modoReal ? 'REAL · DINHEIRO DE VERDADE' : 'MODO SIMULADO';
  $('btnDemo').classList.toggle('ativo-demo', !s.modoReal);
  $('btnReal').classList.toggle('ativo-real', !!s.modoReal);
  $('mt5Ciclos').textContent = s.ciclos;
  $('mt5Wl').textContent = s.wins + 'W/' + s.losses + 'L';
  $('mt5Pnl').textContent = sinal(s.realizado) + Number(s.realizado).toFixed(2);
  var bp = $('btnPower');
  bp.className = s.botLigado ? 'on' : 'off';
  bp.textContent = s.botLigado ? 'LIGADO' : 'DESLIGADO';
  var av = $('aviso');
  if(s.modoReal){ av.style.display='block'; av.textContent='MODO REAL ATIVO — operando com dinheiro de verdade.'; }
  else av.style.display='none';
}
function pintarResumo(s){
  $('campoStatus').textContent = s.botLigado ? 'OPERANDO' : 'PAUSADO';
  $('campoModo').textContent = s.modoReal ? 'REAL' : 'SIMULADO';
  var cp = $('campoPnl');
  cp.textContent = sinal(s.realizado) + Number(s.realizado).toFixed(4);
  cp.className = 'valor ' + cor(s.realizado);
  $('campoWl').textContent = s.wins + ' / ' + s.losses;
  $('campoMelhor').textContent = s.melhor ? (s.melhor.par + ' · nota ' + s.melhor.score) : '—';
  $('campoCiclos').textContent = s.ciclos;
  var st = s.estatisticas || {};
  function campoStats(id, v){
    var el = $(id);
    el.textContent = (v == null) ? '—' : sinal(v) + Number(v).toFixed(4);
    el.className = 'valor ' + cor(v || 0);
  }
  campoStats('campoExpectancy', st.expectancy);
  campoStats('campoGanhoMedio', st.ganhoMedio);
  campoStats('campoPerdaMedia', st.perdaMedia);
  campoStats('campoDrawdown', st.drawdownMax == null ? null : -st.drawdownMax);
}
function pintarFichas(fichas, porteiro){
  var html = '';
  (fichas || []).forEach(function(ia){
    var st = 'cacando', tx = 'CACANDO';
    if(ia.desligada && !ia.posicao){ st = 'aposentada'; tx = 'DESLIGADA'; }
    else if(ia.pausado){ st = 'pausado'; tx = 'PAUSADA'; }
    else if(ia.posicao){ st = 'posicionado'; tx = 'POSICIONADA'; }
    var corpo;
    if(ia.posicao){
      corpo = 'MOEDA <b>' + esc(ia.posicao.par) + '</b><br>' +
              'ENTRADA <b>' + fmt(ia.posicao.entrada) + '</b> → <b>' + fmt(ia.posicao.precoAtual) + '</b><br>' +
              'FLUTUANDO <b>' + sinal(ia.posicao.varPct) + Number(ia.posicao.varPct).toFixed(2) + '%</b>';
    } else if(ia.desligada) { corpo = 'Desligada (MATRIX_ATIVA=0) — placar preservado.'; }
    else { corpo = esc(ia.missao); }
    html += '<div class="ia-card">' +
      '<div class="ia-head"><span class="ia-nome">' + esc(ia.emoji + ' ' + ia.nome) + '</span>' +
      '<span class="ia-status ' + st + '">' + tx + '</span></div>' +
      '<div class="ia-grid">' + corpo + '</div>' +
      '<div class="ia-grid" style="margin-top:6px">W <b>' + ia.wins + '</b> · L <b>' + ia.losses + '</b> · P&L <b>' + sinal(ia.realizado) + Number(ia.realizado).toFixed(4) + '</b>' +
      (ia.notaPlacar ? '<br><span style="color:#8b93a3">' + esc(ia.notaPlacar) + '</span>' : '') + '</div>' +
      '</div>';
  });
  var pv = porteiro || {};
  var ultimo = pv.ultimoVeto ? ('Último veto: ' + esc(pv.ultimoVeto.par) + ' — ' + esc(pv.ultimoVeto.motivo)) : 'Nenhum veto ainda';
  html += '<div class="ia-card">' +
    '<div class="ia-head"><span class="ia-nome">🚪 PORTEIRO</span>' +
    '<span class="ia-status cacando">VIGIANDO</span></div>' +
    '<div class="ia-grid">BTC 1h <b>' + (pv.btc1h == null ? '—' : sinal(pv.btc1h) + Number(pv.btc1h).toFixed(2) + '%') + '</b><br>' +
    'Vetos <b>' + (pv.vetos || 0) + '</b><br>' + ultimo + '</div></div>';
  var ultimoVigia = pv.ultimoVetoVigia ? ('Último veto: ' + esc(pv.ultimoVetoVigia.par) + ' — topo duplo confirmado') : 'Nenhum topo duplo vetado ainda';
  html += '<div class="ia-card">' +
    '<div class="ia-head"><span class="ia-nome">👁️ VIGIA DE TOPO</span>' +
    '<span class="ia-status cacando">VIGIANDO</span></div>' +
    '<div class="ia-grid">Veta entrada com topo duplo confirmado (não força venda).<br>' +
    'Vetos <b>' + (pv.vigiaVetos || 0) + '</b><br>' + ultimoVigia + '</div></div>';
  $('mt5Cards').innerHTML = html;
}
function pintarMesa(s){
  (s.fichas || []).forEach(function(ia){
    var posto = $('posto-' + ia.nome), bolha = $('bolha-' + ia.nome);
    if(!posto || !bolha) return;
    posto.className = 'posto' + ((ia.pausado || (ia.desligada && !ia.posicao)) ? ' pausada' : ia.posicao ? ' posicionada' : '');
    bolha.textContent = (ia.desligada && !ia.posicao) ? 'DESLIGADA 💤'
      : ia.pausado ? 'PAUSADA 💤'
      : ia.posicao ? (ia.posicao.par + ' ' + sinal(ia.posicao.varPct) + Number(ia.posicao.varPct).toFixed(2) + '%')
      : 'CAÇANDO 👀';
  });
  var pv = s.porteiro || {};
  var pp = $('posto-PORTEIRO'), pb = $('bolha-PORTEIRO');
  if(pp && pb){
    var vetoRecente = pv.ultimoVeto && (Date.now() - pv.ultimoVeto.t < 600000);
    pp.className = 'posto' + (vetoRecente ? ' vetou' : '');
    pb.textContent = vetoRecente ? ('VETOU ' + pv.ultimoVeto.par + ' 🚫') : 'DE OLHO 🚪';
  }
  var vp = $('posto-VIGIA'), vb = $('bolha-VIGIA');
  if(vp && vb){
    var vetoVigiaRecente = pv.ultimoVetoVigia && (Date.now() - pv.ultimoVetoVigia.t < 600000);
    vp.className = 'posto' + (vetoVigiaRecente ? ' vetou' : '');
    vb.textContent = vetoVigiaRecente ? ('VETOU ' + pv.ultimoVetoVigia.par + ' 👁️') : 'DE OLHO 👁️';
  }
  $('mesaClima').textContent = 'clima do BTC (1h): ' +
    (pv.btc1h == null ? '—' : sinal(pv.btc1h) + Number(pv.btc1h).toFixed(2) + '%');
  $('mesaRodape').textContent = 'DESK AO VIVO · ' + (s.modoReal ? 'REAL 🔴' : 'SIMULADO') +
    ' · CICLO ' + s.ciclos;
  pintarGrafico(s);
}
function escolherPar(par){ parGrafico = par; atualizar(); }
function pintarGrafico(s){
  var g = s.grafico || {};
  var chips = '';
  (g.opcoes || []).forEach(function(p){
    // v3.0.9.3: data-par + this.dataset.par — sem aspas aninhadas no
    // onclick gerado (o \\' dentro do template literal do servidor
    // virava ' no JS servido e quebrava o script inteiro do painel).
    chips += '<button class="chip-par' + (p === g.par ? ' ativo' : '') +
             '" data-par="' + esc(p) + '" onclick="escolherPar(this.dataset.par)">' + esc(p) + '</button>';
  });
  $('graficoPares').innerHTML = chips;
  var cs = g.candles || [];
  var ultimo = cs.length ? cs[cs.length - 1].c : null;
  $('graficoRotulo').textContent = (g.par || '—') + ' · 15m' +
    (ultimo != null ? ' · ' + fmt(ultimo) : '') +
    (s.melhor && g.par === s.melhor.par ? ' · MELHOR nota ' + s.melhor.score : '');
  var cv = $('graficoMesa');
  if(!cv) return;
  // canvas nitido no celular (retina) mantendo o tamanho visual
  var larg = cv.clientWidth || 720, alt = 240, dpr = window.devicePixelRatio || 1;
  if(cv.width !== Math.round(larg * dpr)){ cv.width = larg * dpr; cv.height = alt * dpr; }
  var ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, larg, alt);
  if(cs.length < 2){
    ctx.fillStyle = '#8b93a3'; ctx.font = '12px monospace';
    ctx.fillText('sem candles ainda — aguardando varredura…', 12, 30);
    return;
  }
  var eixoW = 64, padT = 10, padB = 16;
  var W = larg - eixoW, H = alt - padT - padB;
  var min = Infinity, max = -Infinity;
  cs.forEach(function(c){ if(c.l < min) min = c.l; if(c.h > max) max = c.h; });
  var amp = (max - min) || 1; min -= amp * 0.06; max += amp * 0.06; amp = max - min;
  function Y(p){ return padT + (max - p) / amp * H; }
  var passo = W / cs.length, corpo = Math.max(2, passo * 0.62);
  // grade + eixo de preco a direita (estilo OKX)
  ctx.font = '10px monospace'; ctx.textAlign = 'left';
  for(var i = 0; i <= 4; i++){
    var p = min + amp * i / 4, y = Y(p);
    ctx.strokeStyle = '#1c1f27'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    ctx.fillStyle = '#8b93a3'; ctx.fillText(fmt(p), W + 6, y + 3);
  }
  // velas: alta verde-limao, baixa rosa (cores da foto da OKX)
  cs.forEach(function(c, i){
    var x = i * passo + passo / 2;
    var corVela = c.c >= c.o ? '#A3E635' : '#F6468B';
    ctx.strokeStyle = corVela; ctx.fillStyle = corVela; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, Y(c.h)); ctx.lineTo(x, Y(c.l)); ctx.stroke();
    var y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c));
    ctx.fillRect(x - corpo / 2, y1, corpo, Math.max(1.5, y2 - y1));
  });
  // medias coloridas
  function linhaMedia(serie, corLinha){
    if(!serie) return;
    ctx.strokeStyle = corLinha; ctx.lineWidth = 1.4; ctx.beginPath();
    var comecou = false;
    serie.forEach(function(v, i){
      if(v == null) return;
      var x = i * passo + passo / 2, y = Y(v);
      if(!comecou){ ctx.moveTo(x, y); comecou = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  linhaMedia(g.ema9, '#F59E0B');
  linhaMedia(g.ema21, '#22D3EE');
  // marcacoes de entrada/saida das IAs neste par
  var t0 = cs[0].t, t1 = cs[cs.length - 1].t + 900000;
  (g.trades || []).forEach(function(t){
    if(t.t < t0 || t.t > t1) return;
    var idx = Math.min(cs.length - 1, Math.floor((t.t - t0) / 900000));
    var x = idx * passo + passo / 2, y = Y(t.preco);
    var inicial = (t.nome || '?').charAt(0);
    ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
    if(t.tipo === 'BUY'){
      ctx.fillStyle = '#A3E635';
      ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x - 6, y + 24); ctx.lineTo(x + 6, y + 24);
      ctx.closePath(); ctx.fill();
      ctx.fillText(inicial, x, y + 36);
    } else {
      ctx.fillStyle = (t.pnl != null && t.pnl >= 0) ? '#A3E635' : '#F6468B';
      ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x - 6, y - 24); ctx.lineTo(x + 6, y - 24);
      ctx.closePath(); ctx.fill();
      ctx.fillText(inicial, x, y - 28);
    }
  });
  ctx.textAlign = 'left';
}
function pintarRadar(lista){
  var html = '';
  (lista || []).forEach(function(m){
    html += '<tr><td>' + esc(m.par) + '</td><td>' + fmt(m.preco) + '</td><td>' + (m.fundoDuplo ? '🧮 ROMPEU' : '—') +
            '</td><td>' + (m.vulcan||0) + '</td><td>' + (m.falcon||0) + '</td><td>' +
            (m.triangulo ? '🔺 ROMPEU' : '—') + '</td><td>' + (m.bandeira ? '🏳️ ROMPEU' : '—') +
            '</td><td>' + (m.vigiaTopo ? '👁️ TOPO DUPLO' : '—') + '</td><td>' +
            (m.rsi!=null ? Number(m.rsi).toFixed(0) : '--') + '</td></tr>';
  });
  $('corpoRadar').innerHTML = html || '<tr><td colspan="9">varredura em andamento…</td></tr>';
}
function atualizar(){
  var ctrlA = ('AbortController' in window) ? new AbortController() : null;
  var timerA = ctrlA ? setTimeout(function(){ ctrlA.abort(); }, 10000) : null;
  var opA = { headers: H() }; if(ctrlA) opA.signal = ctrlA.signal;
  fetch('/api/state' + (parGrafico ? '?par=' + encodeURIComponent(parGrafico) : ''), opA).then(function(r){ return r.ok ? r.json() : null; }).then(function(s){
    if(timerA) clearTimeout(timerA);
    if(!s) return;
    estado = s;
    pintarTopo(s);
    pintarResumo(s);
    pintarFichas(s.fichas, s.porteiro);
    pintarMesa(s);
    pintarRadar(s.radar);
  }).catch(function(){});
  fetch('/api/trades', { headers: H() }).then(function(r){ return r.ok ? r.json() : []; }).then(function(ts){
    var html = '';
    (ts || []).forEach(function(t){
      var pnl = (t.pnl == null) ? '--' : '<span class="' + cor(t.pnl) + '">' + sinal(t.pnl) + Number(t.pnl).toFixed(4) + '</span>';
      html += '<tr><td>' + new Date(t.t).toLocaleTimeString('pt-BR') + '</td><td>' + esc(t.nome || '—') +
              '</td><td>' + t.tipo + '</td><td>' + esc(t.par) + '</td><td>' + fmt(t.preco) +
              '</td><td>' + esc(t.motivo) + '</td><td>' +
              (t.topoMaxPct == null ? '—' : sinal(t.topoMaxPct) + Number(t.topoMaxPct).toFixed(2) + '%') +
              '</td><td>' + pnl + '</td></tr>';
    });
    $('corpoHist').innerHTML = html || '<tr><td colspan="8">sem operacoes ainda</td></tr>';
  }).catch(function(){});
  fetch('/api/logs', { headers: H() }).then(function(r){ return r.ok ? r.json() : []; }).then(function(ls){
    var html = '';
    (ls || []).forEach(function(l){
      html += '<tr><td>' + new Date(l.t).toLocaleTimeString('pt-BR') + '</td><td>' + esc(l.nivel) + '</td><td>' + esc(l.msg) + '</td></tr>';
    });
    $('corpoLogs').innerHTML = html || '<tr><td colspan="3">sem logs</td></tr>';
  }).catch(function(){});
}
(function(){
  if(TOKEN){
    fetch('/api/state', { headers: H() }).then(function(r){
      if(r.ok){
        $('login').style.display = 'none';
        $('app').style.display = 'block';
        atualizar();
      }
    }).catch(function(){});
  }
})();
setInterval(function(){ if(TOKEN && $('app').style.display === 'block') atualizar(); }, 5000);
</script></body></html>`;

// ── A função atualiza a cada 5s: mudo o intervalo aqui em cima se quiser ──
const PAINEL_HTML = PAINEL_HEAD + PAINEL_CORPO + PAINEL_JSEXT;

// v3.0.8 — GRAFICO DE CANDLES pro painel (estilo OKX): candles 15m do par
// exibido + EMA9/EMA21 + entradas/saidas das IAs nesse par. Reaproveita o
// cache do ciclo; busca sob demanda so se o par nao estiver no radar ou o
// cache passar de 60s.
async function dadosDoGrafico(parPedido) {
  const opcoes = [];
  for (const ia of TIME) if (ia.posicao && !opcoes.includes(ia.posicao.par)) opcoes.push(ia.posicao.par);
  if (state.melhor && !opcoes.includes(state.melhor.par)) opcoes.push(state.melhor.par);
  if (!opcoes.includes('BTC-USDT')) opcoes.push('BTC-USDT');
  let par = (parPedido && /^[A-Z0-9]+-USDT$/.test(parPedido)) ? parPedido : opcoes[0];
  let cache = radarCandles.get(par);
  if (!cache || Date.now() - cache.t > 60000) {
    // v3.0.9.1: grafico nao pode travar o /api/state (era o bug do login
    // pendurado). Espera no maximo 3s; depois devolve cache velho/vazio
    // e a busca continua em segundo plano pra proxima chamada.
    try {
      await Promise.race([
        fetchCandles(par).catch(() => {}),
        new Promise(r => setTimeout(r, 3000)),
      ]);
      cache = radarCandles.get(par);
    } catch (e) { /* sem candles: painel mostra aviso, resto funciona */ }
  }
  const todos = cache ? cache.candles : [];
  const candles = todos.slice(-60);
  const closes = todos.map(c => c.c);
  const e9 = serieEMA(closes, 9).slice(-60);
  const e21 = serieEMA(closes, 21).slice(-60);
  const trades = tradeHistory.filter(t => t.par === par).slice(0, 40)
    .map(t => ({ t: t.t, tipo: t.tipo, preco: t.preco, nome: t.nome,
                 pnl: t.pnl, topoMaxPct: t.topoMaxPct == null ? null : t.topoMaxPct }));
  return { par, opcoes, candles,
           ema9: e9.map(v => v == null ? null : v),
           ema21: e21.map(v => v == null ? null : v), trades };
}

// ─────────────── SERVIDOR E ROTAS ───────────────
const server = http.createServer(async (req, res) => {
  const rota = req.url.split('?')[0];
  try {
    if (rota === '/ping' || rota === '/ping/') {
      if (req.method === 'HEAD') { res.writeHead(200); res.end(); return; }
      mandarJSON(res, 200, { ok: true, ts: Date.now() });
      return;
    }
    if (rota === '/' || rota === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(PAINEL_HTML);
      return;
    }
    // v3.0.9.2: LOGIN LEVE — so confere o token e responde na hora,
    // sem montar estado/grafico. Senha certa entra mesmo se o ciclo ou
    // a OKX estiverem lentos; o /api/state carrega depois, com timeout.
    if (rota === '/api/login') {
      if (!autorizado(req)) { mandarJSON(res, 401, { ok: false, erro: 'token invalido' }); return; }
      mandarJSON(res, 200, { ok: true });
      return;
    }
    if (!autorizado(req)) { mandarJSON(res, 401, { erro: 'token invalido' }); return; }

    if (rota === '/api/state' && req.method === 'GET') {
      const parPedido = new URL(req.url, 'http://x').searchParams.get('par');
      mandarJSON(res, 200, {
        grafico: await dadosDoGrafico(parPedido), // v3.0.8
        botLigado: state.botLigado, chavesOk: state.chavesOk, modoReal: state.modoReal,
        ciclos: state.ciclos, realizado: state.realizado, wins: state.wins,
        losses: state.losses, melhor: state.melhor,
        radar: state.radar.slice(0, 20), fichas: TIME.map(fichaDoTime),
        porteiro: porteiroStats, serie: state.Serie.slice(-60),
        estatisticas: estatisticas(),
      }); return;
    }
    if (rota === '/api/time' && req.method === 'GET') {
      mandarJSON(res, 200, TIME.map(fichaDoTime)); return;
    }
    if (rota === '/api/trades' && req.method === 'GET') {
      mandarJSON(res, 200, tradeHistory.slice(0, 60)); return;
    }
    if (rota === '/api/logs' && req.method === 'GET') {
      mandarJSON(res, 200, botLogs.slice(0, 40)); return;
    }
    if (rota === '/api/power' && req.method === 'POST') {
      const body = await lerBody(req);
      state.botLigado = body.on !== false;
      if (body.on === true) despausarTime();
      log('INFO', state.botLigado ? 'Bot LIGADO pelo painel' : 'Bot DESLIGADO pelo painel');
      mandarJSON(res, 200, { ok: true, botLigado: state.botLigado }); return;
    }
    if (rota === '/api/modo' && req.method === 'POST') {
      const body = await lerBody(req);
      const temPos = TIME.some(i => i.posicao);
      // trava 1: posicionado? exige confirmação dupla
      if (body.real === true && temPos && body.forcar !== true) {
        mandarJSON(res, 409, { precisaForcar: true,
          erro: 'Há posições abertas — serão encerradas antes da troca. Confirme de novo.' });
        return;
      }
      // trava 2: confirmado → encerra posições simuladas antes da troca
      if (body.real === true && temPos) {
        for (const ia of TIME) {
          if (!ia.posicao) continue;
          const c = radarCloses.get(ia.posicao.par);
          const preco = (c && c.length) ? c[c.length - 1] : ia.posicao.entrada;
          try { await fecharPosicao(ia, preco, 'encerrada na troca de modo'); }
          catch (e) { log('ERRO', ia.nome + ' ao encerrar: ' + e.message); }
        }
      }
      // trava 3: sem chaves na Render? REAL não sai nem por decreto
      if (body.real === true && !CHAVES_OK) {
        mandarJSON(res, 400, { erro: 'Chaves OKX ausentes na Render — cadastre OKX_API_KEY / OKX_API_SECRET / OKX_API_PASSPHRASE no Environment e reinicie.' });
        return;
      }
      state.modoReal = Boolean(body.real);
      log('WARN', state.modoReal
        ? '🔴 MODO REAL ATIVADO pelo painel — daqui pra frente é dinheiro de verdade'
        : '🎮 MODO SIMULADO reativado pelo painel');
      mandarJSON(res, 200, { ok: true, modoReal: state.modoReal }); return;
    }
    mandarJSON(res, 404, { erro: 'rota ' + rota });
  } catch (e) {
    mandarJSON(res, 500, { erro: e.message });
  }
});
server.listen(PORT, () => log('INFO', 'Servidor HTTP na porta ' + PORT + ' — painel e API no ar'));
// ═══ FIM DO server.js · MoneyAI v3.0 "EQUIPE DE IAs" — OBRA COMPLETA 🚀 ═══
// ═══ MoneyAI v3.0.1 — NOTIFICAÇÕES WhatsApp (CallMeBot) + Telegram ═══
const ZAP_FONE = process.env.ZAP_FONE || '';  // seu número: 55 + DDD + número, só dígitos
const ZAP_KEY  = process.env.ZAP_KEY  || '';  // APIKEY que o CallMeBot manda no WhatsApp
const TG_TOKEN = process.env.TG_TOKEN || '';  // (opcional) token do bot do Telegram
const TG_CHAT  = process.env.TG_CHAT  || '';  // (opcional) seu ID do Telegram
const TEM_ZAP  = Boolean(ZAP_FONE && ZAP_KEY);
const TEM_TG   = Boolean(TG_TOKEN && TG_CHAT);

async function notificar(msg) {
  if (!TEM_ZAP && !TEM_TG) return;
  if (TEM_ZAP) {
    try {
      const r = await fetchComTimeout('https://api.callmebot.com/whatsapp.php?phone=' + ZAP_FONE +
        '&text=' + encodeURIComponent('🤖 MoneyAI · ' + msg) + '&apikey=' + ZAP_KEY);
      if (!r.ok) log('AVISO', 'WhatsApp respondeu HTTP ' + r.status);
    } catch (e) { log('AVISO', 'WhatsApp falhou: ' + e.message); }
  }
  if (TEM_TG) {
    try {
      const r = await fetchComTimeout('https://api.telegram.org/bot' + TG_TOKEN + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: TG_CHAT, text: '🤖 MoneyAI · ' + msg })
      });
      if (!r.ok) log('AVISO', 'Telegram respondeu HTTP ' + r.status);
    } catch (e) { log('AVISO', 'Telegram falhou: ' + e.message); }
  }
}

if (!TEM_ZAP && !TEM_TG) {
  log('INFO', 'Notificações: falta ZAP_FONE/ZAP_KEY (WhatsApp) ou TG_TOKEN/TG_CHAT (Telegram) no Environment');
} else {
  log('INFO', 'Notificações ligadas: ' + (TEM_ZAP ? 'WhatsApp ✅ ' : 'WhatsApp — ') +
               (TEM_TG ? 'Telegram ✅' : 'Telegram —'));
  notificar('🚀 no ar — te aviso compras, vendas, pausas e troca de modo 🔔');
  let zapUltimoT = Date.now(), ultimoBeat = Date.now(), ultimoResumoDia = '';
  setInterval(async () => {
    try {
      const agora = Date.now();
      const novos = botLogs
        .filter(l => l.t > zapUltimoT && (l.nivel === 'TRADE' || l.nivel === 'WARN'))
        .slice(0, 5).map(l => l.msg).reverse();
      if (novos.length) await notificar(novos.join('\n'));
      if (agora - ultimoBeat >= 12 * 3600 * 1000) {
        ultimoBeat = agora;
        const pausadas = TIME.filter(i => i.pausado).map(i => i.nome);
        await notificar('💓 ' + state.ciclos + ' ciclos · W/L ' + state.wins + '/' + state.losses +
          ' · P&L ' + (state.realizado >= 0 ? '+' : '') + state.realizado.toFixed(4) + ' USDT · ' +
          (state.modoReal ? 'REAL 🔴' : 'SIMULADO') +
          (state.botLigado ? '' : ' · ⚠️ BOT DESLIGADO') +
          (pausadas.length ? ' · pausadas: ' + pausadas.join(', ') : ''));
      }
      // v3.0.6: resumo do dia as 21h (Fortaleza) — registro fora do servidor
      const partes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false })
        .formatToParts(new Date(agora));
      const campo = n => (partes.find(p => p.type === n) || {}).value;
      const hoje = campo('year') + '-' + campo('month') + '-' + campo('day');
      if (Number(campo('hour')) >= 21 && ultimoResumoDia !== hoje) {
        ultimoResumoDia = hoje;
        const st = estatisticas();
        const linhas = TIME.map(ia => {
          const s2 = estatisticas(ia.nome);
          return ia.emoji + ' ' + ia.nome + ': ' + s2.wins + 'W/' + s2.losses + 'L · P&L ' +
            (s2.pnl >= 0 ? '+' : '') + s2.pnl.toFixed(4) + ' USDT' +
            (ia.posicao ? ' · posicionada em ' + ia.posicao.par : '') +
            (ia.nome === 'MATRIX' && !CONFIG.MATRIX_ATIVA ? ' · desligada' : '');
        });
        await notificar('📊 Resumo do dia ' + hoje + ' (' + (state.modoReal ? 'REAL' : 'SIMULADO') + ')\n' +
          linhas.join('\n') +
          '\nTotal: ' + st.trades + ' trades · winrate ' + (st.winrate == null ? '—' : st.winrate + '%') +
          ' · expectancy ' + (st.expectancy == null ? '—' : st.expectancy.toFixed(4) + ' USDT/trade') +
          '\n🚪 Vetos do porteiro acumulados: ' + porteiroStats.vetos);
      }
      zapUltimoT = agora;
    } catch (e) { log('AVISO', 'notificador: ' + e.message); }
  }, 60000);
}
