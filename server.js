// MATRIXGOLD 2.0 — RSI compra/venda + recuperação 1→2→aceita loss
const express = require('express');
const crypto  = require('crypto');
const fs      = require('fs');
const path    = require('path');
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const PORT = process.env.PORT || 3000;
const HOST = 'https://api.binance.com';

// ---------- Config em arquivo ----------
const DATA_DIR  = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'config.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const configPadrao = {
  apiKey: process.env.BINANCE_API_KEY || '', apiSecret: process.env.BINANCE_API_SECRET || '',
  modo: 'simulacao', pares: ['BTCUSDT','ETHUSDT'], intervalo: '15m',
  rsiPeriodo: 14, rsiCompra: 30, rsiVenda: 70, rsiNeutro: 50,
  valorOperacao: 1, saldoSim: 100, pin: '', posicoes: {}, mg: {}
};
let config;
try { config = Object.assign({}, configPadrao, JSON.parse(fs.readFileSync(DATA_FILE,'utf8'))); }
catch(e) { config = {...configPadrao}; }
if (!config.mg) config.mg = {};
if (!config.posicoes) config.posicoes = {};
function persistir(){ try { fs.writeFileSync(DATA_FILE, JSON.stringify(config,null,2)); } catch(e){} }

// ---------- Estado ----------
const bot = { inicio: Date.now(), ultimoCiclo:null, erro:null, ultimoRSI:{}, operacoes:[], saldoRealUSDT:null, stats:{wins:0,losses:0} };
function registrar(t){
  const h = new Date().toLocaleTimeString('pt-BR');
  bot.operacoes.unshift({ hora:h, texto:String(t).replace(/</g,'&lt;') });
  if (bot.operacoes.length > 60) bot.operacoes.pop();
  console.log('['+h+'] '+t);
}

// ---------- Binance ----------
async function fetchJSON(url, opts={}){
  const c = new AbortController(); const t = setTimeout(()=>c.abort(),15000);
  try {
    const r = await fetch(url, {...opts, signal:c.signal});
    const tx = await r.text(); let d;
    try { d = JSON.parse(tx); } catch(e){ throw new Error('Não-JSON: '+tx.slice(0,100)); }
    if (!r.ok) throw new Error('Binance '+r.status+': '+(d.msg||tx.slice(0,100)));
    return d;
  } finally { clearTimeout(t); }
}
const assinar = q => crypto.createHmac('sha256', config.apiSecret).update(q).digest('hex');
async function assinada(metodo, caminho, params={}){
  params.timestamp = Date.now(); params.recvWindow = 10000;
  const q = new URLSearchParams(params).toString();
  return fetchJSON(HOST+caminho+'?'+q+'&signature='+assinar(q), { method:metodo, headers:{'X-MBX-APIKEY':config.apiKey} });
}

// ---------- RSI ----------
function calcularRSI(f,p){
  if (f.length < p+1) return null;
  let g=0,l=0;
  for(let i=1;i<=p;i++){ const d=f[i]-f[i-1]; if(d>=0)g+=d; else l-=d; }
  let mg=g/p, mp=l/p;
  for(let i=p+1;i<f.length;i++){ const d=f[i]-f[i-1];
    mg=(mg*(p-1)+Math.max(d,0))/p; mp=(mp*(p-1)+Math.max(-d,0))/p; }
  if(mp===0) return 100;
  return 100-100/(1+mg/mp);
}

// ---------- Filtros ----------
const passoPorPar = {};
async function obterPasso(s){
  if (passoPorPar[s]) return passoPorPar[s];
  const info = await fetchJSON(HOST+'/api/v3/exchangeInfo?symbol='+s);
  passoPorPar[s] = info.symbols[0].filters.find(x=>x.filterType==='LOT_SIZE').stepSize;
  return passoPorPar[s];
}
function ajustarQty(q,passo){
  const p=parseFloat(passo); const c=(String(passo).split('.')[1]||'').length;
  return Number((Math.floor(q/p)*p).toFixed(c));
}

// ---------- RECUPERAÇÃO 1→2→ACEITA ----------
const estadoMG = s => config.mg[s] || { escalado:false, ultimo:null, pnl:0 };
function registrarResultado(symbol, pnl, eraDobrada){
  const m = config.mg[symbol] = estadoMG(symbol);
  m.pnl = pnl;
  if (pnl >= 0) { m.ultimo='win'; m.escalado=false; }
  else { m.ultimo='loss'; m.escalado = eraDobrada ? false : true; }
  persistir(); return m;
}

