// =====================================================================
// MONEY.AI v8.0 "ARENA" :: Binance + OKX :: 1 ARQUIVO :: GAME UI
// =====================================================================
const fs=require('fs'),crypto=require('crypto'),express=require('express');
const app=express();app.use(express.json());
const ARQ='data.json',TAXA_LADO=0.001;
const DEF={config:{corretora:'okx',modo:'simulacao',okxDemo:true,
 pares:'BTC-USDT, ETH-USDT, SOL-USDT, BNB-USDT',intervalo:'5m',valor:1,
 rsiPeriodo:14,compra:30,venda:70,tp:0.8,sl:0.5,
 keys:{bin:{key:'',sec:''},okx:{key:'',sec:'',pp:''}}},
 sim:{saldo:1000},pos:{},hist:[],stats:{v:0,d:0,lq:0,tx:0}};
let DB=(()=>{try{return JSON.parse(fs.readFileSync(ARQ,'utf8'))}
 catch(e){return JSON.parse(JSON.stringify(DEF))}})();
const save=()=>{try{fs.writeFileSync(ARQ,JSON.stringify(DB))}catch(e){}};
const pares=()=>DB.config.pares.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
const fBin=p=>p.replace(/-/g,''),fOKX=p=>p.includes('-')?p:p.replace('USDT','-USDT');
const LOGS=[],CLI=[];
const log=m=>{const l=new Date().toLocaleTimeString('pt-BR')+' '+m;LOGS.push(l);
 if(LOGS.length>300)LOGS.shift();console.log(l);
 CLI.forEach(c=>c.write('data: '+JSON.stringify({log:l})+'\n\n'));};
const bc=()=>CLI.forEach(c=>c.write('data: '+JSON.stringify({estado:JSON.stringify(DB)})+'\n\n'));
async function velasBinance(p){const j=await(await fetch('https://api.binance.com/api/v3/klines?symbol='
 +fBin(p)+'&interval='+DB.config.intervalo+'&limit=101')).json();
 if(!Array.isArray(j))throw new Error(j.msg||'err velas');const r=j.map(v=>({t:v[0],c:+v[4]}));r.pop();return r;}
async function velasOKX(p){const j=await(await fetch('https://www.okx.com/api/v5/market/candles?instId='
 +fOKX(p)+'&bar='+DB.config.intervalo+'&limit=101')).json();
 if(j.code!=='0')throw new Error(j.msg||'err velas');const a=j.data.slice().reverse(),o=[];
 for(let i=0;i<a.length-1;i++)o.push({t:+a[i][0],c:+a[i+1][1]});return o;}
const velas=p=>DB.config.corretora==='okx'?velasOKX(p):velasBinance(p);
function rsi(f,n){if(f.length<n+2)return null;let g=0,l=0;
 for(let i=1;i<=n;i++){const d=f[i]-f[i-1];d>0?g+=d:l-=d;}
 let ag=g/n,al=l/n;
 for(let i=n+1;i<f.length;i++){const d=f[i]-f[i-1];
  ag=(ag*(n-1)+Math.max(d,0))/n;al=(al*(n-1)+Math.max(-d,0))/n;}
 return al===0?100:100-100/(1+ag/al);}
const qs=o=>{const q=new URLSearchParams();Object.keys(o).forEach(k=>q.append(k,o[k]));return q.toString();};
async function binPriv(v,path,par){par.timestamp=Date.now();par.recvWindow=10000;const s=qs(par);
 const j=await(await fetch('https://api.binance.com'+path+'?'+s+'&signature='
 +crypto.createHmac('sha256',DB.config.keys.bin.sec).update(s).digest('hex'),
 {method:v,headers:{'X-MBX-APIKEY':DB.config.keys.bin.key}})).json();
 if(j.code)throw new Error('BIN '+j.code+' '+j.msg);return j;}
function okxHead(m,p,c){const k=DB.config.keys.okx,ts=Date.now().toString();
 const h={'OK-ACCESS-KEY':k.key,'OK-ACCESS-TIMESTAMP':ts,'Content-Type':'application/json',
 'OK-ACCESS-SIGN':crypto.createHmac('sha256',k.sec).update(ts+m+p+(c||'')).digest('base64'),
 'OK-ACCESS-PASSPHRASE':k.pp};if(DB.config.okxDemo)h['x-simulated-trading']='1';return h;}
