// ================================================================
//  MATRIXGOLD - O CEREBRO COMPLETO (server.js)
//  Preco: Binance PAXG/USDT | IA: RSI 14 reversao | Espelho Binance
//  Zero dependencias externas: so modulo nativo do Node 18+
// ================================================================
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const CAB = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': 'application/json' };

// ---------------- 1. ESTADO ----------------
const estado = {
  ligado: false, modo: 'reversao', risco: '1to1', saldo: 10000,
  pos: null, historico: [], log: [], preco: 0, fonte: '',
  rsi: 50, mercadoAberto: true, atualizado: 0, ultimoFechamento: 0,
  stats: { wins: 0, losses: 0, tempos: 0 }, erro: ''
};

const PAR = 'PAXGUSDT';
const RSI_P = 14;
const ALVO_PCT = 0.006;
const STOP_PCT = 0.006;
const APOSTA_USD = 1000;

let velas = [];
let rsiAnterior = 50;

function anota(msg) {
  estado.log.push(new Date().toISOString() + ' | ' + msg);
  if (estado.log.length > 60) estado.log = estado.log.slice(-60);
  console.log('LOG: ' + msg);
}

function salvaEstado() {
  try { fs.writeFileSync(path.join(__dirname, 'estado.json'), JSON.stringify(estado)); } catch (e) { }
}

function carregaEstado() {
  try {
    const arq = path.join(__dirname, 'estado.json');
    if (fs.existsSync(arq)) {
      Object.assign(estado, JSON.parse(fs.readFileSync(arq, 'utf8')));
      anota('Estado recuperado do disco.');
    }
  } catch (e) { }
}

// ---------------- 2. PRECO E RSI ----------------
function calcRSI(f) {
  if (f.length < RSI_P + 1) return 50;
  const u = f.slice(-(RSI_P + 1));
  let g = 0, p = 0;
  for (let i = 1; i < u.length; i++) {
    const d = u[i] - u[i - 1];
    if (d >= 0) g += d; else p -= d;
  }
  if (p === 0) return 100;
  return Math.round((100 - 100 / (1 + g / p)) * 100) / 100;
}

async function buscaPreco() {
  try {
    const r = await fetch('https://api.binance.com/api/v3/klines?symbol=' + PAR + '&interval=5m&limit=100', { headers: CAB });
    const d = await r.json();
    if (!Array.isArray(d) || d.length < 20) throw new Error('resposta estranha');
    velas = [];
    for (const v of d) velas.push(Number(v[4]));
    estado.preco = velas[velas.length - 1];
    estado.fonte = 'PAXG/USD';
    estado.rsi = calcRSI(velas);
    estado.mercadoAberto = true;
    estado.atualizado = Date.now();
    if (estado.erro !== '') { estado.erro = ''; anota('Preco voltou via Binance PAXG.'); }
  } catch (e) {
    try {
      const r2 = await fetch('https://api.coinbase.com/v2/prices/PAXG-USD/spot', { headers: CAB });
      const d2 = await r2.json();
      const p2 = Number(d2.data.amount);
      if (p2 > 0) {
        estado.preco = p2; estado.fonte = 'Coinbase PAXG';
        estado.mercadoAberto = true; estado.atualizado = Date.now(); estado.erro = '';
      }
    } catch (e2) { estado.erro = 'Sem resposta: ' + e.message; }
  }
}

// ---------------- 3. IA: ABRE E FECHA POSICOES ----------------
function abrePos(lado) {
  if (Date.now() - estado.ultimoFechamento < 5 * 60 * 1000) return;
  const entrada = estado.preco;
  const alvo = lado === 'compra' ? entrada * (1 + ALVO_PCT) : entrada * (1 - ALVO_PCT);
  const stop = lado === 'compra' ? entrada * (1 - STOP_PCT) : entrada * (1 + STOP_PCT);
  estado.pos = { lado: lado, entrada: entrada, abertura: Date.now(), alvo: alvo, stop: stop, aposta: APOSTA_USD };
  anota('ABRIU ' + lado.toUpperCase() + ' a ' + entrada.toFixed(2) + ' | alvo ' + alvo.toFixed(2) + ' | stop ' + stop.toFixed(2));
  salvaEstado();
}

