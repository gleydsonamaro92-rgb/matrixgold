// =====================================================================
// MONEY.AI v8.6 "ARENA" — ARQUIVO ÚNICO COMPLETO
// Radar automático · RSI · OKX + Binance · Sincronia de relógio OKX
// =====================================================================
const fs=require('fs'),crypto=require('crypto'),express=require('express');
const app=express();app.use(express.json());
const ARQ='data.json',TX=0.001,MAXPOS=30;
const IV={'1m':60000,'5m':300000,'15m':900000,'1h':3600000};
const DEF={config:{corretora:'okx',modo:'simulacao',okxDemo:true,pares:'',intervalo:'5m',
 valor:1,rsiPeriodo:14,compra:30,venda:70,tp:0.8,sl:0.5,selecao:'alta',qtd:20,
 keys:{bin:{key:'',sec:''},okx:{key:'',sec:'',pp:''}}},
 sim:{saldo:1000},pos:{},hist:[],stats:{v:0,d:0,lq:0}};

let DB={};try{DB=JSON.parse(fs.readFileSync(ARQ,'utf8'))}catch(e){}
DB.config=Object.assign({},DEF.config,DB.config||{});
DB.config.keys=Object.assign({},DEF.config.keys,DB.config.keys||{});
DB.config.keys.bin=Object.assign({},DEF.config.keys.bin,(DB.config.keys||{}).bin||{});
DB.config.keys.okx=Object.assign({},DEF.config.keys.okx,(DB.config.keys||{}).okx||{});
DB.sim=Object.assign({saldo:1000},DB.sim);DB.pos=DB.pos||{};DB.hist=DB.hist||[];
DB.stats=Object.assign({v:0,d:0,lq:0},DB.stats);
const save=()=>{try{fs.writeFileSync(ARQ,JSON.stringify(DB))}catch(e){}};
const fBin=p=>p.replace(/-/g,''),fOKX=p=>p.includes('-')?p:p.replace('USDT','-USDT');
const LOGS=[],CLI=[],ult={};let LISTA=[],LISTA_TS=0,TOP=[],busy=false,semCh=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=m=>{const l='['+new Date().toLocaleTimeString('pt-BR')+'] '+m;LOGS.push(l);
 if(LOGS.length>300)LOGS.shift();console.log(l);
 CLI.forEach(c=>c.write('data: '+JSON.stringify({log:l})+'\n\n'));};
function estadoLive(){const c=DB.config;return{config:{corretora:c.corretora,modo:c.modo,
 okxDemo:!!c.okxDemo,pares:c.pares,intervalo:c.intervalo,valor:c.valor,rsiPeriodo:c.rsiPeriodo,
 compra:c.compra,venda:c.venda,tp:c.tp,sl:c.sl,selecao:c.selecao,qtd:c.qtd,
 temKeys:{okx:!!(c.keys.okx.key&&c.keys.okx.sec&&c.keys.okx.pp),
          bin:!!(c.keys.bin.key&&c.keys.bin.sec)}},
 sim:DB.sim,pos:DB.pos,hist:DB.hist.slice(-40),stats:DB.stats,
 painel:{total:LISTA.length,top:TOP}};}
const push=()=>CLI.forEach(c=>c.write('data: '+JSON.stringify({estado:JSON.stringify(estadoLive())})+'\n\n'));

// ---------- SINCRONIA DE RELÓGIO OKX (corrige erro 50102) ----------
let OKX_OFF=0,okxSyncT=0;
async function syncOkx(){
 try{const j=await(await fetch('https://www.okx.com/api/v5/public/time')).json();
  if(j.code==='0'){OKX_OFF=+j.data[0].ts-Date.now();okxSyncT=Date.now();
   log('⏱️ Relógio OKX sincronizado (offset '+OKX_OFF+' ms)');}
 }catch(e){log('⚠ falha ao sincronizar relógio OKX');}}
setInterval(()=>{if(DB.config.corretora==='okx'&&DB.config.keys.okx.key)syncOkx();},10*60*1000);

