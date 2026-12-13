'use strict'
const express=require('express'),fs=require('fs'),path=require('path')
const PORT=process.env.PORT||3000,FILE=path.join(__dirname,'data.json')
const FEE=0.001,CYCLE=300000,SCAN_MS=3600000
const BIN='https://api.binance.com',OKX='https://www.okx.com'

/* ===== ESTADO ===== */
const def=()=>({exchange:'binance',running:false,symbols:'',scanned:[],balance:10000,start:10000,positions:{},trades:[],day:{d:'',n:0},eq:[],set:{rsiP:14,rsiBuy:30,rsiSell:70,size:25,maxPos:5,tp:8,sl:4,maxTrades:60,top:20}})
let S=def()
try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));S={...def(),...d,set:{...def().set,...(d.set||{})}}}catch(e){}
let sv
function save(){clearTimeout(sv);sv=setTimeout(()=>{try{fs.writeFileSync(FILE,JSON.stringify(S,null,2))}catch(e){}},300)}
process.on('SIGINT',()=>{try{fs.writeFileSync(FILE,JSON.stringify(S,null,2))}catch(e){};process.exit(0)})
const logs=[]
function lg(l,m){logs.push({t:Date.now(),l,m});if(logs.length>400)logs.shift();console.log('['+l+']',m)}
const today=()=>new Date().toISOString().slice(0,10)
function norm(s,ex){s=(s+'').trim().toUpperCase().replace(/\s+/g,'');if(!s)return'';if(ex==='binance')return s.replace(/-/g,'');return s.includes('-')?s:s.replace(/USDT$/,'-USDT')}

