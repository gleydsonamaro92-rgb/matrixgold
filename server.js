// ============================================================
//  MATRIXGOLD — server.js COMPLETO
//  Robô RSI 14 (Binance Spot) + painel /status + painel /config
// ============================================================
const express = require('express');
const crypto  = require('crypto');
const fs      = require('fs');
const path    = require('path');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const HOST = 'https://api.binance.com';

// ---------------- Armazenamento (arquivo local) ----------------
const DATA_DIR  = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'config.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const configPadrao = {
  apiKey:  process.env.BINANCE_API_KEY  || '',
  apiSecret: process.env.BINANCE_API_SECRET || '',
  modo: 'simulacao',
  pares: ['BTCUSDT', 'ETHUSDT'],
  intervalo: '15m',
  rsiPeriodo: 14,
  rsiCompra: 30,
  rsiVenda: 70,
  valorOperacao: 20,
  saldoSim: 1000,
  pin: '',
  posicoes: {}
};

let config;
try {
  config = Object.assign({}, configPadrao, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
} catch (e) {
  config = { ...configPadrao };
}

function persistir() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(config, null, 2)); }
  catch (e) { console.log('⚠️ Não consegui salvar config:', e.message); }
}

// ---------------- Estado do bot ----------------
const bot = { inicio: Date.now(), ultimoCiclo: null, erro: null, ultimoRSI: {}, operacoes: [], saldoRealUSDT: null };

function registrar(texto) {
  const hora = new Date().toLocaleTimeString('pt-BR');
  bot.operacoes.unshift({ hora, texto });
  if (bot.operacoes.length > 60) bot.operacoes.pop();
  console.log('[' + hora + '] ' + texto);
}

// ---------------- Binance: helpers ----------------
async function fetchJSON(url, options = {}) {
  const controle = new AbortController();
  const t = setTimeout(() => controle.abort(), 15000);
  try {
    const r = await fetch(url, { ...options, signal: controle.signal });
    const texto = await r.text();
    let dados;
    try { dados = JSON.parse(texto); } catch (e) { throw new Error('Resposta não-JSON: ' + texto.slice(0, 120)); }
    if (!r.ok) throw new Error('Binance ' + r.status + ': ' + (dados.msg || texto.slice(0, 120)));
    return dados;
  } finally { clearTimeout(t); }
}

function assinar(query) {
  return crypto.createHmac('sha256', config.apiSecret).update(query).digest('hex');
}

async function requisicaoAssinada(metodo, caminho, params = {}) {
  params.timestamp = Date.now();
  params.recvWindow = 10000;
  const query = new URLSearchParams(params).toString();
  const url = HOST + caminho + '?' + query + '&signature=' + assinar(query);
  return fetchJSON(url, { method: metodo, headers: { 'X-MBX-APIKEY': config.apiKey } });
}

// ---------------- RSI 14 (método de Wilder) ----------------
function calcularRSI(fechamentos, periodo) {
  if (fechamentos.length < periodo + 1) return null;
  let ganho = 0, perda = 0;
  for (let i = 1; i <= periodo; i++) {
    const d = fechamentos[i] - fechamentos[i - 1];
    if (d >= 0) ganho += d; else perda -= d;
  }
  let mediaG = ganho / periodo, mediaP = perda / periodo;
  for (let i = periodo + 1; i < fechamentos.length; i++) {
    const d = fechamentos[i] - fechamentos[i - 1];
    mediaG = (mediaG * (periodo - 1) + Math.max(d, 0)) / periodo;
    mediaP = (mediaP * (periodo - 1) + Math.max(-d, 0)) / periodo;
  }
  if (mediaP === 0) return 100;
  return 100 - 100 / (1 + mediaG / mediaP);
}

// ---------------- Filtros da Binance (precisão da quantidade) ----------------
const passoPorPar = {};
async function obterPasso(symbol) {
  if (passoPorPar[symbol]) return passoPorPar[symbol];
  const info = await fetchJSON(HOST + '/api/v3/exchangeInfo?symbol=' + symbol);
  const f = info.symbols[0].filters.find(x => x.filterType === 'LOT_SIZE');
  passoPorPar[symbol] = f.stepSize;
  return f.stepSize;
}
function ajustarQty(qty, passo) {
  const p = parseFloat(passo);
  const casas = (String(passo).split('.')[1] || '').length;
  return Number((Math.floor(qty / p) * p).toFixed(casas));
}