async function okxPriv(m,p,c){const j=await(await fetch('https://www.okx.com'+p,
 {method:m,headers:okxHead(m,p,c),body:c||undefined})).json();
 if(j.code!=='0')throw new Error('OKX '+j.code+' '+j.msg);return j.data;}
const FILTROS={};
async function filtros(p){if(FILTROS[p])return FILTROS[p];
 const j=await(await fetch('https://api.binance.com/api/v3/exchangeInfo?symbol='+fBin(p))).json();
 const l=j.symbols[0].filters.find(f=>f.filterType==='LOT_SIZE');
 return FILTROS[p]={step:+l.stepSize};}
const casas=s=>String(s).includes('.')?String(s).split('.')[1].length:0;
async function comprar(p){if(DB.config.corretora==='binance'){
 const j=await binPriv('POST','/api/v3/order',{symbol:fBin(p),side:'BUY',type:'MARKET',quoteOrderQty:String(DB.config.valor)});
 return{qty:+j.executedQty,px:+(j.cummulativeQuoteQty/j.executedQty)};}
 const cl='m'+Date.now();const d=await okxPriv('POST','/api/v5/trade/order',
 JSON.stringify({instId:fOKX(p),tdMode:'cash',side:'buy',ordType:'market',sz:String(DB.config.valor),tgtCcy:'quote_ccy',clOrdId:cl}));
 if(d[0].sCode!=='0')throw new Error('OKX '+d[0].sCode+' '+d[0].sMsg);await new Promise(r=>setTimeout(r,400));
 const i=await okxPriv('GET','/api/v5/trade/order?instId='+fOKX(p)+'&clOrdId='+cl,null);
 return{qty:+i[0].accFillSz,px:+i[0].avgPx};}
async function vender(p,q){if(DB.config.corretora==='binance'){
 const f=await filtros(p);const qt=(Math.floor(q/f.step)*f.step).toFixed(casas(f.step));
 const j=await binPriv('POST','/api/v3/order',{symbol:fBin(p),side:'SELL',type:'MARKET',quantity:qt});
 return{px:+(j.cummulativeQuoteQty/j.executedQty)};}
 const cl='m'+Date.now();const d=await okxPriv('POST','/api/v5/trade/order',
 JSON.stringify({instId:fOKX(p),tdMode:'cash',side:'sell',ordType:'market',sz:String(q),tgtCcy:'base_ccy',clOrdId:cl}));
 if(d[0].sCode!=='0')throw new Error('OKX '+d[0].sCode+' '+d[0].sMsg);await new Promise(r=>setTimeout(r,400));
 const i=await okxPriv('GET','/api/v5/trade/order?instId='+fOKX(p)+'&clOrdId='+cl,null);return{px:+i[0].avgPx};}
async function entrar(p,px0,rsi0){const k=DB.config,orig=k.modo==='real'?'real':'sim';
 let px=px0,qt=k.valor/px0;if(orig==='real'){try{const r=await comprar(p);px=r.px;qt=r.qty;
  log('COMPRA REAL '+p+' '+qt+' @ '+px);}catch(e){log('ERRO COMPRA '+p+' :: '+e.message);return;}}
 else DB.sim.saldo-=k.valor;
 DB.pos[p]={px,qty:qt,val:k.valor,rsi:rsi0,hora:Date.now(),origem:orig};
 log('⚔️ ENTRADA '+p+' de '+k.valor.toFixed(2)+' @ '+px.toFixed(4));}
async function sair(p,px0,mot){const o=DB.pos[p];if(!o)return;let pf=px0;
 if(o.origem==='real'){try{pf=(await vender(p,o.qty)).px;}catch(e){log('ERRO VENDA '+p+' :: '+e.message);return;}}
 const liq=(pf-o.px)/o.px*o.val-o.val*2*TAXA_LADO,w=liq>0;
 if(o.origem==='sim')DB.sim.saldo+=o.val+liq;
 DB.stats.v+=w?1:0;DB.stats.d+=w?0:1;DB.stats.lq+=liq;
 DB.hist.push({par:p,ent:o.px,sai:pf,liq:+liq.toFixed(4),res:w?'WIN':'LOSS',hora:Date.now()});
 delete DB.pos[p];
 log((w?'✅ VITÓRIA':'💀 DERROTA')+' '+p+' ('+mot+') :: +'+liq.toFixed(4)+' USDT');}
