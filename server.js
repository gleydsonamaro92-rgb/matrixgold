// ═══════════════════════════════════════════════════════════
//  ONYX AI v4.5.2 — server.js
//  v4.5.2: ROLAGEM DA PAGINA INTEIRA — topo/ticker/modulos/nucleo/
//  sessao/abas/conteudo rolam juntos numa unica area (#app); so o
//  botao LIGAR/DESLIGAR ROBO fica fixo no rodape (gaveta e planilha
//  seguem fixas por cima). Trocar de aba alinha as abas no topo da
//  rolagem. Gesto vertical rola a pagina mesmo sobre o grafico;
//  horizontal sobre o grafico move as velas. So CSS/JS do painel;
//  motor/estrategias/VULCAN/travas/memoria/Telegram/PWA INTOCADOS.
//  v4.5.1: GRAFICO CABE E ROLA NO IPHONE — espacador interno no
//  fim da area rolavel (o Safari ignora o padding-bottom do
//  conteiner de rolagem e o grafico ficava atras do botao fixo),
//  canvas mais baixo (204px; 184px em tela baixa), rotulos de
//  entrada (esquerda) e preco atual (direita) com fundo discreto
//  e separacao vertical minima, e gesto no grafico decidido pela
//  direcao: horizontal move velas, vertical rola a aba.
//  So CSS/JS do grafico; motor/estrategias/VULCAN/travas/
//  memoria/Telegram/PWA INTOCADOS.
//  v4.5.0: GRAFICO DE CANDLES AO VIVO na aba Hoje, no lugar da
//  linha verde da curva do dia (planilha diaria continua). Candles
//  reais da OKX publica (200 velas, cache curto de 8s, timeout 5s,
//  rota autenticada /api/grafico), cores OKX (alta #A3E635, baixa
//  #F6468B), par da posicao aberta mais recente por padrao + chips
//  (posicoes/melhor oportunidade/BTC), timeframes 1m/5m/15m/1h,
//  marcacoes de entrada/saida das IAs, linhas de entrada/preco
//  atual e pan por toque/mouse com botao voltar ao vivo. Sem
//  pinch-zoom nesta versao. Motor/estrategias/VULCAN/travas/
//  memoria/Telegram/PWA/enquadramento iPhone INTOCADOS.
//  v4.4.2: ENQUADRAMENTO NO IPHONE (app tela de inicio + Safari) —
//  fundo escuro no html/body (nunca faixa branca), safe-area no
//  topo/gaveta/login, altura 100vh->100dvh com fallback, input do
//  login em 16px (iOS nao da zoom automatico ao tocar no campo,
//  zoom que ficava preso e cortava o cabecalho) e
//  text-size-adjust/overscroll travados. So CSS do painel.
//  v4.4.1: PLANILHA DIARIA CABE NO IPHONE — tabela com layout
//  fixo e colunas proporcionais (27/21/13/19,5/19,5%), fontes e
//  paddings menores, selo HOJE na linha do dia da semana e mini
//  so com o % de acerto: DIA/W-L/TRADES/P&L/ACUMULADO inteiros
//  em 360-430px, sem rolagem lateral e sem cortar a direita.
//  So CSS/HTML da planilha; motor/estrategias/travas/memoria/
//  placar/PWA INTOCADOS.
//  v4.4.0: PLANILHA DIARIA no menu lateral — desempenho por dia
//  (data/W-L/P&L/trades/winrate/acumulado) derivado do historico
//  persistido, agrupado em America/Fortaleza. So dias com fechamento
//  (+ hoje em destaque); resumo de dias +/-, melhor/pior e media.
//  Motor/estrategias/travas/memoria/placar/PWA INTOCADOS.
//  v4.3.3: APP INSTALAVEL na tela de inicio do iPhone — manifesto
//  PWA (ONYX AI, standalone), apple-touch-icon PNG 180x180,
//  icones 192 PNG/512 WebP publicos servidos pelo proprio
//  servidor e metas Apple no head. Painel/API seguem protegidos;
//  motor/estrategias/travas/memoria/placar INTOCADOS.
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
log('INFO', 'ONYX AI v4.5.2 — painel fiel a foto (modulos ao redor do nucleo) no ar: ' + TIME.map(i => i.nome).join(' · '));
log('INFO', 'Chaves OKX: ' + (CHAVES_OK ? 'cadastradas — travas do REAL ativas (stake max ' + CONFIG.REAL_STAKE_MAX_USDT + ' USDT, perda dia max ' + CONFIG.REAL_PERDA_DIA_MAX_USDT + ' USDT, stop algo na OKX); DEMO continua padrao' : 'ausentes — operando em DEMO (SIMULADO)'));
log('INFO', 'Estrategias v4.5.2: KELTNER ' + (CONFIG.KELTNER_ATIVA ? 'ATIVA no lugar do FALCON (EMA20+' + CONFIG.KELTNER_MULT + 'xATR14, preco>EMA50)' : 'DESLIGADA (KELTNER_ATIVA=0)') +
            ' · FALCON ' + (CONFIG.FALCON_ATIVO ? 'reativado (FALCON_ATIVO=1)' : 'aposentado (placar historico preservado)') +
            ' · MATRIX FUNDO DUPLO ' + (CONFIG.MATRIX_ATIVA ? 'ativa' : 'DESLIGADA (MATRIX_ATIVA=0)') +
            ' · filtro 2o fundo mais alto ' + (CONFIG.MATRIX_FUNDO2_ALTO ? 'LIGADO' : 'desligado (MATRIX_FUNDO2_ALTO=0)') +
            ' · VIGIA DE TOPO ' + (CONFIG.VIGIA_TOPO_ATIVO ? 'ligado' : 'desligado'));
log('INFO', 'Modo: SIMULADO 🔒 (real só pelo painel, e cada restart volta pra cá) · Radar: ' +
            CONFIG.RADAR_PARES + ' moedas · ciclo ' + (CONFIG.CICLO_MS / 60000) + ' min' +
            ' · USDT por IA: ' + TIME.map(i => i.usdt).join('/'));
state.ultimaMsg = 'v4.5.2 no ar — primeira varredura em andamento…';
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

// v4.3.3: icones PWA/tela de inicio (publicos, so a logo).
const ICONE_180_PNG = Buffer.from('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', 'base64');
const ICONE_192_PNG = Buffer.from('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', 'base64');
const ICONE_512_WEBP = Buffer.from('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', 'base64');
const MANIFEST_ONYX = JSON.stringify({
  name: 'ONYX AI', short_name: 'ONYX AI', start_url: '/', scope: '/',
  display: 'standalone', orientation: 'portrait',
  background_color: '#02070d', theme_color: '#02070d',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.webp', sizes: '512x512', type: 'image/webp', purpose: 'any' },
    { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' }
  ]
});