// ---------------- Operações ----------------
async function comprar(symbol, precoRef) {
  const valor = Number(config.valorOperacao);
  if (config.modo === 'simulacao') {
    const qty = valor / precoRef;
    config.saldoSim -= valor;
    config.posicoes[symbol] = { qty, preco: precoRef };
    persistir();
    registrar('🧪 COMPRA simulada: ' + qty.toFixed(6) + ' ' + symbol.replace('USDT', '') + ' @ ' + precoRef.toFixed(2) + ' USDT');
    return;
  }
  const ordem = await requisicaoAssinada('POST', '/api/v3/order', { symbol, side: 'BUY', type: 'MARKET', quoteOrderQty: valor });
  const qty = parseFloat(ordem.executedQty);
  const gasto = parseFloat(ordem.cummulativeQuoteQty);
  if (!qty) throw new Error('Compra sem execução: ' + JSON.stringify(ordem).slice(0, 150));
  config.posicoes[symbol] = { qty, preco: gasto / qty };
  persistir();
  registrar('💰 COMPRA REAL: ' + qty + ' ' + symbol + ' @ ~' + (gasto / qty).toFixed(2) + ' USDT');
}

async function vender(symbol, precoRef) {
  const pos = config.posicoes[symbol];
  if (!pos) return;
  if (config.modo === 'simulacao') {
    const valor = pos.qty * precoRef;
    const lucro = valor - pos.qty * pos.preco;
    config.saldoSim += valor;
    delete config.posicoes[symbol];
    persistir();
    registrar('🧪 VENDA simulada: +' + valor.toFixed(2) + ' USDT (' + (lucro >= 0 ? 'lucro' : 'prejuízo') + ' ' + lucro.toFixed(2) + ')');
    return;
  }
  const passo = await obterPasso(symbol);
  const qty = ajustarQty(pos.qty, passo);
  if (qty <= 0) { delete config.posicoes[symbol]; persistir(); registrar('⚠️ Qtde insuficiente p/ vender ' + symbol + ' (dust)'); return; }
  const ordem = await requisicaoAssinada('POST', '/api/v3/order', { symbol, side: 'SELL', type: 'MARKET', quantity: qty });
  const recebido = parseFloat(ordem.cummulativeQuoteQty);
  const lucro = recebido - pos.qty * pos.preco;
  delete config.posicoes[symbol];
  persistir();
  registrar('💰 VENDA REAL: +' + recebido.toFixed(2) + ' USDT (' + (lucro >= 0 ? 'lucro' : 'prejuízo') + ' ' + lucro.toFixed(2) + ')');
}

// ---------------- Ciclo principal (roda a cada 1 min) ----------------
let cicloRodando = false;
async function ciclo() {
  if (cicloRodando || !config.pares.length) return;
  cicloRodando = true;
  try {
    for (const symbol of config.pares) {
      const dados = await fetchJSON(HOST + '/api/v3/klines?symbol=' + symbol + '&interval=' + config.intervalo + '&limit=100');
      const fechamentos = dados.map(k => parseFloat(k[4]));
      const rsi = calcularRSI(fechamentos, Number(config.rsiPeriodo) || 14);
      if (rsi === null) continue;
      bot.ultimoRSI[symbol] = Math.round(rsi * 10) / 10;
      const preco = fechamentos[fechamentos.length - 1];
      const temPos = !!config.posicoes[symbol];
      if (!temPos && rsi <= Number(config.rsiCompra))      await comprar(symbol, preco);
      else if (temPos && rsi >= Number(config.rsiVenda))  await vender(symbol, preco);
    }
    bot.ultimoCiclo = new Date().toLocaleTimeString('pt-BR');
    bot.erro = null;
    if (config.modo === 'real') await atualizarSaldoReal();
  } catch (e) {
    bot.erro = e.message || String(e);
    registrar('⚠️ Erro no ciclo: ' + bot.erro);
  } finally {
    cicloRodando = false;
  }
}

async function atualizarSaldoReal() {
  try {
    const conta = await requisicaoAssinada('GET', '/api/v3/account');
    const usdt = (conta.balances || []).find(b => b.asset === 'USDT');
    bot.saldoRealUSDT = usdt ? Number(usdt.free) : null;
  } catch (e) { bot.saldoRealUSDT = null; }
}

// ---------------- Páginas ----------------
function check(v, atual) { return v === atual ? 'checked' : ''; }
function sel(v, atual)  { return v === atual ? 'selected' : ''; }

app.get('/', (req, res) => res.redirect('/status'));

