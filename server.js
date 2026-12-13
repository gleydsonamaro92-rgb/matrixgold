'use strict'
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto')
const PORT=process.env.PORT||3000,FILE=path.join(__dirname,'data.json')
const FEE=0.00075,CYCLE=300000,SCAN_MS=3600000
const BIN='https://api.binance.com',OKX='https://www.okx.com'

/* ===== ESTADO ===== */
const def=()=>({exchange:'binance',running:false,symbols:'',scanned:[],balance:10000,start:10000,positions:{},trades:[],day:{d:'',n:0},eq:[],users:{},set:{rsiP:9,rsiBuy:20,rsiSell:75,rsiHalf:50,rsiMax:85,useTrend:1,size:25,sizeUSDT:0,maxPos:5,tp:0,sl:1.5,maxTrades:60,top:20}})
let S=def()
try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));S={...def(),...d,set:{...def().set,...(d.set||{})}}}catch(e){}
let sv
function save(){clearTimeout(sv);sv=setTimeout(()=>{try{fs.writeFileSync(FILE,JSON.stringify(S,null,2))}catch(e){}},300)}
process.on('SIGINT',()=>{try{fs.writeFileSync(FILE,JSON.stringify(S,null,2))}catch(e){};process.exit(0)})
const logs=[]
function lg(l,m){logs.push({t:Date.now(),l,m});if(logs.length>400)logs.shift();console.log('['+l+']',m)}
const today=()=>new Date().toISOString().slice(0,10)
function norm(s,ex){s=(s+'').trim().toUpperCase().replace(/\s+/g,'');if(!s)return'';if(ex==='binance')return s.replace(/-/g,'');return s.includes('-')?s:s.replace(/USDT$/,'-USDT')}

/* ===== HTTP & SCAN ===== */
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

