// MATRIXGOLD - robo de paper trading de ouro (simulacao educativa)
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const NAVEGADOR = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const CABECALHOS = { 'User-Agent': NAVEGADOR, 'Accept-Language': 'pt-BR,pt;q=0.9' };

// ===== COFRE OPCIONAL (Upstash, so se tiver as chaves no Render) =====
function temCofre() {
  const u = (process.env.UPSTASH_URL || '').trim();
  const t = (process.env.UPSTASH_TOKEN || '').trim();
  return u.length > 0 && t.length > 0;
}

async function redis(comando) {
  const endereco = String(process.env.UPSTASH_URL).trim().replace(/\/+$/, '');
  const r = await fetch(endereco + '/', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + process.env.UPSTASH_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(comando)
  });
  return await r.json();
}

// ===== REGRAS =====
const SL_TP = { '1to1': { sl: 8, tp: 8 }, '1to2': { sl: 6, tp: 12 } };
const TEMPO_MAX_MS = 60 * 60 * 1000;
const COOLDOWN_MS = 10 * 60 * 1000;

let ESTADO = {
  ligado: false,
  modo: 'reversao',
  risco: '1to1',
  saldo: 10000,
  pos: null,
  historico: [],
  log: [],
  preco: 0,
  fonte: '',
  rsi: null,
  mercadoAberto: false,
  atualizado: 0,
  ultimoFechamento: 0,
  stats: { wins: 0, losses: 0, tempos: 0 },
  erro: ''
};

function logMsg(t) {
  const hora = new Date().toLocaleTimeString('pt-BR');
  ESTADO.log.unshift('[' + hora + '] ' + t);
  ESTADO.log = ESTADO.log.slice(0, 60);
}

async function salvarEstado() {
  if (!temCofre()) return;
  try {
    await redis(['SET', 'gold:estado', JSON.stringify(ESTADO)]);
  } catch (e) { }
}

async function carregarEstado() {
  if (!temCofre()) return;
  try {
    const r = await redis(['GET', 'gold:estado']);
    if (r && r.result) {
      const salvo = JSON.parse(r.result);
      if (salvo && salvo.saldo > 0) {
        ESTADO = Object.assign(ESTADO, salvo);
        ESTADO.ligado = false;
        logMsg('Contas recuperadas do cofre.');
      }
    }
  } catch (e) { }
}

// ===== RSI 14 =====
function rsiCalc(closes, n) {
  n = n || 14;
  const c = closes.filter(x => typeof x === 'number' && x > 0);
  if (c.length < n + 1) return null;
  let ganhos = 0;
  let perdas = 0;
  for (let i = c.length - n; i < c.length; i++) {
    const dif = c[i] - c[i - 1];
    if (dif >= 0) { ganhos += dif; } else { perdas -= dif; }
  }
  if (perdas === 0) return 100;
  const rs = (ganhos / n) / (perdas / n);
  return 100 - (100 / (1 + rs));
}

// ===== ESPELHO BINANCE =====
const crypto = require('crypto');
const ESPELHO_MODO = process.env.BINANCE_MODO || 'desligado';
const ESPELHO_KEY = process.env.BINANCE_KEY || '';
const ESPELHO_SECRET = process.env.BINANCE_SECRET || '';
const ESPELHO_PAR = process.env.BINANCE_PAR || 'PAXGUSDT';
const ESPELHO_USDT = Number(process.env.BINANCE_ORDEM_USDT || '20');

function espelhoUrl() {
  if (ESPELHO_MODO === 'demo') return 'https://demo-api.binance.com';
  if (ESPELHO_MODO === 'real') return 'https://api.binance.com';
  return '';
}

function espelhoAtivo() {
  return (ESPELHO_MODO === 'demo' || ESPELHO_MODO === 'real') && ESPELHO_KEY && ESPELHO_SECRET;
}

async function espelhoChamada(metodo, caminho, params) {
  if (!espelhoAtivo()) return null;
  try {
    const p = Object.assign({}, params || {});
    p.timestamp = Date.now();
    p.recvWindow = 20000;
    const qs = new URLSearchParams(p).toString();
    const sig = crypto.createHmac('sha256', ESPELHO_SECRET).update(qs).digest('hex');
    const r = await fetch(espelhoUrl() + caminho + '?' + qs + '&signature=' + sig, {
      method: metodo,
      headers: Object.assign({}, CABECALHOS, { 'X-MBX-APIKEY': ESPELHO_KEY })
    });
    return await r.json();
  } catch (e) { return null; }
}