// ---------- RADAR: mercado inteiro + variação 24h ----------
async function mercado(){
 try{
  if(DB.config.corretora==='okx'){
   const j=await(await fetch('https://www.okx.com/api/v5/market/tickers?instType=SPOT')).json();
   if(j.code!=='0')throw new Error(j.msg||'erro tickers');
   return j.data.filter(x=>x.instId.endsWith('-USDT')&&!/[0-9]+[LS]-USDT$/.test(x.instId))
    .map(x=>({par:x.instId,vol:+x.volCcy24h,
     var:+x.open24h>0?(+x.last-+x.open24h)/+x.open24h*100:0}))
    .filter(x=>isFinite(x.var)&&x.vol>0);
  }
  const ex=await(await fetch('https://api.binance.com/api/v3/exchangeInfo')).json();
  const ok=new Set(ex.symbols.filter(s=>s.status==='TRADING'&&s.quoteAsset==='USDT').map(s=>s.symbol));
  const t=await(await fetch('https://api.binance.com/api/v3/ticker/24hr')).json();
  return t.filter(x=>ok.has(x.symbol)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(x.symbol))
   .map(x=>({par:x.symbol,var:+x.priceChangePercent,vol:+x.quoteVolume}))
   .filter(x=>x.vol>0);
 }catch(e){log('⚠ radar falhou: '+e.message);return null;}}
async function buscarPares(){
 if(LISTA.length&&Date.now()-LISTA_TS<900000)return LISTA;
 const k=DB.config;
 const man=k.pares.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
 if(man.length){LISTA=man;TOP=[];LISTA_TS=Date.now();return LISTA;}
 const t=await mercado();
 if(!t||!t.length){LISTA_TS=Date.now();return LISTA;}
 if(k.selecao==='alta')t.sort((a,b)=>b.var-a.var);
 else if(k.selecao==='baixa')t.sort((a,b)=>a.var-b.var);
 else if(k.selecao==='volume')t.sort((a,b)=>b.vol-a.vol);
 TOP=t.slice(0,15);
 LISTA=(k.selecao==='todos'?t:t.slice(0,Math.min(+(k.qtd||20),200))).map(x=>x.par);
 LISTA_TS=Date.now();
 log('🔎 RADAR ('+k.selecao+'): '+LISTA.length+' moedas :: '+
  TOP.slice(0,5).map(x=>x.par+' '+(x.var>=0?'+':'')+x.var.toFixed(1)+'%').join(' · '));
 push();
 return LISTA;}

// ---------- COTAÇÕES REAIS (API pública, sem chave) ----------
async function velasB(p){const j=await(await fetch('https://api.binance.com/api/v3/klines?symbol='
 +fBin(p)+'&interval='+DB.config.intervalo+'&limit=101')).json();
 if(!Array.isArray(j))throw new Error('velas');return j.map(v=>+v[4]).slice(0,-1);}
async function velasO(p){const j=await(await fetch('https://www.okx.com/api/v5/market/candles?instId='
 +fOKX(p)+'&bar='+DB.config.intervalo+'&limit=101')).json();
 if(j.code!=='0')throw new Error('velas');
 return j.data.slice().reverse().slice(0,-1).map(a=>+a[4]);}
const velas=p=>DB.config.corretora==='okx'?velasO(p):velasB(p);
function rsi(f,n){if(f.length<n+2)return null;let g=0,l=0;
 for(let i=1;i<=n;i++){const d=f[i]-f[i-1];d>0?g+=d:l-=d;}
 let ag=g/n,al=l/n;
 for(let i=n+1;i<f.length;i++){const d=f[i]-f[i-1];
  ag=(ag*(n-1)+Math.max(d,0))/n;al=(al*(n-1)+Math.max(-d,0))/n;}
 return al===0?100:100-100/(1+ag/al);}