/* ===== DADOS & INDICADORES ===== */
async function bars(sym){
 if(S.exchange==='binance'){const k=await jget(BIN+'/api/v3/klines?symbol='+encodeURIComponent(sym)+'&interval=5m&limit=120');return k.map(x=>({o:+x[1],h:+x[2],l:+x[3],c:+x[4]}))}
 const d=await jget(OKX+'/api/v5/market/candles?instId='+encodeURIComponent(sym)+'&bar=5m&limit=120')
 return d.data.map(x=>({o:+x[1],l:+x[3],h:+x[2],c:+x[4]}).reverse()}
async function closesAt(sym,iv){
 if(S.exchange==='binance'){const k=await jget(BIN+'/api/v3/klines?symbol='+encodeURIComponent(sym)+'&interval='+iv+'&limit=30');return k.map(x=>+x[4])}
 const d=await jget(OKX+'/api/v5/market/candles?instId='+encodeURIComponent(sym)+'&bar='+iv+'&limit=30')
 return d.data.map(x=>+x[4]).reverse()}
function rsiV(cl,p){const n=cl.length;if(n<p+2)return null
 let g=0,l=0
 for(let i=1;i<=p;i++){const d=cl[i]-cl[i-1];if(d>0)g+=d;else l-=d}
 let ag=g/p,al=l/p,v=null
 for(let i=p+1;i<n;i++){const d=cl[i]-cl[i-1]
  ag=(ag*(p-1)+Math.max(d,0))/p;al=(al*(p-1)+Math.max(-d,0))/p;v=100-100/(1+ag/(al||1e-9))}
 return v}
async function macroUp(sym){ // tendência macro M15: preço acima da SMA20
 try{const c=await closesAt(sym,'15m')
  if(c.length<20)return false
  const sma=c.slice(-20).reduce((a,b)=>a+b,0)/20
  return c[c.length-1]>sma}catch(e){return false}}
const MK={}

/* ===== SAÍDA (com PARCIAL de 50%) ===== */
function exitPos(sym,price,why,frac){frac=frac==null?1:frac
 const P=S.positions[sym];if(!P)return
 const sell=P.qty*frac,net=sell*price*(1-FEE),out=P.inv*frac,pnl=net-out
 S.balance+=net;P.qty-=sell;P.inv-=out
 if(P.qty<=1e-9||P.inv<0.01)delete S.positions[sym];else P.partial=true
 S.trades.push({t:Date.now(),sym,entry:P.entry,exit:price,pnl:+pnl.toFixed(2),why})
 if(S.trades.length>500)S.trades=S.trades.slice(-500)
 lg(pnl>=0?'win':'loss',(frac<1?'SAÍDA PARCIAL ':'SAÍDA ')+sym+' @ '+price+' | PnL '+pnl.toFixed(2)+' USDT ('+why+')');save()}

/* ===== MOTOR: PULLBACK + CROSS-UP + TENDÊNCIA M15 ===== */
const SIG={}
async function tick(sym){try{
 const B=await bars(sym)
 if(!Array.isArray(B)||B.length<S.set.rsiP+3)return
 const cs=B.map(b=>b.c),price=cs[cs.length-1]
 const r=rsiV(cs,S.set.rsiP),rPrev=rsiV(cs.slice(0,-1),S.set.rsiP)
 if(r!=null)MK[sym]={price,rsi:+r.toFixed(1)}
 if(S.day.d!==today())S.day={d:today(),n:0}
 const st=SIG[sym]||(SIG[sym]={armed:false,low:Infinity})
 if(r!=null&&r<=S.set.rsiBuy){st.armed=true;st.low=Math.min(st.low,Math.min.apply(null,B.slice(-4).map(b=>b.l)))}
 else if(r!=null&&r>S.set.rsiBuy+5){st.armed=false;st.low=Infinity}
 const P=S.positions[sym]
 if(P){ // GESTÃO DA POSIÇÃO
  if(S.set.sl>0&&P.stop>0&&price<=P.stop){exitPos(sym,price,'stop pavio');return}
  if(S.set.tp>0&&(price-P.entry)/P.entry*100>=S.set.tp){exitPos(sym,price,'take-profit');return}
  if(!P.partial&&S.set.rsiHalf>0&&r!=null&&r>=S.set.rsiHalf){exitPos(sym,price,'parcial RSI '+r.toFixed(0),0.5);return}
  if(r!=null&&r>=S.set.rsiSell)exitPos(sym,price,'RSI alvo '+r.toFixed(0))
 }else if(st.armed&&r!=null&&rPrev!=null&&rPrev<=S.set.rsiBuy&&r>S.set.rsiBuy){ // GATILHO
  const last=B[B.length-1]
  if(!(last.c>last.o)){lg('info',sym+' cross RSI sem candle verde — aguardando');return}
  if(S.set.rsiMax>0&&r>=S.set.rsiMax){lg('aviso',sym+' PUMP (RSI '+r.toFixed(0)+') — sinal pulado');st.armed=false;return}
  if(Object.keys(S.positions).length>=S.set.maxPos||S.day.n>=S.set.maxTrades)return
  if(S.set.useTrend&&!(await macroUp(sym))){lg('info',sym+' M15 contra tendência — pulado');return}
  const inv=S.set.sizeUSDT>0?S.set.sizeUSDT:S.balance*S.set.size/100
  if(inv<1||inv>S.balance)return
  S.balance-=inv
  const stop=S.set.sl>0?st.low*(1-S.set.sl/100):0 // stop abaixo do pavio do fundo
  S.positions[sym]={entry:price,qty:inv*(1-FEE)/price,inv,t:Date.now(),stop,partial:false}
  st.armed=false;st.low=Infinity;S.day.n++
  lg('trade','ENTRADA '+sym+' @ '+price+' | cross RSI '+r.toFixed(1)+' | '+inv+' USDT | stop '+(stop?stop.toFixed(6):'off'));save()
 }
}catch(e){lg('erro',sym+': '+e.message)}}

/* ===== CICLO ===== */
function pairsList(){const m=(S.symbols||'').trim()
 if(m){const out=[],seen=new Set()
  m.split(/[\s,;]+/).forEach(x=>{const s=norm(x,S.exchange);if(s&&!seen.has(s)){seen.add(s);out.push(s)}})
  return out.slice(0,30)}
 return (S.scanned||[]).slice(0,30)}
let busy=false,cT=null,sT=null
async function cycle(){if(busy)return;busy=true
 try{if(pairsList().length===0)await runScan()
  const ps=pairsList()
  for(const sym of ps){await tick(sym);await new Promise(res=>setTimeout(res,120))}
  const eqv=S.balance+Object.keys(S.positions).reduce((a,k)=>{const p=S.positions[k];return a+p.qty*((MK[k]&&MK[k].price)||p.entry)},0)
  S.eq.push({t:Date.now(),v:+eqv.toFixed(2)});if(S.eq.length>144)S.eq=S.eq.slice(-144)
  lg('info','Ciclo concluído ('+ps.length+' pares) | Patrimônio '+eqv.toFixed(2)+' USDT');save()
 }catch(e){lg('erro',e.message)}finally{busy=false}}
function startBot(){if(S.running)return
 S.running=true;runScan();cycle();cT=setInterval(cycle,CYCLE);sT=setInterval(runScan,SCAN_MS);lg('aviso','Robô INICIADO.')}
function stopBot(){S.running=false;clearInterval(cT);clearInterval(sT);cT=sT=null;lg('info','Robô parado.')}
if(S.running){cT=setInterval(cycle,CYCLE);sT=setInterval(runScan,SCAN_MS);cycle()}

/* ===== API NATIVA ===== */
const SESS={},mkH=(p,s)=>crypto.scryptSync(String(p),s,32).toString('hex')
function jsend(r,c,o){r.writeHead(c,{'Content-Type':'application/json; charset=utf-8'});r.end(JSON.stringify(o))}
function rbody(q){return new Promise((ok,no)=>{let d='';q.on('data',c=>{d+=c});q.on('end',()=>{try{ok(d?JSON.parse(d):{})}catch(e){no(e)}});q.on('error',no)})}
function state(){return{
 exchange:S.exchange,running:S.running,symbols:S.symbols,set:S.set,
 balance:+S.balance.toFixed(2),pnl:+S.trades.reduce((a,t)=>a+t.pnl,0).toFixed(2),day:S.day,
 invested:+Object.keys(S.positions).reduce((a,k)=>a+S.positions[k].inv,0).toFixed(2),
 eq:S.eq,wl:{w:S.trades.filter(t=>t.pnl>0).length,l:S.trades.filter(t=>t.pnl<=0).length},
 positions:Object.keys(S.positions).map(sym=>{const p=S.positions[sym],cur=(MK[sym]&&MK[sym].price)||p.entry
  return{sym,entry:p.entry,cur,pnl:+((cur-p.entry)/p.entry*100).toFixed(2),t:p.t,stop:p.stop||0,partial:!!p.partial}}),
 market:Object.keys(MK).map(sym=>({sym,price:MK[sym].price,rsi:MK[sym].rsi})),
 trades:S.trades.slice(-80).reverse(),logs:logs.slice(-100).reverse()}}
const ROUTES={
 'POST /api/login':function(q,r,b){const u=(b.user||'').trim(),U=S.users[u]
  if(!U||mkH(b.pass||'',U.salt)!==U.hash)return jsend(r,400,{error:'Usuário ou senha inválidos.'})
  const t=crypto.randomBytes(24).toString('hex');SESS[t]=u
  jsend(r,200,{ok:1,token:t,user:u,treat:U.treat||''})},
 'POST /api/register':function(q,r,b){const u=(b.user||'').trim(),p=b.pass||''
  if(u.length<2)return jsend(r,400,{error:'Usuário: mínimo 2 caracteres.'})
  if(p.length<3)return jsend(r,400,{error:'Senha: mínimo 3 caracteres.'})
  if(S.users[u])return jsend(r,400,{error:'Usuário já existe.'})
  const s=crypto.randomBytes(8).toString('hex')
  S.users[u]={salt:s,hash:mkH(p,s),treat:b.treat||''};save()
  const t=crypto.randomBytes(24).toString('hex');SESS[t]=u
  jsend(r,200,{ok:1,token:t,user:u,treat:U.treat||''})},
 'GET /api/state':function(q,r){jsend(r,200,state())},
 'POST /api/start':function(q,r){startBot();save();jsend(r,200,{ok:1})},
 'POST /api/stop':function(q,r){stopBot();save();jsend(r,200,{ok:1})},
 'POST /api/scan':function(q,r){runScan();jsend(r,200,{ok:1})},
 'POST /api/exchange':function(q,r,b){const e=b.exchange
  if(!['binance','okx'].includes(e))return jsend(r,400,{error:'Exchange inválida.'})
  if(Object.keys(S.positions).length)return jsend(r,400,{error:'Feche as posições antes de trocar.'})
  S.exchange=e;S.scanned=[];Object.keys(MK).forEach(k=>{delete MK[k]})
  runScan();save();jsend(r,200,{ok:1})},
 'POST /api/close':function(q,r,b){const P=S.positions[b.sym]
  if(!P)return jsend(r,400,{error:'Sem posição em '+(b.sym||'?')})
  exitPos(b.sym,(MK[b.sym]&&MK[b.sym].price)||P.entry,'manual');jsend(r,200,{ok:1})},
 'POST /api/reset':function(q,r){S.balance=S.start;S.positions={};S.trades=[];S.eq=[];S.day={d:today(),n:0}
  save();lg('aviso','Simulação reiniciada.');jsend(r,200,{ok:1})},
 'POST /api/settings':function(q,r,b){const t=S.set,num=(v,a,z)=>typeof v==='number'&&isFinite(v)&&v>=a&&v<=z
  if(typeof b.symbols==='string')S.symbols=b.symbols.trim()
  if(num(b.rsiP,2,50))t.rsiP=Math.round(b.rsiP)
  if(num(b.rsiBuy,5,50))t.rsiBuy=b.rsiBuy
  if(num(b.rsiHalf,0,100))t.rsiHalf=b.rsiHalf
  if(num(b.rsiSell,50,95))t.rsiSell=b.rsiSell
  if(num(b.rsiMax,0,100))t.rsiMax=b.rsiMax
  if(b.useTrend!=null&&typeof b.useTrend!=='object')t.useTrend=b.useTrend?1:0
  if(num(b.size,1,100))t.size=b.size
  if(num(b.sizeUSDT,0,10000))t.sizeUSDT=b.sizeUSDT
  if(num(b.maxPos,1,20))t.maxPos=Math.round(b.maxPos)
  if(num(b.tp,0,100))t.tp=b.tp
  if(num(b.sl,0,50))t.sl=b.sl
  if(num(b.maxTrades,1,500))t.maxTrades=Math.round(b.maxTrades)
  if(num(b.top,5,100))t.top=Math.round(b.top)
  save();lg('info','Configurações salvas.');jsend(r,200,{ok:1})}}
const AUTHLESS={'POST /api/login':1,'POST /api/register':1}
let HTML=''
http.createServer(function(q,r){
 q.on('error',function(){});r.on('error',function(){})
 const u=(q.url||'/').split('?')[0],key=q.method+' '+u
 Promise.resolve().then(async function(){
  if(q.method==='GET'&&u==='/'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(HTML);return}
  if(u.indexOf('/api/')!==0){r.writeHead(404);r.end('404');return}
  const fn=ROUTES[key]
  if(!fn){jsend(r,404,{error:'Rota inexistente.'});return}
  if(!AUTHLESS[key]){const t=q.headers['auth'],us=t&&SESS[t]
   if(!us){jsend(r,401,{error:'Não autenticado.'});return}}
  const b=q.method==='POST'?await rbody(q):{}
  fn(q,r,b)
 }).catch(function(e){try{jsend(r,500,{error:String(e&&e.message||e)})}catch(x){}})
}).listen(PORT,()=>console.log('MoneyAI v8.5 no ar na porta '+PORT))


/* ===== BLOCO 2A VAI LOGO ABAIXO DESTE COMENTÁRIO ===== */
HTML=`<!DOCTYPE html><html lang=pt-BR><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>MoneyAI</title><style>
*{box-sizing:border-box;margin:0;font-family:'Segoe UI',system-ui,sans-serif}
body{background:radial-gradient(1000px 500px at 15% -10%,#2a0a3d,#0a0a14),radial-gradient(800px 400px at 90% 110%,#1a2a5c,#0a0a14);color:#f3e8ff;padding:12px 12px 72px;max-width:1000px;margin:auto}
#sp{position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:radial-gradient(700px 400px at 50% 0%,#2a0a3d,#07050d);animation:sOff .5s ease 2.4s forwards}
@keyframes sOff{to{opacity:0;visibility:hidden}}
.ic{width:104px;height:104px;border-radius:26%;background:linear-gradient(135deg,#ff2e88,#8b5cf6);display:grid;place-items:center;font-size:3em;font-weight:900;color:#fff;box-shadow:0 0 44px #ff2e88aa;animation:pu 1.1s ease-in-out infinite}
@keyframes pu{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.lp{max-width:340px;margin:6vh auto;background:#120b1ef2;border:1px solid #3a2a5c;border-radius:16px;padding:20px}
.hd{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.lo{font-size:1.5em;font-weight:800}.lo b{color:#ff2e88}
.bd{border:1px solid #ff2e88;color:#ff2e88;border-radius:12px;padding:3px 10px;font-size:.7em;font-weight:700}
.tk{overflow:hidden;white-space:nowrap;background:#0e0817;border:1px solid #3a2a5c;border-radius:8px;padding:6px 0;margin-bottom:10px;font-size:.74em}
.tk>div{display:inline-block;animation:mq 45s linear infinite}
@keyframes mq{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.cd{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:10px}
.c{background:#15101fcc;border:1px solid #3a2a5c;border-radius:12px;padding:10px}
.c .l{font-size:.66em;color:#a78bfa;margin-bottom:4px}.c .v{font-size:1.22em;font-weight:800}
.gw{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:10px}
.gc{background:#15101fcc;border:1px solid #3a2a5c;border-radius:12px;padding:10px;text-align:center}
.gg{width:90px;height:90px;border-radius:50%;margin:auto;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),#221a38 0)}
.gg>div{width:66px;height:66px;border-radius:50%;background:#0e0817;display:grid;place-items:center}
.gl{font-size:.64em;color:#a78bfa;margin-top:6px}
.p{background:#120b1e;border:1px solid #3a2a5c;border-radius:12px;padding:10px;margin-bottom:10px}
.p h3{font-size:.8em;color:#ff2e88;margin-bottom:8px}
table{width:100%;border-collapse:collapse;font-size:.75em}td,th{padding:4px;border-bottom:1px solid #2a1f3f;text-align:left}
.hot{color:#22d3ee}.win{color:#34d399}.loss{color:#f87171}.mu{color:#7c6a94}
input,select{width:100%;background:#0e0817;border:1px solid #3a2a5c;color:#f3e8ff;border-radius:8px;padding:9px;margin-top:4px}
label{font-size:.66em;color:#a78bfa;display:block;margin-top:8px}
button{cursor:pointer;border:none;border-radius:10px;padding:10px;font-weight:700;color:#fff}
.b1{background:linear-gradient(90deg,#ff2e88,#8b5cf6)}.b2{background:#241028;border:1px solid #ff2e88;color:#ff85b3}.b3{background:#221033;border:1px solid #8b5cf6;color:#d8b4fe}.b4{background:#3f1d2b;border:1px solid #ef4444;color:#fca5a5}
#logs{height:170px;overflow:auto;background:#0a0612;border-radius:8px;padding:6px;font-size:.7em;font-family:monospace}
.row{display:grid;grid-template-columns:1fr 1fr;gap:6px}.sc{max-height:300px;overflow:auto}
canvas{width:100%;display:block}
.bars{display:flex;align-items:flex-end;gap:3px;height:60px;margin:8px 0}
.bars i{flex:1;min-width:4px;border-radius:2px 2px 0 0;background:linear-gradient(180deg,#22d3ee,#8b5cf6)}
.bars i.n{background:linear-gradient(180deg,#f87171,#7f1d1d)}
.ctrl{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pg{display:none}
#nav{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-around;background:#120b1ef7;border-top:1px solid #3a2a5c;padding:6px 0 8px;z-index:50}
#nav button{background:none;border:none;color:#a78bfa;font-size:.58em;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 10px}
#nav button b{font-size:1.75em;font-weight:400}
#nav button.on{color:#ff2e88}
</style></head><body>
<div id=sp><div style="text-align:center"><div class=ic>M$</div><div style="font-size:1.8em;font-weight:800;margin-top:14px">Money<b style=color:#ff2e88>AI</b></div><div class=mu style="font-size:.7em;margin-top:4px">Bank Edition</div></div></div>
<div id=lg><div class=lp>
<div style="text-align:center;margin-bottom:12px"><div class=ic style="width:60px;height:60px;font-size:1.7em;margin:0 auto 8px">M$</div><div style="font-weight:800;font-size:1.25em">Money<span style=color:#ff2e88>AI</span></div></div>
<div id=fL><label>USUÁRIO</label><input id=lU><label>SENHA</label><input id=lP type=password><button class=b1 style="width:100%;margin-top:12px" onclick=doLogin()>ENTRAR</button><button class=b2 style="width:100%;margin-top:6px" onclick="sh(0)">CRIAR CONTA</button></div>
<div id=fR style=display:none><label>COMO QUER SER CHAMADO(A)</label><select id=rT><option value="Sr.">Sr.</option><option value="Sra.">Sra.</option><option value="">Sem título</option></select><label>USUÁRIO</label><input id=rU><label>SENHA</label><input id=rP type=password><button class=b1 style="width:100%;margin-top:12px" onclick=doReg()>CRIAR E ENTRAR</button><button class=b2 style="width:100%;margin-top:6px" onclick="sh(1)">VOLTAR</button></div>
<div id=msg class=loss style="font-size:.72em;margin-top:10px"></div>
</div></div>
<div id=app style=display:none>
<div class=hd><div><div class=lo>Money<b>AI</b></div><div class=mu id=wl style="font-size:.72em">Bem-vindo</div></div><div><span class=bd id=bRun>PARADO</span> <span class=bd id=bEx>BINANCE</span> <button class=b3 style="padding:4px 10px;margin-left:4px" onclick="pg('set')">⚙️</button> <button class=b2 style="padding:4px 10px" onclick=logout()>SAIR</button></div></div>
<div class=pg id=pg-home>
<div class=tk><div id=tkI>Carregando…</div></div>
<div class=cd>
<div class=c><div class=l>SALDO LIVRE</div><div class=v id=cB>—</div></div>
<div class=c><div class=l>PNL TOTAL</div><div class=v id=cP>—</div></div>
<div class=c><div class=l>PATRIMÔNIO</div><div class=v id=cE>—</div></div>
<div class=c><div class=l>POSIÇÕES / HOJE</div><div class=v id=cX>0</div></div></div>
<div class=gw id=gs></div>
<div class=p><h3>📈 DESEMPENHO DA CONTA</h3><canvas id=eqC style=height:150px></canvas></div>
<div class=p><h3>🎮 CONTROLES</h3><div class=ctrl><button class=b1 onclick="go('/api/start')">▶ INICIAR</button><button class=b2 onclick="go('/api/stop')">⏸ PARAR</button><button class=b3 onclick="go('/api/scan')">🔄 RE-SCAN</button><button class=b4 onclick="if(confirm('Reiniciar simulação?'))go('/api/reset')">RESET</button></div></div>
</div>
<div class=pg id=pg-merc><div class=p><h3>📡 MONITOR RSI (5m)</h3><div class=sc><table><thead><tr><th>PAR</th><th>PREÇO</th><th>RSI</th><th>TEND.</th></tr></thead><tbody id=tM></tbody></table></div></div></div>
<div class=pg id=pg-cart>
<div class=cd><div class=c><div class=l>SALDO LIVRE</div><div class=v id=kB>—</div></div><div class=c><div class=l>INVESTIDO</div><div class=v id=kI>—</div></div></div>
<div class=p><h3>💼 POSIÇÕES ABERTAS</h3><div class=sc><table><thead><tr><th>PAR</th><th>ENTRADA</th><th>ATUAL</th><th>STOP</th><th>PnL</th><th></th></tr></thead><tbody id=tP></tbody></table></div></div>
<div class=p><h3>📊 ÚLTIMAS OPERAÇÕES</h3><div class=bars id=bars></div><div class=sc style=max-height:220px><table><thead><tr><th>HORA</th><th>PAR</th><th>PnL</th><th>MOTIVO</th></tr></thead><tbody id=tT></tbody></table></div></div>
</div>
<div class=pg id=pg-logs><div class=p><h3>📜 LOGS DO SISTEMA</h3><div id=logs></div></div></div>
<div class=pg id=pg-set><div class=p><h3>⚙️ CONFIGURAÇÕES</h3>
<label>PARES PERSONALIZADOS (vazio = auto-scan)</label><input id=sSy placeholder="BTCUSDT, ETHUSDT…">
<label>EXCHANGE</label><select id=sEx><option value=binance>Binance</option><option value=okx>OKX</option></select>
<div class=row><div><label>FILTRO TENDÊNCIA M15</label><select id=sUT><option value=1>ON — só compra na alta</option><option value=0>OFF</option></select></div><div><label>PERÍODO RSI</label><input id=sPr type=number></div></div>
<div class=row><div><label>RSI COMPRA ≤ (armar)</label><input id=sBu type=number></div><div><label>PUMP: RSI MÁXIMO</label><input id=sRM type=number></div></div>
<div class=row><div><label>PARCIAL NO RSI (0=off)</label><input id=sRH type=number></div><div><label>RSI ALVO ≥</label><input id=sSe type=number></div></div>
<div class=row><div><label>SIZE % POR TRADE</label><input id=sSz type=number></div><div><label>VALOR FIXO USDT (0=usa o %)</label><input id=sSU type=number></div></div>
<div class=row><div><label>MÁX. POSIÇÕES</label><input id=sMp type=number></div><div><label>TOP N (SCAN)</label><input id=sTp type=number></div></div>
<div class=row><div><label>TAKE-PROFIT % (0=off)</label><input id=sTP type=number></div><div><label>STOP-LOSS PAVIO %</label><input id=sSL type=number></div></div>
<div class=row><div><label>TRADES/DIA</label><input id=sTd type=number></div><div></div></div>
<button class=b1 style="width:100%;margin-top:12px" onclick=saveSet()>💾 SALVAR</button>
<button class=b2 style="width:100%;margin-top:6px" onclick="pg('home')">VOLTAR</button>
</div></div>
<div id=nav><button id=nb-home class=on onclick="pg('home')"><b>🏠</b>Início</button><button id=nb-merc onclick="pg('merc')"><b>📡</b>Mercado</button><button id=nb-cart onclick="pg('cart')"><b>💼</b>Carteira</button><button id=nb-logs onclick="pg('logs')"><b>📜</b>Logs</button></div>
</div>
<script>
function $(i){return document.getElementById(i)}
var TK=localStorage.mai_t||'',USER=localStorage.mai_u||'',TR=localStorage.mai_r||'',LD=false,RF=null,CFGF=false
function auth(u,m,b){return fetch(u,{method:m||'POST',headers:{'Content-Type':'application/json',auth:TK},body:m=='GET'?undefined:JSON.stringify(b||{})})}
function sh(x){$('fL').style.display=x?'block':'none';$('fR').style.display=x?'none':'block'}
function pg(x){var k=['home','merc','cart','logs','set'],i
for(i=0;i<k.length;i++)$('pg-'+k[i]).style.display=x==k[i]?'block':'none'
var n=['home','merc','cart','logs'],j;for(j=0;j<n.length;j++)$('nb-'+n[j]).className=''
var b=$('nb-'+x);if(b)b.className='on'}
function clearSess(){TK='';USER='';TR='';localStorage.removeItem('mai_t');localStorage.removeItem('mai_u');localStorage.removeItem('mai_r')}
function enter(){localStorage.mai_t=TK;localStorage.mai_u=USER;localStorage.mai_r=TR
if(RF)clearInterval(RF)
$('lg').style.display='none';$('app').style.display='block'
$('wl').textContent='Bem-vindo, '+(TR?TR+' ':'')+USER+' 👋'
pg('home');refresh();RF=setInterval(refresh,5000)}
function doLogin(){$('msg').textContent='Entrando…'
auth('/api/login','POST',{user:$('lU').value,pass:$('lP').value}).then(function(r){return r.json().then(function(j){if(!r.ok){$('msg').textContent=j.error||'Erro';return}
TK=j.token;USER=j.user;TR=j.treat;enter()})}).catch(function(){$('msg').textContent='Falha de conexão.'})}
function doReg(){$('msg').textContent='Criando conta…'
auth('/api/register','POST',{treat:$('rT').value,user:$('rU').value,pass:$('rP').value}).then(function(r){return r.json().then(function(j){if(!r.ok){$('msg').textContent=j.error||'Erro';return}
TK=j.token;USER=j.user;TR=j.treat;enter()})}).catch(function(){$('msg').textContent='Falha de conexão.'})}
function logout(){clearSess()
if(RF){clearInterval(RF);RF=null}
$('app').style.display='none';$('lg').style.display='block';sh(1);$('msg').textContent=''}
function go(u,m,b){auth(u,m||'POST',b).then(function(r){return r.json().then(function(j){if(!r.ok)alert(j.error||'Erro');refresh()})}).catch(function(e){alert(e)})}
function fmt(n,d){n=+n||0;return n.toFixed(d==null?2:d)}
function fp(p){p=+p;return p>=1000?p.toFixed(1):p>=100?p.toFixed(2):p>=1?p.toFixed(4):p.toPrecision(4)}
function refresh(){auth('/api/state','GET').then(function(r){if(r.status==401){clearSess();$('app').style.display='none';$('lg').style.display='block';return}return r.json()}).then(function(j){if(!j)return;LD=j
var i,q,s
$('bRun').textContent=j.running?'RODANDO':'PARADO';$('bRun').style.color=j.running?'#34d399':'#f87171';$('bRun').style.borderColor=j.running?'#34d399':'#f87171'
$('bEx').textContent=j.exchange.toUpperCase()
$('cB').textContent=fmt(j.balance)
$('cP').textContent=(j.pnl>=0?'+':'')+fmt(j.pnl);$('cP').className='v '+(j.pnl>=0?'win':'loss')
$('cE').textContent=fmt(j.balance+j.invested)
$('cX').textContent=j.positions.length+' / '+j.day.n
$('kB').textContent=fmt(j.balance);$('kI').textContent=fmt(j.invested)
s='';for(i=0;i<j.market.length;i++){q=j.market[i];s+=q.sym+' <b>'+fp(q.price)+'</b> <span style="color:'+(q.rsi<=30?'#34d399':q.rsi>=70?'#f87171':'#a78bfa')+'">RSI '+q.rsi+'</span> &nbsp;•&nbsp; '}
if(s)$('tkI').innerHTML=s+s
var w=j.wl.w,l=j.wl.l,t=w+l,pc=t?Math.round(w/t*100):0
var inv=(j.balance+j.invested)?Math.round(j.invested/(j.balance+j.invested)*100):0
$('gs').innerHTML='<div class=gc><div class=gg style="--c:#34d399;--p:'+pc+'"><div><b>'+pc+'%</b></div></div><div class=gl>WIN '+w+' / LOSS '+l+'</div></div><div class=gc><div class=gg style="--c:#22d3ee;--p:'+Math.min(100,Math.round(j.day.n/j.set.maxTrades*100))+'"><div><b>'+j.day.n+'</b></div></div><div class=gl>TRADES HOJE</div></div><div class=gc><div class=gg style="--c:#8b5cf6;--p:'+inv+'"><div><b>'+inv+'%</b></div></div><div class=gl>CARTEIRA INVESTIDA</div></div>'
s='';for(i=0;i<j.positions.length;i++){q=j.positions[i];s+='<tr><td class=hot>'+q.sym+(q.partial?' <span class=bd style="font-size:.85em">50%</span>':'')+'</td><td>'+fp(q.entry)+'</td><td>'+fp(q.cur)+'</td><td class=mu>'+(q.stop?fp(q.stop):'—')+'</td><td class="'+(q.pnl>=0?'win':'loss')+'">'+(q.pnl>=0?'+':'')+q.pnl+'%</td><td><button class=b4 style="padding:4px 8px" onclick="closePos('+i+')">✕</button></td></tr>'}
$('tP').innerHTML=s||'<tr><td colspan=6 class=mu>Nenhuma posição aberta.</td></tr>'
s='';for(i=0;i<j.market.length;i++){q=j.market[i];s+='<tr><td class=hot>'+q.sym+'</td><td>'+fp(q.price)+'</td><td class="'+(q.rsi<=30?'win':q.rsi>=70?'loss':'mu')+'">'+q.rsi+'</td><td class=mu>'+(q.rsi<=30?'🟢 ARMADO':q.rsi>=70?'🔴 SOBRECOMPRADO':'⚪ NEUTRO')+'</td></tr>'}
$('tM').innerHTML=s||'<tr><td colspan=4 class=mu>Aguardando dados…</td></tr>'
s='';for(i=0;i<j.trades.length;i++){q=j.trades[i];s+='<tr><td class=mu>'+new Date(q.t).toLocaleTimeString()+'</td><td class=hot>'+q.sym+'</td><td class="'+(q.pnl>=0?'win':'loss')+'">'+(q.pnl>=0?'+':'')+fmt(q.pnl)+'</td><td class=mu>'+q.why+'</td></tr>'}
$('tT').innerHTML=s||'<tr><td colspan=4 class=mu>Nenhuma operação ainda.</td></tr>'
s='';var ts=j.trades.slice(0,30).reverse();for(i=0;i<ts.length;i++){q=ts[i];var h=Math.max(4,Math.min(60,Math.abs(q.pnl)/2+4));s+='<i class="'+(q.pnl<0?'n':'')+'" style="height:'+h+'px" title="'+q.sym+' '+(q.pnl>=0?'+':'')+q.pnl+' USDT"></i>'}
$('bars').innerHTML=s||'<span class=mu>Sem operações.</span>'
s='';for(i=0;i<j.logs.length;i++){q=j.logs[i];var c=q.l=='win'?'win':q.l=='loss'?'loss':q.l=='trade'?'hot':'mu';s+='<div class="'+c+'">['+new Date(q.t).toLocaleTimeString()+'] '+q.m+'</div>'}
$('logs').innerHTML=s||'<div class=mu>Sem logs.</div>'
if(!CFGF){CFGF=true;$('sSy').value=j.symbols||'';$('sEx').value=j.exchange;$('sUT').value=j.set.useTrend?1:0;$('sPr').value=j.set.rsiP;$('sBu').value=j.set.rsiBuy;$('sRH').value=j.set.rsiHalf;$('sRM').value=j.set.rsiMax;$('sSe').value=j.set.rsiSell;$('sSz').value=j.set.size;$('sSU').value=j.set.sizeUSDT||0;$('sMp').value=j.set.maxPos;$('sTp').value=j.set.top;$('sTP').value=j.set.tp;$('sSL').value=j.set.sl;$('sTd').value=j.set.maxTrades}
drawEq(j)})}
function closePos(i){if(LD&&LD.positions[i])go('/api/close','POST',{sym:LD.positions[i].sym})}
function saveSet(){if(LD&&$('sEx').value!=LD.exchange)go('/api/exchange','POST',{exchange:$('sEx').value})
go('/api/settings','POST',{symbols:$('sSy').value,rsiP:+$('sPr').value,rsiBuy:+$('sBu').value,rsiHalf:+$('sRH').value,rsiSell:+$('sSe').value,rsiMax:+$('sRM').value,useTrend:+$('sUT').value,size:+$('sSz').value,sizeUSDT:+$('sSU').value,maxPos:+$('sMp').value,tp:+$('sTP').value,sl:+$('sSL').value,maxTrades:+$('sTd').value,top:+$('sTp').value})}
function drawEq(j){var cv=$('eqC');if(!cv)return;var W=cv.offsetWidth||300,H=150;cv.width=W*2;cv.height=H*2;var x=cv.getContext('2d');x.scale(2,2);x.clearRect(0,0,W,H)
var d=j.eq||[];if(d.length<2){x.fillStyle='#7c6a94';x.font='12px Segoe UI';x.fillText(d.length?'Aguardando mais ciclos…':'Inicie o robô para começar 🚀',12,H/2);return}
var mn=Infinity,mx=-Infinity,i;for(i=0;i<d.length;i++){if(d[i].v<mn)mn=d[i].v;if(d[i].v>mx)mx=d[i].v}
if(mx<=mn)mx=mn+1
x.beginPath();for(i=0;i<d.length;i++){var px=10+(W-20)*i/(d.length-1),py=10+(H-20)*(1-(d[i].v-mn)/(mx-mn));i?x.lineTo(px,py):x.moveTo(px,py)}
x.strokeStyle='#ff2e88';x.lineWidth=2;x.stroke()
x.lineTo(W-10,H-10);x.lineTo(10,H-10);x.closePath()
var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,46,136,.35)');g.addColorStop(1,'rgba(255,46,136,0)');x.fillStyle=g;x.fill()
x.fillStyle='#a78bfa';x.font='11px Segoe UI';x.fillText(fmt(mn)+' USDT',10,H-4);x.fillText(fmt(mx)+' USDT',10,12)}
if(TK){auth('/api/state','GET').then(function(r){if(r.ok)enter();else clearSess()}).catch(function(){})}else clearSess()
</script></body></html>`
runScan()

<!-- BLOCO 3 VAI LOGO ABAIXO DESTE COMENTÁRIO -->
<script>
function $(i){return document.getElementById(i)}
var TK=localStorage.mai_t||'',USER=localStorage.mai_u||'',TR=localStorage.mai_r||'',LD=false,RF=null,CFGF=false
function auth(u,m,b){return fetch(u,{method:m||'POST',headers:{'Content-Type':'application/json',auth:TK},body:m=='GET'?undefined:JSON.stringify(b||{})})}
function sh(x){$('fL').style.display=x?'block':'none';$('fR').style.display=x?'none':'block'}
function pg(x){var k=['home','merc','cart','logs','set'],i
for(i=0;i<k.length;i++)$('pg-'+k[i]).style.display=x==k[i]?'block':'none'
var n=['home','merc','cart','logs'];for(i=0;i<n.length;i++)$('nb-'+n[i]).className=''
var b=$('nb-'+x);if(b)b.className='on'}
function clearSess(){TK='';USER='';TR='';localStorage.removeItem('mai_t');localStorage.removeItem('mai_u');localStorage.removeItem('mai_r')}
function enter(){localStorage.mai_t=TK;localStorage.mai_u=USER;localStorage.mai_r=TR
if(RF)clearInterval(RF)
$('lg').style.display='none';$('app').style.display='block'
$('wl').textContent='Bem-vindo, '+(TR?TR+' ':'')+USER+' 👋'
pg('home');refresh();RF=setInterval(refresh,5000)}
function doLogin(){$('msg').textContent='Entrando…'
auth('/api/login','POST',{user:$('lU').value,pass:$('lP').value}).then(function(r){return r.json().then(function(j){if(!r.ok){$('msg').textContent=j.error||'Erro';return}
TK=j.token;USER=j.user;TR=j.treat;enter()})}).catch(function(){$('msg').textContent='Falha de conexão.'})}
function doReg(){$('msg').textContent='Criando conta…'
auth('/api/register','POST',{treat:$('rT').value,user:$('rU').value,pass:$('rP').value}).then(function(r){return r.json().then(function(j){if(!r.ok){$('msg').textContent=j.error||'Erro';return}
TK=j.token;USER=j.user;TR=j.treat;enter()})}).catch(function(){$('msg').textContent='Falha de conexão.'})}
function logout(){clearSess()
if(RF){clearInterval(RF);RF=null}
$('app').style.display='none';$('lg').style.display='block';sh(0);$('msg').textContent=''}
function go(u,m,b){auth(u,m||'POST',b).then(function(r){return r.json().then(function(j){if(!r.ok)alert(j.error||'Erro');refresh()})}).catch(function(e){alert(e)})}
function fmt(n,d){n=+n||0;return n.toFixed(d==null?2:d)}
function fp(p){p=+p;return p>=1000?p.toFixed(1):p>=100?p.toFixed(2):p>=1?p.toFixed(4):p.toPrecision(4)}
function refresh(){auth('/api/state','GET').then(function(r){if(r.status==401){clearSess();$('app').style.display='none';$('lg').style.display='block';return}return r.json()}).then(function(j){if(!j)return;LD=j
var i,q,s
$('bRun').textContent=j.running?'RODANDO':'PARADO';$('bRun').style.color=j.running?'#34d399':'#f87171';$('bRun').style.borderColor=j.running?'#34d399':'#f87171'
$('bEx').textContent=j.exchange.toUpperCase()
$('cB').textContent=fmt(j.balance)
$('cP').textContent=(j.pnl>=0?'+':'')+fmt(j.pnl);$('cP').className='v '+(j.pnl>=0?'win':'loss')
$('cE').textContent=fmt(j.balance+j.invested)
$('cX').textContent=j.positions.length+' / '+j.day.n
$('kB').textContent=fmt(j.balance);$('kI').textContent=fmt(j.invested)
s='';for(i=0;i<j.market.length;i++){q=j.market[i];s+=q.sym+' <b>'+fp(q.price)+'</b> <span style="color:'+(q.rsi<=30?'#34d399':q.rsi>=70?'#f87171':'#a78bfa')+'">RSI '+q.rsi+'</span> &nbsp;•&nbsp; '}
if(s)$('tkI').innerHTML=s+s
var w=j.wl.w,l=j.wl.l,t=w+l,pc=t?Math.round(w/t*100):0
var inv=(j.balance+j.invested)?Math.round(j.invested/(j.balance+j.invested)*100):0
$('gs').innerHTML='<div class=gc><div class=gg style="--c:#34d399;--p:'+pc+'"><div><b>'+pc+'%</b></div></div><div class=gl>WIN '+w+' / LOSS '+l+'</div></div><div class=gc><div class=gg style="--c:#22d3ee;--p:'+Math.min(100,Math.round(j.day.n/j.set.maxTrades*100))+'"><div><b>'+j.day.n+'</b></div></div><div class=gl>TRADES HOJE</div></div><div class=gc><div class=gg style="--c:#8b5cf6;--p:'+inv+'"><div><b>'+inv+'%</b></div></div><div class=gl>CARTEIRA INVESTIDA</div></div>'
s='';for(i=0;i<j.positions.length;i++){q=j.positions[i];s+='<tr><td class=hot>'+q.sym+(q.partial?' <span class=bd style="font-size:.85em">50%</span>':'')+'</td><td>'+fp(q.entry)+'</td><td>'+fp(q.cur)+'</td><td class=mu>'+(q.stop?fp(q.stop):'—')+'</td><td class="'+(q.pnl>=0?'win':'loss')+'">'+(q.pnl>=0?'+':'')+q.pnl+'%</td><td><button class=b4 style="padding:4px 8px" onclick="closePos('+i+')">✕</button></td></tr>'}
$('tP').innerHTML=s||'<tr><td colspan=6 class=mu>Nenhuma posição aberta.</td></tr>'
s='';for(i=0;i<j.market.length;i++){q=j.market[i];s+='<tr><td class=hot>'+q.sym+'</td><td>'+fp(q.price)+'</td><td class="'+(q.rsi<=30?'win':q.rsi>=70?'loss':'mu')+'">'+q.rsi+'</td><td class=mu>'+(q.rsi<=30?'🟢 ARMADO':q.rsi>=70?'🔴 SOBRECOMPRADO':'⚪ NEUTRO')+'</td></tr>'}
$('tM').innerHTML=s||'<tr><td colspan=4 class=mu>Aguardando dados…</td></tr>'
s='';for(i=0;i<j.trades.length;i++){q=j.trades[i];s+='<tr><td class=mu>'+new Date(q.t).toLocaleTimeString()+'</td><td class=hot>'+q.sym+'</td><td class="'+(q.pnl>=0?'win':'loss')+'">'+(q.pnl>=0?'+':'')+fmt(q.pnl)+'</td><td class=mu>'+q.why+'</td></tr>'}
$('tT').innerHTML=s||'<tr><td colspan=4 class=mu>Nenhuma operação ainda.</td></tr>'
s='';var ts=j.trades.slice(0,30).reverse();for(i=0;i<ts.length;i++){q=ts[i];var h=Math.max(4,Math.min(60,Math.abs(q.pnl)/2+4));s+='<i class="'+(q.pnl<0?'n':'')+'" style="height:'+h+'px" title="'+q.sym+' '+(q.pnl>=0?'+':'')+q.pnl+' USDT"></i>'}
$('bars').innerHTML=s||'<span class=mu>Sem operações.</span>'
s='';for(i=0;i<j.logs.length;i++){q=j.logs[i];var c=q.l=='win'?'win':q.l=='loss'?'loss':q.l=='trade'?'hot':'mu';s+='<div class="'+c+'">['+new Date(q.t).toLocaleTimeString()+'] '+q.m+'</div>'}
$('logs').innerHTML=s||'<div class=mu>Sem logs.</div>'
if(!CFGF){CFGF=true;$('sSy').value=j.symbols||'';$('sEx').value=j.exchange;$('sUT').value=j.set.useTrend?1:0;$('sPr').value=j.set.rsiP;$('sBu').value=j.set.rsiBuy;$('sRH').value=j.set.rsiHalf;$('sRM').value=j.set.rsiMax;$('sSe').value=j.set.rsiSell;$('sSz').value=j.set.size;$('sSU').value=j.set.sizeUSDT||0;$('sMp').value=j.set.maxPos;$('sTp').value=j.set.top;$('sTP').value=j.set.tp;$('sSL').value=j.set.sl;$('sTd').value=j.set.maxTrades}
drawEq(j)})}
function closePos(i){if(LD&&LD.positions[i])go('/api/close','POST',{sym:LD.positions[i].sym})}
function saveSet(){if(LD&&$('sEx').value!=LD.exchange)go('/api/exchange','POST',{exchange:$('sEx').value})
go('/api/settings','POST',{symbols:$('sSy').value,rsiP:+$('sPr').value,rsiBuy:+$('sBu').value,rsiHalf:+$('sRH').value,rsiSell:+$('sSe').value,rsiMax:+$('sRM').value,useTrend:+$('sUT').value,size:+$('sSz').value,sizeUSDT:+$('sSU').value,maxPos:+$('sMp').value,tp:+$('sTP').value,sl:+$('sSL').value,maxTrades:+$('sTd').value,top:+$('sTp').value})}
function drawEq(j){var cv=$('eqC');if(!cv)return;var W=cv.offsetWidth||300,H=150;cv.width=W*2;cv.height=H*2;var x=cv.getContext('2d');x.scale(2,2);x.clearRect(0,0,W,H)
var d=j.eq||[];if(d.length<2){x.fillStyle='#7c6a94';x.font='12px Segoe UI';x.fillText(d.length?'Aguardando mais ciclos…':'Inicie o robô para começar 🚀',12,H/2);return}
var mn=Infinity,mx=-Infinity,i;for(i=0;i<d.length;i++){if(d[i].v<mn)mn=d[i].v;if(d[i].v>mx)mx=d[i].v}
if(mx<=mn)mx=mn+1
x.beginPath();for(i=0;i<d.length;i++){var px=10+(W-20)*i/(d.length-1),py=10+(H-20)*(1-(d[i].v-mn)/(mx-mn));i?x.lineTo(px,py):x.moveTo(px,py)}
x.strokeStyle='#ff2e88';x.lineWidth=2;x.stroke()
x.lineTo(W-10,H-10);x.lineTo(10,H-10);x.closePath()
var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,46,136,.35)');g.addColorStop(1,'rgba(255,46,136,0)');x.fillStyle=g;x.fill()
x.fillStyle='#a78bfa';x.font='11px Segoe UI';x.fillText(fmt(mn)+' USDT',10,H-4);x.fillText(fmt(mx)+' USDT',10,12)}
if(TK){auth('/api/state','GET').then(function(r){if(r.ok)enter();else clearSess()}).catch(function(){})}else clearSess()
</script></body></html>`