// ---------- ABRIR ----------
async function abrir(symbol, direcao, preco){
  const base = Number(config.valorOperacao)||1;
  const m = estadoMG(symbol);
  const valor = m.escalado ? base*2 : base;
  const tag = m.escalado ? ' (🔁 RECUPERAÇÃO)' : '';
  if (direcao==='venda' && config.modo==='real') return;
  if (config.modo==='real' && valor < 10) { registrar('⚠️ Valor '+valor+' USDT < mínimo Binance (~10) — entrada pulada em '+symbol); return; }
  if (config.modo==='simulacao' && Number(config.saldoSim) < valor) { registrar('⚠️ Saldo insuficiente p/ '+direcao+' em '+symbol+' ('+valor+' USDT)'); return; }
  if (direcao==='compra' && config.modo==='real') {
    const o = await assinada('POST','/api/v3/order',{symbol,side:'BUY',type:'MARKET',quoteOrderQty:valor});
    const qty = parseFloat(o.executedQty), gasto = parseFloat(o.cummulativeQuoteQty);
    if (!qty) throw new Error('Compra sem execução');
    config.posicoes[symbol] = { direcao, qty, preco:gasto/qty, valor:gasto, escalada:m.escalado };
    persistir(); registrar('💰 ENTRADA 📈 COMPRA '+symbol+' — '+gasto.toFixed(2)+' USDT @ ~'+(gasto/qty).toFixed(2)+tag);
    return;
  }
  if (direcao==='compra') config.saldoSim = Number(config.saldoSim) - valor;
  const qty = valor / preco;
  config.posicoes[symbol] = { direcao, qty, preco, valor, escalada:m.escalado };
  persistir();
  registrar('🧪 ENTRADA '+(direcao==='compra'?'📈 COMPRA':'📉 VENDA')+' '+symbol+' — '+valor.toFixed(2)+' USDT @ '+preco.toFixed(2)+tag);
}

// ---------- FECHAR ----------
async function fechar(symbol, preco){
  const pos = config.posicoes[symbol];
  if (!pos) return;
  const eraDobrada = !!pos.escalada;
  let pnl;
  if (pos.direcao==='compra' && config.modo==='real') {
    const qty = ajustarQty(pos.qty, await obterPasso(symbol));
    if (qty<=0) { delete config.posicoes[symbol]; persistir(); registrar('⚠️ Dust em '+symbol); return; }
    const o = await assinada('POST','/api/v3/order',{symbol,side:'SELL',type:'MARKET',quantity:qty});
    pnl = parseFloat(o.cummulativeQuoteQty) - Number(pos.valor);
  } else if (pos.direcao==='compra') {
    const rec = pos.qty*preco;
    config.saldoSim = Number(config.saldoSim)+rec;
    pnl = rec - Number(pos.valor);
  } else {
    pnl = (Number(pos.preco)-preco)*pos.qty;
    config.saldoSim = Number(config.saldoSim)+pnl;
  }
  delete config.posicoes[symbol];
  if (pnl>=0) bot.stats.wins++; else bot.stats.losses++;
  const m = registrarResultado(symbol, pnl, eraDobrada);
  const base = Number(config.valorOperacao)||1;
  registrar((pnl>=0?'✅ WIN ':'❌ LOSS ')+symbol+' ('+pos.direcao+') '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT — próxima: '
    +(m.escalado?(base*2).toFixed(2)+' 🔁':base.toFixed(2))
    +(eraDobrada&&pnl<0?' (LOSS ACEITO ✅)':''));
}