// ---------- API PRIVADA (execução de ordens) ----------
const qs=o=>{const s=new URLSearchParams();Object.keys(o).forEach(k=>s.append(k,o[k]));return s.toString();};
async function binPriv(v,path,par){par.timestamp=Date.now();par.recvWindow=10000;const s=qs(par);
 const j=await(await fetch('https://api.binance.com'+path+'?'+s+'&signature='
 +crypto.createHmac('sha256',DB.config.keys.bin.sec).update(s).digest('hex'),
 {method:v,headers:{'X-MBX-APIKEY':DB.config.keys.bin.key}})).json();
 if(j.code)throw new Error('BIN '+j.code+' '+j.msg);return j;}

// Timestamp ISO 8601 com o offset sincronizado com o relógio da OKX
function okxHead(m,p,c){const k=DB.config.keys.okx;
 const ts=new Date(Date.now()+OKX_OFF).toISOString();
 const h={'OK-ACCESS-KEY':k.key,'OK-ACCESS-TIMESTAMP':ts,'Content-Type':'application/json',
  'OK-ACCESS-SIGN':crypto.createHmac('sha256',k.sec).update(ts+m+p+(c||'')).digest('base64'),
  'OK-ACCESS-PASSPHRASE':k.pp};if(DB.config.okxDemo)h['x-simulated-trading']='1';return h;}
async function okxPriv(m,p,c){
 for(let i=0;i<3;i++){
  let j;try{j=await(await fetch('https://www.okx.com'+p,
   {method:m,headers:okxHead(m,p,c),body:c||undefined})).json();}
  catch(e){throw new Error('OKX rede: '+e.message);}
  if(j.code==='0')return j.data;
  if(j.code==='50102'||j.code==='50103'||j.code==='50113'){
   log('⏱️ relógio defasado ('+j.code+') — ressincronizando com a OKX…');
   await syncOkx();continue;} // tenta de novo com o relógio corrigido
  throw new Error('OKX '+j.code+' '+j.msg);}
 throw new Error('OKX 50102 persistiu após 3 sincronizações do relógio');}

// ---------- ORDENS ----------
const FILT={};
async function lotSize(p){if(FILT[p])return FILT[p];
 const j=await(await fetch('https://api.binance.com/api/v3/exchangeInfo?symbol='+fBin(p))).json();
 return FILT[p]=+j.symbols[0].filters.find(f=>f.filterType==='LOT_SIZE').stepSize;}
const casas=s=>String(s).includes('.')?String(s).split('.')[1].length:0;

async function comprar(p){const v=DB.config.valor;
 if(DB.config.corretora==='binance'){
  const j=await binPriv('POST','/api/v3/order',{symbol:fBin(p),side:'BUY',type:'MARKET',quoteOrderQty:String(v)});
  return{qty:+j.executedQty,px:+(j.cummulativeQuoteQty/j.executedQty)};}
 const cl='m'+Date.now();
 const d=await okxPriv('POST','/api/v5/trade/order',JSON.stringify({instId:fOKX(p),tdMode:'cash',
  side:'buy',ordType:'market',sz:String(v),tgtCcy:'quote_ccy',clOrdId:cl}));
 if(d[0].sCode!=='0')throw new Error('OKX '+d[0].sCode+' '+d[0].sMsg);
 await sleep(400);const i=await okxPriv('GET','/api/v5/trade/order?instId='+fOKX(p)+'&clOrdId='+cl,null);
 return{qty:+i[0].accFillSz,px:+i[0].avgPx};}
async function vender(p,q){if(DB.config.corretora==='binance'){
  const st=await lotSize(p),qt=(Math.floor(q/st)*st).toFixed(casas(st));
  const j=await binPriv('POST','/api/v3/order',{symbol:fBin(p),side:'SELL',type:'MARKET',quantity:qt});
  return{px:+(j.cummulativeQuoteQty/j.executedQty)};}
 const cl='m'+Date.now();
 const d=await okxPriv('POST','/api/v5/trade/order',JSON.stringify({instId:fOKX(p),tdMode:'cash',
  side:'sell',ordType:'market',sz:String(q),tgtCcy:'base_ccy',clOrdId:cl}));
 if(d[0].sCode!=='0')throw new Error('OKX '+d[0].sCode+' '+d[0].sMsg);
 await sleep(400);const i=await okxPriv('GET','/api/v5/trade/order?instId='+fOKX(p)+'&clOrdId='+cl,null);
 return{px:+i[0].avgPx};}