const ult={};let travado=null;
async function ciclo(){const k=DB.config;
 if(k.modo==='real'){const ok=k.corretora==='binance'?(k.keys.bin.key&&k.keys.bin.sec):(k.keys.okx.key&&k.keys.okx.sec&&k.keys.okx.pp);
  if(!ok){if(!travado){log('⛔ MODO REAL sem credenciais — suspenso');travado=1;}save();return;}travado=null;}
 for(const p of pares()){try{
  const v=await velas(p);if(v.length<k.rsiPeriodo+2)continue;
  if(ult[p]===v[v.length-1].t)continue;ult[p]=v[v.length-1].t;
  const cs=v.map(x=>x.c),i=rsi(cs,k.rsiPeriodo),px=cs[cs.length-1];
  if(DB.pos[p]){const d=(px-DB.pos[p].px)/DB.pos[p].px*100;
   if(d<=-k.sl)await sair(p,px,'STOP');else if(d>=k.tp)await sair(p,px,'ALVO');
   else if(i!==null&&i>=k.venda)await sair(p,px,'RSI '+i.toFixed(0));}
  else if(i!==null&&i<=k.compra)await entrar(p,px,+i.toFixed(1));
 }catch(e){log('ERRO '+p+' :: '+e.message);}}
 save();bc();}
setInterval(ciclo,30000);
async function testar(){const k=DB.config;
 if(k.corretora==='binance'){if(!(k.keys.bin.key&&k.keys.bin.sec))return log('⚠ Binance: campos vazios');
  try{const j=await binPriv('GET','/api/v3/account',{});
   log('✅ BINANCE OK :: USDT '+(j.balances.find(b=>b.asset==='USDT')||{free:'0'}).free);}
  catch(e){log('⚠ Binance: '+e.message);}return;}
 if(!(k.keys.okx.key&&k.keys.okx.sec&&k.keys.okx.pp)){
  if(k.modo==='simulacao'){try{const pp=fOKX(pares()[0]||'BTC-USDT');
   const j=await(await fetch('https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId='+pp)).json();
   if(j.code!=='0')throw new Error(j.msg);log('✅ OKX simulacao :: papel interno :: '+pp+' válido');}
   catch(e){log('⚠ par inválido: '+e.message);}return;}
  return log('⚠ OKX: key/secret/passphrase obrigatórios no modo real');}
 try{const d=await okxPriv('GET','/api/v5/account/balance',null);
  const u=(d[0].details||[]).find(x=>x.ccy==='USDT');
  log('✅ OKX OK'+(k.okxDemo?' (DEMO)':' (LIVE)')+' :: USDT '+(u?u.cashBal:'0'));}
 catch(e){log('⚠ OKX: '+e.message);}}
app.get('/ping',(r,s)=>s.send('pong'));
app.get('/api/estado',(r,s)=>s.json(DB));
app.get('/api/ip',async(r,s)=>{try{const j=await(await fetch('https://api.ipify.org?format=json')).json();
 log('IP DE SAÍDA :: '+j.ip);s.json({ip:j.ip});}catch(e){s.status(500).json({erro:e.message});}});
app.post('/api/config',(r,s)=>{const b=r.body||{},c=DB.config;
 if(b.corretora&&b.corretora!==c.corretora)c.corretora=b.corretora;
 ['modo','okxDemo','pares','intervalo','valor','rsiPeriodo','compra','venda','tp','sl'].forEach(k=>{if(b[k]!==undefined)c[k]=b[k];});
 if(b.keys){if(b.keys.bin&&b.keys.bin.key)c.keys.bin=b.keys.bin;if(b.keys.okx&&b.keys.okx.key)c.keys.okx=b.keys.okx;}
 Object.keys(ult).forEach(k=>delete ult[k]);save();
 log('CONFIG SALVA :: '+c.corretora+' :: '+c.modo);s.json({ok:1});});
app.post('/api/testar',(r,s)=>{s.json({ok:1});testar();});
app.post('/api/zerar',(r,s)=>{DB.pos={};DB.hist=[];DB.stats={v:0,d:0,lq:0,tx:0};DB.sim.saldo=1000;
 save();log('RANKING ZERADO');s.json({ok:1});});
app.get('/api/stream',(r,s)=>{s.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache'});s.flushHeaders();
 s.write('data: '+JSON.stringify({estado:JSON.stringify(DB)})+'\n\n');
 LOGS.slice(-50).forEach(l=>s.write('data: '+JSON.stringify({log:l})+'\n\n'));
 CLI.push(s);r.on('close',()=>{const i=CLI.indexOf(s);if(i>=0)CLI.splice(i,9);CLI.splice(i,1);});});
