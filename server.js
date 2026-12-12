// =====================================================================
// MONEY.AI v7.9 :: Binance + OKX :: ARQUIVO ÚNICO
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
 log('ENTRADA '+p+' de '+k.valor.toFixed(2)+' @ '+px.toFixed(4));}
async function sair(p,px0,mot){const o=DB.pos[p];if(!o)return;let pf=px0;
 if(o.origem==='real'){try{pf=(await vender(p,o.qty)).px;}catch(e){log('ERRO VENDA '+p+' :: '+e.message);return;}}
 const liq=(pf-o.px)/o.px*o.val-o.val*2*TAXA_LADO,w=liq>0;
 if(o.origem==='sim')DB.sim.saldo+=o.val+liq;
 DB.stats.v+=w?1:0;DB.stats.d+=w?0:1;DB.stats.lq+=liq;
 DB.hist.push({par:p,ent:o.px,sai:pf,liq:+liq.toFixed(4),res:w?'WIN':'LOSS',hora:Date.now()});
 delete DB.pos[p];
 log((w?'✅ GANHO':'🔴 PERDA')+' '+p+' ('+mot+') :: líquido '+liq.toFixed(4)+' USDT');}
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
 if(k.corretora==='binance'){if(!(k.keys.bin.key&&k.keys.bin.sec))return log('TESTE ⚠ Binance: campos vazios');
  try{const j=await binPriv('GET','/api/v3/account',{});
   log('CREDENCIAIS BINANCE OK ✅ :: USDT '+(j.balances.find(b=>b.asset==='USDT')||{free:'0'}).free);}
  catch(e){log('TESTE ⚠ Binance: '+e.message);}return;}
 if(!(k.keys.okx.key&&k.keys.okx.sec&&k.keys.okx.pp)){
  if(k.modo==='simulacao'){try{const pp=fOKX(pares()[0]||'BTC-USDT');
   const j=await(await fetch('https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId='+pp)).json();
   if(j.code!=='0')throw new Error(j.msg);log('TESTE ✅ OKX simulacao :: papel interno, sem chaves :: '+pp+' válido');}
   catch(e){log('TESTE ⚠ par inválido: '+e.message);}return;}
  return log('TESTE ⚠ OKX: key/secret/passphrase obrigatórios no modo real');}
 try{const d=await okxPriv('GET','/api/v5/account/balance',null);
  const u=(d[0].details||[]).find(x=>x.ccy==='USDT');
  log('CREDENCIAIS OKX OK ✅'+(k.okxDemo?' (DEMO)':' (LIVE)')+' :: USDT '+(u?u.cashBal:'0'));}
 catch(e){log('TESTE ⚠ OKX: '+e.message);}}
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
 save();log('DADOS ZERADOS');s.json({ok:1});});
app.get('/api/stream',(r,s)=>{s.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache'});s.flushHeaders();
 s.write('data: '+JSON.stringify({estado:JSON.stringify(DB)})+'\n\n');
 LOGS.slice(-50).forEach(l=>s.write('data: '+JSON.stringify({log:l})+'\n\n'));
 CLI.push(s);r.on('close',()=>{const i=CLI.indexOf(s);if(i>=0)CLI.splice(i,1);});});