function fechaPos(saida, motivo) {
  const p = estado.pos;
  if (!p) return;
  const unidades = p.aposta / p.entrada;
  let resultado = p.lado === 'compra' ? (saida - p.entrada) * unidades : (p.entrada - saida) * unidades;
  resultado = Math.round(resultado * 100) / 100;
  estado.saldo = Math.round((estado.saldo + resultado) * 100) / 100;
  if (resultado >= 0) estado.stats.wins++; else estado.stats.losses++;
  const durou = (Date.now() - p.abertura) / 60000;
  estado.stats.tempos = durou;
  estado.historico.push({ lado: p.lado, entrada: p.entrada, saida: saida, resultado: resultado, motivo: motivo, durouMin: Math.round(durou) });
  if (estado.historico.length > 100) estado.historico = estado.historico.slice(-100);
  estado.pos = null;
  estado.ultimoFechamento = Date.now();
  anota('FECHOU (' + motivo + '): ' + (resultado >= 0 ? '+' : '') + resultado + ' USD | saldo ' + estado.saldo);
  salvaEstado();
}

function pensa() {
  if (!estado.ligado) { rsiAnterior = estado.rsi; return; }
  if (estado.preco <= 0) return;
  if (!estado.pos) {
    if (rsiAnterior >= 70 && estado.rsi < 70) abrePos('venda');
    else if (rsiAnterior <= 30 && estado.rsi > 30) abrePos('compra');
  } else {
    const p = estado.pos;
    if (p.lado === 'compra') {
      if (estado.preco >= p.alvo) fechaPos(p.alvo, 'alvo');
      else if (estado.preco <= p.stop) fechaPos(p.stop, 'stop');
    } else {
      if (estado.preco <= p.alvo) fechaPos(p.alvo, 'alvo');
      else if (estado.preco >= p.stop) fechaPos(p.stop, 'stop');
    }
  }
  rsiAnterior = estado.rsi;
}

// ---------------- 4. ESPELHO BINANCE ----------------
const ESP_MODO = process.env.BINANCE_MODO || 'desligado';
const ESP_KEY = process.env.BINANCE_KEY || '';
const ESP_SECRET = process.env.BINANCE_SECRET || '';
const ESP_PAR = process.env.BINANCE_PAR || 'PAXGUSDT';
const ESP_USDT = Number(process.env.BINANCE_ORDEM_USDT || '20');

function espUrl() {
  if (ESP_MODO === 'demo') return 'https://testnet.binance.vision';
  if (ESP_MODO === 'real') return 'https://api.binance.com';
  return '';
}
function espAtivo() { return (ESP_MODO === 'demo' || ESP_MODO === 'real') && ESP_KEY !== '' && ESP_SECRET !== ''; }

async function espChamada(metodo, caminho, params) {
  if (!espAtivo()) return null;
  try {
    const p = Object.assign({}, params || {});
    p.timestamp = Date.now();
    p.recvWindow = 20000;
    const qs = new URLSearchParams(p).toString();
    const sig = crypto.createHmac('sha256', ESP_SECRET).update(qs).digest('hex');
    const r = await fetch(espUrl() + caminho + '?' + qs + '&signature=' + sig, {
      method: metodo,
      headers: { 'User-Agent': 'Mozilla/5.0', 'X-MBX-APIKEY': ESP_KEY }
    });
    return await r.json();
  } catch (e) { return null; }
}

async function espSaldo(ativo) {
  const c = await espChamada('GET', '/api/v3/account', {});
  if (!c || !c.balances) return 0;
  let t = 0;
  for (const b of c.balances) { if (b.asset === ativo) t = Number(b.free) + Number(b.locked); }
  return t;
}

async function espVenderTudo(tem, ativo) {
  try {
    const r = await fetch(espUrl() + '/api/v3/exchangeInfo?symbol=' + ESP_PAR, { headers: CAB });
    const d = await r.json();
    let step = 0.001;
    for (const s of d.symbols) { for (const f of s.filters) { if (f.filterType === 'LOT_SIZE') step = Number(f.stepSize); } }
    const casas = Math.round(1 / step);
    const qtd = Math.floor(tem * casas) / casas;
    if (qtd <= 0) return;
    const res = await espChamada('POST', '/api/v3/order', { symbol: ESP_PAR, side: 'SELL', type: 'MARKET', quantity: qtd });
    if (res && res.orderId) anota('ESPELHO ' + ESP_MODO.toUpperCase() + ': VENDA ok, ordem ' + res.orderId);
    else anota('ESPELHO ' + ESP_MODO.toUpperCase() + ': venda falhou: ' + JSON.stringify(res));
  } catch (e) { }
}