// ==================== PAINEL — GAME UI ====================
const PAINEL=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyArena</title><style>
*{box-sizing:border-box}html,body{margin:0}
body{font-family:'Segoe UI',system-ui,sans-serif;background:#07070d;color:#eae6ff;max-width:640px;margin:0 auto;padding:0 14px 60px;
 background-image:radial-gradient(60% 40% at 50% 0%,rgba(168,85,247,.14) 0%,transparent 60%),radial-gradient(50% 30% at 90% 100%,rgba(255,45,120,.10) 0%,transparent 60%);background-repeat:no-repeat}
.top{display:flex;justify-content:space-between;align-items:center;padding:18px 4px 8px}
.logo{font-size:21px;font-weight:900;letter-spacing:1px}
.logo em{font-style:normal;color:#07070d;background:linear-gradient(135deg,#ec4899,#a855f7);padding:2px 8px;border-radius:10px;margin-right:4px;box-shadow:0 0 18px rgba(236,72,153,.5)}
.tag{font-size:11px;font-weight:800;padding:4px 12px;border-radius:20px;letter-spacing:1px;background:rgba(168,85,247,.15);color:#d8b4fe;border:1px solid rgba(168,85,247,.5)}
.tag.real{background:rgba(236,72,153,.18);color:#f9a8d4;border-color:rgba(236,72,153,.6)}
.card{background:linear-gradient(180deg,#14141f 0%,#101018 100%);border:1px solid #23233a;border-radius:18px;padding:16px;margin:14px 0;box-shadow:0 12px 32px rgba(0,0,0,.5)}
.card h3{margin:0 0 12px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#ec4899;text-shadow:0 0 14px rgba(236,72,153,.45)}
.arena{position:relative;text-align:center;background:radial-gradient(120% 130% at 50% 0%,#2a1545 0%,#101018 65%);border:1px solid rgba(236,72,153,.25);overflow:hidden}
.char{width:150px;height:150px;margin:8px auto 12px;border-radius:50%;
 background:linear-gradient(160deg,#ec4899,#a855f7 55%,#6366f1);display:flex;align-items:center;justify-content:center;
 font-size:64px;box-shadow:0 0 60px rgba(236,72,153,.55),0 0 100px rgba(168,85,247,.25);position:relative}
.char:after{content:'';position:absolute;inset:-10px;border-radius:50%;border:1.5px dashed rgba(216,180,254,.4);animation:spin 14s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.coins{display:flex;align-items:center;justify-content:center;gap:6px;font-size:34px;font-weight:900;color:#fde047;text-shadow:0 0 18px rgba(253,224,71,.45)}
.coins:before{content:'🪙'}
.lbl{font-size:10px;letter-spacing:2.5px;color:#8b8ba3;font-weight:700;margin-top:10px}
.chips{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}
.chip{font-size:11px;font-weight:700;padding:5px 12px;border-radius:20px;background:#1a1a2b;border:1px solid #2c2c44;color:#d8b4fe}
.chip.w{color:#4ade80;border-color:rgba(74,222,128,.4)}.chip.l{color:#fb7185;border-color:rgba(251,113,133,.4)}
.seg{display:flex;gap:8px;margin-bottom:10px}
.seg button{flex:1;background:#16162a;border:1.5px solid #2c2c44;color:#8b8ba3;border-radius:12px;padding:9px 0;font-size:13px;font-weight:700;cursor:pointer;transition:.15s}
.seg button.on{background:linear-gradient(135deg,#ec4899,#a855f7);border-color:#ec4899;color:#fff;box-shadow:0 4px 20px rgba(236,72,153,.45)}
label{display:block;font-size:10px;color:#8b8ba3;font-weight:700;margin:9px 2px 4px;letter-spacing:1.5px;text-transform:uppercase}
input,select{width:100%;padding:11px 12px;border-radius:12px;border:1.5px solid #2c2c44;background:#0d0d16;color:#eae6ff;font-size:14px}
input:focus,select:focus{outline:none;border-color:#ec4899;box-shadow:0 0 12px rgba(236,72,153,.25)}
.row{display:flex;gap:10px}.row>*{flex:1}
.btn{display:block;width:100%;margin-top:14px;padding:15px;border:0;border-radius:14px;
 background:linear-gradient(135deg,#ec4899,#a855f7);color:#fff;font-size:15px;font-weight:900;letter-spacing:1px;cursor:pointer;
 box-shadow:0 6px 26px rgba(236,72,153,.45);text-transform:uppercase;transition:.15s}
.btn:active{transform:scale(.98)}
.btn2{background:#16162a;border:1.5px solid #2c2c44;color:#d8b4fe;box-shadow:none}
.term{background:#050509;border:1px solid #23233a;border-radius:12px;padding:10px;height:210px;overflow-y:auto;font:11px monospace;color:#a5a5c4;white-space:pre-wrap;line-height:1.6}
.tbl{width:100%;border-collapse:collapse;font-size:12px}
.tbl th{color:#8b8ba3;text-align:left;font-size:9px;letter-spacing:1.5px;padding:6px 8px;border-bottom:1px solid #23233a;text-transform:uppercase}
.tbl td{padding:8px;border-bottom:1px solid #1a1a2c}
.pillr{font-size:9px;font-weight:800;padding:3px 8px;border-radius:12px;letter-spacing:.5px}
.pw{color:#4ade80;background:rgba(74,222,128,.12)}.pl{color:#fb7185;background:rgba(251,113,133,.12)}
.posrow{background:#16162a;border:1px solid #2c2c44;border-radius:12px;padding:10px 12px;margin:8px 0;font-size:13px;display:flex;justify-content:space-between;align-items:center}
.posrow b{color:#d8b4fe;font-weight:800}
.empty{color:#8b8ba3;font-size:13px;text-align:center;padding:16px 0}
#ips{font-family:monospace;color:#d8b4fe}
.mini{margin-top:12px;display:flex;align-items:center;gap:10px}
</style></head><body>
<div class="top"><div class="logo"><em>M</em>MONEY.AI <small style="font-size:11px;color:#8b8ba3;font-weight:600">ARENA</small></div><span class="tag" id="modotag">SIMULAÇÃO</span></div>
<div class="card arena"><div class="char">🤖</div>
<div class="lbl">COFRE · SALDO VIRTUAL</div>
<div class="coins" id="saldo">—</div>
<div class="chips"><span class="chip" id="cV">—</span><span class="chip w" id="cW">0 WIN</span><span class="chip l" id="cL">0 LOSS</span><span class="chip" id="cLq">Líq 0</span></div></div>
<div class="card"><h3>⚔️ Configurar Estratégia</h3>
<input type="hidden" id="corretora"><input type="hidden" id="modo">
<div class="row"><div class="seg" id="segC"><button data-v="binance">Binance</button><button data-v="okx">OKX</button></div>
<div class="seg" id="segM"><button data-v="simulacao">Simulação</button><button data-v="real">Real</button></div></div>
<label>Velas</label><select id="intv"><option>1m</option><option>5m</option><option>15m</option><option>1h</option></select>
<label>Pares (OKX com hífen)</label><input id="pares">
<div class="row"><div><label>Valor/op (USDT)</label><input id="valor" type="number" step="0.01"></div>
<div><label>RSI período</label><input id="rsip" type="number"></div></div>
<div class="row"><div><label>Compra abaixo</label><input id="compra" type="number"></div>
<div><label>Venda acima</label><input id="venda" type="number"></div></div>
<div class="row"><div><label>Alvo TP %</label><input id="tp" type="number" step="0.1"></div>
<div><label>Stop SL %</label><input id="sl" type="number" step="0.1"></div></div>
<button class="btn" id="bSalvar">⚡ SALVAR E ENTRAR NA ARENA</button>
<div class="row"><button class="btn btn2" id="bTestar">🔑 Testar Chaves</button><button class="btn btn2" id="bZerar">🧹 Zerar Placar</button></div>
</div>
<div class="card"><h3>🗝️ Chaves API (vazio = mantener)</h3>
<div class="row"><input id="bk" placeholder="Binance KEY"><input id="bs" type="password" placeholder="Binance SECRET"></div>
<div class="row" style="margin-top:8px"><input id="ok" placeholder="OKX KEY"><input id="os" type="password" placeholder="OKX SECRET"><input id="opp" type="password" placeholder="Passphrase"></div>
<div class="mini"><button class="btn btn2" style="margin:0" id="bIp">🌐 IP do Servidor</button><span id="ips">—</span></div>
</div>
<div class="card"><h3>🎯 Posições no Campo</h3><div id="pos"><div class="empty">nenhum herói em combate</div></div></div>
<div class="card"><h3>📜 Log da Batalha</h3><div class="term" id="term"></div></div>
<div class="card"><h3>🏆 Placar da Batalha</h3><table class="tbl" id="hist"></table></div>
<script>
const $=i=>document.getElementById(i);
const fpost=u=>fetch(u,{method:'POST'});
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{
 const seg=b.parentElement;seg.querySelectorAll('button').forEach(x=>x.classList.remove('on'));
 b.classList.add('on');$(seg.id==='segC'?'corretora':'modo').value=b.dataset.v;});
$('bSalvar').onclick=async()=>{const k={};
 if($('bk').value)k.bin={key:$('bk').value.trim(),sec:$('bs').value.trim()};
 if($('ok').value||$('os').value||$('opp').value)k.okx={key:$('ok').value.trim(),sec:$('os').value.trim(),pp:$('opp').value.trim()};
 await fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({corretora:$('corretora').value,modo:$('modo').value,intervalo:$('intv').value,
  pares:$('pares').value,valor:+$('valor').value,rsiPeriodo:+$('rsip').value,compra:+$('compra').value,
  venda:+$('venda').value,tp:+$('tp').value,sl:+$('sl').value,keys:k})});
 ['bk','bs','ok','os','opp'].forEach(i=>$(i).value='');};
$('bTestar').onclick=()=>fpost('/api/testar');
$('bZerar').onclick=()=>{if(confirm('Zerar o placar?'))fpost('/api/zerar');};
$('bIp').onclick=async()=>{const r=await(await fetch('/api/ip')).json();$('ips').textContent=r.ip||r.erro;};
fetch('/api/estado').then(r=>r.json()).then(d=>{const c=d.config;
 $('corretora').value=c.corretora;$('modo').value=c.modo;$('intv').value=c.intervalo;$('pares').value=c.pares;
 $('valor').value=c.valor;$('rsip').value=c.rsiPeriodo;$('compra').value=c.compra;$('venda').value=c.venda;
 $('tp').value=c.tp;$('sl').value=c.sl;
 document.querySelectorAll('#segC button').forEach(b=>b.classList.toggle('on',b.dataset.v===c.corretora));
 document.querySelectorAll('#segM button').forEach(b=>b.classList.toggle('on',b.dataset.v===c.modo));});
new EventSource('/api/stream').onmessage=e=>{const m=JSON.parse(e.data);
 if(m.log){const t=$('term');t.textContent+=m.log+'\n';t.scrollTop=t.scrollHeight;}
 if(m.estado){const d=JSON.parse(m.estado);
  $('saldo').textContent=d.sim.saldo.toFixed(2);
  const tag=$('modotag');tag.textContent=d.config.modo==='real'?'REAL ⚠':'SIMULAÇÃO';
  tag.classList.toggle('real',d.config.modo==='real');
  $('cW').textContent=d.stats.v+' WIN';$('cL').textContent=d.stats.d+' LOSS';
  $('cLq').textContent='Líq '+d.stats.lq.toFixed(4);$('cV').textContent=d.config.corretora.toUpperCase();
  const pk=Object.keys(d.pos);
  $('pos').innerHTML=pk.length?pk.map(p=>'<div class="posrow"><span>⚔️ '+p+'</span><b>@ '+d.pos[p].px.toFixed(4)+'</b></div>').join(''):'<div class="empty">nenhum herói em combate</div>';
  $('hist').innerHTML='<tr><th>Par</th><th>Entrada</th><th>Saída</th><th>Líq</th><th>Placar</th></tr>'+
   d.hist.slice(-30).reverse().map(h=>'<tr><td>'+h.par+'</td><td>'+h.ent.toFixed(2)+'</td><td>'+h.sai.toFixed(2)+'</td><td class="'+(h.liq>0?'pw':'pl')+'">'+h.liq+'</td><td><span class="pillr '+(h.res==='WIN'?'pw':'pl')+'">'+h.res+'</span></td></tr>').join('');}};
</script></body></html>`;
app.get('/',(r,s)=>s.type('html').send(PAINEL));
const URL0=process.env.RENDER_EXTERNAL_URL;
if(URL0)setInterval(async()=>{try{await fetch(URL0+'/ping')}catch(e){}},240000);
app.listen(process.env.PORT||3000,()=>log('MONEY.AI ARENA v8.0 no ar ⚔️'));