// ---------- ENTRADA / SAÍDA ----------
async function entrar(p,px0,rsi0){const k=DB.config;if(Object.keys(DB.pos).length>=MAXPOS)return;
 const orig=k.modo==='real'?'real':'sim';let px=px0,qt=k.valor/px0;
 if(orig==='real'){try{const r=await comprar(p);px=r.px;qt=r.qty;
  log('⚔️ COMPRA REAL '+p+' '+k.valor+' USDT @ '+px);}
  catch(e){log('⚠ ERRO COMPRA '+p+' :: '+e.message);return;}}
 else DB.sim.saldo-=k.valor;
 DB.pos[p]={px:px,qty:qt,val:k.valor,rsi:rsi0,hora:Date.now(),origem:orig};
 log('⚔️ ENTRADA '+p+' :: '+k.valor.toFixed(2)+' USDT @ '+px.toFixed(4)+' (RSI '+rsi0+')');}
async function sair(p,px0,mot){const o=DB.pos[p];if(!o)return;let pf=px0;
 if(o.origem==='real'){try{pf=(await vender(p,o.qty)).px;}
  catch(e){log('⚠ ERRO VENDA '+p+' :: '+e.message);return;}}
 const liq=(pf-o.px)/o.px*o.val-o.val*2*TX,w=liq>0;
 if(o.origem==='sim')DB.sim.saldo+=o.val+liq;
 DB.stats.v+=w?1:0;DB.stats.d+=w?0:1;DB.stats.lq+=liq;
 DB.hist.push({par:p,ent:o.px,sai:pf,liq:+liq.toFixed(4),res:w?'WIN':'LOSS',hora:Date.now()});
 if(DB.hist.length>500)DB.hist=DB.hist.slice(-500);
 delete DB.pos[p];save();push();
 log((w?'✅ VITÓRIA':'💀 DERROTA')+' '+p+' ('+mot+') :: '+(liq>=0?'+':'')+liq.toFixed(4)+' USDT');}

// ---------- MOTOR AUTÔNOMO ----------
async function ciclo(){const k=DB.config;if(busy)return;busy=true;
 try{
  if(k.modo==='real'){const ok=k.corretora==='binance'
    ?(k.keys.bin.key&&k.keys.bin.sec):(k.keys.okx.key&&k.keys.okx.sec&&k.keys.okx.pp);
   if(!ok){if(!semCh){log('⛔ Modo REAL aguardando chaves…');semCh=true;}return;}semCh=false;}
  const iv=IV[k.intervalo]||300000,barra=Math.floor(Date.now()/iv)*iv;
  await buscarPares();
  const lista=[...new Set([...LISTA,...Object.keys(DB.pos)])];
  for(const p of lista){const aberto=!!DB.pos[p];
   if(!aberto&&ult[p]===barra)continue;
   try{
    const v=await velas(p);
    if(v.length>=k.rsiPeriodo+2){
     const i=rsi(v,k.rsiPeriodo),px=v[v.length-1];
     if(aberto){const d=(px-DB.pos[p].px)/DB.pos[p].px*100;
      if(d<=-k.sl)await sair(p,px,'STOP');
      else if(d>=k.tp)await sair(p,px,'ALVO');
      else if(i!==null&&i>=k.venda)await sair(p,px,'RSI '+i.toFixed(0));}
     else{ult[p]=barra;const pode=k.modo==='real'||DB.sim.saldo>=k.valor;
      if(i!==null&&i<=k.compra&&Object.keys(DB.pos).length<MAXPOS&&pode)
       await entrar(p,px,i.toFixed(1));}}
    else if(!aberto)ult[p]=barra;
   }catch(e){}
   await sleep(80);}
  save();push();
 }finally{busy=false;}}
setInterval(ciclo,30000);