const PAINEL=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyAI</title><style>
*{box-sizing:border-box}html,body{margin:0}
body{font-family:'Inter',system-ui,sans-serif;background:#0b0b10;color:#f4f1ff;max-width:640px;margin:0 auto;padding:0 14px 50px}
.hd{display:flex;justify-content:space-between;align-items:center;padding:18px 4px 6px}
.hd h1{font-size:22px;margin:0;letter-spacing:-.5px}
.hd h1 span{color:#0b0b10;background:linear-gradient(135deg,#a78bfa,#c4b5fd);padding:1px 7px;border-radius:8px;margin-right:6px;font-weight:800}
.tag{font-size:11px;font-weight:700;padding:4px 10px;border-radius:20px;background:rgba(139,92,246,.18);color:#c4b5fd;border:1px solid rgba(139,92,246,.45)}
.card{background:#141419;border:1px solid #22222b;border-radius:20px;padding:18px;margin:14px 0;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.card h3{margin:0 0 12px;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:#a78bfa}
.hero{position:relative;text-align:center;background:radial-gradient(110% 130% at 50% 0%,#2b1d5e 0%,#141419 60%);overflow:hidden}
.hero .ring{width:130px;height:130px;margin:6px auto 14px;border-radius:50%;background:linear-gradient(135deg,#8b5cf6,#c4b5fd);display:flex;align-items:center;justify-content:center;font-size:52px;box-shadow:0 0 70px rgba(139,92,246,.4)}
.hero .lbl{font-size:10px;letter-spacing:2px;color:#8e8ea6;font-weight:600}
.hero .big{font-size:34px;font-weight:800;margin:2px 0 10px}
.chips{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.chip{font-size:11px;font-weight:700;padding:5px 12px;border-radius:20px;background:#1c1c24;border:1px solid #2a2a34;color:#cbb8ff}
.chip.win{color:#34d399;border-color:rgba(52,211,153,.35)}.chip.loss{color:#fb7185;border-color:rgba(251,113,133,.35)}
.seg{display:flex;gap:8px;margin-bottom:12px}
.seg button{flex:1;background:#1c1c24;border:1.5px solid #2a2a34;color:#8e8ea6;border-radius:12px;padding:9px 0;font-size:13px;font-weight:600;cursor:pointer;transition:.15s}
.seg button.on{background:linear-gradient(135deg,#7c3aed,#a78bfa);border-color:#a78bfa;color:#fff;box-shadow:0 4px 18px rgba(139,92,246,.35)}
label{display:block;font-size:11px;color:#8e8ea6;font-weight:600;margin:8px 2px 4px;letter-spacing:.5px}
input,select{width:100%;padding:10px 12px;border-radius:12px;border:1.5px solid #2a2a34;background:#0f0f14;color:#f4f1ff;font-size:14px}
input:focus,select:focus{outline:none;border-color:#8b5cf6}
.row{display:flex;gap:10px}.row>*{flex:1}
.btn{display:block;width:100%;margin-top:14px;padding:15px;border:0;border-radius:14px;background:linear-gradient(135deg,#7c3aed,#a78bfa);color:#fff;font-size:15px;font-weight:800;letter-spacing:.5px;cursor:pointer;box-shadow:0 6px 24px rgba(139,92,246,.4)}
.btn2{background:#1c1c24;border:1.5px solid #2a2a34;color:#cbb8ff;font-weight:700}
.term{background:#0f0f14;border:1px solid #22222b;border-radius:12px;padding:10px;height:210px;overflow-y:auto;font:11px monospace;color:#9ca8c7;white-space:pre-wrap;line-height:1.5}
.tbl{width:100%;border-collapse:collapse;font-size:12px}
.tbl th{color:#8e8ea6;text-align:left;font-size:10px;letter-spacing:1px;padding:6px 8px;border-bottom:1px solid #22222b}
.tbl td{padding:8px;border-bottom:1px solid #1a1a22}
.pillr{font-size:10px;font-weight:800;padding:3px 8px;border-radius:12px}
.pw{color:#34d399;background:rgba(52,211,153,.12)}.pl{color:#fb7185;background:rgba(251,113,133,.12)}
.posrow{background:#1c1c24;border-radius:12px;padding:10px 12px;margin:8px 0;font-size:13px;display:flex;justify-content:space-between;align-items:center}
.posrow b{color:#c4b5fd}
.empty{color:#8e8ea6;font-size:13px;text-align:center;padding:14px 0}
.iprow{display:flex;align-items:center;gap:10px}
#ips{font-family:monospace;color:#c4b5fd}
</style></head><body>
<div class="hd"><h1><span>M</span>MoneyAI</h1><span class="tag" id="modotag">SIMULAÇÃO</span></div>
<div class="card hero"><div class="ring">💰</div>
<div class="lbl">SALDO VIRTUAL (USDT)</div>
<div class="big" id="saldo">—</div>
<div class="chips"><span class="chip" id="cV">—</span><span class="chip win" id="cW">0 WIN</span><span class="chip loss" id="cL">0 LOSS</span><span class="chip" id="cLq">Líq …</span></div></div>
<div class="card"><h3>Configuração</h3>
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
<button class="btn" id="bSalvar">💾 SALVAR CONFIGURAÇÃO</button>
<div class="row"><button class="btn btn2" id="bTestar">🔑 Testar</button><button class="btn btn2" id="bZerar">🧹 Zerar</button></div>
</div>
<div class="card"><h3>Chaves API (vazio = manter salvas)</h3>
<div class="row"><input id="bk" placeholder="Binance KEY"><input id="bs" type="password" placeholder="Binance SECRET"></div>
<div class="row" style="margin-top:8px"><input id="ok" placeholder="OKX KEY"><input id="os" type="password" placeholder="OKX SECRET"><input id="opp" type="password" placeholder="Passphrase"></div>
<div class="iprow" style="margin-top:12px"><button class="btn btn2" style="margin:0" id="bIp">🌐 IP de saída</button><span id="ips">—</span></div></div>
<div class="card"><h3>Posições</h3><div id="pos"><div class="empty">sem posição aberta</div></div></div>
<div class="card"><h3>Terminal</h3><div class="term" id="term"></div></div>
<div class="card"><h3>Histórico</h3><table class="tbl" id="hist"></table></div>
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
$('bZerar').onclick=()=>{if(confirm('Zerar tudo?'))fpost('/api/zerar');};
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
  $('saldo').textContent=d.sim.saldo.toFixed(2)+' USDT';
  $('modotag').textContent=d.config.modo==='real'?'REAL ⚠':'SIMULAÇÃO';
  $('cW').textContent=d.stats.v+' WIN';$('cL').textContent=d.stats.d+' LOSS';
  $('cLq').textContent='Líq '+d.stats.lq.toFixed(4);$('cV').textContent=d.config.corretora.toUpperCase();
  const pk=Object.keys(d.pos);
  $('pos').innerHTML=pk.length?pk.map(p=>'<div class="posrow"><span>'+p+'</span><b>@ '+d.pos[p].px.toFixed(4)+'</b></div>').join(''):'<div class="empty">sem posição aberta</div>';
  $('hist').innerHTML='<tr><th>PAR</th><th>ENTRADA</th><th>SAÍDA</th><th>LÍQ</th><th></th></tr>'+
   d.hist.slice(-30).reverse().map(h=>'<tr><td>'+h.par+'</td><td>'+h.ent.toFixed(2)+'</td><td>'+h.sai.toFixed(2)+'</td><td class="'+(h.liq>0?'pw':'pl')+'">'+h.liq+'</td><td><span class="pillr '+(h.res==='WIN'?'pw':'pl')+'">'+h.res+'</span></td></tr>').join('');}};
</script></body></html>`;
app.get('/',(r,s)=>s.type('html').send(PAINEL));
const URL0=process.env.RENDER_EXTERNAL_URL;
if(URL0)setInterval(async()=>{try{await fetch(URL0+'/ping')}catch(e){}},240000);
app.listen(process.env.PORT||3000,()=>log('MONEY.AI v7.9 no ar 🚀'));