async function espelhoSaldo(ativo) {
  const conta = await espelhoChamada('GET', '/api/v3/account', {});
  if (!conta || !conta.balances) return 0;
  let total = 0;
  for (const b of conta.balances) {
    if (b.asset === ativo) { total = Number(b.free) + Number(b.locked); }
  }
  return total;
}

async function espelhoComprar() {
  return await espelhoChamada('POST', '/api/v3/order', {
    symbol: ESPELHO_PAR, side: 'BUY', type: 'MARKET', quoteOrderQty: ESPELHO_USDT
  });
}

async function espelhoVender() {
  const ativo = ESPELHO_PAR.replace('USDT', '');
  const tem = await espelhoSaldo(ativo);
  const qty = Math.floor(tem * 1000) / 1000;
  if (qty <= 0) return null;
  return await espelhoChamada('POST', '/api/v3/order', {
    symbol: ESPELHO_PAR, side: 'SELL', type: 'MARKET', quantity: qty
  });
}

setInterval(async function () {
  if (!espelhoAtivo()) return;
  try {
    const r = await fetch('http://127.0.0.1:' + PORT + '/api/estado', { headers: CABECALHOS });
    const d = await r.json();
    const lado = (d.pos && d.pos.lado) ? String(d.pos.lado).toLowerCase() : '';
    const sinal = (lado.indexOf('com') !== -1 || lado.indexOf('buy') !== -1) ? 'comprado' : 'nada';
    const ativo = ESPELHO_PAR.replace('USDT', '');
    const temNaBinance = await espelhoSaldo(ativo);

    if (sinal === 'comprado' && temNaBinance <= 0) {
      const res = await espelhoComprar();
      if (res && res.orderId) { console.log('ESPELHO ' + ESPELHO_MODO + ': COMPRA feita, ordem ' + res.orderId); }
      else { console.log('ESPELHO ' + ESPELHO_MODO + ': compra falhou: ' + JSON.stringify(res)); }
    }
    if (sinal === 'nada' && temNaBinance > 0) {
      const res = await espelhoVender();
      if (res && res.orderId) { console.log('ESPELHO ' + ESPELHO_MODO + ': VENDA feita, ordem ' + res.orderId); }
      else { console.log('ESPELHO ' + ESPELHO_MODO + ': venda falhou: ' + JSON.stringify(res)); }
    }
  } catch (e) { }
}, 60000);

// ===== PRECO DO OURO =====
function mercadoOuroAberto() {
  const agora = new Date();
  const dia = agora.getUTCDay();
  const hora = agora.getUTCHours() + (agora.getUTCMinutes() / 60);
  if (dia === 6) return false;
  if (dia === 0 && hora < 23) return false;
  if (dia === 5 && hora >= 22) return false;
  return true;
}

async function pegarOuro() {
  // FONTE 1: Binance PAXG (ouro tokenizado 1:1, liberado pra servidores)
  try {
    const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=5m&limit=100', { headers: CABECALHOS });
    if (r.ok) {
      const velas = await r.json();
      if (velas && velas.length >= 15) {
        const closes = [];
        for (const v of velas) {
          const c = Number(v[4]);
          if (c > 0) { closes.push(c); }
        }
        const preco = closes[closes.length - 1];
        const tstamp = Number(velas[velas.length - 1][6]);
        const aberto = tstamp > 0 && (Date.now() - tstamp) < 30 * 60 * 1000;
        return { preco: preco, closes: closes, aberto: aberto && mercadoOuroAberto(), fonte: 'PAXG/USD' };
      }
    }
  } catch (e) { }

  // FONTE 2: Coinbase PAXG (reserva)
  try {
    const r = await fetch('https://api.exchange.coinbase.com/products/PAXG-USD/candles?granularity=300', { headers: CABECALHOS });
    if (r.ok) {
      const velas = await r.json();
      if (velas && velas.length >= 15) {
        const closes = [];
        for (let i = velas.length - 1; i >= 0; i--) {
          const c = Number(velas[i][4]);
          if (c > 0) { closes.push(c); }
        }
        const preco = closes[closes.length - 1];
        return { preco: preco, closes: closes, aberto: mercadoOuroAberto(), fonte: 'PAXG Coinbase' };
      }
    }
  } catch (e) { }

  // FONTE 3: Yahoo (ultima chance, se um dia desbloquear)
  const tentativas = [['XAUUSD=X', 'spot'], ['GC=F', 'futuro ouro COMEX']];
  for (const par of tentativas) {
    const simbolo = par[0];
    const fonte = par[1];
    try {
      const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(simbolo) + '?interval=5m&range=5d', { headers: CABECALHOS });
      if (!r.ok) { continue; }
      const d = await r.json();
      const res = d && d.chart && d.chart.result && d.chart.result[0];
      if (!res) { continue; }
      const meta = res.meta || {};
      const ts = res.timestamp || [];
      const closes = (res.indicators && res.indicators.quote && res.indicators.quote[0] && res.indicators.quote[0].close) || [];
      let preco = meta.regularMarketPrice;
      if (!preco) {
        for (let i = closes.length - 1; i >= 0; i--) {
          if (closes[i]) { preco = closes[i]; break; }
        }
      }
      if (!preco || preco <= 0) { continue; }
      const tstamp = meta.regularMarketTime ? (meta.regularMarketTime * 1000) : ((ts[ts.length - 1] || 0) * 1000);
      const aberto = tstamp > 0 && (Date.now() - tstamp) < 30 * 60 * 1000;
      return { preco: preco, closes: closes, aberto: aberto, fonte: fonte };
    } catch (e) { }
  }
  throw new Error('Sem resposta do preco do ouro agora');
}