// ---------- TESTE DE CHAVES ----------
async function testar(){const k=DB.config;
 if(k.corretora==='okx'){
  if(!(k.keys.okx.key&&k.keys.okx.sec&&k.keys.okx.pp))
   return log('⚠ OKX: cole KEY + SECRET + PASSPHRASE');
  if(Date.now()-okxSyncT>60000)await syncOkx();
  try{const d=await okxPriv('GET','/api/v5/account/balance',null);
   const u=(d[0].details||[]).find(x=>x.ccy==='USDT');
   log('✅ OKX OK'+(k.okxDemo?' (DEMO)':' (LIVE)')+' :: USDT '+(u?u.cashBal:'0')+' :: caçando…');push();}
  catch(e){log('⚠ OKX: '+e.message);}return;}
 if(!(k.keys.bin.key&&k.keys.bin.sec))return log('⚠ Binance: cole KEY + SECRET');
 try{const j=await binPriv('GET','/api/v3/account',{});
  log('✅ BINANCE OK :: USDT '+(j.balances.find(b=>b.asset==='USDT')||{free:'0'}).free);}
 catch(e){log('⚠ Binance: '+e.message);}}

// ---------- ROTAS ----------
app.get('/ping',(r,s)=>s.send('pong'));
app.get('/api/estado',(r,s)=>s.json(estadoLive()));
app.get('/api/ip',async(r,s)=>{try{const j=await(await fetch('https://api.ipify.org?format=json')).json();
 s.json(j);log('🌐 IP do servidor: '+j.ip+' → vincule na OKX');}catch(e){s.status(500).json({erro:1});}});
app.post('/api/config',(r,s)=>{const b=r.body||{},c=DB.config;let novas=false;
 if(b.corretora&&b.corretora!==c.corretora){c.corretora=b.corretora;LISTA=[];LISTA_TS=0;}
 ['modo','okxDemo','pares','intervalo','valor','rsiPeriodo','compra','venda','tp','sl','qtd']
  .forEach(k=>{if(b[k]!==undefined)c[k]=b[k];});
 if(b.selecao!==undefined&&b.selecao!==c.selecao){c.selecao=b.selecao;LISTA=[];LISTA_TS=0;}
 if(b.qtd!==undefined&&+b.qtd!==c.qtd){LISTA=[];LISTA_TS=0;}
 const kb=b.keys||{};
 if(kb.bin&&kb.bin.key){c.keys.bin={key:kb.bin.key,sec:kb.bin.sec};novas=true;}
 if(kb.okx&&kb.okx.key){c.keys.okx={key:kb.okx.key,sec:kb.okx.sec,pp:kb.okx.pp};novas=true;}
 Object.keys(ult).forEach(k=>delete ult[k]);save();push();
 log('CONFIG :: '+c.corretora.toUpperCase()+' :: '+c.modo.toUpperCase()+' :: radar: '+c.selecao);
 s.json({ok:1});if(novas)setTimeout(testar,800);});
app.post('/api/testar',(r,s)=>{s.json({ok:1});testar();});
app.post('/api/zerar',(r,s)=>{DB.pos={};DB.hist=[];DB.stats={v:0,d:0,lq:0};DB.sim.saldo=1000;
 save();log('🧹 PLACAR ZERADO');s.json({ok:1});push();});
app.get('/api/stream',(r,s)=>{s.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache'});s.flushHeaders();
 s.write('data: '+JSON.stringify({estado:JSON.stringify(estadoLive())})+'\n\n');
 LOGS.slice(-40).forEach(l=>s.write('data: '+JSON.stringify({log:l})+'\n\n'));
 CLI.push(s);r.on('close',()=>{const i=CLI.indexOf(s);if(i>=0)CLI.splice(i,1);});});

