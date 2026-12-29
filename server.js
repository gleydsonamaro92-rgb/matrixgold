// ═══════════════════════════════════════════════════════════
//  ONYX AI v4.3.2 — server.js
//  v4.3.2: LOGO APROVADA do ONYX AI no login, menu lateral e
//  favicon. Imagem 384x384 WebP embutida uma unica vez como
//  data URI base64 (sem arquivo externo). So identidade visual:
//  painel/motor/estrategias/travas/memoria/placar INTOCADOS.
//  v4.3.1: RENOMEACAO MoneyAI -> ONYX AI (escolha do Gleydson).
//  So identidade visivel: painel/login/menu, Telegram/WhatsApp
//  (so 'ONYX AI', sem versao), log de boot, resumo/heartbeat.
//  MATRIXGOLD fica como marca secundaria no menu. Variaveis de
//  ambiente, chave de estado no Upstash, estrategias e placar
//  INTOCADOS — migracao sem perda.
//  v4.3.0: IA KELTNER NO LUGAR DO FALCON (decisao do Gleydson apos
//  backtest-estrategias, 45,8 dias top 40): rompimento de
//  volatilidade — fechamento da ultima vela fechada acima de
//  EMA20 + 2,0xATR14 com preco acima da EMA50 (225 trades, 68%,
//  +0,0008/trade, unica familia com as duas metades >= ~zero; IC95%
//  inclui zero: hipotese pra julgar no DEMO, nao edge provado).
//  Stake 0,5 (KELTNER_USDT), saidas da mesa (TP/SL/trailing),
//  porteiro/vigia/cooldown/pausa pos-2-losses iguais. FALCON
//  aposentado: nao compra mais (posicao aberta continua gerida,
//  placar historico preservado); FALCON_ATIVO=1 reativa as compras
//  dele e KELTNER_ATIVA=0 desliga a nova, sem deploy de codigo.
//  v4.2.0: FILTRO 2o FUNDO MAIS ALTO na MATRIX fundo duplo —
//  backtest-matrix (45,8 dias): unica variante simples que melhorou
//  a MATRIX nas duas metades (-0,0029 -> -0,0008/trade, winrate
//  60,6% -> 66,2%). So compra se l2 > l1 (2o fundo acima do 1o:
//  vendedor nao volta ao fundo anterior). Padrao ligado;
//  MATRIX_FUNDO2_ALTO=0 no Environment desliga sem deploy de codigo.
//  Painel/travas/demais estrategias intocados.
//  v4.1.5: MENU LATERAL (gaveta) igual a foto de referencia —
//  desliza da esquerda (~78%), fundo escurecido, itens com icone
//  + dado real (Painel, Resumo diario 21h com contagem, Ordens,
//  Resultado do dia, Gerenciamento, Configuracoes), rodape com
//  relogio/data/Gleydson/Sair. Sem toggles decorativos.
//  Motor/travas/layout fixo+rolagem intocados.
//  v4.1.4: CORRECAO DA ROLAGEM — o login abria #app com
//  display:block inline e a classe .aberto (flex) nunca entrava;
//  sem flex, #conteudoAbas nao tinha altura limitada e o
//  overflow-y nunca rolava (so cortava). Agora abre com a classe,
//  parte fixa compactada e area rolavel de verdade no iOS.
//  Motor/travas intocados.
//  v4.1.3: LAYOUT DE APP — topo/ticker/modulos/nucleo/sessao/abas
//  fixos, so o conteudo da aba rola, botao LIGAR/DESLIGAR fixo no
//  rodape sem cobrir as abas e tipografia menor (referencia).
//  Motor/travas/estrategias intocados.
//  v4.1.2: AJUSTE FINO DOS MODULOS — nomes/status/sublinhas sem
//  reticencias em tela de ~390px (fontes menores, quebra em ate
//  2 linhas e padding lateral reduzido). Nucleo menor (~56% da
//  largura), centrado e grade sem overflow, como na v4.1.1.
//  Motor/travas/estrategias intocados.
//  v4.1.0: TRAVAS DO MODO REAL — saldo real no painel, instrumentos
//  OKX (lotSz/minSz/tickSz) com arredondamento, conferencia de saldo,
//  fill real + quantidade vendavel, stop algo descansando na OKX,
//  idempotencia por clOrdId (timeout consulta antes de repetir),
//  stake real maximo e kill-switch de perda diaria. DEMO continua
//  padrao a cada restart; real exige confirmacao dupla no painel.
//  v4.1.0: painel REFEITO fiel a foto de referencia do Gleydson
//  (topo fino DEMO+SALDO, ticker, 8 modulos com cantos coloridos
//  ligados ao nucleo ANALISANDO por linhas brilhantes, barra de
//  sessao com contagem ate 21h, abas Hoje/Ordens/Atividade, botao
//  laranja gigante). Grafico de candles REMOVIDO a pedido dele.
//  Motor/estrategias/VULCAN intacta preservados.
//  v4.0.0: REDESIGN COMPLETO do painel no estilo do video que o
//  Gleydson mandou (nucleo circular ANALISANDO com aneis, fundo
//  azul-marinho, cards arredondados, ciano/verde) — SEM mesa
//  pixel-art e SEM bichinhos. Identidade propria MoneyAI/MATRIXGOLD
//  (nada copiado do robo do video). O que zerou foi o visual: motor,
//  estrategias (MATRIX fundo duplo, VULCAN intacta, FALCON,
//  TRIANGULO, BANDEIRA, VIGIA, PORTEIRO, trailing, cooldown),
//  memoria Upstash, placar e Telegram sem versao PRESERVADOS.
//  Sem binarias, sem gale/martingale. DEMO (simulado) e o padrao;
//  REAL continua bloqueado pelas travas conhecidas (arredondamento/
//  tamanho minimo OKX + stop na corretora) — aviso no painel e log.
//  Meta do dia opcional: META_DIA_USDT no Environment (0 = desligada).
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
  // v4.3.0: FALCON aposentado por padrao (493 trades, -0,0012/trade
  // no backtest; sangrava em volume). FALCON_ATIVO=1 reativa compras.
  FALCON_ATIVO:  process.env.FALCON_ATIVO === '1',
  // v4.3.0 KELTNER: EMA20 + KELTNER_MULT x ATR14, preco > EMA50.
  // KELTNER_ATIVA=0 desliga as compras novas (posicao gerida ate fechar).
  KELTNER_ATIVA: process.env.KELTNER_ATIVA !== '0',
  KELTNER_MULT:  Number(process.env.KELTNER_MULT || 2),
  KELTNER_TP:    Number(process.env.KELTNER_TP   || 2.5),
  KELTNER_SL:    Number(process.env.KELTNER_SL   || 2),
  // v3.0.9 — MESA NOVA. MATRIX troca de missao: FUNDO DUPLO (a nota
  // composta antiga arrastava o placar: 5W/9L, -0,1587 em 2026-12-27, e
  // nao previa nada). Ativa por padrao; MATRIX_ATIVA=0 desliga as compras
  // novas (posicao aberta continua gerida, placar fica).
  MATRIX_ATIVA:  process.env.MATRIX_ATIVA !== '0',
  // v4.2.0: filtro do backtest-matrix — so fundo duplo com o 2o fundo
  // mais alto que o 1o (l2 > l1). Padrao ligado; =0 volta ao atual.
  MATRIX_FUNDO2_ALTO: process.env.MATRIX_FUNDO2_ALTO !== '0',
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
  // v4.0.0: meta do dia exibida no painel (0 = desligada, so visual)
  META_DIA_USDT: Number(process.env.META_DIA_USDT || 0),
  // v4.1.0 travas do REAL
  REAL_STAKE_MAX_USDT: Number(process.env.REAL_STAKE_MAX_USDT || 1),
  REAL_PERDA_DIA_MAX_USDT: Number(process.env.REAL_PERDA_DIA_MAX_USDT || 2),
  REAL_NOTIONAL_MIN_USDT: Number(process.env.REAL_NOTIONAL_MIN_USDT || 1),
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
  realConfirmado: false,    // v4.1.0: compras reais so apos confirmacao dupla nesta sessao
  saldoReal: null,          // v4.1.0: {usdt, disponivel, t, erro} cache curto
  realKillSwitch: false,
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
// v4.2.0: filtro 2o fundo mais alto (l2 > l1), do backtest-matrix:
// unica variante que melhorou nas duas metades (-0,0029 -> -0,0008/
// trade). MATRIX_FUNDO2_ALTO=0 desliga.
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
    // v4.2.0: 2o fundo mais alto que o 1o (l2 > l1, definicao exata do
    // backtest). Par que nao passa = sem sinal (nao desce pra par mais
    // antigo: o backtest filtrou o sinal deste par, nao trocou de par).
    if (CONFIG.MATRIX_FUNDO2_ALTO && !(l2 > l1)) return false;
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

// 🌋 KELTNER (v4.3.0): porte fiel do keltner20 do
// backtest-estrategias — fechamento acima de EMA20 + 2,0xATR14
// (Wilder, semente = media dos TRs 1..14, igual ao backtest) com
// preco acima da EMA50. Sinal na ultima vela FECHADA (i = n-2);
// entrada no preco atual = abertura seguinte do backtest. O sinal
// persiste enquanto o preco esta acima da banda (declarado no
// relatorio: reentra se a posicao fechar e o sinal continuar).
// Nota = distancia % acima da banda (preferencia entre pares,
// igual ao score do backtest); 0 = sem sinal. Saida NAO e por nota.
function scoreKeltner(candles) {
  if (!Array.isArray(candles) || candles.length < 55) return 0;
  const i = candles.length - 2; // ultima vela FECHADA
  const closes = candles.map(c => c.c);
  const ema20 = serieEMA(closes, 20)[i];
  const ema50 = serieEMA(closes, 50)[i];
  if (ema20 == null || ema50 == null) return 0;
  const preco = closes[i];
  if (!(preco > ema50)) return 0; // tendencia de fundo (backtest: tend)
  // ATR14 de Wilder identico ao serie_atr do backtest
  const trs = [];
  for (let j = 0; j <= i; j++) {
    if (j === 0) trs.push(candles[j].h - candles[j].l);
    else {
      const pc = candles[j - 1].c;
      trs.push(Math.max(candles[j].h - candles[j].l,
                        Math.abs(candles[j].h - pc), Math.abs(candles[j].l - pc)));
    }
  }
  if (trs.length <= 14) return 0;
  let atr = trs.slice(1, 15).reduce((a, b) => a + b, 0) / 14;
  for (let j = 15; j <= i; j++) atr = (atr * 13 + trs[j]) / 14;
  if (!(atr > 0)) return 0;
  const banda = ema20 + CONFIG.KELTNER_MULT * atr;
  if (!(preco > banda)) return 0;
  return (preco / banda - 1) * 100;
}