/* ===== HTTP & AUTO-SCAN ===== */
async function jget(u){const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
async function runScan(){try{
 if(S.exchange==='binance'){
  const ex=await jget(BIN+'/api/v3/exchangeInfo')
  const ok=new Set(ex.symbols.filter(x=>x.status==='TRADING'&&x.quoteAsset==='USDT'&&x.isSpotTradingAllowed!==false).map(x=>x.symbol))
  const t=await jget(BIN+'/api/v3/ticker/24hr')
  S.scanned=t.filter(x=>ok.has(x.symbol)&&+x.quoteVolume>0).sort((a,b)=>+b.quoteVolume-+a.quoteVolume).slice(0,S.set.top).map(x=>x.symbol)
 }else{
  const t=await jget(OKX+'/api/v5/market/tickers?instType=SPOT')
  S.scanned=t.data.filter(x=>x.instId.endsWith('-USDT')&&parseFloat(x.volCcy24h)>0).sort((a,b)=>parseFloat(b.volCcy24h)-parseFloat(a.volCcy24h)).slice(0,S.set.top).map(x=>x.instId)
 }
 lg('info','Auto-scan: '+S.scanned.length+' pares ('+S.exchange.toUpperCase()+')');save()
}catch(e){lg('erro','Scan falhou: '+e.message)}}

/* ===== DADOS & RSI ===== */
async function closes(sym){
 if(S.exchange==='binance'){const k=await jget(BIN+'/api/v3/klines?symbol='+encodeURIComponent(sym)+'&interval=5m&limit=120');return k.map(c=>+c[4])}
 const d=await jget(OKX+'/api/v5/market/candles?instId='+encodeURIComponent(sym)+'&bar=5m&limit=120')
 return d.data.slice().reverse().map(c=>+c[4])}
function rsiV(cl,p){const n=cl.length;if(n<p+2)return null
 let g=0,l=0
 for(let i=1;i<=p;i++){const d=cl[i]-cl[i-1];if(d>0)g+=d;else l-=d}
 let ag=g/p,al=l/p,v=null
 for(let i=p+1;i<n;i++){const d=cl[i]-cl[i-1]
  ag=(ag*(p-1)+Math.max(d,0))/p;al=(al*(p-1)+Math.max(-d,0))/p;v=100-100/(1+ag/(al||1e-9))}
 return v}
const MK={}

/* ===== MOTOR ===== */
function exitPos(sym,price,why){const P=S.positions[sym];if(!P)return
 const net=P.qty*price*(1-FEE),pnl=net-P.inv
 S.balance+=net;delete S.positions[sym]
 S.trades.push({t:Date.now(),sym,entry:P.entry,exit:price,pnl:+pnl.toFixed(2),why})
 if(S.trades.length>500)S.trades=S.trades.slice(-500)
 lg(pnl>=0?'win':'loss','SAÍDA '+sym+' @ '+price+' | PnL '+pnl.toFixed(2)+' USDT ('+why+')');save()}
async function tick(sym){try{
 const cl=await closes(sym)
 if(!Array.isArray(cl)||cl.length<S.set.rsiP+2)return
 const price=cl[cl.length-1],r=rsiV(cl,S.set.rsiP)
 if(r!=null)MK[sym]={price,rsi:+r.toFixed(1),hist:cl.slice(-40)}
 if(S.day.d!==today())S.day={d:today(),n:0}
 const P=S.positions[sym]
 if(!P&&r!=null&&r<=S.set.rsiBuy){
  if(Object.keys(S.positions).length>=S.set.maxPos||S.day.n>=S.set.maxTrades)return
  const inv=S.balance*S.set.size/100
  if(inv<10||inv>S.balance)return
  S.balance-=inv
  S.positions[sym]={entry:price,qty:inv*(1-FEE)/price,inv,t:Date.now()}
  S.day.n++;lg('trade','ENTRADA '+sym+' @ '+price+' | RSI '+r.toFixed(1));save()
 }else if(P&&r!=null){
  const pct=(price-P.entry)/P.entry*100
  let why=null
  if(S.set.sl>0&&pct<=-S.set.sl)why='stop-loss '+pct.toFixed(1)+'%'
  else if(S.set.tp>0&&pct>=S.set.tp)why='take-profit +'+pct.toFixed(1)+'%'
  else if(r>=S.set.rsiSell)why='RSI '+r.toFixed(0)
  if(why)exitPos(sym,price,why)}
}catch(e){lg('erro',sym+': '+e.message)}}
function pairsList(){const m=(S.symbols||'').trim()
 if(m){const out=[],seen=new Set()
  m.split(/[\s,;]+/).forEach(x=>{const s=norm(x,S.exchange);if(s&&!seen.has(s)){seen.add(s);out.push(s)}})
  return out.slice(0,30)}
 return (S.scanned||[]).slice(0,30)}
let busy=false,cTimer=null,sTimer=null
async function cycle(){if(busy)return;busy=true
 try{if(pairsList().length===0)await runScan()
  const ps=pairsList()
  for(const sym of ps){await tick(sym);await new Promise(res=>setTimeout(res,120))}
  const eqv=S.balance+Object.keys(S.positions).reduce((a,k)=>{const p=S.positions[k];return a+p.qty*((MK[k]&&MK[k].price)||p.entry)},0)
  S.eq.push({t:Date.now(),v:+eqv.toFixed(2)});if(S.eq.length>144)S.eq=S.eq.slice(-144)
  lg('info','Ciclo concluído ('+ps.length+' pares) | Patrimônio '+eqv.toFixed(2)+' USDT')
  save()
 }catch(e){lg('erro',e.message)}finally{busy=false}}
function startBot(){if(S.running)return
 S.running=true;runScan();cycle()
 cTimer=setInterval(cycle,CYCLE);sTimer=setInterval(runScan,SCAN_MS);lg('aviso','Robô INICIADO.')}
function stopBot(){S.running=false;clearInterval(cTimer);clearInterval(sTimer);cTimer=sTimer=null;lg('info','Robô parado.')}
if(S.running){cTimer=setInterval(cycle,CYCLE);sTimer=setInterval(runScan,SCAN_MS);cycle()}

/* ===== API ===== */
const app=express();app.use(express.json())
app.get('/api/state',(q,r)=>r.json({
 exchange:S.exchange,running:S.running,symbols:S.symbols,set:S.set,
 balance:+S.balance.toFixed(2),pnl:+S.trades.reduce((a,t)=>a+t.pnl,0).toFixed(2),day:S.day,
 invested:+Object.keys(S.positions).reduce((a,k)=>a+S.positions[k].inv,0).toFixed(2),
 eq:S.eq,
 positions:Object.keys(S.positions).map(sym=>{const p=S.positions[sym],cur=(MK[sym]&&MK[sym].price)||p.entry
  return{sym,entry:p.entry,cur,pnl:+((cur-p.entry)/p.entry*100).toFixed(2),t:p.t}}),
 market:Object.keys(MK).map(sym=>({sym,price:MK[sym].price,rsi:MK[sym].rsi,hist:MK[sym].hist||[]})),
 trades:S.trades.slice(-80).reverse(),logs:logs.slice(-100).reverse()}))
app.post('/api/start',(q,r)=>{startBot();save();r.json({ok:1})})
app.post('/api/stop',(q,r)=>{stopBot();save();r.json({ok:1})})
app.post('/api/scan',(q,r)=>{runScan();r.json({ok:1})})
app.post('/api/exchange',(q,r)=>{const e=(q.body||{}).exchange
 if(!['binance','okx'].includes(e))return r.status(400).json({error:'Exchange inválida.'})
 if(Object.keys(S.positions).length)return r.status(400).json({error:'Feche as posições antes de trocar.'})
 S.exchange=e;S.scanned=[];Object.keys(MK).forEach(k=>{delete MK[k]})
 runScan();save();r.json({ok:1})})
app.post('/api/close',(q,r)=>{const sym=(q.body||{}).sym,P=S.positions[sym]
 if(!P)return r.status(400).json({error:'Sem posição em '+sym})
 exitPos(sym,(MK[sym]&&MK[sym].price)||P.entry,'manual');r.json({ok:1})})
app.post('/api/reset',(q,r)=>{S.balance=S.start;S.positions={};S.trades=[];S.eq=[];S.day={d:today(),n:0}
 save();lg('aviso','Simulação reiniciada.');r.json({ok:1})})
app.post('/api/settings',(q,r)=>{const b=q.body||{},t=S.set,num=(v,a,z)=>typeof v==='number'&&isFinite(v)&&v>=a&&v<=z
 if(typeof b.symbols==='string')S.symbols=b.symbols.trim()
 if(num(b.rsiP,2,50))t.rsiP=Math.round(b.rsiP)
 if(num(b.rsiBuy,5,50))t.rsiBuy=b.rsiBuy
 if(num(b.rsiSell,50,95))t.rsiSell=b.rsiSell
 if(num(b.size,1,100))t.size=b.size
 if(num(b.maxPos,1,20))t.maxPos=Math.round(b.maxPos)
 if(num(b.tp,0,100))t.tp=b.tp
 if(num(b.sl,0,50))t.sl=b.sl
 if(num(b.maxTrades,1,500))t.maxTrades=Math.round(b.maxTrades)
 if(num(b.top,5,100))t.top=Math.round(b.top)
 save();lg('info','Configurações salvas.');r.json({ok:1})})

/* ===== PAINEL ===== */
const HTML=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyAI v8.2</title><style>
*{box-sizing:border-box;margin:0;font-family:Segoe UI,system-ui,sans-serif}
body{background:radial-gradient(1000px 500px at 15% -10%,#2a0a3d,#0a0a14),radial-gradient(800px 400px at 90% 110%,#1a2a5c,#0a0a14);color:#f3e8ff;padding:14px;max-width:1150px;margin:auto}
.hd{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.logo{font-size:1.5em;font-weight:800}.logo b{color:#ff2e88;text-shadow:0 0 14px #ff2e8888}
.badge{border:1px solid #ff2e88;color:#ff2e88;box-shadow:0 0 8px #ff2e8855;border-radius:12px;padding:3px 10px;font-size:.72em;font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px}
.c{background:#15101fcc;border:1px solid #3a2a5c;border-radius:10px;padding:10px}
.c .l{font-size:.68em;color:#a78bfa;margin-bottom:4px}.c .v{font-size:1.3em;font-weight:800}
.gwrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px}
.gp{background:#15101fcc;border:1px solid #3a2a5c;border-radius:10px;padding:10px;text-align:center}
.gauge{width:96px;height:96px;border-radius:50%;margin:auto;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),#221a38 0)}
.gauge>div{width:72px;height:72px;border-radius:50%;background:#0e0817;display:grid;place-items:center}
.gauge b{font-size:1.05em}
.gl{font-size:.68em;color:#a78bfa;margin-top:6px}
.g{display:grid;grid-template-columns:1.6fr 1fr;gap:12px}
@media(max-width:900px){.g{grid-template-columns:1fr}}
.p{background:#120b1e;border:1px solid #3a2a5c;border-radius:10px;padding:10px;margin-bottom:12px}
.p h3{font-size:.85em;color:#ff2e88;margin-bottom:8px}
table{width:100%;border-collapse:collapse;font-size:.78em}
td,th{padding:4px;border-bottom:1px solid #2a1f3f;text-align:left}
.hot{color:#22d3ee}.win{color:#34d399}.loss{color:#f87171}.muted{color:#7c6a94}
input,select{width:100%;background:#0e0817;border:1px solid #3a2a5c;color:#f3e8ff;border-radius:6px;padding:6px;margin-top:4px}
label{font-size:.68em;color:#a78bfa;display:block;margin-top:6px}
button{cursor:pointer;border:none;border-radius:8px;padding:8px 12px;font-weight:700;margin:3px 3px 0 0;color:#fff}
.b1{background:#ff2e88}.b2{background:#241028;border:1px solid #ff2e88;color:#ff85b3}.b3{background:#221033;border:1px solid #8b5cf6;color:#d8b4fe}.b4{background:#3f1d2b;border:1px solid #ef4444;color:#fca5a5}
#logs{height:180px;overflow:auto;background:#0a0612;border-radius:8px;padding:6px;font-size:.72em;font-family:monospace}
.row{display:grid;grid-template-columns:1fr 1fr;gap:6px}.sc{max-height:250px;overflow:auto}
canvas{width:100%;display:block}
.bars{display:flex;align-items:flex-end;gap:3px;height:64px;margin:8px 0}
.bars i{flex:1;min-width:4px;border-radius:2px 2px 0 0;background:linear-gradient(180deg,#22d3ee,#8b5cf6)}
.bars i.n{background:linear-gradient(180deg,#f87171,#7f1d1d)}
</style></head><body>
<div class="hd"><div class="logo">Money<b>AI</b> <span style="color:#8b5cf6;font-size:.55em">v8.2 ARENA</span></div>
<div><span class="badge" id="bRun">PARADO</span> <span class="badge" id="bExc">BINANCE</span></div></div>
<div class="cards">
<div class="c"><div class="l">SALDO LIVRE</div><div class="v" id="cBal">—</div></div>
<div class="c"><div class="l">PNL TOTAL</div><div class="v" id="cPnl">—</div></div>
<div class="c"><div class="l">PATRIMÔNIO</div><div class="v" id="cEq">—</div></div>
<div class="c"><div class="l">POSIÇÕES / HOJE</div><div class="v" id="cPos">0</div></div>
</div>
<div class="gwrap" id="gauges"></div>
<div class="g"><div>
<div class="p"><h3>📈 DESEMPENHO DA CONTA</h3><canvas id="eqC" style="height:160px"></canvas></div>
<div class="p"><h3>📡 MONITOR RSI (5m)</h3><div class="sc"><table><thead><tr><th>PAR</th><th>PREÇO</th><th>RSI</th><th>TEND.</th></tr></thead><tbody id="tMon"></tbody></table></div></div>
<div class="p"><h3>💼 POSIÇÕES ABERTAS</h3><table><thead><tr><th>PAR</th><th>ENTRADA</th><th>ATUAL</th><th>VAR</th><th></th></tr></thead><tbody id="tPos"></tbody></table></div>
<div class="p"><h3>📜 ÚLTIMAS OPERAÇÕES</h3><div class="bars" id="bars"></div><div class="sc"><table><thead><tr><th>HORA</th><th>PAR</th><th>PNL</th><th>MOTIVO</th></tr></thead><tbody id="tTr"></tbody></table></div></div>
</div><div>
<div class="p"><h3>🎮 CONTROLES</h3>
<button class="b1" onclick="go('/api/start')">▶ INICIAR</button>
<button class="b2" onclick="go('/api/stop')">⏸ PARAR</button>
<button class="b3" onclick="go('/api/scan')">🔄 RE-SCAN</button>
<button class="b4" onclick="if(confirm('Reiniciar simulação?'))go('/api/reset')">RESET</button>
<h3 style="margin-top:12px">⚙️ CONFIGURAÇÕES</h3>
<label>EXCHANGE</label><select id="sEx" onchange="go('/api/exchange','POST',{exchange:this.value})"><option value="binance">Binance</option><option value="okx">OKX</option></select>
<label>PARES (VAZIO = AUTO-SCAN)</label><input id="sSym" placeholder="BTCUSDT, ETH-USDT...">
<div class="row">
<div><label>PERÍODO RSI</label><input id="sP" type="number"></div>
<div><label>RSI ENTRADA &le;</label><input id="sB" type="number"></div>
<div><label>RSI SAÍDA &ge;</label><input id="sS" type="number"></div>
<div><label>TAMANHO %</label><input id="sSz" type="number"></div>
<div><label>MÁX. POSIÇÕES</label><input id="sMp" type="number"></div>
<div><label>TOP N PARES</label><input id="sTop" type="number"></div>
<div><label>TAKE-PROFIT %</label><input id="sT" type="number"></div>
<div><label>STOP-LOSS %</label><input id="sL" type="number"></div>
<div><label>TRADES/DIA</label><input id="sD" type="number"></div>
</div>
<button class="b1" style="width:100%;margin-top:8px" onclick="saveSet()">💾 SALVAR</button>
</div>
<div class="p"><h3>🧾 LOGS</h3><div id="logs"></div></div>
</div></div>
<script>
var POS=[]
function $(x){return document.getElementById(x)}
function go(u,m,b){fetch(u,{method:m||'POST',headers:{'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)alert(j.error||'Erro');refresh()})}).catch(function(e){alert(e)})}
function saveSet(){go('/api/settings','POST',{symbols:$('sSym').value,rsiP:+$('sP').value,rsiBuy:+$('sB').value,rsiSell:+$('sS').value,size:+$('sSz').value,maxPos:+$('sMp').value,tp:+$('sT').value,sl:+$('sL').value,maxTrades:+$('sD').value,top:+$('sTop').value})}
function closeIdx(i){if(POS[i])go('/api/close','POST',{sym:POS[i].sym})}
function gauge(p,c,big,small,label){p=Math.max(0,Math.min(100,p));return '<div class="gp"><div class="gauge" style="--p:'+p+';--c:'+c+'"><div><b>'+big+'</b><br><span class="muted" style="font-size:.62em">'+small+'</span></div></div><div class="gl">'+label+'</div></div>'}
function spark(h){if(!h||h.length<2)return'<span class="muted">—</span>'
var mn=Math.min.apply(0,h),mx=Math.max.apply(0,h),rg=(mx-mn)||1e-9
var pts=h.map(function(v,i){return (i/(h.length-1)*54+2).toFixed(1)+','+(18-(v-mn)/rg*14).toFixed(1)}).join(' ')
var up=h[h.length-1]>=h[0]
return '<svg width="58" height="20"><polyline points="'+pts+'" fill="none" stroke="'+(up?'#22d3ee':'#f87171')+'" stroke-width="1.5"/></svg>'}
function drawEq(s){var c=$('eqC');if(!c)return
var W=c.width=c.offsetWidth||600,H=c.height=160,x=c.getContext('2d'),d=s.eq
x.clearRect(0,0,W,H);x.fillStyle='#7c6a94';x.font='11px sans-serif'
if(!d||d.length<2){x.fillText('Coletando histórico… o gráfico aparece após alguns ciclos.',10,80);return}
var vs=d.map(function(e){return e.v}),mn=Math.min.apply(0,vs),mx=Math.max.apply(0,vs),rg=(mx-mn)||1
x.beginPath()
d.forEach(function(e,i){var px=i/(d.length-1)*(W-12)+6,py=H-14-(e.v-mn)/rg*(H-28);i?x.lineTo(px,py):x.moveTo(px,py)})
x.strokeStyle='#ff2e88';x.lineWidth=2;x.shadowColor='#ff2e8888';x.shadowBlur=8;x.stroke();x.shadowBlur=0
x.lineTo(W-6,H-14);x.lineTo(6,H-14);x.closePath()
var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(139,92,246,.35)');g.addColorStop(1,'rgba(139,92,246,0)');x.fillStyle=g;x.fill()
var last=d[d.length-1],ly=H-14-(last.v-mn)/rg*(H-28)
x.fillStyle='#f3e8ff';x.font='bold 11px sans-serif'
x.fillText(last.v.toLocaleString('pt-BR',{maximumFractionDigits:2})+' USDT',Math.min(W-160,Math.max(8,26)),Math.max(12,ly-8))
x.fillStyle='#7c6a94';x.font='10px sans-serif';x.fillText('mín '+mn.toFixed(0)+' · máx '+mx.toFixed(0),8,H-2)}
var loaded=false
function refresh(){fetch('/api/state').then(function(r){return r.json()}).then(function(s){
$('cBal').textContent=s.balance.toLocaleString('pt-BR')+' USDT'
var p=$('cPnl');p.textContent=(s.pnl>=0?'+':'')+s.pnl+' USDT';p.style.color=s.pnl>=0?'#34d399':(s.pnl<0?'#f87171':'#f3e8ff')
var eqv=s.invested+s.balance;$('cEq').textContent=eqv.toLocaleString('pt-BR',{maximumFractionDigits:2})+' USDT'
$('cPos').textContent=s.positions.length+' · '+s.day.n+'/'+s.set.maxTrades
$('bRun').textContent=s.running?'RODANDO':'PARADO';$('bRun').style.color=s.running?'#22d3ee':'#ff2e88'
$('bExc').textContent=s.exchange.toUpperCase()
var alloc=(s.invested+s.balance)>0?s.invested/(s.invested+s.balance)*100:0
var rs=s.market.map(function(m){return m.rsi}).filter(function(v){return typeof v==='number'&&!isNaN(v)})
var avgR=rs.length?rs.reduce(function(a,b){return a+b},0)/rs.length:50
var wins=s.trades.filter(function(t){return t.pnl>0}).length
var wr=s.trades.length?wins/s.trades.length*100:0
$('gauges').innerHTML=gauge(alloc,'#22d3ee',alloc.toFixed(0)+'%','do capital','💼 ALOCAÇÃO')+gauge(avgR,'#ff2e88',avgR.toFixed(0),'de 100','📡 RSI MÉDIO')+gauge(wr,'#8b5cf6',wr.toFixed(0)+'%','de acerto','🎯 ASSERTIVIDADE')
drawEq(s)
if(!loaded){$('sEx').value=s.exchange;$('sSym').value=s.symbols;$('sP').value=s.set.rsiP;$('sB').value=s.set.rsiBuy;$('sS').value=s.set.rsiSell;$('sSz').value=s.set.size;$('sMp').value=s.set.maxPos;$('sT').value=s.set.tp;$('sL').value=s.set.sl;$('sD').value=s.set.maxTrades;$('sTop').value=s.set.top;loaded=true}
POS=s.positions
$('tMon').innerHTML=s.market.length?s.market.map(function(m){return '<tr><td>'+m.sym+'</td><td>'+m.price+'</td><td class="'+(m.rsi<=s.set.rsiBuy?'hot':'')+'">'+m.rsi+'</td><td>'+spark(m.hist)+'</td></tr>'}).join(''):'<tr><td colspan="4" class="muted">Aguardando ciclo…</td></tr>'
$('tPos').innerHTML=s.positions.length?s.positions.map(function(x,i){return '<tr><td>'+x.sym+'</td><td>'+x.entry+'</td><td>'+x.cur+'</td><td class="'+(x.pnl>=0?'win':'loss')+'">'+(x.pnl>=0?'+':'')+x.pnl+'%</td><td><button class="b4" onclick="closeIdx('+i+')">✕</button></td></tr>'}).join(''):'<tr><td colspan="5" class="muted">Nenhuma posição.</td></tr>'
if(s.trades.length){var mx=1;s.trades.forEach(function(t){mx=Math.max(mx,Math.abs(t.pnl))})
$('bars').innerHTML=s.trades.slice(0,24).reverse().map(function(t){return '<i class="'+(t.pnl<0?'n':'')+'" style="height:'+Math.max(5,Math.abs(t.pnl)/mx*64).toFixed(0)+'px" title="'+t.sym+': '+(t.pnl>=0?'+':'')+t.pnl+' USDT"></i>'}).join('')}
else $('bars').innerHTML='<span class="muted" style="font-size:.7em">Barras de PnL por operação aparecerão após as primeiras saídas.</span>'
$('tTr').innerHTML=s.trades.length?s.trades.map(function(t){return '<tr><td>'+new Date(t.t).toLocaleTimeString('pt-BR')+'</td><td>'+t.sym+'</td><td class="'+(t.pnl>=0?'win':'loss')+'">'+(t.pnl>=0?'+':'')+t.pnl+' USDT</td><td class="muted">'+t.why+'</td></tr>'}).join(''):'<tr><td colspan="4" class="muted">Sem operações.</td></tr>'
$('logs').innerHTML=s.logs.map(function(l){var c=l.l==='win'?'win':(l.l==='loss'||l.l==='erro'?'loss':'muted');return '<div class="'+c+'">['+new Date(l.t).toLocaleTimeString('pt-BR')+'] '+l.m+'</div>'}).join('')
}).catch(function(){})}
refresh();setInterval(refresh,5000)
</script></body></html>`

app.get('/',(q,r)=>r.type('html').send(HTML))
app.listen(PORT,()=>console.log('MoneyAI v8.2 VISUAL → http://localhost:'+PORT))