const PAINEL_HEAD = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#02070d"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="ONYX AI"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><title>ONYX AI</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:100%;max-width:100%;height:100%;overflow:hidden;background:#02070d;overscroll-behavior:none;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{background:radial-gradient(700px 520px at 50% 300px,#0a2f47 0%,#051826 48%,#02070d 100%);color:#e6f2fa;font-family:'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;font-size:13px;background-color:#02070d;height:100vh;height:100dvh}
#app{width:100%;max-width:580px;margin:0 auto;overflow:hidden;background:#02070d;height:100vh;height:100dvh}
#login{background:rgba(6,24,38,.92);border:1px solid rgba(56,189,248,.4);border-radius:8px;padding:20px 24px 24px;max-width:400px;margin:calc(5dvh + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));max-height:calc(94dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));overflow-y:auto;text-align:center;box-shadow:0 0 60px rgba(34,211,238,.2)}
@media(min-width:440px){#login{margin:calc(5dvh + env(safe-area-inset-top)) auto calc(16px + env(safe-area-inset-bottom))}}
.logo-login{display:block;width:min(176px,58vw);aspect-ratio:1;object-fit:cover;margin:0 auto 12px;border-radius:18px;border:1px solid rgba(245,158,11,.38);box-shadow:0 0 34px rgba(245,158,11,.24),0 0 54px rgba(56,189,248,.16)}
#login h1{color:#fff;letter-spacing:5px;font-size:22px;margin:0 0 4px}
#login h1 span{color:#f59e0b}
#login p{color:#8fb3cc;font-size:12px;margin:0 0 16px}
#login input{width:100%;padding:13px;background:#020b14;border:1px solid rgba(125,211,252,.4);border-radius:6px;color:#fff;font-family:inherit;font-size:16px;text-align:center}
#login button{margin-top:12px;width:100%;padding:14px;background:linear-gradient(180deg,#fbbf24,#f59e0b);color:#1a1002;border:none;font-family:inherit;font-weight:900;letter-spacing:2px;cursor:pointer;clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px)}
#login button:disabled{opacity:.6}
#app{display:none}
/* v4.5.2: UMA rolagem so, a pagina inteira — topo, ticker, modulos,
   nucleo, sessao, abas e conteudo rolam juntos dentro do #app.
   So o botao LIGAR/DESLIGAR fica fixo (position:fixed); gaveta e
   planilha tambem sao fixas por cima e nao rolam com a pagina. */
#app.aberto{display:block;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none}
#app.aberto::-webkit-scrollbar{display:none}
#conteudoAbas{overflow:visible;padding-bottom:8px;position:relative;z-index:1}
/* v4.5.1: o Safari ignora/clipa o padding-bottom do conteiner de
   rolagem, entao a reserva do botao fixo (altura ~48px + bottom
   12px + safe-area) vai num espacador DENTRO do conteudo: o fim
   da aba rola inteiro acima do botao, com folga de ~24px. */
#espacoBotao{height:calc(84px + env(safe-area-inset-bottom));flex:none}
/* topo fino igual a foto */
#topo{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 14px 6px;background:rgba(4,16,26,.65)}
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
#gavetaFundo{position:fixed;inset:0;touch-action:none;background:rgba(0,4,10,.62);opacity:0;pointer-events:none;transition:opacity .25s;z-index:60}
#gavetaFundo.aberta{opacity:1;pointer-events:auto}
#menuGaveta{position:fixed;top:0;left:0;bottom:0;width:min(78vw,340px);background:#04121f;border-right:1px solid rgba(56,189,248,.35);z-index:61;transform:translateX(-105%);transition:transform .28s ease;display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;box-shadow:18px 0 44px rgba(0,0,0,.55)}
#menuGaveta.aberta{transform:translateX(0)}
.gv-topo{display:flex;align-items:center;gap:12px;padding:calc(18px + env(safe-area-inset-top)) 18px 16px calc(18px + env(safe-area-inset-left));border-bottom:1px solid rgba(56,189,248,.18)}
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
/* v4.5.0: grafico de candles ao vivo (substitui a curva do dia) */
#graficoCaixa{width:100%;max-width:100%;min-width:0;margin-top:12px;background:rgba(3,15,26,.88);border:1px solid rgba(125,211,252,.18);padding:10px 8px 8px;overflow:hidden}
.grafico-topo{display:flex;align-items:baseline;justify-content:space-between;gap:10px;min-width:0}
.grafico-titulo{font-size:10.5px;font-weight:800;letter-spacing:2.4px;color:#38bdf8;white-space:nowrap}
#graficoStatus{min-width:0;text-align:right;font-size:11px;color:#a9c6dc;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#graficoStatus b{color:#fff}
.grafico-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px;min-width:0}
.grafico-chip{flex:0 1 auto;max-width:100%;min-width:0;background:rgba(8,47,73,.5);border:1px solid rgba(125,211,252,.32);color:#cbd5e1;border-radius:999px;padding:6px 9px;font-family:inherit;font-size:11px;font-weight:700;line-height:1.15;cursor:pointer;overflow-wrap:anywhere}
.grafico-chip.ativo{background:rgba(245,158,11,.22);border-color:#f59e0b;color:#fff}
.grafico-chip.tf.ativo{background:rgba(56,189,248,.22);border-color:#38bdf8}
.grafico-chip:disabled{opacity:.42;cursor:default}
#graficoCandles{width:100%;max-width:100%;height:204px;display:block;margin-top:8px;background:#03101c;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
@media(max-height:700px){#graficoCandles{height:184px}}
#graficoCandles.arrastando{cursor:grabbing}
#graficoRodape{min-height:16px;margin-top:6px;font-size:10.5px;line-height:1.45;color:#7d99b0;overflow-wrap:anywhere}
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

/* v4.4.1: planilha diaria (tela cheia rolavel, mesmo visual) */
#planilhaDiaria{position:fixed;inset:0;overscroll-behavior:contain;max-width:580px;margin:0 auto;background:radial-gradient(700px 520px at 50% 180px,#0a2f47 0%,#051826 48%,#02070d 100%);z-index:55;display:none;flex-direction:column}
#planilhaDiaria.aberta{display:flex}
.pl-topo{flex:none;display:flex;align-items:center;gap:12px;padding:calc(12px + env(safe-area-inset-top)) 14px 12px;border-bottom:1px solid rgba(56,189,248,.22);background:rgba(4,16,26,.72)}
#plVoltar{flex:none;background:rgba(8,47,73,.55);border:1px solid rgba(125,211,252,.5);color:#e0f2fe;border-radius:8px;padding:9px 12px;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer}
.pl-titulo{font-size:18px;font-weight:800;letter-spacing:1px;color:#fff;line-height:1.15}
.pl-titulo span{color:#f59e0b}
.pl-subtitulo{font-size:11.5px;color:#8fa9bd;margin-top:3px;line-height:1.35}
#plConteudo{flex:1 1 auto;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:14px 10px calc(24px + env(safe-area-inset-bottom))}
.pl-resumo{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
.pl-card{background:rgba(3,15,26,.88);border:1px solid rgba(125,211,252,.18);border-top:2px solid #38bdf8;padding:10px 11px;min-width:0}
.pl-card.dourado{border-top-color:#f59e0b}
.pl-card .rotulo{font-size:9.5px;font-weight:800;letter-spacing:2px;color:#7d99b0;line-height:1.3}
.pl-card .valor{font-size:17px;font-weight:800;color:#fff;margin-top:4px;line-height:1.2;overflow-wrap:anywhere}
.pl-card .detalhe{font-size:11px;color:#8fa9bd;margin-top:3px;line-height:1.35}
.pl-tabela-caixa{background:rgba(3,15,26,.88);border:1px solid rgba(125,211,252,.18);overflow:hidden}
.pl-tabela{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}
.pl-tabela th{font-size:8.5px;letter-spacing:.4px;color:#38bdf8;text-align:right;padding:8px 4px;border-bottom:1px solid rgba(56,189,248,.28);background:rgba(8,47,73,.42);white-space:nowrap;min-width:0;overflow:hidden}
.pl-tabela th:first-child{text-align:left}
.pl-tabela td{font-size:10.5px;color:#cbd5e1;text-align:right;padding:8px 4px;border-bottom:1px solid rgba(125,211,252,.1);vertical-align:middle;white-space:nowrap;min-width:0;overflow:hidden}
.pl-tabela td:first-child{text-align:left}
.pl-tabela tr:last-child td{border-bottom:none}
.pl-tabela tr.hoje td{background:linear-gradient(90deg,rgba(245,158,11,.24),rgba(245,158,11,.05));color:#fff}
.pl-dia{font-size:11px;font-weight:800;color:#fff}
.pl-semana,.pl-mini{display:block;font-size:9.5px;color:#8fa9bd;margin-top:2px;font-weight:500;white-space:nowrap;overflow:hidden}
.pl-hoje-selo{display:inline-block;margin-left:4px;padding:0 4px;border:1px solid rgba(245,158,11,.65);color:#fbbf24;font-size:8px;font-weight:800;letter-spacing:.6px;vertical-align:1px}
.pl-nota{font-size:11px;line-height:1.55;color:#8fa9bd;margin:12px 2px 0}
.pl-vazio{padding:24px 14px;text-align:center;color:#8fa9bd;font-size:12.5px;line-height:1.5}
@media(max-width:360px){.pl-tabela th,.pl-tabela td{padding-left:3px;padding-right:3px}.pl-tabela td{font-size:10px}.pl-dia{font-size:10.5px}.pl-card .valor{font-size:15px}}
</style></head>
`;
const PAINEL_CORPO = `<body>
<div id="login">
  <img class="logo-login" src="${LOGO_ONYX_AI}" alt="Logo ONYX AI">
  <h1>ONYX<span> AI</span></h1>
  <p>ONYX AI v4.5.2 · MATRIXGOLD · acesso restrito</p>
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
        <div class="gv-versao">MATRIXGOLD · v4.5.2</div>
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
      <button class="gv-item" onclick="abrirPlanilha()">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v15M15 4.5v15"/></svg>
        <span><span class="gv-titulo">📊 Planilha diária</span><span class="gv-sub" id="gvPlanilhaSub">dias positivos e negativos</span></span>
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
        <div>ONYX AI v4.5.2 · OKX spot · estratégias testadas em backtest · sem binárias, sem gale</div>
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

  <div class="abas" id="abas">
    <button class="aba ativa" id="abaHoje" onclick="mostrarAba('Hoje')">Hoje</button>
    <button class="aba" id="abaOrdens" onclick="mostrarAba('Ordens')">Ordens</button>
    <button class="aba" id="abaAtividade" onclick="mostrarAba('Atividade')">Atividade</button>
  </div>

  <div id="conteudoAbas">
  <div class="painel ativo" id="painelHoje">
    <p class="titulo-secao">RESULTADO DE HOJE</p>
    <div id="diaPnlGrande">US$ —</div>
    <div id="diaMetaTexto">—</div>
    <div id="graficoCaixa">
      <div class="grafico-topo">
        <div class="grafico-titulo">GRÁFICO AO VIVO</div>
        <div id="graficoStatus">carregando candles…</div>
      </div>
      <div class="grafico-chips" id="graficoPares"></div>
      <div class="grafico-chips" id="graficoTempos"></div>
      <canvas id="graficoCandles" width="724" height="436" role="img" aria-label="Gráfico de candles do par selecionado"></canvas>
      <div id="graficoRodape">Arraste o gráfico para ver velas anteriores.</div>
    </div>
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
  <div id="espacoBotao" aria-hidden="true"></div>
  </div>
  <section id="planilhaDiaria" aria-label="Planilha diária">
    <div class="pl-topo">
      <button id="plVoltar" onclick="fecharPlanilha()">← Painel</button>
      <div>
        <div class="pl-titulo">📊 Planilha <span>diária</span></div>
        <div class="pl-subtitulo">Resultado de cada dia · fuso de Fortaleza</div>
      </div>
    </div>
    <div id="plConteudo"><div class="pl-vazio">Carregando os dias…</div></div>
  </section>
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
  // v4.5.2: pagina inteira rola — trocar de aba alinha as abas no
  // topo da area visivel, pra o conteudo novo aparecer de cara.
  var app = $('app'), abas = $('abas');
  if(app && abas && typeof abas.offsetTop === 'number'){
    var destino = Math.max(0, abas.offsetTop - 8);
    if(app.scrollTo) app.scrollTo({ top: destino, behavior: 'smooth' });
    else app.scrollTop = destino;
  }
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
function irParaAba(n){ fecharMenu(); fecharPlanilha(); mostrarAba(n); }
function alternarConfig(){ $('gvConfigDetalhe').classList.toggle('aberto'); }
function usdtSinal(v){ v = Number(v) || 0; return (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(4).replace('.', ','); }
function pintarPlanilha(d){
  var caixa = $('plConteudo');
  if(!caixa) return;
  if(!d || !Array.isArray(d.dias)){
    caixa.innerHTML = '<div class="pl-vazio">Não consegui carregar a planilha agora.<br>Volte ao painel e tente de novo.</div>';
    return;
  }
  var r = d.resumo || {};
  function card(rotulo, valor, detalhe, dourado){
    return '<div class="pl-card' + (dourado ? ' dourado' : '') + '"><div class="rotulo">' + rotulo +
      '</div><div class="valor">' + valor + '</div><div class="detalhe">' + detalhe + '</div></div>';
  }
  function diaResumo(x){
    if(!x) return ['—', 'sem fechamentos ainda'];
    return ['<span class="' + cor(x.pnl) + '">' + usdtSinal(x.pnl) + ' USDT</span>',
      esc(x.data) + ' · ' + esc(x.diaSemana) + ' · ' + x.wins + 'W/' + x.losses + 'L'];
  }
  var melhor = diaResumo(r.melhorDia), pior = diaResumo(r.piorDia);
  var html = '<div class="pl-resumo">' +
    card('DIAS POSITIVOS × NEGATIVOS',
      '<span class="num-pos">' + (r.diasPositivos || 0) + ' +</span> · <span class="num-neg">' + (r.diasNegativos || 0) + ' −</span>',
      (r.diasComTrades || 0) + ' dia(s) com fechamento' + (r.diasZerados ? ' · ' + r.diasZerados + ' zerado(s)' : ''), true) +
    card('MÉDIA POR DIA COM TRADES',
      '<span class="' + cor(r.mediaDiaria || 0) + '">' + usdtSinal(r.mediaDiaria || 0) + ' USDT</span>',
      'total da planilha: <span class="' + cor(r.totalPnl || 0) + '">' + usdtSinal(r.totalPnl || 0) + ' USDT</span>') +
    card('MELHOR DIA', melhor[0], melhor[1]) +
    card('PIOR DIA', pior[0], pior[1]) +
    '</div>';
  if(!d.dias.length || !(r.diasComTrades > 0)){
    html += '<div class="pl-tabela-caixa"><div class="pl-vazio">Nenhum fechamento registrado ainda.<br>Quando uma IA vender, o dia aparece aqui.</div></div>';
  } else {
    html += '<div class="pl-tabela-caixa"><table class="pl-tabela">' +
      '<colgroup><col style="width:27%"><col style="width:21%"><col style="width:13%"><col style="width:19.5%"><col style="width:19.5%"></colgroup>' +
      '<thead><tr>' +
      '<th>DIA</th><th>W/L</th><th>TRADES</th><th>P&amp;L USDT</th><th>ACUM.</th>' +
      '</tr></thead><tbody>' + d.dias.map(function(x){
        return '<tr' + (x.hoje ? ' class="hoje"' : '') + '>' +
          '<td><span class="pl-dia">' + esc(x.data) + '</span>' +
            '<span class="pl-semana">' + esc(x.diaSemana) +
            (x.hoje ? '<span class="pl-hoje-selo">HOJE</span>' : '') + '</span></td>' +
          '<td><b>' + x.wins + 'W/' + x.losses + 'L</b><span class="pl-mini">' +
            (x.winrate == null ? '—' : Number(x.winrate).toFixed(1).replace('.', ',') + '%') + '</span></td>' +
          '<td>' + x.trades + '</td>' +
          '<td><b class="' + cor(x.pnl) + '">' + usdtSinal(x.pnl) + '</b></td>' +
          '<td class="' + cor(x.acumulado) + '">' + usdtSinal(x.acumulado) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  html += '<p class="pl-nota">Mostra só os dias com fechamento, mais o dia de hoje em destaque; dias sem venda não aparecem. ' +
    'Os dados vêm do histórico persistido' + (d.desde ? ' desde <b>' + esc(d.desde) + '</b>' : '') +
    ' e esse histórico guarda até ' + (d.retencaoRegistros || 1000) + ' registros de compra/venda' +
    (d.truncadoPossivel ? ' — como ele está no limite, dias antigos podem ter saído da planilha e o acumulado pode diferir do placar total.' : '.') +
    '</p>';
  caixa.innerHTML = html;
}
function abrirPlanilha(){
  fecharMenu();
  $('planilhaDiaria').classList.add('aberta');
  $('plConteudo').scrollTop = 0;
  if(estado && estado.planilhaDiaria) pintarPlanilha(estado.planilhaDiaria);
  fetch('/api/planilha-diaria', { headers: H() })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(d){ if(d) pintarPlanilha(d); else if(!estado) pintarPlanilha(null); })
    .catch(function(){ if(!estado) pintarPlanilha(null); });
}
function fecharPlanilha(){ $('planilhaDiaria').classList.remove('aberta'); }

function sair(){
  localStorage.removeItem('mg_token');
  TOKEN = '';
  estado = null;
  fecharMenu();
  fecharPlanilha();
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
  var pl = s.planilhaDiaria && s.planilhaDiaria.resumo;
  if(pl) $('gvPlanilhaSub').textContent = (pl.diasPositivos || 0) + ' dia(s) + · ' +
    (pl.diasNegativos || 0) + ' dia(s) − · média ' + usdtSinal(pl.mediaDiaria || 0) + ' USDT';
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
  sincronizarGrafico(s);
  atualizarGrafico(false);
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
// v4.5.0 — grafico de candles ao vivo. Dados da rota autenticada
// /api/grafico; o painel atualiza junto do refresh de 5s, mas uma
// falha/lentidao da OKX nao apaga o ultimo grafico bom da tela.
var grafico = { par:null, tf:'15m', dados:null, opcoes:[], manual:false,
  desloc:0, seguindo:true, carregando:false, chaveBusca:'', erro:'',
  slot:6, visiveis:52, maxDesloc:0, arrastando:false, inicioX:0, inicioDesloc:0,
  controlador:null };
function rotuloParGrafico(par){ return String(par || '').replace('-USDT', '/USDT'); }
function opcoesGraficoLocais(s){
  var opcoes = [], vistos = {};
  (s.fichas || []).forEach(function(f){
    if(f.posicao && !vistos[f.posicao.par]){
      vistos[f.posicao.par] = true;
      opcoes.push({ par:f.posicao.par, tipo:'posicao', rotulo:rotuloParGrafico(f.posicao.par) + ' · ' + nomeLimpo(f.nome) });
    }
  });
  if(s.melhor && s.melhor.par && !vistos[s.melhor.par]){
    vistos[s.melhor.par] = true;
    opcoes.push({ par:s.melhor.par, tipo:'melhor', rotulo:rotuloParGrafico(s.melhor.par) + ' · melhor' });
  }
  if(!vistos['BTC-USDT']) opcoes.push({ par:'BTC-USDT', tipo:'btc', rotulo:'BTC/USDT' });
  return opcoes;
}
function sincronizarGrafico(s){
  var locais = opcoesGraficoLocais(s);
  if(!grafico.dados) grafico.opcoes = locais;
  if(!grafico.par && locais.length) grafico.par = locais[0].par;
  pintarChipsGrafico();
  pintarStatusGrafico();
}
function pintarChipsGrafico(){
  var caixaPares = $('graficoPares'), caixaTempos = $('graficoTempos');
  if(!caixaPares || !caixaTempos) return;
  var opcoes = grafico.opcoes.slice();
  if(grafico.par && !opcoes.some(function(o){ return o.par === grafico.par; })){
    opcoes.unshift({ par:grafico.par, tipo:'manual', rotulo:rotuloParGrafico(grafico.par) });
  }
  caixaPares.innerHTML = opcoes.map(function(o){
    return '<button type="button" class="grafico-chip' + (o.par === grafico.par ? ' ativo' : '') +
      '" data-par="' + esc(o.par) + '" onclick="escolherParGrafico(this.dataset.par)">' +
      esc(o.rotulo || rotuloParGrafico(o.par)) + '</button>';
  }).join('');
  var tempos = ['1m','5m','15m','1h'].map(function(tf){
    return '<button type="button" class="grafico-chip tf' + (tf === grafico.tf ? ' ativo' : '') +
      '" data-tf="' + tf + '" onclick="escolherTfGrafico(this.dataset.tf)">' + tf + '</button>';
  }).join('');
  tempos += '<button type="button" class="grafico-chip" id="graficoAoVivo" onclick="voltarAoVivoGrafico()"' +
    (grafico.desloc > 0 ? '' : ' disabled') + '>● Ao vivo</button>';
  caixaTempos.innerHTML = tempos;
}
function pintarStatusGrafico(){
  var el = $('graficoStatus'), rodape = $('graficoRodape');
  if(!el || !rodape) return;
  var d = grafico.dados;
  if(d && d.par === grafico.par && d.tf === grafico.tf){
    var pos = (d.posicoes || []).map(function(p){
      var v = d.precoAtual && p.entrada ? ((d.precoAtual - p.entrada) / p.entrada * 100) : 0;
      return nomeLimpo(p.nome) + ' ' + sinal(v) + v.toFixed(2) + '%';
    }).join(' · ');
    el.innerHTML = '<b>' + esc(rotuloParGrafico(d.par)) + '</b> · ' + esc(d.tf) +
      ' · <b>' + fmt(d.precoAtual) + '</b>' + (pos ? '<br>' + esc(pos) : '');
    var hora = new Date(d.atualizadoEm || Date.now()).toLocaleTimeString('pt-BR',
      { hour:'2-digit', minute:'2-digit', second:'2-digit' });
    rodape.textContent = (grafico.desloc > 0
      ? 'Histórico: ' + grafico.desloc + ' vela(s) atrás do ao vivo. '
      : 'Ao vivo · arraste para trás/frente para navegar. ') +
      'Atualizado às ' + hora + (d.stale ? ' · usando último dado bom' : '') +
      (grafico.erro ? ' · ' + grafico.erro : '');
  } else {
    el.textContent = grafico.par ? (rotuloParGrafico(grafico.par) + ' · ' + grafico.tf) : '—';
    rodape.textContent = grafico.erro || 'Carregando candles da OKX…';
  }
}
function atualizarGrafico(forcar){
  if(!TOKEN || !grafico.par) return;
  var chave = grafico.par + '|' + grafico.tf;
  if(grafico.carregando && grafico.chaveBusca === chave && !forcar) return;
  if(grafico.controlador) { try { grafico.controlador.abort(); } catch(e) {} }
  var ctrl = ('AbortController' in window) ? new AbortController() : null;
  grafico.controlador = ctrl;
  grafico.carregando = true;
  grafico.chaveBusca = chave;
  pintarStatusGrafico();
  var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 9000) : null;
  var opcoes = { headers:H() };
  if(ctrl) opcoes.signal = ctrl.signal;
  fetch('/api/grafico?par=' + encodeURIComponent(grafico.par) +
        '&tf=' + encodeURIComponent(grafico.tf), opcoes)
    .then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(!r.ok) throw new Error(j.erro || ('HTTP ' + r.status));
        return j;
      });
    })
    .then(function(d){
      if(grafico.chaveBusca !== chave) return;
      grafico.dados = d;
      grafico.opcoes = d.opcoes || grafico.opcoes;
      grafico.erro = d.erro || '';
      // Sem escolha manual, segue a posicao aberta mais recente. Se ela
      // mudou desde a primeira leitura, troca uma vez e busca o par certo.
      if(!grafico.manual && grafico.opcoes.length && grafico.opcoes[0].par !== grafico.par){
        grafico.par = grafico.opcoes[0].par;
        grafico.dados = null;
        grafico.desloc = 0; grafico.seguindo = true;
        pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
        atualizarGrafico(true);
        return;
      }
      pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
    })
    .catch(function(e){
      if(grafico.chaveBusca !== chave) return;
      grafico.erro = (e && e.name === 'AbortError')
        ? 'OKX demorou; mantendo o último gráfico.'
        : ('Não consegui atualizar os candles: ' + (e && e.message ? e.message : 'erro de rede'));
      pintarStatusGrafico();
      if(!grafico.dados) pintarGrafico();
    })
    .then(function(){
      if(timer) clearTimeout(timer);
      if(grafico.chaveBusca === chave){
        grafico.carregando = false;
        grafico.controlador = null;
      }
    });
}
function escolherParGrafico(par){
  if(!par || par === grafico.par) return;
  grafico.par = par; grafico.manual = true; grafico.dados = null;
  grafico.desloc = 0; grafico.seguindo = true; grafico.erro = '';
  pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
  atualizarGrafico(true);
}
function escolherTfGrafico(tf){
  if(!tf || tf === grafico.tf) return;
  grafico.tf = tf; grafico.dados = null;
  grafico.desloc = 0; grafico.seguindo = true; grafico.erro = '';
  pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
  atualizarGrafico(true);
}
function voltarAoVivoGrafico(){
  grafico.desloc = 0; grafico.seguindo = true;
  pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
}
function horaGrafico(t, tf){
  var op = { timeZone:'America/Fortaleza', hour:'2-digit', minute:'2-digit', hour12:false };
  if(tf === '1h'){ op.day = '2-digit'; op.month = '2-digit'; }
  return new Intl.DateTimeFormat('pt-BR', op).format(new Date(t));
}
function pintarGrafico(){
  var cv = $('graficoCandles');
  if(!cv || !cv.getContext) return;
  var larg = cv.clientWidth || 344, alt = cv.clientHeight || 204, dpr = window.devicePixelRatio || 1;
  var largPx = Math.round(larg * dpr), altPx = Math.round(alt * dpr);
  if(cv.width !== largPx || cv.height !== altPx){ cv.width = largPx; cv.height = altPx; }
  var ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, larg, alt);
  ctx.fillStyle = '#03101c'; ctx.fillRect(0, 0, larg, alt);
  var d = grafico.dados;
  var candles = d && d.par === grafico.par && d.tf === grafico.tf ? (d.candles || []) : [];
  ctx.font = '10px system-ui, sans-serif';
  if(!candles.length){
    ctx.fillStyle = '#7d99b0'; ctx.textAlign = 'center';
    ctx.fillText(grafico.erro || 'Carregando candles…', larg / 2, alt / 2);
    ctx.textAlign = 'left';
    return;
  }
  var eixo = 54, topo = 10, base = alt - 24;
  var plotLarg = Math.max(80, larg - eixo - 8), plotAlt = base - topo;
  var visiveis = Math.max(36, Math.min(64, Math.round(plotLarg / 5.6)));
  visiveis = Math.min(visiveis, candles.length);
  grafico.visiveis = visiveis;
  grafico.maxDesloc = Math.max(0, candles.length - visiveis);
  if(grafico.desloc > grafico.maxDesloc) grafico.desloc = grafico.maxDesloc;
  if(grafico.desloc < 0) grafico.desloc = 0;
  grafico.seguindo = grafico.desloc === 0;
  var fim = candles.length - grafico.desloc;
  var inicio = Math.max(0, fim - visiveis);
  var janela = candles.slice(inicio, fim);
  var slot = plotLarg / Math.max(1, janela.length);
  grafico.slot = slot;
  var min = Infinity, max = -Infinity;
  janela.forEach(function(c){ if(c.l < min) min = c.l; if(c.h > max) max = c.h; });
  (d.posicoes || []).forEach(function(p){
    if(p.entrada < min) min = p.entrada;
    if(p.entrada > max) max = p.entrada;
  });
  if(d.precoAtual < min) min = d.precoAtual;
  if(d.precoAtual > max) max = d.precoAtual;
  var amp = (max - min) || Math.max(1, max * 0.01);
  min -= amp * 0.08; max += amp * 0.08; amp = max - min;
  function X(i){ return 4 + slot * (i + 0.5); }
  function Y(preco){ return topo + (max - preco) / amp * plotAlt; }
  // Grade + eixo de precos a direita.
  ctx.lineWidth = 1;
  for(var g = 0; g <= 4; g++){
    var precoGrade = min + amp * g / 4;
    var yGrade = Y(precoGrade);
    ctx.strokeStyle = 'rgba(125,211,252,.13)';
    ctx.beginPath(); ctx.moveTo(4, yGrade); ctx.lineTo(4 + plotLarg, yGrade); ctx.stroke();
    ctx.fillStyle = '#7d99b0'; ctx.textAlign = 'left';
    ctx.fillText(fmt(precoGrade), 8 + plotLarg, yGrade + 3);
  }
  // Candles nas cores da OKX.
  var corpoLarg = Math.max(2, Math.min(7, slot * 0.62));
  janela.forEach(function(c, i){
    var corVela = c.c >= c.o ? '#A3E635' : '#F6468B';
    var x = X(i);
    ctx.strokeStyle = corVela; ctx.fillStyle = corVela; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, Y(c.h)); ctx.lineTo(x, Y(c.l)); ctx.stroke();
    var y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c));
    ctx.fillRect(x - corpoLarg / 2, y1, corpoLarg, Math.max(1.4, y2 - y1));
  });
  // v4.5.1: rotulos sem sobreposicao — entrada a ESQUERDA, preco
  // atual a DIREITA (junto do eixo), cada um com fundo discreto e
  // separacao vertical minima de 15px entre rotulos do mesmo lado.
  var rotulosUsados = { esq:[], dir:[] };
  function yRotuloLivre(yDesejado, lado){
    var y = Math.max(topo + 10, Math.min(base - 4, yDesejado));
    var usados = rotulosUsados[lado];
    for(var t = 0; t < 8; t++){
      var conflito = false;
      for(var u = 0; u < usados.length; u++){
        if(Math.abs(usados[u] - y) < 15){ conflito = true; break; }
      }
      if(!conflito) break;
      y += 15;
      if(y > base - 4) y = Math.max(topo + 10, y - 30);
    }
    usados.push(y);
    return y;
  }
  function linhaPreco(preco, corLinha, rotulo, lado){
    if(!isFinite(preco)) return;
    var y = Y(preco);
    if(y < topo - 2 || y > base + 2) return;
    ctx.save();
    ctx.strokeStyle = corLinha; ctx.lineWidth = 1;
    if(ctx.setLineDash) ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(4, y); ctx.lineTo(4 + plotLarg, y); ctx.stroke();
    if(ctx.setLineDash) ctx.setLineDash([]);
    ctx.font = 'bold 10px system-ui, sans-serif';
    var yR = yRotuloLivre(y - 5, lado);
    var largTexto = ctx.measureText ? ctx.measureText(rotulo).width : rotulo.length * 6;
    var xTexto = lado === 'dir' ? (4 + plotLarg - 4 - largTexto) : 7;
    ctx.fillStyle = 'rgba(3,15,26,.82)';
    ctx.fillRect(xTexto - 3, yR - 10, largTexto + 6, 14);
    ctx.strokeStyle = corLinha; ctx.lineWidth = .6;
    if(ctx.strokeRect) ctx.strokeRect(xTexto - 3, yR - 10, largTexto + 6, 14);
    ctx.fillStyle = corLinha; ctx.textAlign = 'left';
    ctx.fillText(rotulo, xTexto, yR);
    ctx.restore();
  }
  (d.posicoes || []).forEach(function(p){
    linhaPreco(p.entrada, '#f59e0b',
      'entrada ' + nomeLimpo(p.nome) + ' ' + fmt(p.entrada), 'esq');
  });
  var ultima = candles[candles.length - 1];
  linhaPreco(d.precoAtual, ultima.c >= ultima.o ? '#A3E635' : '#F6468B',
    fmt(d.precoAtual), 'dir');
  // Marcacoes de entrada/saida do historico dentro da janela visivel.
  var passoMs = { '1m':60000, '5m':300000, '15m':900000, '1h':3600000 }[grafico.tf] || 900000;
  (d.trades || []).forEach(function(t){
    var idx = Math.floor((t.t - candles[0].t) / passoMs);
    if(idx < inicio || idx >= fim) return;
    var c = candles[idx], x = X(idx - inicio);
    var inicial = String(t.nome || '?').charAt(0);
    ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center';
    if(t.tipo === 'BUY'){
      var yb = Math.min(base - 12, Y(c.l) + 7);
      ctx.fillStyle = '#A3E635';
      ctx.beginPath(); ctx.moveTo(x, yb); ctx.lineTo(x - 4, yb + 6); ctx.lineTo(x + 4, yb + 6);
      ctx.closePath(); ctx.fill();
      ctx.fillText(inicial, x, Math.min(alt - 14, yb + 15));
    } else if(t.tipo === 'SELL'){
      var ys = Math.max(topo + 12, Y(c.h) - 7);
      ctx.fillStyle = t.pnl != null && t.pnl < 0 ? '#F6468B' : '#A3E635';
      ctx.beginPath(); ctx.moveTo(x, ys); ctx.lineTo(x - 4, ys - 6); ctx.lineTo(x + 4, ys - 6);
      ctx.closePath(); ctx.fill();
      ctx.fillText(inicial, x, Math.max(9, ys - 9));
    }
  });
  ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = '#7d99b0';
  [0, Math.floor((janela.length - 1) / 2), janela.length - 1].forEach(function(i, ordem){
    if(!janela[i]) return;
    ctx.textAlign = ordem === 0 ? 'left' : (ordem === 2 ? 'right' : 'center');
    ctx.fillText(horaGrafico(janela[i].t, grafico.tf), X(i), alt - 7);
  });
  ctx.textAlign = 'left';
}
function ligarGestosGrafico(){
  var cv = $('graficoCandles');
  if(!cv || !cv.addEventListener || cv.dataset.ligado) return;
  cv.dataset.ligado = '1';
  cv.addEventListener('pointerdown', function(e){
    grafico.arrastando = true;
    grafico.direcao = null; // v4.5.1: 'h' move velas, 'v' rola a aba
    grafico.inicioX = e.clientX || 0;
    grafico.inicioY = e.clientY || 0;
    grafico.inicioDesloc = grafico.desloc;
    grafico.pointerId = e.pointerId;
    // Sem capturar o ponteiro ainda: gesto vertical precisa
    // virar rolagem da aba (o navegador manda pointercancel).
  });
  cv.addEventListener('pointermove', function(e){
    if(!grafico.arrastando) return;
    var dx = (e.clientX || 0) - grafico.inicioX;
    var dy = (e.clientY || 0) - grafico.inicioY;
    if(!grafico.direcao){
      if(Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      grafico.direcao = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
      if(grafico.direcao === 'h'){
        cv.classList.add('arrastando');
        if(cv.setPointerCapture && grafico.pointerId != null){
          try { cv.setPointerCapture(grafico.pointerId); } catch(err) {}
        }
      }
    }
    // Gesto vertical: nao captura nem bloqueia — a aba rola
    // (touch-action:pan-y entrega a rolagem pro navegador).
    if(grafico.direcao !== 'h') return;
    var novo = grafico.inicioDesloc + Math.round(dx / Math.max(3, grafico.slot || 6));
    novo = Math.max(0, Math.min(grafico.maxDesloc || 0, novo));
    if(novo !== grafico.desloc){
      grafico.desloc = novo;
      grafico.seguindo = novo === 0;
      pintarChipsGrafico(); pintarStatusGrafico(); pintarGrafico();
    }
    if(e.preventDefault) e.preventDefault();
  });
  function soltar(){
    grafico.arrastando = false;
    cv.classList.remove('arrastando');
  }
  cv.addEventListener('pointerup', soltar);
  cv.addEventListener('pointercancel', soltar);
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
    if($('planilhaDiaria').classList.contains('aberta')) pintarPlanilha(s.planilhaDiaria);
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
  ligarGestosGrafico();
  if(window.addEventListener) window.addEventListener('resize', function(){ pintarGrafico(); });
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
  return {
    pnl: Number(vendas.reduce((s, t) => s + t.pnl, 0).toFixed(6)),
    wins: vendas.filter(t => t.pnl > 0).length,
    losses: vendas.filter(t => t.pnl < 0).length,
    meta: CONFIG.META_DIA_USDT,
  };
}

// v4.4.1 — PLANILHA DIARIA: mesma fonte do placar (vendas realizadas
// do historico persistido), agrupadas por dia em America/Fortaleza.
// So dias com fechamento (+ hoje, mesmo zerado, em destaque). O
// historico guarda ate 1000 registros de compra/venda; a tela avisa
// desde quando os dados valem e se esse limite pode ter truncado.
function planilhaDiaria() {
  const hoje = diaFortaleza(Date.now());
  const porDia = new Map();
  for (const t of tradeHistory) {
    if (t.tipo !== 'SELL' || t.pnl == null || !isFinite(t.t) || !isFinite(t.pnl)) continue;
    const chave = diaFortaleza(t.t);
    if (!porDia.has(chave)) porDia.set(chave, { chave, wins: 0, losses: 0, trades: 0, pnl: 0 });
    const d = porDia.get(chave);
    d.trades++;
    if (t.pnl > 0) d.wins++; else if (t.pnl < 0) d.losses++;
    d.pnl += t.pnl;
  }
  if (!porDia.has(hoje)) porDia.set(hoje, { chave: hoje, wins: 0, losses: 0, trades: 0, pnl: 0 });
  const fmtSemana = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short' });
  let acumulado = 0;
  const cronologico = [...porDia.values()].sort((a, b) => a.chave.localeCompare(b.chave))
    .map(d => {
      acumulado += d.pnl;
      const [ano, mes, dia] = d.chave.split('-');
      return {
        chave: d.chave,
        data: dia + '/' + mes + '/' + ano,
        diaSemana: fmtSemana.format(new Date(Date.UTC(+ano, +mes - 1, +dia, 12))).replace('.', ''),
        hoje: d.chave === hoje,
        wins: d.wins, losses: d.losses, trades: d.trades,
        winrate: d.trades ? Number((d.wins / d.trades * 100).toFixed(1)) : null,
        pnl: Number(d.pnl.toFixed(6)),
        acumulado: Number(acumulado.toFixed(6)),
      };
    });
  const comTrades = cronologico.filter(d => d.trades > 0);
  const totalPnl = comTrades.reduce((s, d) => s + d.pnl, 0);
  const melhor = comTrades.length ? comTrades.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null;
  const pior = comTrades.length ? comTrades.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null;
  return {
    dias: cronologico.slice().reverse(), // mais recentes primeiro
    resumo: {
      diasPositivos: comTrades.filter(d => d.pnl > 0).length,
      diasNegativos: comTrades.filter(d => d.pnl < 0).length,
      diasZerados: comTrades.filter(d => d.pnl === 0).length,
      diasComTrades: comTrades.length,
      totalTrades: comTrades.reduce((s, d) => s + d.trades, 0),
      totalPnl: Number(totalPnl.toFixed(6)),
      mediaDiaria: comTrades.length ? Number((totalPnl / comTrades.length).toFixed(6)) : 0,
      melhorDia: melhor, piorDia: pior,
    },
    desde: comTrades.length ? comTrades[0].data : null,
    retencaoRegistros: 1000,
    registrosHistorico: tradeHistory.length,
    truncadoPossivel: tradeHistory.length >= 1000,
  };
}


// v4.5.0 — GRAFICO DE CANDLES AO VIVO (aba Hoje). Rota propria
// autenticada GET /api/grafico?par=OKB-USDT&tf=15m; nao entra no
// /api/state pra OKX lenta nunca travar o painel inteiro. Busca 200
// velas publicas, cache de 8s por par+timeframe, timeout de 5s e
// ultimo dado bom como reserva se a OKX falhar.
const GRAFICO_TFS = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1H' };
const graficoCache = new Map();  // par|tf -> { t, dados }
const graficoBuscas = new Map(); // par|tf -> Promise (deduplica refresh)
function opcoesGrafico() {
  const opcoes = [], vistos = new Set();
  const abertas = TIME.filter(ia => ia.posicao)
    .slice().sort((a, b) => (b.posicao.abertura || 0) - (a.posicao.abertura || 0));
  for (const ia of abertas) {
    if (vistos.has(ia.posicao.par)) continue;
    vistos.add(ia.posicao.par);
    const nomes = abertas.filter(x => x.posicao.par === ia.posicao.par).map(x => x.nome);
    opcoes.push({ par: ia.posicao.par, tipo: 'posicao',
      rotulo: ia.posicao.par.replace('-USDT', '/USDT') + ' · ' + nomes.join('+') });
  }
  if (state.melhor && state.melhor.par && !vistos.has(state.melhor.par)) {
    vistos.add(state.melhor.par);
    opcoes.push({ par: state.melhor.par, tipo: 'melhor',
      rotulo: state.melhor.par.replace('-USDT', '/USDT') + ' · melhor' });
  }
  if (!vistos.has('BTC-USDT')) {
    opcoes.push({ par: 'BTC-USDT', tipo: 'btc', rotulo: 'BTC/USDT' });
  }
  return opcoes;
}
async function dadosGrafico(par, tf) {
  const bar = GRAFICO_TFS[tf];
  const chave = par + '|' + tf;
  const cache = graficoCache.get(chave);
  if (cache && Date.now() - cache.t < 8000) {
    return { ...cache.dados, opcoes: opcoesGrafico(), cache: true, stale: false };
  }
  if (graficoBuscas.has(chave)) return graficoBuscas.get(chave);
  const busca = (async () => {
    try {
      const path = '/api/v5/market/candles?instId=' + encodeURIComponent(par) +
        '&bar=' + bar + '&limit=200';
      const res = await fetchComTimeout(OKX.BASE + path, null, 5000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (json.code !== '0' || !Array.isArray(json.data)) {
        throw new Error('OKX ' + (json.msg || json.code || 'sem candles'));
      }
      const porTempo = new Map();
      for (const c of json.data) {
        const vela = { t: Number(c[0]), o: Number(c[1]), h: Number(c[2]),
          l: Number(c[3]), c: Number(c[4]), v: Number(c[6]) || 0 };
        if ([vela.t, vela.o, vela.h, vela.l, vela.c].every(Number.isFinite)) {
          porTempo.set(vela.t, vela);
        }
      }
      const candles = [...porTempo.values()].sort((a, b) => a.t - b.t).slice(-200);
      if (candles.length < 2) throw new Error('OKX devolveu candles insuficientes');
      const precoAtual = candles[candles.length - 1].c;
      const dados = {
        par, tf, bar, candles,
        opcoes: opcoesGrafico(),
        posicoes: TIME.filter(ia => ia.posicao && ia.posicao.par === par).map(ia => ({
          nome: ia.nome, entrada: ia.posicao.entrada,
          abertura: ia.posicao.abertura || null, precoAtual,
        })),
        trades: tradeHistory.filter(t => t.par === par &&
            (t.tipo === 'BUY' || t.tipo === 'SELL')).slice(0, 120)
          .map(t => ({ t: t.t, tipo: t.tipo, preco: t.preco,
            pnl: t.pnl == null ? null : t.pnl, nome: t.nome || null })),
        precoAtual,
        atualizadoEm: Date.now(),
        cache: false, stale: false,
      };
      graficoCache.set(chave, { t: Date.now(), dados });
      return dados;
    } catch (e) {
      const velho = graficoCache.get(chave);
      if (velho) {
        return { ...velho.dados, opcoes: opcoesGrafico(), cache: true,
          stale: true, erro: 'OKX falhou agora (' + e.message + '); mostrando o último dado bom.' };
      }
      throw e;
    } finally {
      graficoBuscas.delete(chave);
    }
  })();
  graficoBuscas.set(chave, busca);
  return busca;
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
    // v4.3.3: manifesto e icones publicos para tela de inicio/PWA.
    if (rota === '/manifest.webmanifest' || rota === '/manifest.json') {
      res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      res.end(req.method === 'HEAD' ? undefined : MANIFEST_ONYX);
      return;
    }
    if (rota === '/apple-touch-icon.png' || rota === '/apple-touch-icon-precomposed.png' || rota === '/icon-180.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': ICONE_180_PNG.length, 'Cache-Control': 'public, max-age=604800' });
      res.end(req.method === 'HEAD' ? undefined : ICONE_180_PNG);
      return;
    }
    if (rota === '/icon-192.png' || rota === '/favicon.ico') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': ICONE_192_PNG.length, 'Cache-Control': 'public, max-age=604800' });
      res.end(req.method === 'HEAD' ? undefined : ICONE_192_PNG);
      return;
    }
    if (rota === '/icon-512.webp') {
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': ICONE_512_WEBP.length, 'Cache-Control': 'public, max-age=604800' });
      res.end(req.method === 'HEAD' ? undefined : ICONE_512_WEBP);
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
        planilhaDiaria: planilhaDiaria(), // v4.4.1: planilha por dia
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
    if (rota === '/api/planilha-diaria' && req.method === 'GET') {
      mandarJSON(res, 200, planilhaDiaria()); return;
    }
    if (rota === '/api/grafico' && req.method === 'GET') {
      const u = new URL(req.url, 'http://x');
      const tf = u.searchParams.get('tf') || '15m';
      const par = (u.searchParams.get('par') || (opcoesGrafico()[0] || {}).par || 'BTC-USDT').toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(GRAFICO_TFS, tf)) {
        mandarJSON(res, 400, { erro: 'timeframe invalido — use 1m, 5m, 15m ou 1h' }); return;
      }
      if (!/^[A-Z0-9]{2,20}-USDT$/.test(par)) {
        mandarJSON(res, 400, { erro: 'par invalido — esperado algo como BTC-USDT' }); return;
      }
      try {
        mandarJSON(res, 200, await dadosGrafico(par, tf));
      } catch (e) {
        mandarJSON(res, 502, { erro: 'nao consegui buscar candles na OKX: ' + e.message });
      }
      return;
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
  notificar('🤖 Ligado!! — te aviso compras, vendas, pausas e troca de modo 🔔');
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
        await notificar('📊 ' + state.ciclos + ' ciclos · W/L ' + state.wins + '/' + state.losses +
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