// Nota usada pra decidir saida de cada IA (VULCAN e MATRIX: a propria nota)
function notaDeSaida(ia, closes) {
  if (ia.nome === 'FALCON') return notaPermanenciaFalcon(closes);
  if (ia.nome === 'KELTNER') return 100; // saida so TP/SL/trailing (backtest)
  return metricasDe(closes)[ia.metrica];
}
// v3.0.9.2: cache dos detectores por par + timestamp da ultima vela
// FECHADA. O sinal de padrao so muda quando uma vela de 15m fecha, entao
// recalcular no mesmo ciclo/refresh e desperdicio. Matematica identica
// a do backtest — so o resultado e reaproveitado entre IAs e ciclos.
const cachePadroes = new Map(); // par -> { tFechada, triangulo, bandeira, fundoDuplo, keltner, vigiaTopo }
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
              keltner: scoreKeltner(candles), // v4.3.0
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
           keltner: pad.keltner, // v4.3.0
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
  if (json.code !== '0') throw new Error('OKX: ' + (json.msg || json.code || ('HTTP ' + res.status)));
  const d = Array.isArray(json.data) ? json.data[0] : null;
  if (d && d.sCode && d.sCode !== '0') throw new Error('OKX ordem recusada (' + d.sCode + '): ' + (d.sMsg || ''));
  return json;
}

// ═══ v4.1.0 — TRAVAS DO MODO REAL ═══
// Instrumentos publicos (lotSz/minSz/tickSz) com cache de 1h.
const instrumentosCache = new Map();
async function instrumentoOKX(par) {
  const c = instrumentosCache.get(par);
  if (c && Date.now() - c.t < 3600000) return c.inst;
  const res = await fetchComTimeout(OKX.BASE + '/api/v5/public/instruments?instType=SPOT&instId=' + par, null, 8000);
  if (!res.ok) throw new Error('instrumentos HTTP ' + res.status);
  const json = await res.json();
  const inst = json && json.data && json.data[0];
  if (!inst) throw new Error('instrumento nao encontrado: ' + par);
  instrumentosCache.set(par, { t: Date.now(), inst });
  return inst;
}
function casasDecimais(step) {
  const str = String(step);
  if (str.includes('e') || str.includes('E')) {
    const n = Number(str); let c = 0; while (c < 12 && Math.abs(n * Math.pow(10, c) - Math.round(n * Math.pow(10, c))) > 1e-9) c++;
    return c;
  }
  return str.includes('.') ? str.split('.')[1].length : 0;
}
function arredondarParaBaixo(valor, step) {
  const st = Number(step);
  if (!(st > 0) || !(valor > 0)) return 0;
  const q = Math.floor((valor / st) + 1e-9) * st;
  return Number(q.toFixed(Math.min(12, casasDecimais(step))));
}
function fmtQtd(valor, step) { return arredondarParaBaixo(valor, step).toFixed(Math.min(12, casasDecimais(step))); }