app.get('/status', (req, res) => {
  const min = Math.floor((Date.now() - bot.inicio) / 60000);
  const uptime = min >= 60 ? Math.floor(min / 60) + 'h ' + (min % 60) + 'min' : min + ' min';
  const modoTxt = config.modo === 'real' ? '💰 REAL' : '🧪 SIMULAÇÃO';
  const corModo = config.modo === 'real' ? '#f44336' : '#4caf50';
  const saldo = config.modo === 'real'
    ? (bot.saldoRealUSDT !== null ? bot.saldoRealUSDT.toFixed(2) + ' USDT (Binance)' : '—')
    : config.saldoSim.toFixed(2) + ' USDT (simulado)';
  let chips = Object.keys(bot.ultimoRSI).map(s => {
    const v = bot.ultimoRSI[s];
    const cor = v <= Number(config.rsiCompra) ? '#4caf50' : (v >= Number(config.rsiVenda) ? '#f44336' : '#2196f3');
    return '<div style="display:inline-block;background:#222;padding:10px 16px;margin:4px;border-radius:8px;border:1px solid #444">' +
           '<b style="color:#ddd">' + s + '</b><br><span style="font-size:22px;color:' + cor + '">' + v + '</span></div>';
  }).join('');
  if (!chips) chips = '<p style="color:#888">Aguardando o primeiro ciclo (até 1 minuto)…</p>';
  let pos = Object.keys(config.posicoes).map(s => {
    const p = config.posicoes[s];
    return '<tr><td><b>' + s + '</b></td><td>' + p.qty.toFixed(6) + '</td><td>' + p.preco.toFixed(2) + ' USDT</td></tr>';
  }).join('');
  const tabelaPos = pos ? '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%"><tr style="color:#888"><th>Par</th><th>Quantidade</th><th>Preço de compra</th></tr>' + pos + '</table>' : '<p style="color:#888">Nenhuma posição aberta agora.</p>';
  const linhas = bot.operacoes.map(o => '<tr><td style="white-space:nowrap;color:#888">' + o.hora + '</td><td>' + o.texto + '</td></tr>').join('');
  const tabela = linhas ? '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%"><tr style="color:#888"><th>Hora</th><th>Ação</th></tr>' + linhas + '</table>'
    : '<p style="color:#888">Nenhuma operação ainda — o robô compra quando o RSI cai abaixo de ' + config.rsiCompra + ' e vende acima de ' + config.rsiVenda + '.</p>';
  const banner = !config.apiKey ? '<p style="background:#5c2b2b;padding:10px;border-radius:8px">⚠️ Sem API Key configurada — <a href="/config" style="color:#ffd54f">clique aqui</a> para configurar.</p>' : '';
  const erro = bot.erro ? '<p style="background:#5c2b2b;padding:10px;border-radius:8px">⚠️ Último erro: ' + bot.erro + '</p>' : '';
  res.send(
    '<html><head><meta charset="utf-8"><meta http-equiv="refresh" content="10"><title>MatrixGold — Status</title></head>' +
    '<body style="font-family:sans-serif;background:#111;color:#eee;padding:30px;max-width:820px;margin:auto">' +
    '<h1>🤖 MatrixGold — Painel do Robô</h1>' + banner + erro +
    '<p><b>Status:</b> 🟢 Online há ' + uptime + ' · <b>Modo:</b> <span style="color:' + corModo + '">' + modoTxt + '</span></p>' +
    '<p><b>Saldo:</b> ' + saldo + ' · <b>Último ciclo:</b> ' + (bot.ultimoCiclo || '—') + '</p>' +
    '<h3>📉 RSI atual:</h3>' + chips +
    '<h3>📦 Posições abertas:</h3>' + tabelaPos +
    '<h3>📜 Últimas ações:</h3>' + tabela +
    '<p style="color:#888;margin-top:20px">Atualiza sozinho a cada 10s · <a href="/config" style="color:#ffd54f">⚙️ Configurações</a></p>' +
    '</body></html>');
});