setInterval(async function () {
  if (!espAtivo()) return;
  try {
    const comprado = estado.pos && estado.pos.lado === 'compra';
    const ativo = ESP_PAR.replace('USDT', '');
    const tem = await espSaldo(ativo);
    if (comprado && tem <= 0) {
      const res = await espChamada('POST', '/api/v3/order', { symbol: ESP_PAR, side: 'BUY', type: 'MARKET', quoteOrderQty: ESP_USDT });
      if (res && res.orderId) anota('ESPELHO ' + ESP_MODO.toUpperCase() + ': COMPRA ok, ordem ' + res.orderId);
      else anota('ESPELHO ' + ESP_MODO.toUpperCase() + ': compra falhou: ' + JSON.stringify(res));
    } else if (!comprado && tem > 0) {
      await espVenderTudo(tem, ativo);
    }
  } catch (e) { }
}, 60000);

// ---------------- 5. SERVIDOR WEB (painel + API) ----------------
function corpo(req) {
  return new Promise(function (resolve) {
    let d = '';
    req.on('data', function (p) { d += p; });
    req.on('end', function () { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } });
  });
}
function responde(res, cod, dados) {
  res.writeHead(cod, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(JSON.stringify(dados));
}
function arq(res, nome, tipo) {
  fs.readFile(path.join(__dirname, nome), function (err, c) {
    if (err) { res.writeHead(404); res.end('Nao encontrado'); return; }
    res.writeHead(200, { 'Content-Type': tipo });
    res.end(c);
  });
}
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

const servidor = http.createServer(async function (req, res) {
  const u = new URL(req.url, 'http://x');
  const rota = u.pathname;
  if (req.method === 'OPTIONS') { responde(res, 200, { ok: true }); return; }

  if (rota === '/api/estado') { responde(res, 200, estado); return; }
  if (rota === '/api/pulse') { responde(res, 200, { ok: true }); return; }
  if (rota === '/api/historico') { responde(res, 200, estado.historico); return; }
  if (rota === '/api/ligar') { estado.ligado = true; anota('Robo LIGADO.'); salvaEstado(); responde(res, 200, estado); return; }
  if (rota === '/api/desligar') { estado.ligado = false; anota('Robo PAUSADO.'); salvaEstado(); responde(res, 200, estado); return; }

  if (rota === '/api/painel' || rota === '/api/acao') {
    const b = await corpo(req);
    const acao = String(b.acao || b.action || u.searchParams.get('acao') || '');
    if (acao === 'ligar' || acao === 'alternar' && !estado.ligado) { estado.ligado = true; anota('Robo LIGADO.'); }
    else if (acao === 'desligar' || acao === 'alternar' && estado.ligado) { estado.ligado = false; anota('Robo PAUSADO.'); }
    else if (acao === 'modo') { estado.modo = String(b.valor || b.modo || estado.modo); anota('Modo: ' + estado.modo); }
    else if (acao === 'risco') { estado.risco = String(b.valor || b.risco || estado.risco); anota('Risco: ' + estado.risco); }
    else if (acao === 'resetar') {
      estado.saldo = 10000; estado.pos = null; estado.historico = [];
      estado.stats = { wins: 0, losses: 0, tempos: 0 };
      anota('Conta de treinamento ZERADA.');
    }
    else if (acao === 'fechar') { if (estado.pos) fechaPos(estado.preco, 'manual'); }
    salvaEstado();
    responde(res, 200, estado);
    return;
  }

  if (rota === '/' || rota === '/index.html') { arq(res, 'index.html', 'text/html; charset=utf-8'); return; }
  const e = path.extname(rota);
  if (e && TIPOS[e]) { arq(res, rota.replace(/^\//, ''), TIPOS[e]); return; }
  responde(res, 404, { erro: 'rota desconhecida' });
});

// ---------------- 6. PARTIDA ----------------
carregaEstado();
buscaPreco();
setInterval(buscaPreco, 60000);
setInterval(pensa, 30000);
if (espAtivo()) anota('ESPELHO BINANCE ativo: modo ' + ESP_MODO + ' | par ' + ESP_PAR);
servidor.listen(PORT, function () { console.log('MATRIXGOLD online | porta ' + PORT + ' | espelho: ' + ESP_MODO); });