// Saldo real (conta de trading) com cache de 30s; nunca trava o painel.
let saldoRealBuscando = false;
async function buscarSaldoReal(forcar) {
  if (!CHAVES_OK) return null;
  if (!forcar && state.saldoReal && Date.now() - state.saldoReal.t < 30000) return state.saldoReal;
  if (saldoRealBuscando && !forcar) return state.saldoReal;
  saldoRealBuscando = true;
  try {
    const json = await okxRequest('GET', '/api/v5/account/balance?ccy=USDT');
    const conta = json.data && json.data[0];
    const det = conta && (conta.details || []).find(d => d.ccy === 'USDT');
    state.saldoReal = {
      usdt: det ? Number(det.cashBal) : 0,
      disponivel: det ? Number(det.availBal) : 0,
      t: Date.now(), erro: null,
    };
  } catch (e) {
    state.saldoReal = { usdt: state.saldoReal ? state.saldoReal.usdt : null,
      disponivel: state.saldoReal ? state.saldoReal.disponivel : null,
      t: Date.now(), erro: e.message };
    log('AVISO', 'saldo real: ' + e.message);
  } finally { saldoRealBuscando = false; }
  return state.saldoReal;
}
async function saldoMoedaReal(ccy) {
  const json = await okxRequest('GET', '/api/v5/account/balance?ccy=' + encodeURIComponent(ccy));
  const conta = json.data && json.data[0];
  const det = conta && (conta.details || []).find(d => d.ccy === ccy);
  return det ? Number(det.availBal) : 0;
}
function diaFortaleza(t) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(t));
}
function perdaRealHoje() {
  const hoje = diaFortaleza(Date.now());
  return tradeHistory.filter(t => t.tipo === 'SELL' && t.modoReal && t.pnl != null &&
    diaFortaleza(t.t) === hoje).reduce((s2, t) => s2 + t.pnl, 0);
}
function killSwitchRealAtivo() {
  const ativo = perdaRealHoje() <= -Math.abs(CONFIG.REAL_PERDA_DIA_MAX_USDT);
  if (ativo && !state.realKillSwitch) {
    state.realKillSwitch = true;
    log('WARN', '🛑 KILL-SWITCH REAL: perda do dia atingiu ' + perdaRealHoje().toFixed(4) +
        ' USDT (limite ' + CONFIG.REAL_PERDA_DIA_MAX_USDT + ') — compras reais desligadas hoje');
    if (typeof notificar === 'function') notificar('🛑 Kill-switch REAL acionado: perda do dia ' +
      perdaRealHoje().toFixed(4) + ' USDT. Compras reais desligadas hoje.').catch(() => {});
  }
  if (!ativo) state.realKillSwitch = false;
  return ativo;
}
function novoClOrdId(prefixo) {
  return (prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 32);
}
async function consultarOrdemOKX(par, clOrdId) {
  const json = await okxRequest('GET', '/api/v5/trade/order?instId=' + par + '&clOrdId=' + clOrdId);
  return (json.data && json.data[0]) || null;
}
// Idempotencia: em timeout/erro incerto, CONSULTA pelo clOrdId antes de
// qualquer repeticao — nunca duplica compra/venda.
async function enviarOrdemReal(par, side, qtdStr, clOrdId) {
  try {
    const json = await okxRequest('POST', '/api/v5/trade/order', JSON.stringify({
      instId: par, tdMode: 'cash', side, ordType: 'market', sz: qtdStr, clOrdId,
    }));
    return json.data[0];
  } catch (e) {
    log('AVISO', 'ordem real ' + side + ' ' + par + ' incerta (' + e.message + ') — consultando clOrdId antes de repetir');
    const achada = await consultarOrdemOKX(par, clOrdId).catch(() => null);
    if (achada) return achada;
    throw new Error('ordem real nao confirmada e nao encontrada na OKX (' + e.message + ') — NAO repetida por seguranca');
  }
}
async function aguardarFill(par, clOrdId) {
  let ordem = null;
  for (let i = 0; i < 5; i++) {
    ordem = await consultarOrdemOKX(par, clOrdId).catch(() => ordem);
    if (ordem && (ordem.state === 'filled' || Number(ordem.accFillSz) > 0)) break;
    await new Promise(r => setTimeout(r, 600));
  }
  return ordem;
}
async function criarStopAlgo(ia, pos) {
  const inst = await instrumentoOKX(pos.par);
  const trigger = arredondarParaBaixo(pos.entrada * (1 - ia.stop / 100), inst.tickSz);
  const algoClOrdId = novoClOrdId('MAS');
  const json = await okxRequest('POST', '/api/v5/trade/order-algo', JSON.stringify({
    instId: pos.par, tdMode: 'cash', side: 'sell', ordType: 'conditional',
    sz: fmtQtd(pos.qtd, inst.lotSz), slTriggerPx: String(trigger),
    slTriggerPxType: 'last', slOrdPx: '-1', algoClOrdId,
  }));
  const d = json.data && json.data[0];
  pos.algoId = d && d.algoId; pos.algoClOrdId = algoClOrdId; pos.stopPreco = trigger;
  log('INFO', '🛡️ stop algo na OKX: ' + ia.nome + ' ' + pos.par + ' trigger ' + trigger);
}
async function cancelarStopAlgo(pos) {
  if (!pos.algoId && !pos.algoClOrdId) return;
  try {
    await okxRequest('POST', '/api/v5/trade/cancel-algos', JSON.stringify([{
      instId: pos.par, algoId: pos.algoId || undefined, algoClOrdId: pos.algoClOrdId || undefined,
    }]));
    log('INFO', 'stop algo cancelado: ' + pos.par);
  } catch (e) {
    log('AVISO', 'cancelar stop algo ' + pos.par + ': ' + e.message + ' (pode ja ter disparado)');
  }
  pos.algoId = null; pos.algoClOrdId = null;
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
    // v4.3.0 🦅 APOSENTADO: nao compra mais (FALCON_ATIVO=1 reativa).
    // Posicao aberta na migracao continua gerida ate fechar e o
    // placar historico fica preservado/exibido como historico.
    nome: 'FALCON', emoji: '🦅',
    missao: 'Aposentado na v4.3.0 — placar historico preservado. FALCON_ATIVO=1 reativa.',
    metrica: 'falcon', compra: CONFIG.FALCON_COMPRA, venda: 30, // perdeu força
    take: CONFIG.FALCON_TP, stop: CONFIG.FALCON_SL,
    usdt: Number(process.env.FALCON_USDT || 0.5),  // meio stake: prova de valor antes do cheio
  },
  {
    // v4.3.0 🌋 KELTNER ocupa o posto do FALCON: rompimento de
    // volatilidade EMA20+2xATR14 com preco>EMA50 (backtest-estrategias:
    // +0,0008/trade, duas metades >= ~zero). Stake 0,5 experimental,
    // saida sem nota: TP/SL/trailing. compra = epsilon: nota e a
    // distancia % acima da banda, qualquer sinal positivo entra.
    nome: 'KELTNER', emoji: '🌋',
    missao: 'Caço rompimento de volatilidade: fechamento acima de EMA20+2×ATR com preço acima da EMA50.',
    metrica: 'keltner', compra: 0.000001, venda: 0,
    take: CONFIG.KELTNER_TP, stop: CONFIG.KELTNER_SL,
    usdt: Number(process.env.KELTNER_USDT || 0.5),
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
  // MATRIX/FALCON/KELTNER/TRIANGULO/BANDEIRA (spot nao vende a descoberto: padrao
  // baixista vira veto, nao compra). NAO backtestado — so veto, nunca
  // forca venda. VULCAN isenta (retorna la em cima).
  if (CONFIG.VIGIA_TOPO_ATIVO && alvo.vigiaTopo &&
      ['MATRIX', 'FALCON', 'KELTNER', 'TRIANGULO', 'BANDEIRA'].includes(ia.nome)) {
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
  let qtd = ia.usdt / alvo.preco;
  let entrada = alvo.preco;
  let extraReal = {};
  if (state.modoReal) {
    if (!state.realConfirmado) throw new Error('REAL sem confirmacao dupla nesta sessao — compras reais bloqueadas');
    if (killSwitchRealAtivo()) throw new Error('kill-switch de perda diaria real ativo');
    const stake = Math.min(ia.usdt, CONFIG.REAL_STAKE_MAX_USDT);
    if (stake < CONFIG.REAL_NOTIONAL_MIN_USDT) {
      throw new Error('stake real ' + stake + ' USDT abaixo do minimo de ' +
        CONFIG.REAL_NOTIONAL_MIN_USDT + ' USDT — compra recusada (suba o stake da IA ou REAL_NOTIONAL_MIN_USDT)');
    }
    const inst = await instrumentoOKX(alvo.par);
    qtd = arredondarParaBaixo(stake / alvo.preco, inst.lotSz);
    if (qtd < Number(inst.minSz)) {
      throw new Error('quantidade ' + qtd + ' abaixo do minSz ' + inst.minSz + ' de ' + alvo.par + ' — compra recusada');
    }
    const saldo = await buscarSaldoReal(true);
    if (!saldo || saldo.disponivel == null || saldo.disponivel < stake) {
      const msg = 'sem saldo USDT disponivel pra compra real de ' + stake + ' USDT (disponivel: ' +
        (saldo && saldo.disponivel != null ? saldo.disponivel.toFixed(2) : 'desconhecido') + ')';
      log('WARN', '💸 ' + ia.nome + ': ' + msg);
      if (typeof notificar === 'function') notificar('💸 ' + ia.nome + ': ' + msg).catch(() => {});
      throw new Error(msg);
    }
    const clOrdId = novoClOrdId('MAB');
    const resp = await enviarOrdemReal(alvo.par, 'buy', fmtQtd(qtd, inst.lotSz), clOrdId);
    const fill = await aguardarFill(alvo.par, clOrdId);
    const accFill = fill && Number(fill.accFillSz);
    if (!accFill) throw new Error('compra real sem fill confirmado — posicao NAO registrada (ordem ' + (resp.ordId || clOrdId) + ')');
    entrada = Number(fill.avgPx) || alvo.preco;
    const fee = Math.abs(Number(fill.fee) || 0);
    const base = alvo.par.slice(0, -5);
    let qtdVendavel = accFill;
    let custo = accFill * entrada;
    if (fill.feeCcy === base) qtdVendavel = accFill - fee;
    else if (fill.feeCcy === 'USDT') custo += fee;
    qtdVendavel = arredondarParaBaixo(qtdVendavel, inst.lotSz);
    if (qtdVendavel < Number(inst.minSz)) throw new Error('quantidade vendavel apos taxa abaixo do minSz — conferir manualmente na OKX');
    qtd = qtdVendavel;
    extraReal = { ordId: fill.ordId || resp.ordId, clOrdId, qtdComprada: accFill,
                  custoReal: custo, stakeReal: stake, algoId: null, algoClOrdId: null, stopPreco: null };
    buscarSaldoReal(true).catch(() => {});
  }
  ia.posicao = { par: alvo.par, entrada, qtd,
                 abertura: Date.now(), scoreEntrada: alvo[ia.metrica],
                 topo: entrada, topoMaxPct: 0,
                 modoReal: state.modoReal, ...extraReal };
  if (state.modoReal) {
    try { await criarStopAlgo(ia, ia.posicao); }
    catch (e) {
      log('ERRO', '🛑 STOP ALGO FALHOU pra ' + ia.nome + ' ' + alvo.par + ': ' + e.message +
          ' — vigia rapido de 15s e a reserva, mas confira na OKX');
      if (typeof notificar === 'function') notificar('🛑 Stop na OKX falhou pra ' + ia.nome + ' ' +
        alvo.par + ': ' + e.message).catch(() => {});
    }
    salvarEstado();
  }
  const motivoCompra = ia.nome === 'MATRIX'
    ? 'rompimento de fundo duplo' + (CONFIG.MATRIX_FUNDO2_ALTO ? ' (2o fundo mais alto)' : '') + ' + volume'
    : ia.nome === 'TRIANGULO' ? 'rompimento de triangulo simetrico + volume'
    : ia.nome === 'BANDEIRA' ? 'rompimento de bandeira altista + volume'
    : ia.nome === 'KELTNER' ? 'rompimento Keltner + tendência'
    : 'nota ' + alvo[ia.metrica] + '/100';
  registrarTrade('BUY', alvo.par, entrada, qtd,
    '[' + ia.nome + '] ' + motivoCompra, undefined, ia.nome, { modoReal: state.modoReal });
  log('TRADE', ia.emoji + ' ' + ia.nome + ' 📈 COMPRA ' + alvo.par + ' @ ' +
      entrada + ' — ' + motivoCompra +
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
  let pnl = (preco - p.entrada) * p.qtd - taxa;
  if (p.modoReal) {
    await cancelarStopAlgo(p);
    const inst = await instrumentoOKX(p.par);
    const base = p.par.slice(0, -5);
    let disponivel = p.qtd;
    try { disponivel = await saldoMoedaReal(base); } catch (e) { log('AVISO', 'saldo ' + base + ': ' + e.message); }
    const qtdVender = arredondarParaBaixo(Math.min(p.qtd, disponivel), inst.lotSz);
    if (qtdVender < Number(inst.minSz)) {
      log('WARN', ia.nome + ' ' + p.par + ': nada vendavel na OKX (disponivel ' + disponivel +
          ') — stop algo pode ter executado; fechando registro local');
    } else {
      const clOrdId = novoClOrdId('MASV');
      await enviarOrdemReal(p.par, 'sell', fmtQtd(qtdVender, inst.lotSz), clOrdId);
      const fill = await aguardarFill(p.par, clOrdId);
      if (fill && Number(fill.accFillSz) > 0) {
        preco = Number(fill.avgPx) || preco;
        let receita = Number(fill.accFillSz) * preco;
        if (fill.feeCcy === 'USDT') receita -= Math.abs(Number(fill.fee) || 0);
        pnl = receita - (p.custoReal != null ? p.custoReal : p.entrada * (p.qtdComprada || p.qtd));
      }
    }
    buscarSaldoReal(true).catch(() => {});
  }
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
  if (p.modoReal) killSwitchRealAtivo();
  registrarTrade('SELL', p.par, preco, p.qtd, '[' + ia.nome + '] ' + razao, pnl, ia.nome,
    { topoMaxPct: (p.topoMaxPct == null ? null : Number(p.topoMaxPct.toFixed(2))), modoReal: Boolean(p.modoReal) });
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
      // v4.3.0: FALCON aposentado (so compra com FALCON_ATIVO=1) e
      // KELTNER desligavel com KELTNER_ATIVA=0. Posicoes abertas dos
      // dois continuam geridas na 1a passada ate fechar.
      if (ia.nome === 'FALCON' && !CONFIG.FALCON_ATIVO) continue;
      if (ia.nome === 'KELTNER' && !CONFIG.KELTNER_ATIVA) continue;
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
log('INFO', 'ONYX AI v4.3.2 — painel fiel a foto (modulos ao redor do nucleo) no ar: ' + TIME.map(i => i.nome).join(' · '));
log('INFO', 'Chaves OKX: ' + (CHAVES_OK ? 'cadastradas — travas do REAL ativas (stake max ' + CONFIG.REAL_STAKE_MAX_USDT + ' USDT, perda dia max ' + CONFIG.REAL_PERDA_DIA_MAX_USDT + ' USDT, stop algo na OKX); DEMO continua padrao' : 'ausentes — operando em DEMO (SIMULADO)'));
log('INFO', 'Estrategias v4.3.2: KELTNER ' + (CONFIG.KELTNER_ATIVA ? 'ATIVA no lugar do FALCON (EMA20+' + CONFIG.KELTNER_MULT + 'xATR14, preco>EMA50)' : 'DESLIGADA (KELTNER_ATIVA=0)') +
            ' · FALCON ' + (CONFIG.FALCON_ATIVO ? 'reativado (FALCON_ATIVO=1)' : 'aposentado (placar historico preservado)') +
            ' · MATRIX FUNDO DUPLO ' + (CONFIG.MATRIX_ATIVA ? 'ativa' : 'DESLIGADA (MATRIX_ATIVA=0)') +
            ' · filtro 2o fundo mais alto ' + (CONFIG.MATRIX_FUNDO2_ALTO ? 'LIGADO' : 'desligado (MATRIX_FUNDO2_ALTO=0)') +
            ' · VIGIA DE TOPO ' + (CONFIG.VIGIA_TOPO_ATIVO ? 'ligado' : 'desligado'));
log('INFO', 'Modo: SIMULADO 🔒 (real só pelo painel, e cada restart volta pra cá) · Radar: ' +
            CONFIG.RADAR_PARES + ' moedas · ciclo ' + (CONFIG.CICLO_MS / 60000) + ' min' +
            ' · USDT por IA: ' + TIME.map(i => i.usdt).join('/'));
state.ultimaMsg = 'v4.3.2 no ar — primeira varredura em andamento…';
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
           desligada: (ia.nome === 'MATRIX' && !CONFIG.MATRIX_ATIVA) ||
                      (ia.nome === 'FALCON' && !CONFIG.FALCON_ATIVO) || // v4.3.0 aposentado
                      (ia.nome === 'KELTNER' && !CONFIG.KELTNER_ATIVA),
           notaPlacar: ia.nome === 'MATRIX' ? 'placar mistura era antiga (nota) + fundo duplo'
                     : ia.nome === 'FALCON' ? 'aposentado na v4.3.0 — placar historico'
                     : ia.nome === 'KELTNER' ? 'experimental (backtest +0,0008/trade) — julgar com 30-50 trades' : null,
           posicao: pos, wins: ia.wins, losses: ia.losses, take: ia.take, stop: ia.stop, metrica: ia.metrica,
           lossesSeguidos: ia.lossesSeguidos, usdt: ia.usdt,
           stats: estatisticas(ia.nome),
           realizado: Number(ia.realizado.toFixed(6)) };
}

// ─── GANCHO DO PAINEL: a ENTREGA 4 (CSS skin MT5) cola IMEDIATAMENTE abaixo disto ───
// ═══ MoneyAI v4.3.0 — PAINEL FIEL A FOTO (modulos + nucleo + gaveta) ═══
// Logo aprovada do ONYX AI (384x384 WebP, embutida; login/menu/favicon).
const LOGO_ONYX_AI = 'data:image/webp;base64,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';
const PAINEL_HEAD = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" type="image/webp" href="${LOGO_ONYX_AI}"><title>ONYX AI · MATRIXGOLD v4.3.2</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:100%;max-width:100%;height:100%;overflow:hidden}
body{background:radial-gradient(700px 520px at 50% 300px,#0a2f47 0%,#051826 48%,#02070d 100%);color:#e6f2fa;font-family:'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;font-size:13px;height:100dvh}
#app{width:100%;max-width:580px;margin:0 auto;overflow:hidden;height:100dvh}
#login{background:rgba(6,24,38,.92);border:1px solid rgba(56,189,248,.4);border-radius:8px;padding:20px 24px 24px;max-width:400px;margin:5dvh 16px;max-height:94dvh;overflow-y:auto;text-align:center;box-shadow:0 0 60px rgba(34,211,238,.2)}
@media(min-width:440px){#login{margin:5dvh auto}}
.logo-login{display:block;width:min(176px,58vw);aspect-ratio:1;object-fit:cover;margin:0 auto 12px;border-radius:18px;border:1px solid rgba(245,158,11,.38);box-shadow:0 0 34px rgba(245,158,11,.24),0 0 54px rgba(56,189,248,.16)}
#login h1{color:#fff;letter-spacing:5px;font-size:22px;margin:0 0 4px}
#login h1 span{color:#f59e0b}
#login p{color:#8fb3cc;font-size:12px;margin:0 0 16px}
#login input{width:100%;padding:13px;background:#020b14;border:1px solid rgba(125,211,252,.4);border-radius:6px;color:#fff;font-family:inherit;font-size:14px;text-align:center}
#login button{margin-top:12px;width:100%;padding:14px;background:linear-gradient(180deg,#fbbf24,#f59e0b);color:#1a1002;border:none;font-family:inherit;font-weight:900;letter-spacing:2px;cursor:pointer;clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px)}
#login button:disabled{opacity:.6}
#app{display:none}
#app.aberto{display:flex;flex-direction:column}
#topo,#avisoReal,#aviso,#ticker,#palco,#sessao,.abas{flex:none}
/* v4.1.4: so o conteudo da aba rola (flex:1 + min-height:0 dentro do
   #app.aberto em coluna); padding inferior reserva o botao fixo */
#conteudoAbas{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding-bottom:104px;position:relative;z-index:1}
/* topo fino igual a foto */
#topo{display:flex;align-items:center;gap:10px;padding:8px 14px 6px;background:rgba(4,16,26,.65)}
#btnMenu{background:none;border:none;color:#38bdf8;font-size:18px;cursor:pointer;padding:2px 4px;line-height:1}
#seloModo{background:rgba(8,47,73,.5);border:1px solid rgba(125,211,252,.55);color:#e0f2fe;border-radius:7px;padding:6px 13px;font-family:inherit;font-size:12px;letter-spacing:2px;cursor:pointer}
#seloModo.real{border-color:#f87171;color:#fecaca;background:rgba(127,29,29,.45)}
.led{width:11px;height:11px;border-radius:50%;background:#22c55e;box-shadow:0 0 10px #22c55e;flex:none}
.led.real{background:#ef4444;box-shadow:0 0 10px #ef4444;animation:pisca 1s infinite}
.led.off{background:#64748b;box-shadow:none}
@keyframes pisca{50%{opacity:.35}}
#saldoCaixa{margin-left:auto;text-align:right}
#saldoCaixa .rotulo{font-size:9.5px;letter-spacing:2.5px;color:#94a3b8}
#saldoValor{font-size:19px;font-weight:800;color:#fff;line-height:1.15;white-space:nowrap}
/* v4.1.5: gaveta lateral igual a foto — desliza da esquerda (~78%),
   fundo do painel escurecido atras, fecha tocando fora ou no item */
#gavetaFundo{position:fixed;inset:0;background:rgba(0,4,10,.62);opacity:0;pointer-events:none;transition:opacity .25s;z-index:60}
#gavetaFundo.aberta{opacity:1;pointer-events:auto}
#menuGaveta{position:fixed;top:0;left:0;bottom:0;width:min(78vw,340px);background:#04121f;border-right:1px solid rgba(56,189,248,.35);z-index:61;transform:translateX(-105%);transition:transform .28s ease;display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch;box-shadow:18px 0 44px rgba(0,0,0,.55)}
#menuGaveta.aberta{transform:translateX(0)}
.gv-topo{display:flex;align-items:center;gap:12px;padding:18px 18px 16px;border-bottom:1px solid rgba(56,189,248,.18)}
.gv-logo{flex:none;width:48px;height:48px;object-fit:cover;border-radius:11px;border:1px solid rgba(245,158,11,.38);box-shadow:0 0 18px rgba(245,158,11,.22)}
.gv-marca{font-weight:800;letter-spacing:4px;color:#fff;font-size:16px}
.gv-marca span{color:#f59e0b}
.gv-versao{font-size:9.5px;letter-spacing:2px;color:#7d99b0;margin-top:2px}
.gv-itens{padding:8px 0 4px}
.gv-item{display:flex;align-items:flex-start;gap:16px;width:100%;text-align:left;background:none;border:none;border-left:4px solid transparent;padding:11px 18px 11px 22px;font-family:inherit;cursor:pointer;color:#dbeafe}
.gv-item svg{flex:none;margin-top:2px;color:#38bdf8}
.gv-item .gv-titulo{display:block;font-size:16px;font-weight:600;color:#cbd5e1;line-height:1.25}
.gv-item .gv-sub{display:block;font-size:12.5px;color:#8fa9bd;margin-top:2px;line-height:1.4}
.gv-item.destaque{background:linear-gradient(90deg,rgba(245,158,11,.28),rgba(245,158,11,.05) 75%);border-left-color:#f59e0b;clip-path:polygon(0 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%)}
.gv-item.destaque svg{color:#f59e0b}
.gv-item.destaque .gv-titulo{color:#fff;font-weight:800}
.gv-sub.ligado{color:#22c55e}.gv-sub.desligado{color:#fb7185}
.gv-sub.pos{color:#22c55e}.gv-sub.neg{color:#fb7185}
#gvConfigDetalhe{display:none;margin:2px 18px 8px 62px;padding:10px 12px;background:rgba(8,47,73,.35);border:1px solid rgba(56,189,248,.18);font-size:11.5px;color:#a9c6dc;line-height:1.9}
#gvConfigDetalhe.aberto{display:block}
#gvConfigDetalhe b{color:#fff}
.gv-rodape{margin-top:auto;border-top:1px solid rgba(56,189,248,.18);padding:16px 22px calc(18px + env(safe-area-inset-bottom))}
#gvRelogio{font-size:26px;font-weight:800;color:#fff;letter-spacing:1px;font-variant-numeric:tabular-nums;line-height:1.1}
#gvData{font-size:12.5px;color:#8fa9bd;margin-top:5px}
#gvNome{font-size:13.5px;color:#cbd5e1;margin-top:12px}
#gvSair{display:flex;align-items:center;gap:12px;background:none;border:none;padding:14px 0 0;font-family:inherit;font-size:15px;font-weight:600;color:#dbeafe;cursor:pointer}
#gvSair svg{color:#38bdf8}
#avisoReal{padding:3px 14px;font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#b45309;letter-spacing:.4px;background:rgba(4,16,26,.5)}
#aviso{display:none;padding:6px 14px;font-size:11px;color:#fecaca;background:rgba(127,29,29,.5)}
/* fita ticker */
#ticker{overflow:hidden;border-top:1px solid rgba(56,189,248,.14);border-bottom:1px solid rgba(56,189,248,.14);background:rgba(2,10,18,.72);padding:4px 0;white-space:nowrap}
#tickerTrilho{display:inline-flex;gap:34px;padding-right:34px;animation:rolar 46s linear infinite;will-change:transform}
@keyframes rolar{to{transform:translateX(-50%)}}
.tk{font-size:11.5px;color:#cbd5e1;letter-spacing:.6px}
.tk b{color:#fff;font-weight:700}
.tk .sobe{color:#22c55e}.tk .desce{color:#f43f5e}
/* palco: modulos + nucleo + linhas */
#palco{position:relative;width:100%;padding:8px 10px 2px;background-image:radial-gradient(rgba(125,211,252,.16) 1px,transparent 1.4px);background-size:44px 44px}
#linhas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
#linhas path{fill:none;stroke-width:1.4;opacity:.55;filter:drop-shadow(0 0 3px currentColor)}
#linhas path.ativa{opacity:1;stroke-width:2.2;stroke-dasharray:5 4;animation:fluxo 1s linear infinite}
@keyframes fluxo{to{stroke-dashoffset:-9}}
#linhas circle{filter:drop-shadow(0 0 4px currentColor)}
.modulos{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;position:relative;z-index:2;width:100%}
.modulo{position:relative;min-width:0;background:rgba(3,15,26,.88);border:1px solid rgba(125,211,252,.14);padding:5px 6px 6px;min-height:66px}
.modulo::before,.modulo::after{content:'';position:absolute;width:13px;height:13px;border-color:var(--c);border-style:solid}
.modulo::before{top:-1px;left:-1px;border-width:2.5px 0 0 2.5px}
.modulo::after{bottom:-1px;right:-1px;border-width:0 2.5px 2.5px 0}
.modulo .nome{color:var(--c);font-size:9.5px;line-height:1.15;font-weight:600;letter-spacing:0;min-height:21px;white-space:normal;overflow:visible;overflow-wrap:break-word}
.modulo .valor{color:#fff;font-size:11.5px;line-height:1.15;font-weight:800;margin-top:2px;min-height:14px;white-space:normal;overflow:visible;overflow-wrap:anywhere}
.modulo .sub{color:#7d99b0;font-size:8.5px;line-height:1.25;margin-top:1px;min-height:20px;white-space:normal;overflow:visible;overflow-wrap:break-word}
.modulo.posicionado{box-shadow:0 0 16px -2px var(--c),inset 0 0 18px -10px var(--c)}
#nucleoCaixa{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;padding:4px 0 0}
.nucleo{position:relative;width:min(44vw,188px);aspect-ratio:1;margin:0 auto;flex:none}
@media(max-height:800px){.nucleo{width:min(40vw,172px)}}
@media(max-height:700px){.nucleo{width:min(36vw,156px)}.modulo{min-height:62px}}
.anel{position:absolute;border-radius:50%}
.anelTicks{inset:0;border:2px dashed rgba(56,189,248,.75);box-shadow:0 0 42px rgba(14,165,233,.5),inset 0 0 42px rgba(14,165,233,.35);animation:girar 26s linear infinite}
.anelTicks2{inset:5.5%;border:7px dotted rgba(251,191,36,.55);animation:girarRev 34s linear infinite}
.anelFino{inset:12.5%;border:1.5px solid rgba(34,211,238,.8);box-shadow:0 0 26px rgba(34,211,238,.55),inset 0 0 30px rgba(34,211,238,.3);animation:girar 18s linear infinite}
.anelFino2{inset:18.5%;border:1px dashed rgba(125,211,252,.5);animation:girarRev 22s linear infinite}
@keyframes girar{to{transform:rotate(360deg)}}
@keyframes girarRev{to{transform:rotate(-360deg)}}
.centro{position:absolute;inset:23%;border-radius:50%;background:radial-gradient(circle at 50% 40%,#0c3d5c 0%,#06283f 52%,#03141f 100%);border:1px solid rgba(56,189,248,.65);box-shadow:inset 0 0 44px rgba(14,165,233,.45),0 0 34px rgba(14,165,233,.4);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px;animation:pulso 2.8s ease-in-out infinite;background-image:radial-gradient(rgba(186,230,253,.5) 1px,transparent 1.6px),radial-gradient(rgba(56,189,248,.35) 1px,transparent 1.6px);background-size:34px 34px,22px 22px;background-position:4px 8px,14px 2px}
@keyframes pulso{50%{box-shadow:inset 0 0 54px rgba(14,165,233,.65),0 0 48px rgba(14,165,233,.6)}}
#nucleoEstado{font-weight:800;letter-spacing:2px;font-size:clamp(12px,3.6vw,16px);color:#fff;text-shadow:0 0 14px rgba(56,189,248,.9)}
#nucleoDetalhe{font-size:9.5px;color:#9fc6de;margin-top:4px;line-height:1.45;word-break:break-word}
.nucleo.posicao .centro{border-color:rgba(52,211,153,.85)}
.nucleo.posicao #nucleoEstado{color:#a7f3d0;text-shadow:0 0 14px rgba(52,211,153,.9)}
.nucleo.pausado .anel,.nucleo.pausado .centro{animation:none;opacity:.45}
#climaBtc{font-size:10px;color:#8fb3cc;letter-spacing:1px;margin-top:2px}
#climaBtc b{color:#eaf7ff}
/* barra de sessao */
#sessao{display:flex;align-items:center;gap:10px;width:100%;padding:7px 14px;background:rgba(6,28,42,.72);border-top:1px solid rgba(56,189,248,.18);border-bottom:1px solid rgba(56,189,248,.18);margin-top:4px}
#sessao .relogio{width:20px;height:20px;border:2.5px solid #38bdf8;border-radius:50%;position:relative;flex:none;box-shadow:0 0 12px rgba(56,189,248,.5)}
#sessao .relogio::before{content:'';position:absolute;left:50%;top:50%;width:2.5px;height:9px;background:#38bdf8;transform:translate(-50%,-100%)}
#sessao .relogio::after{content:'';position:absolute;left:50%;top:50%;width:7px;height:2.5px;background:#38bdf8;transform:translateY(-50%)}
#sessaoTexto{font-size:13px;min-width:0;font-weight:600;color:#f1f8fd}
#sessaoContagem{margin-left:auto;font-size:15px;flex:none;font-weight:700;color:#fff;font-variant-numeric:tabular-nums;letter-spacing:1px}
/* abas */
.abas{display:flex;width:100%;border-bottom:1px solid rgba(56,189,248,.18);background:rgba(3,13,22,.6)}
.aba{flex:1;min-width:0;background:none;border:none;border-bottom:3px solid transparent;padding:8px 4px 6px;font-family:inherit;font-size:13.5px;font-weight:600;color:#8fa9bd;cursor:pointer}
.aba.ativa{color:#fff;border-bottom-color:#f59e0b}
.painel{display:none;padding:14px 14px 8px}
.painel.ativo{display:block}
.titulo-secao{font-size:11px;font-weight:800;letter-spacing:3.5px;color:#38bdf8;margin:0 0 8px}
#diaPnlGrande{font-size:32px;font-weight:800;color:#fff;line-height:1.1}
#diaMetaTexto{color:#9db4c6;font-size:13px;margin-top:6px}
#curvaDia{width:100%;height:96px;display:block;margin-top:10px}
#curvaVazia{color:#7d99b0;font-size:12px;text-align:center;padding:26px 0 8px}
.linha{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid rgba(125,211,252,.1);font-size:12px;color:#a9c6dc}
.linha:last-child{border-bottom:none}
.linha b{color:#fff;text-align:right}
.num-pos{color:#34d399}.num-neg{color:#fb7185}
.item{padding:8px 2px;border-bottom:1px solid rgba(125,211,252,.1);font-size:11.5px;color:#a9c6dc;line-height:1.5}
.item b{color:#fff}
.item .hora{color:#64748b;font-size:10.5px}
.vazio{color:#7d99b0;font-size:12px;padding:10px 0}
.rodape{text-align:center;font-size:9.5px;letter-spacing:2.5px;color:#4d6a82;padding:14px 0 4px}
/* botao gigante laranja fixo */
#btnPower{position:fixed;left:14px;right:14px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:552px;margin:0 auto;padding:15px 10px;background:linear-gradient(180deg,#fbbf24,#f59e0b);color:#1a1002;border:none;font-family:inherit;font-size:15px;font-weight:800;letter-spacing:3px;cursor:pointer;z-index:50;clip-path:polygon(20px 0,100% 0,100% calc(100% - 20px),calc(100% - 20px) 100%,0 100%,0 20px);box-shadow:0 10px 34px rgba(245,158,11,.35)}
#btnPower.off{background:linear-gradient(180deg,#334155,#1e293b);color:#e2e8f0;box-shadow:0 10px 30px rgba(0,0,0,.5)}
</style></head>
`;
const PAINEL_CORPO = `<body>
<div id="login">
  <img class="logo-login" src="${LOGO_ONYX_AI}" alt="Logo ONYX AI">
  <h1>ONYX<span> AI</span></h1>
  <p>ONYX AI v4.3.2 · MATRIXGOLD · acesso restrito</p>
  <input id="token" type="password" placeholder="token de acesso" onkeydown="if(event.key==='Enter')entrar()">
  <button id="btnEntrar" onclick="entrar()">ENTRAR</button>
</div>
<div id="app">
  <div id="topo">
    <button id="btnMenu" onclick="alternarMenu()" aria-label="menu">☰</button>
    <button id="seloModo" onclick="alternarModo()">DEMO</button>
    <span class="led" id="ledModo"></span>
    <div id="saldoCaixa">
      <div class="rotulo" id="saldoRotulo">SALDO · P&amp;L</div>
      <div id="saldoValor">US$ —</div>
    </div>
  </div>
  <div id="gavetaFundo" onclick="fecharMenu()"></div>
  <nav id="menuGaveta" aria-label="menu">
    <div class="gv-topo">
      <img class="gv-logo" src="${LOGO_ONYX_AI}" alt="Logo ONYX AI">
      <div>
        <div class="gv-marca">ONYX<span> AI</span></div>
        <div class="gv-versao">MATRIXGOLD · v4.3.2</div>
      </div>
    </div>
    <div class="gv-itens">
      <button class="gv-item" onclick="fecharMenu()">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.8 5.8a9 9 0 0 0 0 12.4M18.2 5.8a9 9 0 0 1 0 12.4"/></svg>
        <span><span class="gv-titulo">Painel</span><span class="gv-sub" id="gvPainelSub">—</span></span>
      </button>
      <button class="gv-item destaque" onclick="fecharMenu()">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>
        <span><span class="gv-titulo">Resumo diário</span><span class="gv-sub" id="gvResumoSub">21h · em --:--:--</span></span>
      </button>
      <button class="gv-item" onclick="irParaAba('Ordens')">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 5.5 1.4 1.4L7.5 4.3M3.5 11.5l1.4 1.4 2.6-2.6M3.5 17.5l1.4 1.4 2.6-2.6"/></svg>
        <span><span class="gv-titulo">Ordens</span><span class="gv-sub" id="gvOrdensSub">—</span></span>
      </button>
      <button class="gv-item" onclick="irParaAba('Hoje')">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/></svg>
        <span><span class="gv-titulo">Resultado</span><span class="gv-sub" id="gvResultadoSub">—</span></span>
      </button>
      <button class="gv-item" onclick="irParaAba('Atividade')">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 10h16M15.5 15h.01"/></svg>
        <span><span class="gv-titulo">Gerenciamento</span><span class="gv-sub" id="gvGerencSub">—</span></span>
      </button>
      <button class="gv-item" onclick="alternarConfig()">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2.2"/><circle cx="9" cy="16" r="2.2"/></svg>
        <span><span class="gv-titulo">Configurações</span><span class="gv-sub" id="gvConfigSub">DEMO · radar —</span></span>
      </button>
      <div id="gvConfigDetalhe">
        <div>Modo <b id="menuModo">DEMO · SIMULADO</b> · Ciclos <b id="menuCiclos">—</b></div>
        <div>Placar <b id="menuWl">—</b></div>
        <div>Radar <b id="menuRadar">—</b> · Ciclo <b id="menuCiclo">—</b></div>
        <div>ONYX AI v4.3.2 · OKX spot · estratégias testadas em backtest · sem binárias, sem gale</div>
      </div>
    </div>
    <div class="gv-rodape">
      <div id="gvRelogio">--:--:--</div>
      <div id="gvData">—</div>
      <div id="gvNome">Gleydsön</div>
      <button id="gvSair" onclick="sair()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/><path d="m16 8 4 4-4 4M20 12H10"/></svg>
        Sair
      </button>
    </div>
  </nav>
  <div id="avisoReal">Travas do REAL ativas · DEMO é o padrão.</div>
  <div id="aviso"></div>
  <div id="ticker"><div id="tickerTrilho"><span class="tk">varredura do radar em andamento…</span></div></div>

  <div id="palco">
    <svg id="linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
    <div class="modulos" id="modulosTopo"></div>
    <div id="nucleoCaixa">
      <div class="nucleo" id="nucleo">
        <div class="anel anelTicks"></div>
        <div class="anel anelTicks2"></div>
        <div class="anel anelFino"></div>
        <div class="anel anelFino2"></div>
        <div class="centro"><div id="nucleoEstado">ANALISANDO</div><div id="nucleoDetalhe">varredura em andamento…</div></div>
      </div>
      <div id="climaBtc">clima do BTC (1h): <b>—</b></div>
    </div>
    <div class="modulos" id="modulosBaixo"></div>
  </div>

  <div id="sessao">
    <div class="relogio"></div>
    <div id="sessaoTexto">Resumo diário às 21h</div>
    <div id="sessaoContagem">--:--:--</div>
  </div>

  <div class="abas">
    <button class="aba ativa" id="abaHoje" onclick="mostrarAba('Hoje')">Hoje</button>
    <button class="aba" id="abaOrdens" onclick="mostrarAba('Ordens')">Ordens</button>
    <button class="aba" id="abaAtividade" onclick="mostrarAba('Atividade')">Atividade</button>
  </div>

  <div id="conteudoAbas">
  <div class="painel ativo" id="painelHoje">
    <p class="titulo-secao">RESULTADO DE HOJE</p>
    <div id="diaPnlGrande">US$ —</div>
    <div id="diaMetaTexto">—</div>
    <canvas id="curvaDia" width="520" height="118"></canvas>
    <div id="curvaVazia" style="display:none">A curva começa na primeira ordem do dia.</div>
    <div id="hojeDetalhes" style="margin-top:10px"></div>
  </div>
  <div class="painel" id="painelOrdens">
    <p class="titulo-secao">POSIÇÕES ABERTAS</p>
    <div id="ordensAbertas"><div class="vazio">nenhuma posição aberta</div></div>
    <p class="titulo-secao" style="margin-top:22px">HISTÓRICO</p>
    <div id="ordensHistorico"><div class="vazio">sem operações ainda</div></div>
  </div>
  <div class="painel" id="painelAtividade">
    <p class="titulo-secao">RADAR · MELHORES OPORTUNIDADES</p>
    <div id="atividadeRadar"><div class="vazio">varredura em andamento…</div></div>
    <p class="titulo-secao" style="margin-top:22px">LOGS</p>
    <div id="atividadeLogs"><div class="vazio">sem logs</div></div>
  </div>
  <div class="rodape" id="rodape">ONYX AI · OKX SPOT · DEMO</div>
  </div>
  <button id="btnPower" class="off" onclick="power()">⏻ LIGAR ROBÔ</button>
</div>
`;
const PAINEL_JSEXT = `<script>
var TOKEN = localStorage.getItem('mg_token') || '';
var estado = null;
function $(id){ return document.getElementById(id); }
function H(){ return { Authorization: TOKEN }; }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fmt(v){ v = Number(v); if(!isFinite(v)) return '--'; if(v>=1000) return v.toFixed(2); if(v>=1) return v.toFixed(4); return v.toFixed(6); }
function sinal(v){ return (v>=0?'+':''); }
function cor(v){ return v>=0 ? 'num-pos' : 'num-neg'; }
function moeda(v){ v = Number(v) || 0; var abs = Math.abs(v).toFixed(2).replace('.', ','); return (v < 0 ? '-US$ ' : 'US$ ') + abs; }
var NOMES = { MATRIX:'Fundo Duplo', VULCAN:'Pânico / Repique', FALCON:'Cruzamento EMA', KELTNER:'Keltner', TRIANGULO:'Triângulo', BANDEIRA:'Bandeira' };
function nomeLimpo(n){ return NOMES[n] || n; }

function entrar(){
  TOKEN = $('token').value.trim();
  var btn = $('btnEntrar');
  if(btn){ btn.disabled = true; btn.textContent = 'ENTRANDO...'; }
  function liberar(){ if(btn){ btn.disabled = false; btn.textContent = 'ENTRAR'; } }
  // Login leve: /api/login so confere a senha; o estado carrega depois.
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
    $('app').classList.add('aberto');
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
  ['Hoje','Ordens','Atividade'].forEach(function(a){
    $('aba'+a).classList.toggle('ativa', a===n);
    $('painel'+a).classList.toggle('ativo', a===n);
  });
  var c = $('conteudoAbas'); if(c) c.scrollTop = 0;
}
function alternarMenu(){
  var aberta = $('menuGaveta').classList.contains('aberta');
  if(aberta){ fecharMenu(); return; }
  $('menuGaveta').classList.add('aberta');
  $('gavetaFundo').classList.add('aberta');
  pintarRelogioGaveta();
  if(estado) pintarGaveta(estado);
}
function fecharMenu(){
  $('menuGaveta').classList.remove('aberta');
  $('gavetaFundo').classList.remove('aberta');
}
function irParaAba(n){ fecharMenu(); mostrarAba(n); }
function alternarConfig(){ $('gvConfigDetalhe').classList.toggle('aberto'); }
function sair(){
  localStorage.removeItem('mg_token');
  TOKEN = '';
  estado = null;
  fecharMenu();
  $('app').classList.remove('aberto');
  $('token').value = '';
  $('login').style.display = '';
}
function moedaSinal(v){ v = Number(v) || 0; return (v >= 0 ? '+' : '') + moeda(v); }
function pintarGaveta(s){
  var painel = $('gvPainelSub');
  painel.textContent = s.botLigado ? 'ligado' : 'desligado';
  painel.className = 'gv-sub ' + (s.botLigado ? 'ligado' : 'desligado');
  var abertas = (s.fichas || []).filter(function(f){ return f.posicao; }).length;
  $('gvOrdensSub').textContent = abertas + (abertas === 1 ? ' posição aberta' : ' posições abertas') +
    ' · ' + ((s.wins || 0) + (s.losses || 0)) + ' trades';
  var pnlDia = (s.dia && s.dia.pnl) || 0;
  var res = $('gvResultadoSub');
  res.textContent = moedaSinal(pnlDia) + ' hoje';
  res.className = 'gv-sub ' + (pnlDia >= 0 ? 'pos' : 'neg');
  var stakeTotal = (s.fichas || []).filter(function(f){ return !f.desligada; }).reduce(function(a, f){ return a + (Number(f.usdt) || 0); }, 0);
  var tr = s.travasReal || {};
  $('gvGerencSub').textContent = 'risco ' + moeda(stakeTotal) + '/ciclo · REAL máx ' +
    moeda(tr.stakeMax || 1) + '/trade · perda máx ' + moeda(tr.perdaDiaMax || 2) + '/dia';
  var g = s.gerenciamento || {};
  $('gvConfigSub').textContent = (s.modoReal ? 'REAL' : 'DEMO') +
    (g.radarPares ? ' · radar ' + g.radarPares + ' pares' : '');
  $('menuModo').textContent = s.modoReal ? 'REAL · DINHEIRO DE VERDADE' : 'DEMO · SIMULADO';
  $('menuCiclos').textContent = s.ciclos;
  $('menuWl').textContent = s.wins + 'W/' + s.losses + 'L · ' + moeda(s.realizado);
  $('menuRadar').textContent = g.radarPares ? (g.radarPares + ' pares USDT') : '—';
  $('menuCiclo').textContent = g.cicloMin ? (g.cicloMin + ' min') : '—';
}
function pintarRelogioGaveta(){
  var rel = $('gvRelogio'), dat = $('gvData');
  if(!rel || !dat) return;
  var agora = new Date();
  rel.textContent = new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Fortaleza',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false }).format(agora);
  dat.textContent = new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Fortaleza',
    weekday:'long', day:'numeric', month:'long' }).format(agora);
}
function alternarModo(){ irModo(!(estado && estado.modoReal)); }
function irModo(real){
  if(estado && estado.modoReal === real) return;
  if(real && !confirm('ATIVAR MODO REAL? Dinheiro de verdade na OKX, com travas: stake maximo, kill-switch diario e stop na corretora. Confirmar?')) return;
  var h = { 'Content-Type':'application/json', Authorization: TOKEN };
  fetch('/api/modo', { method:'POST', headers:h, body: JSON.stringify({ real: real }) })
    .then(function(r){ return r.json(); })
    .then(function(res){
      if(res.precisaForcar){
        if(confirm(res.erro || 'Confirmar de novo a ativacao do MODO REAL?')){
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
  var selo = $('seloModo');
  selo.textContent = s.modoReal ? 'REAL' : 'DEMO';
  selo.className = s.modoReal ? 'real' : '';
  $('ledModo').className = 'led' + (s.modoReal ? ' real' : (s.botLigado ? '' : ' off'));
  if(s.saldoReal && s.saldoReal.usdt != null){
    $('saldoRotulo').textContent = 'SALDO REAL · USDT';
    $('saldoValor').textContent = moeda(s.saldoReal.usdt);
  } else {
    $('saldoRotulo').textContent = 'SALDO · P&L DEMO';
    $('saldoValor').textContent = moeda(s.realizado);
  }
  var tr = s.travasReal || {};
  $('avisoReal').textContent = tr.killSwitch
    ? '🛑 Kill-switch REAL ativo: perda do dia no limite — compras reais desligadas hoje.'
    : 'Travas REAL: máx ' + moeda(tr.stakeMax || 1) + '/trade · ' +
      moeda(tr.perdaDiaMax || 2) + '/dia · stop na OKX · DEMO padrão';
  pintarGaveta(s);
  var bp = $('btnPower');
  bp.className = s.botLigado ? '' : 'off';
  bp.textContent = s.botLigado ? '⏻ DESLIGAR ROBÔ' : '⏻ LIGAR ROBÔ';
  var av = $('aviso');
  if(s.modoReal){ av.style.display='block'; av.textContent='MODO REAL ATIVO — operando com dinheiro de verdade.'; }
  else av.style.display='none';
  $('rodape').textContent = 'ONYX AI · OKX SPOT · ' + (s.modoReal ? 'REAL' : 'DEMO') + ' · CICLO ' + s.ciclos;
}
function pintarTicker(s){
  var lista = (s.radar || []).slice(0, 20);
  if(!lista.length) return;
  var itens = lista.map(function(m){
    var v = m.variacao1h;
    var seta = (v == null) ? '' : (v >= 0
      ? ' <span class="sobe">▲' + Number(v).toFixed(2) + '%</span>'
      : ' <span class="desce">▼' + Math.abs(Number(v)).toFixed(2) + '%</span>');
    return '<span class="tk">' + esc(String(m.par).replace('-USDT', '/USDT')) +
      ' <b>' + fmt(m.preco) + '</b>' + seta + '</span>';
  }).join('');
  $('tickerTrilho').innerHTML = itens + itens;
}
// Os 8 modulos ao redor do nucleo (4 em cima, 4 embaixo), cada um com
// cor propria e linha brilhante ate o nucleo — igual a foto.
var MODULOS = [
  { chave:'MATRIX',    nome:'Fundo Duplo',    cor:'#38bdf8', cima:true },
  { chave:'TRIANGULO', nome:'Triângulo',      cor:'#a78bfa', cima:true },
  { chave:'BANDEIRA',  nome:'Bandeira',       cor:'#fbbf24', cima:true },
  { chave:'KELTNER',   nome:'Keltner',        cor:'#fb7185', cima:true },
  { chave:'VULCAN',    nome:'Pânico/Repique', cor:'#f472b6', cima:false },
  { chave:'FILTRO',    nome:'Filtro',         cor:'#60a5fa', cima:false },
  { chave:'TOPO',      nome:'Topo Duplo',     cor:'#fb923c', cima:false },
  { chave:'GESTAO',    nome:'Gestão',         cor:'#a3e635', cima:false }
];
function dadosModulo(mod, s){
  var fichas = s.fichas || [];
  var ia = null;
  fichas.forEach(function(f){ if(f.nome === mod.chave) ia = f; });
  var pv = s.porteiro || {};
  if(mod.chave === 'FILTRO'){
    return { valor: (pv.vetos || 0) + ' vetos', sub: pv.ultimoVeto ? esc(pv.ultimoVeto.par) : 'vigiando', ativa:false };
  }
  if(mod.chave === 'TOPO'){
    return { valor: (pv.vigiaVetos || 0) + ' vetos', sub: pv.ultimoVetoVigia ? esc(pv.ultimoVetoVigia.par) : 'vigiando', ativa:false };
  }
  if(mod.chave === 'GESTAO'){
    var dia = s.dia || {};
    var stakeTotal = fichas.filter(function(f){ return !f.desligada; }).reduce(function(a, f){ return a + (Number(f.usdt) || 0); }, 0);
    return { valor: 'US$ ' + stakeTotal.toFixed(2).replace('.', ','),
             sub: (dia.meta && dia.meta > 0) ? ('meta ' + moeda(dia.meta)) : 'stake/ciclo', ativa:false };
  }
  if(!ia) return { valor:'—', sub:'', ativa:false };
  if(ia.posicao){
    return { valor: esc(String(ia.posicao.par).replace('-USDT', '')),
             sub: sinal(ia.posicao.varPct) + Number(ia.posicao.varPct).toFixed(2) + '% · ' + ia.wins + 'W/' + ia.losses + 'L',
             ativa:true };
  }
  if(ia.desligada) return { valor:'DESLIGADA', sub: ia.wins + 'W/' + ia.losses + 'L', ativa:false };
  if(ia.pausado) return { valor:'PAUSADA', sub: ia.wins + 'W/' + ia.losses + 'L', ativa:false };
  return { valor:'CAÇANDO', sub: ia.wins + 'W/' + ia.losses + 'L · ' + sinal(ia.realizado) + Number(ia.realizado).toFixed(2), ativa:false };
}
function pintarModulos(s){
  var cima = '', baixo = '';
  MODULOS.forEach(function(mod){
    var d = dadosModulo(mod, s);
    var html = '<div class="modulo' + (d.ativa ? ' posicionado' : '') + '" style="--c:' + mod.cor + '">' +
      '<div class="nome">' + esc(mod.nome).replace('/', '/<wbr>') + '</div>' +
      '<div class="valor">' + d.valor + '</div>' +
      '<div class="sub">' + d.sub + '</div></div>';
    if(mod.cima) cima += html; else baixo += html;
  });
  $('modulosTopo').innerHTML = cima;
  $('modulosBaixo').innerHTML = baixo;
  pintarLinhas(s);
}
function pintarLinhas(s){
  // Linhas brilhantes modulo -> nucleo (SVG sobre o palco, coords em %).
  var xs = [12.5, 37.5, 62.5, 87.5];
  var svg = '';
  MODULOS.forEach(function(mod, i){
    var x = xs[i % 4];
    var d = dadosModulo(mod, s);
    var yMod = mod.cima ? 13 : 87;
    var yMeio = mod.cima ? 26 : 74;
    // ponto na borda do nucleo, na direcao do modulo
    var dx = x - 50, dy = (mod.cima ? -1 : 1);
    var dist = Math.sqrt(dx * dx + 900);
    var xNuc = 50 + dx / dist * 17;
    var yNuc = 50 + dy * 30 / dist * 17;
    var caminho = 'M ' + x + ' ' + yMod + ' L ' + x + ' ' + yMeio + ' L ' + xNuc.toFixed(1) + ' ' + yNuc.toFixed(1);
    svg += '<path d="' + caminho + '" stroke="' + mod.cor + '" color="' + mod.cor + '"' +
      (d.ativa ? ' class="ativa"' : '') + ' vector-effect="non-scaling-stroke"/>';
    // pontos de luz ao longo da linha, como na foto
    [0.3, 0.55, 0.8].forEach(function(t){
      var px = x + (xNuc - x) * t;
      var py = yMeio + (yNuc - yMeio) * t;
      svg += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="0.55" fill="' + mod.cor + '" color="' + mod.cor + '"/>';
    });
  });
  $('linhas').innerHTML = svg;
}
function pintarNucleo(s){
  var abertas = (s.fichas || []).filter(function(f){ return f.posicao; });
  var nuc = $('nucleo');
  if(!s.botLigado){
    nuc.className = 'nucleo pausado';
    $('nucleoEstado').textContent = 'PAUSADO';
    $('nucleoDetalhe').textContent = 'robô desligado pelo painel';
  } else if(abertas.length){
    nuc.className = 'nucleo posicao';
    $('nucleoEstado').textContent = 'EM POSIÇÃO';
    $('nucleoDetalhe').textContent = abertas.map(function(f){
      return nomeLimpo(f.nome) + ' · ' + f.posicao.par + ' ' + sinal(f.posicao.varPct) + Number(f.posicao.varPct).toFixed(2) + '%';
    }).join('  |  ');
  } else {
    nuc.className = 'nucleo';
    $('nucleoEstado').textContent = 'ANALISANDO';
    $('nucleoDetalhe').textContent = s.melhor
      ? ('melhor: ' + s.melhor.par + ' · nota ' + s.melhor.score)
      : 'varredura do radar em andamento…';
  }
  var pv = s.porteiro || {};
  $('climaBtc').innerHTML = 'clima do BTC (1h): <b>' +
    (pv.btc1h == null ? '—' : sinal(pv.btc1h) + Number(pv.btc1h).toFixed(2) + '%') + '</b>';
}
function pintarHoje(s){
  var dia = s.dia || {};
  var abertas = (s.fichas || []).filter(function(f){ return f.posicao; });
  var grande = $('diaPnlGrande');
  grande.textContent = moeda(dia.pnl || 0);
  grande.style.color = (dia.pnl || 0) >= 0 ? '#fff' : '#fb7185';
  if(dia.meta && dia.meta > 0){
    var falta = dia.meta - (dia.pnl || 0);
    $('diaMetaTexto').textContent = falta > 0
      ? ('Faltam ' + moeda(falta) + ' para a meta')
      : 'Meta do dia batida 🎉';
  } else {
    $('diaMetaTexto').textContent = 'Meta do dia desligada (META_DIA_USDT)';
  }
  pintarCurva(dia.curva || []);
  var st = s.estatisticas || {};
  var g = s.gerenciamento || {};
  function linha(rotulo, valor){ return '<div class="linha"><span>' + rotulo + '</span><b>' + valor + '</b></div>'; }
  function num(v){ return v == null ? '—' : sinal(v) + Number(v).toFixed(4) + ' USDT'; }
  $('hojeDetalhes').innerHTML =
    linha('Wins / Losses hoje', (dia.wins || 0) + 'W / ' + (dia.losses || 0) + 'L') +
    linha('Posições abertas', abertas.length) +
    linha('Placar total', s.wins + 'W / ' + s.losses + 'L · ' + moeda(s.realizado)) +
    linha('Expectancy / trade', num(st.expectancy)) +
    linha('Ganho médio / Perda média', num(st.ganhoMedio) + ' / ' + num(st.perdaMedia)) +
    linha('Drawdown máximo', st.drawdownMax == null ? '—' : ('-' + Number(st.drawdownMax).toFixed(4) + ' USDT')) +
    linha('Trailing stop', g.trailingAtivaPct == null ? '—' : ('arma +' + g.trailingAtivaPct + '%, realiza -' + g.trailingQuedaPct + '% do topo')) +
    linha('Filtro de qualidade', g.volumeMin == null ? '—' : ('vol ≥ ' + Number(g.volumeMin).toLocaleString('pt-BR') + ' · spread ≤ ' + g.spreadMax + '%'));
}
function pintarCurva(curva){
  var cv = $('curvaDia');
  var vazia = $('curvaVazia');
  if(!cv) return;
  if(!curva.length){ cv.style.display = 'none'; vazia.style.display = 'block'; return; }
  cv.style.display = 'block'; vazia.style.display = 'none';
  var larg = cv.clientWidth || 520, alt = 118, dpr = window.devicePixelRatio || 1;
  if(cv.width !== Math.round(larg * dpr)){ cv.width = larg * dpr; cv.height = alt * dpr; }
  var ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, larg, alt);
  var pts = [{ t: curva[0].t, v: 0 }].concat(curva.map(function(p){ return { t: p.t, v: p.pnlAcum }; }));
  var min = 0, max = 0;
  pts.forEach(function(p){ if(p.v < min) min = p.v; if(p.v > max) max = p.v; });
  var amp = (max - min) || 1; min -= amp * 0.15; max += amp * 0.15; amp = max - min;
  function X(i){ return 8 + (larg - 16) * (pts.length === 1 ? 0.5 : i / (pts.length - 1)); }
  function Y(v){ return 8 + (max - v) / amp * (alt - 16); }
  ctx.strokeStyle = 'rgba(125,211,252,.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(larg, Y(0)); ctx.stroke();
  var ultimo = pts[pts.length - 1].v;
  var corLinha = ultimo >= 0 ? '#34d399' : '#fb7185';
  ctx.strokeStyle = corLinha; ctx.lineWidth = 2.4;
  ctx.shadowColor = corLinha; ctx.shadowBlur = 8;
  ctx.beginPath();
  pts.forEach(function(p, i){ if(i === 0) ctx.moveTo(X(i), Y(p.v)); else ctx.lineTo(X(i), Y(p.v)); });
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = corLinha;
  ctx.beginPath(); ctx.arc(X(pts.length - 1), Y(ultimo), 4, 0, 6.3); ctx.fill();
}
function pintarOrdensAbertas(s){
  var abertas = (s.fichas || []).filter(function(f){ return f.posicao; });
  if(!abertas.length){ $('ordensAbertas').innerHTML = '<div class="vazio">nenhuma posição aberta</div>'; return; }
  $('ordensAbertas').innerHTML = abertas.map(function(f){
    return '<div class="item"><b>' + esc(nomeLimpo(f.nome)) + '</b> · <b>' + esc(f.posicao.par) + '</b>' +
      ' <span class="' + cor(f.posicao.varPct) + '">' + sinal(f.posicao.varPct) + Number(f.posicao.varPct).toFixed(2) + '%</span><br>' +
      'entrada ' + fmt(f.posicao.entrada) + ' → atual ' + fmt(f.posicao.precoAtual) +
      ' · stake ' + Number(f.usdt).toFixed(2) + ' USDT' +
      (f.posicao.topoMaxPct != null ? ' · topo ' + sinal(f.posicao.topoMaxPct) + Number(f.posicao.topoMaxPct).toFixed(2) + '%' : '') +
      '</div>';
  }).join('');
}
function pintarAtividadeRadar(s){
  var lista = (s.radar || []).slice(0, 12);
  if(!lista.length){ $('atividadeRadar').innerHTML = '<div class="vazio">varredura em andamento…</div>'; return; }
  $('atividadeRadar').innerHTML = lista.map(function(m){
    var sinais = [];
    if(m.fundoDuplo) sinais.push('FUNDO DUPLO');
    if(m.triangulo) sinais.push('TRIÂNGULO');
    if(m.bandeira) sinais.push('BANDEIRA');
    if(m.keltner) sinais.push('KELTNER');
    if(m.vigiaTopo) sinais.push('TOPO DUPLO');
    return '<div class="item"><b>' + esc(m.par) + '</b> · ' + fmt(m.preco) +
      (m.variacao1h == null ? '' : ' <span class="' + cor(m.variacao1h) + '">' + sinal(m.variacao1h) + Number(m.variacao1h).toFixed(2) + '% 1h</span>') +
      '<br>Keltner ' + (m.keltner ? Number(m.keltner).toFixed(2) + '%' : '0') + ' · pânico ' + (m.vulcan || 0) + ' · RSI ' + (m.rsi != null ? Number(m.rsi).toFixed(0) : '--') +
      (sinais.length ? ' · <b>' + sinais.join(' · ') + '</b>' : '') + '</div>';
  }).join('');
}
function atualizar(){
  var ctrlA = ('AbortController' in window) ? new AbortController() : null;
  var timerA = ctrlA ? setTimeout(function(){ ctrlA.abort(); }, 10000) : null;
  var opA = { headers: H() }; if(ctrlA) opA.signal = ctrlA.signal;
  fetch('/api/state', opA).then(function(r){ return r.ok ? r.json() : null; }).then(function(s){
    if(timerA) clearTimeout(timerA);
    if(!s) return;
    estado = s;
    pintarTopo(s);
    pintarTicker(s);
    pintarModulos(s);
    pintarNucleo(s);
    pintarHoje(s);
    pintarOrdensAbertas(s);
    pintarAtividadeRadar(s);
  }).catch(function(){});
  fetch('/api/trades', { headers: H() }).then(function(r){ return r.ok ? r.json() : []; }).then(function(ts){
    if(!ts || !ts.length){ $('ordensHistorico').innerHTML = '<div class="vazio">sem operações ainda</div>'; return; }
    $('ordensHistorico').innerHTML = ts.map(function(t){
      var pnl = (t.pnl == null) ? '' : ' <span class="' + cor(t.pnl) + '">' + sinal(t.pnl) + Number(t.pnl).toFixed(4) + '</span>';
      return '<div class="item"><span class="hora">' + new Date(t.t).toLocaleTimeString('pt-BR') + '</span> ' +
        '<b>' + esc(nomeLimpo(t.nome || '—')) + '</b> ' + esc(t.tipo) + ' <b>' + esc(t.par) + '</b> @ ' + fmt(t.preco) + pnl +
        '<br>' + esc(t.motivo) +
        (t.topoMaxPct == null ? '' : ' · topo ' + sinal(t.topoMaxPct) + Number(t.topoMaxPct).toFixed(2) + '%') + '</div>';
    }).join('');
  }).catch(function(){});
  fetch('/api/logs', { headers: H() }).then(function(r){ return r.ok ? r.json() : []; }).then(function(ls){
    if(!ls || !ls.length){ $('atividadeLogs').innerHTML = '<div class="vazio">sem logs</div>'; return; }
    $('atividadeLogs').innerHTML = ls.map(function(l){
      return '<div class="item"><span class="hora">' + new Date(l.t).toLocaleTimeString('pt-BR') + '</span> ' +
        '<b>' + esc(l.nivel) + '</b> ' + esc(l.msg) + '</div>';
    }).join('');
  }).catch(function(){});
}
// Contagem regressiva ate o resumo das 21h (Fortaleza)
function pintarContagem(){
  var el = $('sessaoContagem');
  if(!el) return;
  var partes = new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Fortaleza',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false }).formatToParts(new Date());
  function campo(n){ var p = partes.filter(function(x){ return x.type === n; })[0]; return p ? Number(p.value) : 0; }
  var agoraSeg = campo('hour') * 3600 + campo('minute') * 60 + campo('second');
  var alvoSeg = 21 * 3600;
  var falta = alvoSeg - agoraSeg;
  if(falta < 0) falta += 24 * 3600;
  function dois(n){ return (n < 10 ? '0' : '') + n; }
  var faltaTxt = dois(Math.floor(falta / 3600)) + ':' + dois(Math.floor(falta % 3600 / 60)) + ':' + dois(falta % 60);
  el.textContent = faltaTxt;
  var gv = $('gvResumoSub');
  if(gv) gv.textContent = '21h · em ' + faltaTxt;
}
(function(){
  pintarContagem();
  pintarRelogioGaveta();
  setInterval(function(){ pintarContagem(); pintarRelogioGaveta(); }, 1000);
  if(TOKEN){
    fetch('/api/state', { headers: H() }).then(function(r){
      if(r.ok){
        $('login').style.display = 'none';
        $('app').classList.add('aberto');
        atualizar();
      }
    }).catch(function(){});
  }
})();
setInterval(function(){ if(TOKEN && $('app').classList.contains('aberto')) atualizar(); }, 5000);
</script></body></html>
`;
const PAINEL_HTML = PAINEL_HEAD + PAINEL_CORPO + PAINEL_JSEXT;

// v4.0.0 — RESULTADO DO DIA (card do painel): vendas fechadas hoje
// no fuso de Fortaleza + meta opcional META_DIA_USDT (so exibicao).
function resultadoDoDia() {
  const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' });
  const hoje = fmtDia.format(new Date());
  const vendas = tradeHistory.filter(t => t.tipo === 'SELL' && t.pnl != null &&
    fmtDia.format(new Date(t.t)) === hoje);
  // v4.1.0: curva do P&L acumulado do dia (aba Hoje, linha simples)
  let acum = 0;
  const curva = vendas.slice().sort((a, b) => a.t - b.t)
    .map(t => { acum += t.pnl; return { t: t.t, pnlAcum: Number(acum.toFixed(6)) }; });
  return {
    pnl: Number(vendas.reduce((s, t) => s + t.pnl, 0).toFixed(6)),
    wins: vendas.filter(t => t.pnl > 0).length,
    losses: vendas.filter(t => t.pnl < 0).length,
    meta: CONFIG.META_DIA_USDT,
    curva,
  };
}

// v4.1.0: grafico de candles REMOVIDO a pedido do Gleydson.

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
      if (CHAVES_OK) buscarSaldoReal(false).catch(() => {}); // cache 30s, nao trava
      mandarJSON(res, 200, {
        botLigado: state.botLigado, chavesOk: state.chavesOk, modoReal: state.modoReal,
        ciclos: state.ciclos, realizado: state.realizado, wins: state.wins,
        losses: state.losses, melhor: state.melhor,
        radar: state.radar.slice(0, 40), fichas: TIME.map(fichaDoTime),
        porteiro: porteiroStats, serie: state.Serie.slice(-60),
        estatisticas: estatisticas(),
        dia: resultadoDoDia(), // v4.0.0: card Resultado do dia
        saldoReal: (CHAVES_OK && state.saldoReal) ? { usdt: state.saldoReal.usdt,
          disponivel: state.saldoReal.disponivel, erro: state.saldoReal.erro } : null,
        travasReal: { stakeMax: CONFIG.REAL_STAKE_MAX_USDT,
          perdaDiaMax: CONFIG.REAL_PERDA_DIA_MAX_USDT,
          perdaHoje: Number(perdaRealHoje().toFixed(4)),
          killSwitch: killSwitchRealAtivo(), confirmado: state.realConfirmado },
        gerenciamento: { // v4.0.0: card Gerenciamento/Sessoes
          cicloMin: CONFIG.CICLO_MS / 60000, radarPares: CONFIG.RADAR_PARES,
          trailingAtivaPct: CONFIG.TRAILING_ATIVA_PCT,
          trailingQuedaPct: CONFIG.TRAILING_QUEDA_PCT,
          cooldownMin: CONFIG.COOLDOWN_STOP_MIN,
          volumeMin: CONFIG.PORTEIRO_VOLUME_MIN,
          spreadMax: CONFIG.PORTEIRO_SPREAD_MAX,
        },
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
      const temPosReal = TIME.some(i => i.posicao && i.posicao.modoReal);
      if (body.real === false && temPosReal) {
        mandarJSON(res, 409, { erro: 'Há posição REAL aberta — feche antes de voltar pro DEMO.' });
        return;
      }
      // confirmacao dupla SEMPRE pra ligar o real
      if (body.real === true && body.forcar !== true) {
        mandarJSON(res, 409, { precisaForcar: true,
          erro: temPos ? 'Há posições abertas — serão encerradas antes da troca. Confirme de novo.'
                       : 'Confirmar ativação do MODO REAL com dinheiro de verdade?' });
        return;
      }
      if (body.real === true && temPos && !temPosReal) {
        for (const ia of TIME) {
          if (!ia.posicao) continue;
          const c = radarCloses.get(ia.posicao.par);
          const preco = (c && c.length) ? c[c.length - 1] : ia.posicao.entrada;
          try { await fecharPosicao(ia, preco, 'encerrada na troca de modo'); }
          catch (e) { log('ERRO', ia.nome + ' ao encerrar: ' + e.message); }
        }
      }
      if (body.real === true && !CHAVES_OK) {
        mandarJSON(res, 400, { erro: 'Chaves OKX ausentes na Render — cadastre OKX_API_KEY / OKX_API_SECRET / OKX_API_PASSPHRASE no Environment e reinicie.' });
        return;
      }
      if (body.real === true) {
        const saldo = await buscarSaldoReal(true);
        if (!saldo || saldo.usdt == null) {
          mandarJSON(res, 400, { erro: 'Não consegui ler o saldo real na OKX (' +
            (saldo && saldo.erro ? saldo.erro : 'sem resposta') + ') — REAL não ativado. Confira as chaves/permissões.' });
          return;
        }
      }
      state.modoReal = Boolean(body.real);
      state.realConfirmado = state.modoReal;
      log('WARN', state.modoReal
        ? '🔴 MODO REAL ATIVADO pelo painel (confirmacao dupla) — stake max ' + CONFIG.REAL_STAKE_MAX_USDT + ' USDT/trade, kill-switch ' + CONFIG.REAL_PERDA_DIA_MAX_USDT + ' USDT/dia'
        : '🎮 MODO SIMULADO reativado pelo painel');
      if (typeof notificar === 'function') notificar(state.modoReal
        ? '🔴 MODO REAL ATIVADO no painel — dinheiro de verdade, stake max ' + CONFIG.REAL_STAKE_MAX_USDT + ' USDT/trade'
        : '🎮 Modo DEMO reativado no painel').catch(() => {});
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
        '&text=' + encodeURIComponent('🤖 ONYX AI · ' + msg) + '&apikey=' + ZAP_KEY);
      if (!r.ok) log('AVISO', 'WhatsApp respondeu HTTP ' + r.status);
    } catch (e) { log('AVISO', 'WhatsApp falhou: ' + e.message); }
  }
  if (TEM_TG) {
    try {
      const r = await fetchComTimeout('https://api.telegram.org/bot' + TG_TOKEN + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: TG_CHAT, text: '🤖 ONYX AI · ' + msg })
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
            ((ia.nome === 'MATRIX' && !CONFIG.MATRIX_ATIVA) || (ia.nome === 'KELTNER' && !CONFIG.KELTNER_ATIVA) ? ' · desligada' : '') +
            (ia.nome === 'FALCON' && !CONFIG.FALCON_ATIVO ? ' · aposentado' : '');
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