app.get('/config', (req, res) => {
  const msg = req.query.msg ? String(req.query.msg) : '';
  const keyDica = config.apiKey ? '(salva: ' + config.apiKey.slice(0, 4) + '…' + config.apiKey.slice(-4) + ' — deixe vazio p/ manter)' : '';
  const pinCampo = config.pin
    ? '<label>🔑 PIN atual (obrigatório p/ salvar)<input type="password" name="pin" required></label>'
    : '<label>🔑 Criar PIN de proteção (opcional, recomendado)<input type="text" name="pin" inputmode="numeric" placeholder="ex: 1234"></label>';
  res.send(
    '<html><head><meta charset="utf-8"><title>MatrixGold — Config</title></head>' +
    '<body style="font-family:sans-serif;background:#111;color:#eee;padding:30px;max-width:640px;margin:auto">' +
    '<h1>⚙️ MatrixGold — Configurações</h1>' +
    (msg ? '<p style="background:#1e3a1e;padding:10px;border-radius:8px">' + msg + '</p>' : '') +
    '<form method="POST" action="/config" style="display:grid;gap:14px">' +
    '<label>API Key ' + keyDica + '<input type="text" name="apiKey" style="width:100%"></label>' +
    '<label>API Secret (deixe vazio p/ manter a salva)<input type="password" name="apiSecret" style="width:100%"></label>' +
    '<label>Modo de operação:<br>' +
    '<input type="radio" name="modo" value="simulacao" ' + check('simulacao', config.modo) + '> 🧪 Simulação &nbsp;&nbsp;' +
    '<input type="radio" name="modo" value="real" ' + check('real', config.modo) + '> 💰 Real</label>' +
    '<label>Pares (separados por vírgula)<input type="text" name="pares" value="' + config.pares.join(', ') + '" style="width:100%"></label>' +
    '<label>Vela dos candles:<select name="intervalo">' +
    '<option value="5m" ' + sel('5m', config.intervalo) + '>5 minutos</option>' +
    '<option value="15m" ' + sel('15m', config.intervalo) + '>15 minutos (recomendado)</option>' +
    '<option value="1h" ' + sel('1h', config.intervalo) + '>1 hora</option></select></label>' +
    '<label>Período do RSI <input type="number" name="rsiPeriodo" value="' + config.rsiPeriodo + '" style="width:80px"></label>' +
    '<label>Comprar quando RSI ficar abaixo de <input type="number" name="rsiCompra" value="' + config.rsiCompra + '" style="width:80px"></label>' +
    '<label>Vender quando RSI passar de <input type="number" name="rsiVenda" value="' + config.rsiVenda + '" style="width:80px"></label>' +
    '<label>Valor por operação (USDT) <input type="number" name="valorOperacao" value="' + config.valorOperacao + '" style="width:100px"></label>' +
    '<label>Saldo inicial da simulação (USDT) <input type="number" name="saldoSim" value="' + config.saldoSim + '" style="width:100px"></label>' +
    pinCampo +
    '<button type="submit" style="padding:12px;background:#4caf50;border:0;color:#000;font-weight:bold;border-radius:8px;cursor:pointer">💾 SALVAR</button>' +
    '</form><p style="color:#888;margin-top:20px"><a href="/status" style="color:#ffd54f">← Voltar ao painel</a></p>' +
    '</body></html>');
});

app.post('/config', (req, res) => {
  const b = req.body;
  const voltar = (m) => res.redirect('/config?msg=' + encodeURIComponent(m));
  if (config.pin && String(b.pin || '') !== config.pin) return voltar('❌ PIN incorreto — nada foi salvo.');
  const pares = String(b.pares || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  if (!pares.length) return voltar('❌ Informe pelo menos um par (ex: BTCUSDT, ETHUSDT).');
  if (String(b.apiKey || '').trim())    config.apiKey    = String(b.apiKey).trim();
  if (String(b.apiSecret || '').trim()) config.apiSecret = String(b.apiSecret).trim();
  if (!config.apiKey) return voltar('❌ Informe a API Key.');
  config.modo          = b.modo === 'real' ? 'real' : 'simulacao';
  config.pares         = pares;
  config.intervalo     = ['5m', '15m', '1h'].includes(b.intervalo) ? b.intervalo : '15m';
  config.rsiPeriodo    = Number(b.rsiPeriodo) || 14;
  config.rsiCompra     = Number(b.rsiCompra) || 30;
  config.rsiVenda      = Number(b.rsiVenda) || 70;
  config.valorOperacao = Number(b.valorOperacao) > 0 ? Number(b.valorOperacao) : 20;
  config.saldoSim      = Number(b.saldoSim) >= 0 ? Number(b.saldoSim) : 1000;
  if (!config.pin && String(b.pin || '').trim()) config.pin = String(b.pin).trim();
  persistir();
  registrar('⚙️ Configuração salva — modo: ' + config.modo + ', pares: ' + pares.join(', '));
  voltar('✅ Salvo com sucesso! O robô já está usando a nova configuração.');
});

// ---------------- Start ----------------
setInterval(ciclo, 60000);
setTimeout(ciclo, 5000);
app.listen(PORT, () => console.log('🚀 MatrixGold rodando na porta ' + PORT));