// ---------- PAINEL ----------
const PAINEL=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Money.AI Arena</title>
<style>*{box-sizing:border-box}body{font-family:'Segoe UI',system-ui,sans-serif;background:#07070d;
color:#eae6ff;max-width:640px;margin:0 auto;padding:0 14px 60px}
.top{display:flex;justify-content:space-between;align-items:center;padding:16px 4px 8px}
.logo{font-size:20px;font-weight:900}.logo em{font-style:normal;color:#07070d;
background:linear-gradient(135deg,#ec4899,#a855f7);padding:2px 8px;border-radius:10px;margin-right:6px}
.tag{font-size:10px;font-weight:800;padding:4px 10px;border-radius:20px;background:rgba(168,85,247,.15);
color:#d8b4fe;border:1px solid rgba(168,85,247,.4)}
.tag.real{background:rgba(236,72,153,.2);color:#f9a8d4;border-color:rgba(236,72,153,.6)}
.card{background:#101018;border:1px solid #23233a;border-radius:16px;padding:16px;margin:12px 0}
.card h3{margin:0 0 12px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#ec4899}
.arena{text-align:center}.char{width:100px;height:100px;margin:10px auto;border-radius:50%;font-size:42px;
display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#ec4899,#a855f7)}
.coins{font-size:28px;font-weight:900;color:#fde047}
.row{display:flex;gap:8px}.row>div,.row>button{flex:1}
label{display:block;font-size:10px;color:#8b8ba3;font-weight:700;margin:8px 2px 4px;letter-spacing:1px;text-transform:uppercase}
input,select{width:100%;padding:11px;border-radius:10px;border:1px solid #2c2c44;background:#0d0d16;color:#eae6ff;font-size:14px}
.seg{display:flex;gap:6px;margin-bottom:8px}.seg button{flex:1;background:#16162a;border:1px solid #2c2c44;
color:#8b8ba3;border-radius:10px;padding:8px 0;font-size:12px;font-weight:700;cursor:pointer}
.seg button.on{background:linear-gradient(135deg,#ec4899,#a855f7);color:#fff;border-color:#ec4899}
.btn{display:block;width:100%;margin-top:10px;padding:14px;border:0;border-radius:12px;font-size:15px;
font-weight:900;letter-spacing:1px;cursor:pointer;text-transform:uppercase;
background:linear-gradient(135deg,#ec4899,#a855f7);color:#fff}
.btn2{background:#16162a;border:1px solid #2c2c44;color:#d8b4fe}
.chip{font-size:11px;font-weight:700;padding:4px 10px;border-radius:14px;background:#1a1a2b;
border:1px solid #2c2c44;color:#d8b4fe;margin:3px;display:inline-block}
.chip.up{color:#4ade80}.chip.dn{color:#fb7185}
.term{background:#050509;border:1px solid #23233a;border-radius:10px;padding:10px;height:190px;
overflow-y:auto;font:11px monospace;color:#a5a5c4;white-space:pre-wrap;line-height:1.6}
table{width:100%;border-collapse:collapse;font-size:12px}
th{color:#8b8ba3;text-align:left;font-size:9px;letter-spacing:1px;padding:5px;border-bottom:1px solid #23233a;text-transform:uppercase}
td{padding:7px 5px;border-bottom:1px solid #1a1a2c}.pw{color:#4ade80}.pl{color:#fb7185}
.npar{font-size:11px;color:#d8b4fe;font-weight:700;text-align:center;margin-top:8px}
.posrow{background:#16162a;border:1px solid #2c2c44;border-radius:10px;padding:10px;margin:6px 0;
font-size:13px;display:flex;justify-content:space-between}
.radar{display:flex;flex-wrap:wrap;gap:6px;min-height:24px}
</style></head><body>
<div class="top"><div class="logo"><em>M</em>MONEY.AI ARENA</div><b id="modotag" class="tag">…</b></div>
<div class="card arena"><div class="char">🤖</div><div class="coins" id="saldo">—</div>
<div><span class="chip" id="cV">—</span><span class="chip" id="cW">0 WIN</span>
<span class="chip" id="cL">0 LOSS</span><span class="chip" id="cLq">Líq 0</span></div></div>
<div class="card"><h3>🔎 Radar — o robô escolhe as moedas</h3>
<div class="seg" id="segS"><button data-v="alta">🚀 Em alta</button><button data-v="baixa">💀 Em queda</button><button data-v="volume">💧 Volume</button><button data-v="todos">🌐 Todos</button></div>
<label>Quantidade de moedas no radar</label><input id="qtd" type="number" min="5" max="200">
<div class="npar" id="nPar">🔎 …</div><div class="radar" id="topLista"></div></div>
<div class="card"><h3>🗝️ Chaves API</h3>
<div class="row"><div><input id="ok" placeholder="OKX Key"></div><div><input id="os" type="password" placeholder="Secret"></div><div><input id="opp" type="password" placeholder="Passphrase"></div></div>
<div style="height:8px"></div>
<div class="row"><div><input id="bk" placeholder="Binance Key"></div><div><input id="bs" type="password" placeholder="Binance Secret"></div></div>
<div class="npar" id="kst">…</div>
<div class="seg" id="segC"><button data-v="binance">Binance</button><button data-v="okx">OKX</button></div>
<div class="seg" id="segM"><button data-v="simulacao">Simulação</button><button data-v="real">Real</button></div>
<div class="seg" id="segA"><button data-v="1">Demo</button><button data-v="0">Live</button></div>
<div class="row"><button class="btn btn2" id="bTestar">🔑 Testar</button><button class="btn btn2" id="bIp">🌐 IP</button></div></div>
<div class="card"><h3>⚙️ Estratégia</h3>
<input type="hidden" id="selecao"><input type="hidden" id="corretora"><input type="hidden" id="modo"><input type="hidden" id="okxDemo">
<div class="row"><div><label>Velas</label><select id="intv"><option>1m</option><option>5m</option><option>15m</option><option>1h</option></select></div>
<div><label>Valor/op USDT</label><input id="valor" type="number" step="0.01"></div></div>
<div class="row"><div><label>RSI período</label><input id="rsip" type="number"></div>
<div><label>Pares manuais</label><input id="pares" placeholder="vazio = radar automático"></div></div>
<div class="row"><div><label>Compra RSI &lt;</label><input id="compra" type="number"></div>
<div><label>Venda RSI &gt;</label><input id="venda" type="number"></div></div>
<div class="row"><div><label>Alvo TP %</label><input id="tp" type="number" step="0.1"></div>
<div><label>Stop SL %</label><input id="sl" type="number" step="0.1"></div></div>
<button class="btn" id="bSalvar">⚡ Salvar e Ativar</button>
<div class="row"><button class="btn btn2" id="bZerar">🧹 Zerar placar</button>
<span class="npar" id="ips" style="align-self:center"></span></div></div>
<div class="card"><h3>🎯 Posições abertas</h3><div id="pos"></div></div>
<div class="card"><h3>📜 Log</h3><div class="term" id="term"></div></div>
<div class="card"><h3>🏆 Placar</h3><table id="hist"></table></div>
<script>
function gid(i){return document.getElementById(i)}
var ALVO={segS:'selecao',segC:'corretora',segM:'modo',segA:'okxDemo'};
function fmt(n,d){return Number(n).toFixed(d==null?2:d)}
function mark(id,v){document.querySelectorAll('#'+id+' button').forEach(function(b){
 b.classList.toggle('on',b.dataset.v===v);});gid(ALVO[id]).value=v;}
function addLog(l){var t=gid('term'),n=document.createElement('div');n.textContent=l;
 t.appendChild(n);t.scrollTop=t.scrollHeight;}
function render(e){var c=e.config;
 function v(id,val){var el=gid(id);if(el!==document.activeElement)el.value=val}
 v('qtd',c.qtd);v('intv',c.intervalo);v('valor',c.valor);v('rsip',c.rsiPeriodo);v('pares',c.pares);
 v('compra',c.compra);v('venda',c.venda);v('tp',c.tp);v('sl',c.sl);
 mark('segS',c.selecao);mark('segC',c.corretora);mark('segM',c.modo);mark('segA',c.okxDemo?'1':'0');
 var mt=gid('modotag');mt.textContent=c.modo==='real'?'REAL':'SIMULAÇÃO';
 mt.className='tag'+(c.modo==='real'?' real':'');
 gid('saldo').textContent=fmt(e.sim.saldo)+' USDT';
 gid('cW').textContent=e.stats.v+' WIN';gid('cL').textContent=e.stats.d+' LOSS';
 gid('cV').textContent=Object.keys(e.pos).length+' ABERTAS';
 gid('cLq').textContent='Líq '+fmt(e.stats.lq,4);
 gid('kst').textContent='OKX: '+(c.temKeys.okx?'salvas ✅':'—')+' · Binance: '+(c.temKeys.bin?'salvas ✅':'—');
 gid('nPar').textContent='🔎 '+(e.painel.total||'…')+' moedas no radar (renova a cada 15 min)';
 gid('topLista').innerHTML=(e.painel.top||[]).map(function(x){
  return '<span class="chip '+(x.var>=0?'up':'dn')+'">'+x.par+' '+(x.var>=0?'+':'')+x.var.toFixed(1)+'%</span>';}).join('');
 var ps=Object.keys(e.pos);
 gid('pos').innerHTML=ps.length?ps.map(function(p){var o=e.pos[p];
  return '<div class="posrow"><span><b>'+p+'</b> @ '+o.px.toFixed(4)+'</span><span>'+fmt(o.val)+' USDT · '+o.origem+'</span></div>';}).join('')
  :'<span style="color:#8b8ba3;font-size:13px">nenhuma posição aberta</span>';
 var h=e.hist.slice().reverse();
 gid('hist').innerHTML='<tr><th>Par</th><th>Res</th><th>Líq</th><th>Hora</th></tr>'
 +h.map(function(x){return '<tr><td>'+x.par+'</td><td class="'+(x.res==='WIN'?'pw':'pl')+'">'+x.res
 +'</td><td class="'+(x.liq>=0?'pw':'pl')+'">'+(x.liq>=0?'+':'')+fmt(x.liq,4)
 +'</td><td>'+new Date(x.hora).toLocaleTimeString('pt-BR')+'</td></tr>';}).join('');}
document.querySelectorAll('.seg button').forEach(function(b){b.onclick=function(){
 mark(b.parentElement.id,b.dataset.v);};});
fetch('/api/estado').then(function(r){return r.json()}).then(render);
var es=new EventSource('/api/stream');
es.onmessage=function(ev){var d=JSON.parse(ev.data);
 if(d.estado)render(JSON.parse(d.estado));else if(d.log)addLog(d.log);};
gid('bSalvar').onclick=function(){var k={};
 if(gid('bk').value.trim())k.bin={key:gid('bk').value.trim(),sec:gid('bs').value.trim()};
 if(gid('ok').value.trim()||gid('os').value.trim()||gid('opp').value.trim())
  k.okx={key:gid('ok').value.trim(),sec:gid('os').value.trim(),pp:gid('opp').value.trim()};
 fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
  corretora:gid('corretora').value,modo:gid('modo').value,okxDemo:gid('okxDemo').value==='1',
  selecao:gid('selecao').value,qtd:+gid('qtd').value,intervalo:gid('intv').value,
  pares:gid('pares').value.trim(),valor:+gid('valor').value,rsiPeriodo:+gid('rsip').value,
  compra:+gid('compra').value,venda:+gid('venda').value,tp:+gid('tp').value,sl:+gid('sl').value,keys:k})})
 .then(function(){['bk','bs','ok','os','opp'].forEach(function(i){gid(i).value=''});
  alert('✅ Salvo! Radar renovando a lista sozinho a cada 15 min.');});};
gid('bTestar').onclick=function(){fetch('/api/testar',{method:'POST'})};
gid('bIp').onclick=function(){fetch('/api/ip').then(function(r){return r.json()})
 .then(function(j){gid('ips').textContent=j.ip||'erro'})};
gid('bZerar').onclick=function(){if(confirm('Zerar placar?'))fetch('/api/zerar',{method:'POST'})};
</script></body></html>`;
app.get('/',(r,s)=>s.type('html').send(PAINEL));

// ---------- START ----------
const PORT=process.env.PORT||3000;
app.listen(PORT,()=>{console.log('MONEY.AI v8.6 ATIVO :: porta '+PORT);
 buscarPares().then(()=>{log('🤖 Radar inicializado');push();});
 if(DB.config.corretora==='okx')syncOkx();
 setTimeout(ciclo,3000);});