// ---------- Ciclo ----------
let cicloRodando = false; const skipLog = {};
async function ciclo(){
  if (cicloRodando || !config.pares.length) return;
  cicloRodando = true;
  try {
    for (const symbol of config.pares) {
      const dados = await fetchJSON(HOST+'/api/v3/klines?symbol='+symbol+'&interval='+config.intervalo+'&limit=100');
      const fech = dados.map(k=>parseFloat(k[4]));
      const rsi = calcularRSI(fech, Number(config.rsiPeriodo)||14);
      if (rsi===null) continue;
      bot.ultimoRSI[symbol] = Math.round(rsi*10)/10;
      const preco = fech[fech.length-1];
      const pos = config.posicoes[symbol];
      if (pos) {
        if (pos.direcao==='compra' && rsi>=Number(config.rsiNeutro)) await fechar(symbol, preco);
        else if (pos.direcao==='venda' && rsi<=Number(config.rsiNeutro)) await fechar(symbol, preco);
      } else if (rsi<=Number(config.rsiCompra)) {
        await abrir(symbol,'compra',preco);
      } else if (rsi>=Number(config.rsiVenda)) {
        if (config.modo==='real') {
          const agora = Date.now();
          if (!skipLog[symbol]||agora-skipLog[symbol]>600000){ skipLog[symbol]=agora; registrar('👉 Sinal VENDA '+symbol+' (RSI '+rsi+') pulado — Spot real não fazShort'); }
        } else await abrir(symbol,'venda',preco);
      }
    }
    bot.ultimoCiclo = new Date().toLocaleTimeString('pt-BR');
    bot.erro = null;
    if (config.modo==='real') {
      try { const c = await assinada('GET','/api/v3/account');
        const u = (c.balances||[]).find(b=>b.asset==='USDT');
        bot.saldoRealUSDT = u ? Number(u.free) : null;
      } catch(e){ bot.saldoRealUSDT = null; }
    }
  } catch(e){ bot.erro = e.message||String(e); registrar('⚠️ Erro no ciclo: '+bot.erro); }
  finally { cicloRodando = false; }
}

// ---------- CSS ----------
const CSS = `<style>
*{box-sizing:border-box}body{margin:0;font-family:sans-serif;color:#eee;background:#111;padding:20px}
.wrap{max-width:840px;margin:auto}h1{text-align:center;color:#ffd700;font-size:28px;margin:8px}
.sub{text-align:center;color:#888;font-size:13px;margin-bottom:14px}
.pill{display:inline-block;background:#16161e;border:1px solid #2c2c3a;border-radius:20px;padding:6px 12px;font-size:12px;margin:3px}
.pill b{color:#ffd700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
.card{background:#16161e;border:1px solid #2c2c3a;border-radius:10px;padding:12px;font-size:13px;margin-bottom:10px}
h3{margin:0 0 8px;color:#ffd700;font-size:13px}table{width:100%;border-collapse:collapse;font-size:12px}
th{color:#777;text-align:left;padding:5px;border-bottom:1px solid #2c2c3a}td{padding:5px;border-bottom:1px solid #22222e}
.hora{color:#8a8a8a;white-space:nowrap}.rsi{font-size:22px;font-weight:bold}
.barra{position:relative;height:8px;border-radius:4px;margin:8px 0 4px;background:linear-gradient(90deg,#4caf50 0%,#ffd700 50%,#f44336 100%);opacity:.85}
.marca{position:absolute;top:-4px;width:3px;height:16px;background:#fff;box-shadow:0 0 6px #fff;transform:translateX(-50%)}
.vazio{color:#777;font-size:12px}.ban{padding:10px;border-radius:8px;margin-bottom:12px;font-size:13px}
.e{background:#4a1f1f;border:1px solid #7a3030}.o{background:#1e3a1e;border:1px solid #2f5a2f}.a{background:#4a3a1f;border:1px solid #7a5a30}
label{display:block;color:#ccc;margin-bottom:10px;font-size:13px}
input,select{background:#22222e;border:1px solid #3a3a4a;color:#eee;padding:8px;border-radius:6px;font-size:13px;margin-top:3px}
button{padding:12px 24px;background:#ffd700;border:0;font-weight:bold;border-radius:20px;cursor:pointer}
a{color:#ffd700}
</style>`;

function esc(s){ return String(s).replace(/</g,'&lt;'); }