// ===== MECANICA =====
function plDe(pos, saida) {
  const p = pos.lado === 'compra' ? (saida - pos.entrada) : (pos.entrada - saida);
  return Math.round(p * 100) / 100;
}

function fecharPos(saida, motivo) {
  const pos = ESTADO.pos;
  if (!pos) return;
  const pl = plDe(pos, Number(saida));
  ESTADO.saldo = Math.round((ESTADO.saldo + pl) * 100) / 100;
  let rotulo = motivo;
  if (motivo === 'SL') { ESTADO.stats.losses++; rotulo = 'LOSS'; }
  else if (motivo === 'TP') { ESTADO.stats.wins++; rotulo = 'WIN'; }
  else if (motivo === 'TEMPO') { ESTADO.stats.tempos++; }
  ESTADO.historico.unshift({
    lado: pos.lado, entrada: pos.entrada, saida: Number(saida), rsi: pos.rsi,
    pl: pl, resultado: rotulo,
    durMin: Math.round((Date.now() - pos.abertoEm) / 60000),
    quando: new Date().toISOString()
  });
  ESTADO.historico = ESTADO.historico.slice(0, 100);
  logMsg(rotulo + ': ' + pos.lado.toUpperCase() + ' fechou @' + Number(saida).toFixed(2) + ' | P/L ' + (pl >= 0 ? '+' : '') + pl.toFixed(2) + ' USD | saldo ' + ESTADO.saldo.toFixed(2));
  ESTADO.pos = null;
  ESTADO.ultimoFechamento = Date.now();
}

function gerirPosicao(preco) {
  const pos = ESTADO.pos;
  if (!pos) return;
  if (pos.lado === 'compra') {
    if (preco <= pos.sl) { fecharPos(pos.sl, 'SL'); return; }
    if (preco >= pos.tp) { fecharPos(pos.tp, 'TP'); return; }
  } else {
    if (preco >= pos.sl) { fecharPos(pos.sl, 'SL'); return; }
    if (preco <= pos.tp) { fecharPos(pos.tp, 'TP'); return; }
  }
  if (Date.now() - pos.abertoEm > TEMPO_MAX_MS) { fecharPos(preco, 'TEMPO'); }
}

function abrirPos(lado, preco, rsi) {
  const cfg = SL_TP[ESTADO.risco] || SL_TP['1to1'];
  const sl = lado === 'compra' ? preco - cfg.sl : preco + cfg.sl;
  const tp = lado === 'compra' ? preco + cfg.tp : preco - cfg.tp;
  ESTADO.pos = { lado: lado, entrada: preco, sl: sl, tp: tp, rsi: rsi, abertoEm: Date.now() };
  logMsg('ABRIU ' + lado.toUpperCase() + ' @' + preco.toFixed(2) + ' | RSI ' + rsi + ' | SL ' + sl.toFixed(2) + ' / TP ' + tp.toFixed(2) + ' | risco ' + ESTADO.risco);
}

function checarSinal(preco) {
  if (ESTADO.pos) return;
  if (ESTADO.rsi === null) return;
  if (Date.now() - ESTADO.ultimoFechamento < COOLDOWN_MS) return;
  const r = ESTADO.rsi;
  if (r >= 80) {
    abrirPos(ESTADO.modo === 'tendencia' ? 'compra' : 'venda', preco, r);
  } else if (r <= 20) {
    abrirPos(ESTADO.modo === 'tendencia' ? 'venda' : 'compra', preco, r);
  }
}