// ---------- PAINEL ----------
function renderPainel(){
  const min = Math.floor((Date.now()-bot.inicio)/60000);
  const up = min>=60 ? Math.floor(min/60)+'h '+(min%60)+'min' : min+' min';
  const eReal = config.modo==='real';
  const base = Number(config.valorOperacao)||1;
  const saldo = eReal ? (bot.saldoRealUSDT!==null ? bot.saldoRealUSDT.toFixed(2)+' (Binance)' : '—') : Number(config.saldoSim).toFixed(2)+' (simul)';
  const modo = eReal ? '<b style="color:#ff5252">💰 REAL</b>' : '<b style="color:#69f0ae">🧪 SIMULAÇÃO</b>';
  const avisos = [];
  if (!config.apiKey) avisos.push('⚠️ Sem API Key — <a href="/config">configure aqui</a>');
  if (bot.erro) avisos.push('⚠️ Último erro: '+esc(bot.erro));
  const banner = avisos.length ? '<div class="ban e">'+avisos.join('<br>')+'</div>' : '';
  const avisoR = eReal ? '<div class="ban a">⚠️ REAL (Spot): só COMPRAS. Base &lt; 10 USDT é recusada pela Binance.</div>' : '';
  const chips = Object.keys(bot.ultimoRSI).map(s=>{
    const v = bot.ultimoRSI[s];
    const cor = v<=Number(config.rsiCompra) ? '#69f0ae' : (v>=Number(config.rsiVenda) ? '#ff5252' : '#ffd700');
    const m = estadoMG(s); const pos = config.posicoes[s];
    const prox = (m.escalado?base*2:base).toFixed(2);
    const dir = pos ? (pos.direcao==='compra' ? '<b style="color:#69f0ae">📈 COMPRA</b>' : '<b style="color:#ff5252">📉 VENDA</b>') : '<span class="vazio">sem posição</span>';
    const ult = m.ultimo==='win' ? '<span style="color:#69f0ae">✅ +'+Number(m.pnl).toFixed(3)+'</span>' : (m.ultimo==='loss' ? '<span style="color:#ff5252">❌ '+Number(m.pnl).toFixed(3)+'</span>' : '—');
    return `<div class="card"><div style="display:flex;justify-content:space-between"><b>${s}</b><span class="rsi" style="color:${cor}">${v}</span></div>
    <div class="barra"><div class="marca" style="left:${Math.max(2,Math.min(98,v))}%"></div></div>
    <div style="display:flex;justify-content:space-between;font-size:10px;color:#888"><span>compra ≤ ${config.rsiCompra}</span><span>venda ≥ ${config.rsiVenda}</span></div>
    <div style="margin-top:8px">${dir}</div>
    <div>Próx.: <b>${prox} USDT</b>${m.escalado?' <span style="color:#ffd700">🔁</span>':''}</div>
    <div>Último: ${ult}</div></div>`;
  }).join('');
  const posL = Object.keys(config.posicoes).map(s=>{ const p=config.posicoes[s];
    return `<tr><td><b>${s}</b></td><td>${p.direcao==='compra'?'📈':'📉'}</td><td>${Number(p.qty).toFixed(6)}</td><td>${Number(p.preco).toFixed(2)}</td><td>${Number(p.valor).toFixed(2)}</td></tr>`; }).join('');
  const tPos = posL ? `<table><tr><th>Par</th><th>Dir</th><th>Qtd</th><th>Preço</th><th>USDT</th></tr>${posL}</table>` : '<div class="vazio">Nenhuma posição aberta.</div>';
  const ops = bot.operacoes.map(o=>`<tr><td class="hora">${o.hora}</td><td>${o.texto}</td></tr>`).join('');
  const tOps = ops ? `<table><tr><th>Hora</th><th>Ação</th></tr>${ops}</table>` : `<div class="vazio">Nenhuma operação ainda — compra RSI ≤ ${config.rsiCompra}, venda RSI ≥ ${config.rsiVenda}, fecha no neutro (${config.rsiNeutro}).</div>`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="refresh" content="10"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MatrixGold 2.0</title>${CSS}</head><body><div class="wrap">
  <h1>🪙 MATRIXGOLD 2.0</h1>
  <div class="sub">RSI ${config.rsiPeriodo} · Compra + Venda · Recuperação ${base}→${base*2} (máx.)</div>
  ${banner}${avisoR}
  <div><span class="pill">🟢 Online <b>${up}</b></span><span class="pill">Modo: ${modo}</span><span class="pill">Saldo <b>${saldo} USDT</b></span><span class="pill">✅ ${bot.stats.wins} · ❌ ${bot.stats.losses}</span><span class="pill">Ciclo <b>${bot.ultimoCiclo||'—'}</b></span></div>
  <div class="grid">${chips || '<div class="card"><div class="vazio">Aguardando primeiro ciclo (1 min)…</div></div>'}</div>
  <div class="card"><h3>📦 POSIÇÕES ABERTAS</h3>${tPos}</div>
  <div class="card"><h3>📜 ÚLTIMAS AÇÕES</h3>${tOps}</div>
  <div class="sub" style="margin-top:14px">Atualiza a cada 10s · <a href="/config">⚙️ CONFIGURAÇÕES</a></div>
  </div></body></html>`;
}
app.get('/', (req,res)=>res.send(renderPainel()));
app.get('/status', (req,res)=>res.send(renderPainel()));

// ---------- CONFIG ----------
app.get('/config', (req,res)=>{
  const msg = req.query.msg ? String(req.query.msg) : '';
  const keyDica = config.apiKey ? '(salva: '+config.apiKey.slice(0,4)+'…'+config.apiKey.slice(-4)+' — vazio = manter)' : '';
  const pinCampo = config.pin
    ? '<label>🔑 PIN (obrigatório p/ salvar)<br><input type="password" name="pin" style="width:100%"></label>'
    : '<label>🔑 Criar PIN (recomendado)<br><input type="text" name="pin" placeholder="ex: 1234"></label>';
  res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Config</title>${CSS}</head><body><div class="wrap" style="max-width:600px">
  <h1>⚙️ MatrixGold 2.0</h1><div class="sub">Configurações</div>
  ${msg ? '<div class="ban '+(msg.startsWith('✅')?'o':'e')+'">'+msg+'</div>' : ''}
  <form method="POST" action="/config">
  <label>API Key ${keyDica}<br><input type="text" name="apiKey" style="width:100%"></label>
  <label>API Secret (vazio = manter)<br><input type="password" name="apiSecret" style="width:100%"></label>
  <label>Modo: <input type="radio" name="modo" value="simulacao"${config.modo==='simulacao'?' checked':''}> 🧪 Simulação &nbsp;<input type="radio" name="modo" value="real"${config.modo==='real'?' checked':''}> 💰 Real</label>
  <label>Pares (vírgula)<br><input type="text" name="pares" value="${config.pares.join(', ')}" style="width:100%"></label>
  <label>Vela: <select name="intervalo"><option value="5m"${config.intervalo==='5m'?' selected':''}>5 min</option><option value="15m"${config.intervalo==='15m'?' selected':''}>15 min (recomendado)</option><option value="1h"${config.intervalo==='1h'?' selected':''}>1 hora</option></select></label>
  <label>RSI período <input type="number" name="rsiPeriodo" value="${config.rsiPeriodo}" style="width:70px"></label>
  <label>Comprar quando RSI ≤ <input type="number" name="rsiCompra" value="${config.rsiCompra}" style="width:70px"></label>
  <label>Vender (short) quando RSI ≥ <input type="number" name="rsiVenda" value="${config.rsiVenda}" style="width:70px"></label>
  <label>Fechar posição quando RSI volta a <input type="number" name="rsiNeutro" value="${config.rsiNeutro}" style="width:70px"></label>
  <label>Valor base por entrada (USDT) <input type="number" name="valorOperacao" value="${config.valorOperacao}" style="width:80px"></label>
  <label>Saldo da simulação (USDT) <input type="number" name="saldoSim" value="${config.saldoSim}" style="width:90px"></label>
  ${pinCampo}
  <button>💾 SALVAR</button></form>
  <div class="sub" style="margin-top:16px"><a href="/">← Voltar ao painel</a></div>
  </div></body></html>`);
});

app.post('/config', (req,res)=>{
  const b = req.body;
  const voltar = m => res.redirect('/config?msg='+encodeURIComponent(m));
  if (config.pin && String(b.pin||'') !== config.pin) return voltar('❌ PIN incorreto — nada salvo.');
  const pares = String(b.pares||'').split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
  if (!pares.length) return voltar('❌ Informe ao menos um par.');
  if (String(b.apiKey||'').trim()) config.apiKey = String(b.apiKey).trim();
  if (String(b.apiSecret||'').trim()) config.apiSecret = String(b.apiSecret).trim();
  if (!config.apiKey) return voltar('❌ Informe a API Key.');
  config.modo = b.modo==='real' ? 'real' : 'simulacao';
  config.pares = pares;
  config.intervalo = ['5m','15m','1h'].includes(b.intervalo) ? b.intervalo : '15m';
  config.rsiPeriodo = Number(b.rsiPeriodo)||14;
  config.rsiCompra = Number(b.rsiCompra)||30;
  config.rsiVenda = Number(b.rsiVenda)||70;
  config.rsiNeutro = Number(b.rsiNeutro)||50;
  config.rsiNeutro = Math.min(Math.max(config.rsiNeutro, config.rsiCompra+1), config.rsiVenda-1);
  config.valorOperacao = Number(b.valorOperacao)>0 ? Number(b.valorOperacao) : 1;
  config.saldoSim = Number(b.saldoSim)>=0 ? Number(b.saldoSim) : 100;
  if (!config.pin && String(b.pin||'').trim()) config.pin = String(b.pin).trim();
  persistir();
  registrar('⚙️ Config salva — modo '+config.modo+', pares '+pares.join(', '));
  voltar('✅ Salvo! O robô já usa a nova config.');
});

// ---------- Start ----------
setInterval(ciclo, 60000);
setTimeout(ciclo, 5000);
app.listen(PORT, () => console.log('🚀 MatrixGold 2.0 na porta '+PORT));