// ===== CICLO A CADA 60 SEGUNDOS =====
let OCUPADO = false;
async function ciclo() {
  if (OCUPADO) return;
  OCUPADO = true;
  try {
    const dados = await pegarOuro();
    ESTADO.preco = Math.round(dados.preco * 100) / 100;
    ESTADO.fonte = dados.fonte;
    ESTADO.mercadoAberto = dados.aberto;
    ESTADO.atualizado = Date.now();
    ESTADO.erro = '';
    const r = rsiCalc(dados.closes, 14);
    if (r !== null) { ESTADO.rsi = Math.round(r); }
    if (ESTADO.ligado && ESTADO.mercadoAberto) {
      gerirPosicao(ESTADO.preco);
      checarSinal(ESTADO.preco);
    }
    await salvarEstado();
  } catch (e) {
    ESTADO.erro = String((e && e.message) || e);
  } finally {
    OCUPADO = false;
  }
}

// ===== PARTIDA =====
carregarEstado().finally(function () {
  setInterval(ciclo, 60000);
  ciclo();
});

// ===== API =====
app.get('/api/estado', (req, res) => { res.json(ESTADO); });

app.post('/api/bot', async (req, res) => {
  ESTADO.ligado = !!req.body.ligado;
  logMsg(ESTADO.ligado ? 'BOT LIGADO - modo ' + ESTADO.modo + ' / risco ' + ESTADO.risco : 'BOT DESLIGADO');
  await salvarEstado();
  res.json(ESTADO);
});

app.post('/api/config', async (req, res) => {
  if (req.body.modo === 'reversao' || req.body.modo === 'tendencia') { ESTADO.modo = req.body.modo; logMsg('Modo: ' + ESTADO.modo); }
  if (req.body.risco === '1to1' || req.body.risco === '1to2') { ESTADO.risco = req.body.risco; logMsg('Risco: ' + ESTADO.risco); }
  await salvarEstado();
  res.json(ESTADO);
});

app.post('/api/fechar', async (req, res) => {
  if (ESTADO.pos && ESTADO.preco > 0) { fecharPos(ESTADO.preco, 'MANUAL'); }
  await salvarEstado();
  res.json(ESTADO);
});

app.post('/api/reset', async (req, res) => {
  ESTADO = {
    ligado: false, modo: 'reversao', risco: '1to1', saldo: 10000, pos: null,
    historico: [], log: [], preco: ESTADO.preco, fonte: ESTADO.fonte, rsi: ESTADO.rsi,
    mercadoAberto: ESTADO.mercadoAberto, atualizado: ESTADO.atualizado, ultimoFechamento: 0,
    stats: { wins: 0, losses: 0, tempos: 0 }, erro: ''
  };
  logMsg('Conta reiniciada: 10.000 ficticios.');
  await salvarEstado();
  res.json(ESTADO);
});

app.post('/api/ia', (req, res) => {
  const t = [];
  t.push('== ANALISE MATRIXGOLD ==');
  t.push('Ouro agora: ' + (ESTADO.preco > 0 ? '$' + ESTADO.preco.toFixed(2) : 'coletando...'));
  t.push('RSI 14: ' + (ESTADO.rsi === null ? 'coletando velas...' : String(ESTADO.rsi)));
  t.push('Mercado: ' + (ESTADO.mercadoAberto ? 'ABERTO' : 'FECHADO'));
  t.push('Modo: ' + ESTADO.modo + ' / risco: ' + ESTADO.risco);
  let conselho = '';
  if (ESTADO.rsi === null) {
    conselho = 'Preciso de mais velas para opinar.';
  } else if (ESTADO.rsi >= 80) {
    conselho = ESTADO.modo === 'tendencia' ? 'RSI ' + ESTADO.rsi + ': forca compradora. No modo TENDENCIA o bot COMPRARIA.' : 'RSI ' + ESTADO.rsi + ': sobrecompra extrema. No modo REVERSAO o bot VENDERIA.';
  } else if (ESTADO.rsi <= 20) {
    conselho = ESTADO.modo === 'tendencia' ? 'RSI ' + ESTADO.rsi + ': pressao vendedora. No modo TENDENCIA o bot VENDERIA.' : 'RSI ' + ESTADO.rsi + ': sobrevenda extrema. No modo REVERSAO o bot COMPRARIA.';
  } else {
    conselho = 'RSI ' + ESTADO.rsi + ': zona neutra. O bot so age em extremos.';
  }
  if (!ESTADO.mercadoAberto) { conselho = conselho + ' Obs.: mercado fechado agora.'; }
  t.push('Opiniao: ' + conselho);
  t.push('Simulacao educativa, dinheiro ficticio.');
  res.json({ ok: true, text: t.join('\n') });
});

app.get('/api/pulse', (req, res) => { res.json({ ok: true, t: Date.now() }); });

// ===== SERVIDOR NO AR (UMA UNICA VEZ) =====
app.listen(PORT, () => {
  console.log('MatrixGold paper trading no ar!');
});
