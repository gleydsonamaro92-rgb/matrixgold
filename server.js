'use strict';
const http=require('http'),https=require('https'),fs=require('fs');
const PORT=process.env.PORT||3000;
const FILE='data.json';
let DB={users:{},events:[],sysLogs:[]};
try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));DB={users:d.users||{},events:d.events||[],sysLogs:d.sysLogs||[]};}catch(e){}
if(!DB.users)DB.users={};if(!DB.events)DB.events=[];if(!DB.sysLogs)DB.sysLogs=[];DB.events=DB.events||[];
function save(){clearTimeout(save.t);save.t=setTimeout(function(){try{fs.writeFileSync(FILE,JSON.stringify(DB));}catch(e){}},500);}
const now=()=>new Date().toLocaleTimeString('pt-BR');
function slog(m){DB.sysLogs.push('['+now()+'] '+m);if(DB.sysLogs.length>140)DB.sysLogs.splice(0,100);save();}
function ulog(u,m){const x=DB.users[u];if(!x)return;x.logs=x.logs||[];x.logs.push(now()+' '+m);if(x.logs.length>140)x.logs.splice(0,100);save();}

const PAIRS=['BTC','ETH','BNB','SOL','XRP','DOGE','ADA','AVAX','LINK','DOT','LTC','TRX','ATOM','SUI','NEAR','UNI'];
const FEE=0.00075;
const DEF={m15:1,rsiPeriod:9,rsiBuy:20,rsiPump:85,rsiPartial:50,rsiTarget:75,maxPos:5,tradeValue:1,stopWickPct:1.5,maxTradesDay:60,hourStart:9,hourEnd:21,timeStopBars:36,lossStreak:4,coolDownMin:120};
const H={},M={},LC={},C15={};
const CFG=us=>Object.assign({},DEF,us.cfg);
function brHour(){try{return +new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',hour12:false,timeZone:'America/Sao_Paulo'}).format(new Date());}catch(e){return (new Date().getUTCHours()+21)%24;}}

function rsiS(cl,p){const out=[null];let g=0,l=0;
 for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1],up=d>0?d:0,dn=d<0?-d:0;
  if(i<=p){g+=up;l+=dn;if(i===p){g/=p;l/=p;out[i]=100-100/(1+g/(l>0?l:1e-9));}}
  else{g=(g*(p-1)+up)/p;l=(l*(p-1)+dn)/p;out[i]=100-100/(1+g/(l>0?l:1e-9));}}
 return out;}
function sma20(cl){if(!cl||cl.length<20)return null;let s=0;for(let i=cl.length-20;i<cl.length;i++)s+=cl[i];return s/20;}
function evPush(u,sym,type,price,pnl){DB.events.push({user:u,sym:sym,type:type,price:price,pnl:(typeof pnl==='number')?+pnl.toFixed(2):null,t:Date.now()});if(DB.events.length>400)DB.events.splice(0,100);save();}

function buyTicket(u,sym){const us=DB.users[u];if(!us)return;const cfg=CFG(us),m=M[sym];
 if(!m||!m.price||us.pos[sym])return;
 if(us.pauseUntil&&Date.now()<us.pauseUntil)return;
 const h=brHour(),cross=cfg.hourStart>cfg.hourEnd;
 const okH=cross?(h>=cfg.hourStart||h<cfg.hourEnd):(h>=cfg.hourStart&&h<cfg.hourEnd);
 if(!okH){ulog(u,'⏰ Gatilho '+sym+' fora do horário ('+cfg.hourStart+'-'+cfg.hourEnd+'h) — pulado');return;}
 if(Object.keys(us.pos).length>=cfg.maxPos){ulog(u,'Máx. posições — '+sym+' pulado');return;}
 const today=new Date().toISOString().slice(0,10);
 if(us.tradesDay!==today){us.tradesDay=today;us.tradesToday=0;}
 if(us.tradesToday>=cfg.maxTradesDay)return;
 const hist=H[sym]||[];
 const lows=hist.length?hist.slice(-12).map(c=>c.low):[m.price];
 const stop=Math.min.apply(null,lows)*(1-cfg.stopWickPct/100);
 const pr=m.price,qty=cfg.tradeValue*(1-FEE)/pr;
 us.pos[sym]={qty:qty,entry:pr,stop:stop,partial:false,ts:Date.now()};
 us.tradesToday++;evPush(u,sym,'buy',pr,null);
 ulog(u,'ENTRADA '+sym+' @ '+pr.toFixed(6)+' | stop '+stop.toFixed(6));
 slog('💰 '+sym+' compra @ '+pr.toFixed(6));}
function sellPart(u,pos,frac,reason){const us=DB.users[u],m=M[pos.sym];if(!us||!m||!m.price)return;
 const cfg=CFG(us),pr=m.price,pnl=((pr/pos.entry)-1)*100-0.15,qty=pos.qty*frac;
 const usdt=qty*pr*(1-FEE)-qty*pos.entry*(1+FEE);
 us.bal+=qty*pr*(1-FEE);us.stats.usdt=+((us.stats.usdt||0)+usdt).toFixed(4);pos.qty-=qty;
 evPush(u,pos.sym,(reason==='stop'?'stop':(frac===1?'sell':'partial')),pr,pnl);
 us.trades.push({sym:pos.sym,entry:pos.entry,exit:pr,pnl:+pnl.toFixed(2),reason:reason,ts:Date.now()});
 ulog(u,'['+reason+'] '+pos.sym+' | PnL '+(pnl>=0?'+':'')+pnl.toFixed(2)+'%'+(frac<1?' (50%)':''));
 if(frac===1){
  if(pnl>=0){us.stats.w++;us.lossSeq=0;}
  else{us.stats.l++;us.lossSeq=(us.lossSeq||0)+1;
   if(us.lossSeq>=cfg.lossStreak){us.pauseUntil=Date.now()+cfg.coolDownMin*60000;
    ulog(u,'🛑 FREIO: '+us.lossSeq+' losses seguidos. Pausa até '+new Date(Date.now()+cfg.coolDownMin*60000).toLocaleTimeString('pt-BR')+' ('+cfg.coolDownMin+' min)');us.lossSeq=0;}}
  delete us.pos[pos.sym];}
 else pos.partial=true;
 save();}
function manage(u){const us=DB.users[u];if(!us||!us.run)return;const cfg=CFG(us);
 Object.keys(us.pos).forEach(function(k){const p=us.pos[k],m=M[k];if(!p||!m||m.price==null)return;
  if(m.price<=p.stop)sellPart(u,p,1,'stop');
  else if(Math.floor((Date.now()-p.ts)/300000)>=cfg.timeStopBars)sellPart(u,p,1,'tempo');
  else if(!p.partial&&m.rsi!=null&&m.rsi>=cfg.rsiPartial)sellPart(u,p,0.5,'parcial RSI50');
  else if(p.partial&&m.rsi!=null&&m.rsi>=cfg.rsiTarget)sellPart(u,p,1,'alvo RSI');});}
function checkEntry(u,sym){const us=DB.users[u];if(!us||!us.run)return;
 const cfg=CFG(us),hist=H[sym];if(!hist||hist.length<35||us.pos[sym])return;
 const rs=rsiS(hist.map(function(c){return c.close;}),cfg.rsiPeriod);
 const r1=rs[rs.length-2],r2=rs[rs.length-1];
 if(r1==null||r2==null)return;
 const m=M[sym],last=hist[hist.length-1];
 if(r2>cfg.rsiPump){slog('⚠️ '+sym+'USDT PUMP RSI '+r2.toFixed(0)+' — pulado');return;}
 if(r1<=cfg.rsiBuy&&r2>cfg.rsiBuy&&last.close>=last.open){
  if(cfg.m15&&m&&m.sma15&&m.price<m.sma15){ulog(u,sym+' gatilho ok, M15 contra — pulado');return;}
  buyTicket(u,sym);return;}
 if(r2<=cfg.rsiBuy)slog('🎯 '+sym+'USDT ARMADO (RSI '+r2.toFixed(1)+')');}

function okx(p){return new Promise(function(ok,no){https.get({hostname:'www.okx.com',path:p,headers:{'User-Agent':'Mozilla/5.0'}},function(r){let b='';r.on('data',function(c){b+=c;});r.on('end',function(){try{ok(JSON.parse(b));}catch(e){no(e);}});}).on('error',no);});}
async function k(inst,bar,limit){const j=await okx('/api/v5/market/candles?instId='+inst+'&bar='+bar+'&limit='+limit);if(!j||!j.data)throw new Error('okx');return j.data;}

async function tick(){const t0=Date.now();
 for(const sym of PAIRS){
  try{
   const raw=await k(sym+'-USDT','5m',100);
   if(!H[sym])H[sym]=[];
   const seen={};H[sym].forEach(function(c){seen[c.time]=1;});let live=null;
   raw.forEach(function(r){if(r[8]==='0'){live=r;return;}if(!seen[+r[0]])H[sym].push({time:+r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4]});});
   H[sym].sort(function(a,b){return a.time-b.time;});while(H[sym].length>300)H[sym].shift();
   const rs=rsiS(H[sym].map(function(c){return c.close;}),9);
   H[sym].forEach(function(c,i){c.rsi=(rs[i]==null)?null:+rs[i].toFixed(1);});
   const last=H[sym][H[sym].length-1];let pr=last?last.close:null,rn=rs[rs.length-1];
   if(live){pr=+live[4];const cl=H[sym].map(function(c){return c.close;});cl[cl.length-1]=pr;rn=rsiS(cl,9)[cl.length-1];}
   let s15=(C15[sym]&&(t0-C15[sym].t)<600000)?C15[sym].v:null;
   if(s15==null){try{const r15=await k(sym+'-USDT','15m',25);s15=sma20(r15.filter(function(x){return x[8]==='1';}).map(function(x){return +x[4];}));}catch(e){s15=null;}C15[sym]={t:t0,v:s15};}
   M[sym]={price:pr,rsi:(rn==null)?null:+rn.toFixed(1),sma15:s15};
   if(last&&LC[sym]!==last.time){LC[sym]=last.time;Object.keys(DB.users).forEach(function(u){checkEntry(u,sym);});}
  }catch(e){}}
 Object.keys(DB.users).forEach(manage);
 slog('ciclo OK ('+PAIRS.length+' pares)');save();}
setTimeout(tick,3000);setInterval(tick,60000);

const PAGE=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyAI</title><style>
*{box-sizing:border-box;margin:0}body{font-family:system-ui;background:#141422;color:#eee}
header{padding:10px;background:#1c2233;display:flex;justify-content:space-between}
.pill{padding:2px 10px;border-radius:12px;font-size:12px;background:#500}
nav{display:flex;background:#1c2233}nav button{flex:1;padding:10px 0;background:none;border:none;color:#889;font-size:20px}
nav button.on{color:#7c4dff;border-bottom:2px solid #7c4dff}
.tab{display:none;padding:10px}.tab.on{display:block}
.card{background:#1c2233;border-radius:10px;padding:12px;margin-bottom:10px}
.k{font-size:11px;color:#889}.v{font-size:17px;font-weight:700}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:6px 4px;border-bottom:1px solid #262f4a;text-align:left}
.g{color:#4caf50}.r{color:#ef5350}.y{color:#ffb300}
input,select{width:100%;padding:8px;margin:4px 0;border-radius:8px;border:1px solid #2a3350;background:#0e0e1a;color:#eee}
.btn{background:#7c4dff;color:#fff;border:none;border-radius:10px;padding:12px;font-size:15px;width:100%;margin-top:6px;cursor:pointer}
.log{font-family:monospace;font-size:11px;white-space:pre-wrap;max-height:260px;overflow:auto;color:#a8b2d0}
</style></head><body>
<div id="login" style="max-width:400px;margin:60px auto" class="card">
<h2>💰 MoneyAI</h2>
<input id="lu" placeholder="usuário"><input id="lp" type="password" placeholder="senha">
<button class="btn" id="bLog">ENTRAR</button>
<button class="btn" id="bNew" style="background:#26a69a">CRIAR CONTA</button>
<p id="lerr" class="y"></p></div>
<div id="app" style="display:none">
<header><b>💰 MoneyAI</b><span id="stStatus" class="pill">PARADO</span></header>
<nav><button class="on" data-t="home">🏠</button><button data-t="mkt">📡</button><button data-t="carteira">💼</button><button data-t="logs">📜</button><button data-t="cfg">⚙️</button><button data-t="grafico">📈</button></nav>
<div id="tab-home" class="tab on">
<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px">
<div class="card"><div class="k">SALDO LIVRE</div><div class="v" id="kSaldo">—</div></div>
<div class="card"><div class="k">PATRIMÔNIO</div><div class="v" id="kEq">—</div></div>
<div class="card"><div class="k">PNL TOTAL (U)</div><div class="v" id="kPnl">—</div></div>
<div class="card"><div class="k">POS. / STATS</div><div class="v" id="kPos">—</div></div></div>
<div class="k" id="kPause" style="padding:4px 2px"></div>
<button class="btn" id="btnRun">▶ INICIAR</button>
<div class="card"><b>📋 Últimas operações</b><div id="hTrades"></div></div></div>
<div id="tab-mkt" class="tab"><table id="mktTb"></table></div>
<div id="tab-carteira" class="tab"><div class="card"><b> Posições</b><table id="posTb"></table></div>
<div class="card"><b> Histórico</b><div id="hHist"></div></div></div>
<div id="tab-logs" class="tab"><div class="card"><b>📜 Meus eventos</b><div id="logsMe" class="log"></div></div>
<div class="card"><b>📜 Sistema</b><div id="logsSys" class="log"></div></div></div>
<div id="tab-cfg" class="tab"><div class="card">
<label><input type="checkbox" id="c15"> Filtro de tendência M15</label>
RSI período:<input id="cPer" type="number"><br>RSI compra:<input id="cBuy" type="number">
Pump máx:<input id="cPump" type="number"><br>Parcial em RSI:<input id="cParc" type="number">
RSI alvo:<input id="cTgt" type="number"><br>Máx. posições:<input id="cMax" type="number">
Valor/pos U:<input id="cVal" type="number"><br>Stop pavio %:<input id="cWick" type="number">
Trades/dia:<input id="cDay" type="number"><br>⏰ Operar das (h 0-23):<input id="cHStart" type="number">
até (h):<input id="cHEnd" type="number">⏱ Stop no tempo (velas 5m):<input id="cTStop" type="number">
🛑 Losses p/ freio:<input id="cLoss" type="number">Pausa do freio (min):<input id="cCool" type="number">
<button class="btn" id="bSave">💾 SALVAR</button></div></div>
<div id="tab-grafico" class="tab">
<div style="display:flex;gap:8px;padding:6px"><select id="chSel" style="flex:1"></select>
<button class="btn" id="bRefresh" style="width:auto;padding:8px 14px;margin:0">🔄</button></div>
<div id="chartMain" style="height:260px"></div><div id="chartRsi" style="height:120px"></div>
<div class="k" id="chMsg"></div></div>
</div>
<script>
var U='',P='',state=null,ch1=null,ch2=null,cs1=null,rs1=null,cfgOn=false;
function $(i){return document.getElementById(i);}
function api(p,o){return fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o||{})}).then(function(r){return r.json();});}
function boot(){$('login').style.display='none';$('app').style.display='block';poll();setInterval(poll,10000);}
function poll(){fetch('/api/state?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P)).then(function(r){return r.json();}).then(function(s){if(s&&!s.err){state=s;render();}});}
function fmt(n,d){return n==null?'—':(+n).toFixed(d==null?2:d);}
function hhmm(t){return new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
function render(){
 $('stStatus').textContent=state.run?'🟢 RODANDO':'🔴 PARADO';
 $('stStatus').style.background=state.run?'#1a5c1a':'#500';
 $('btnRun').textContent=state.run?'⏹ PARAR':'▶ INICIAR';
 $('kSaldo').textContent=fmt(state.bal)+' U';$('kEq').textContent=fmt(state.eq)+' U';
 var pnl=state.stats.usdt||0;var kp=$('kPnl');kp.textContent=(pnl>=0?'+':'')+fmt(pnl)+' U';kp.className='v '+(pnl>=0?'g':'r');
 $('kPos').textContent=state.pos.length+' / '+state.stats.w+'W '+state.stats.l+'L';
 if(state.pause&&state.pause>Date.now()){$('kPause').innerHTML='<span class="y">🛑 FREIO ATIVO até '+hhmm(state.pause)+' — sem novas entradas</span>';}
 else $('kPause').textContent='⏰ Janela: '+state.cfg.hourStart+'h às '+state.cfg.hourEnd+'h (BRT)';
 var h='';state.trades.slice(0,8).forEach(function(t){h+='<tr><td>'+t.sym+'</td><td class="'+(t.pnl>=0?'g':'r')+'">'+(t.pnl>=0?'+':'')+fmt(t.pnl)+'%</td><td>'+t.reason+'</td></tr>';});
 $('hTrades').innerHTML=state.trades.length?'<table><tr><th>Par</th><th>PnL</th><th>Motivo</th></tr>'+h+'</table>':'<span class="k">aguardando trades…</span>';
 var tb='<tr><th>Par</th><th>Preço</th><th>RSI</th><th>Estado</th></tr>';
 state.mkt.forEach(function(m){tb+='<tr><td>'+m.sym+'USDT</td><td>'+fmt(m.price,6)+'</td><td>'+fmt(m.rsi,1)+'</td><td>'+(m.rsi!=null&&m.rsi<=state.cfg.rsiBuy?'🟢 ARMADO':'—')+'</td></tr>';});
 $('mktTb').innerHTML=tb;
 var pt='<tr><th>Par</th><th>Qtd</th><th>Ent.</th><th>Agora</th><th>Stop</th><th>PnL</th><th></th></tr>';
 state.pos.forEach(function(p){pt+='<tr><td>'+p.sym+(p.partial?' <span class="y">½</span>':'')+'</td><td>'+fmt(p.qty,4)+'</td><td>'+fmt(p.entry,6)+'</td><td>'+fmt(p.now,6)+'</td><td>'+fmt(p.stop,6)+'</td><td class="'+(p.pnl>=0?'g':'r')+'">'+(p.pnl>=0?'+':'')+fmt(p.pnl)+'%</td><td><button data-sym="'+p.sym+'">✕</button></td></tr>';});
 $('posTb').innerHTML=state.pos.length?'<table>'+pt+'</table>':'<span class="k">Nenhuma</span>';
 $('hHist').innerHTML=state.trades.slice(0,10).map(function(t){return '<div>'+t.sym+' · <span class="'+(t.pnl>=0?'g':'r')+'">'+(t.pnl>=0?'+':'')+fmt(t.pnl)+'%</span> · '+t.reason+'</div>';}).join('')||'<span class="k">vazio</span>';
 $('logsMe').textContent=(state.logs||[]).join('\\n')||'—';
 $('logsSys').textContent=(state.sys||[]).join('\\n')||'—';
 var cfg=state.cfg;
 if($('tab-cfg').classList.contains('on')&&!cfgOn){cfgOn=true;
  $('c15').checked=!!cfg.m15;$('cPer').value=cfg.rsiPeriod;$('cBuy').value=cfg.rsiBuy;
  $('cPump').value=cfg.rsiPump;$('cParc').value=cfg.rsiPartial;$('cTgt').value=cfg.rsiTarget;
  $('cMax').value=cfg.maxPos;$('cVal').value=cfg.tradeValue;$('cWick').value=cfg.stopWickPct;$('cDay').value=cfg.maxTradesDay;
  $('cHStart').value=cfg.hourStart;$('cHEnd').value=cfg.hourEnd;$('cTStop').value=cfg.timeStopBars;$('cLoss').value=cfg.lossStreak;$('cCool').value=cfg.coolDownMin;}}
var A=function(){return '/api/run?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P);};
function toggleRun(){api('/api/run?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{on:!state.run}).then(poll);}
function closePos(s){if(confirm('Fechar '+s+'?'))api('/api/close?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{sym:s}).then(poll);}
function saveCfg(){api('/api/cfg?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{m15:$('c15').checked?1:0,rsiPeriod:+$('cPer').value,rsiBuy:+$('cBuy').value,rsiPump:+$('cPump').value,rsiPartial:+$('cParc').value,rsiTarget:+$('cTgt').value,maxPos:+$('cMax').value,tradeValue:+$('cVal').value,stopWickPct:+$('cWick').value,maxTradesDay:+$('cDay').value,hourStart:+$('cHStart').value,hourEnd:+$('cHEnd').value,timeStopBars:+$('cTStop').value,lossStreak:+$('cLoss').value,coolDownMin:+$('cCool').value}).then(function(){alert('Salvo!');});}
function loadLib(){return new Promise(function(res){if(window.LightweightCharts)return res();var s=document.createElement('script');s.src='https://unpkg.com/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js';s.onload=res;document.head.appendChild(s);});}
function openChart(){loadLib().then(function(){return fetch('/api/symbols');}).then(function(r){return r.json();}).then(function(j){$('chSel').innerHTML=j.symbols.map(function(s){return '<option>'+s+'</option>';}).join('');drawChart();});}
function drawChart(){var sel=$('chSel');var sym=sel.value||'BTCUSDT';
 fetch('/api/chart?symbol='+sym+'&u='+encodeURIComponent(U)).then(function(r){return r.json();}).then(function(j){
 $('chMsg').textContent=j.candles.length?sym+' • '+j.candles.length+' velas':'aguardando dados…';
 if(ch1){ch1.remove();ch2.remove();ch1=null;ch2=null;}
 if(!window.LightweightCharts||!j.candles.length)return;
 var dark={layout:{background:{color:'#141422'},textColor:'#ccc'},grid:{vertLines:{color:'#1e1e30'},horzLines:{color:'#1e1e30'}}};
 ch1=LightweightCharts.createChart($('chartMain'),Object.assign({height:260,timeScale:{timeVisible:true}},dark));
 cs1=ch1.addCandlestickSeries({upColor:'#26a69a',downColor:'#ef5350'});
 var data=j.candles.map(function(c){return{time:Math.floor(c.time/1000),open:c.open,high:c.high,low:c.low,close:c.close};});
 cs1.setData(data);
 ch2=LightweightCharts.createChart($('chartRsi'),Object.assign({height:120},dark));
 rs1=ch2.addLineSeries({color:'#b39ddb',lineWidth:2,priceLineVisible:false,lastValueVisible:false,autoscaleInfoProvider:function(){return{priceRange:{minValue:0,maxValue:100};};}});
 rs1.setData(j.candles.filter(function(c){return c.rsi!=null;}).map(function(c){return{time:Math.floor(c.time/1000),value:c.rsi};}));
 [20,50,75].forEach(function(v){rs1.createPriceLine({price:v,color:'#555',lineWidth:1,lineStyle:2});});
 var ts=data.map(function(d){return d.time;});var mk=[];
 j.events.forEach(function(e){var t=Math.floor(e.t/1000);var t2=ts.filter(function(x){return x<=t;}).pop()||ts[0];
  var s=(e.pnl==null?'':(e.pnl>=0?' +':' ')+e.pnl+'%');
  if(e.type==='buy')mk.push({time:t2,position:'belowBar',shape:'arrowUp',color:'#4caf50',text:'COMPRA'});
  else if(e.type==='partial')mk.push({time:t2,position:'aboveBar',shape:'circle',color:'#ffb300',text:'50%'+s});
  else mk.push({time:t2,position:'aboveBar',shape:'arrowDown',color:(e.pnl>=0?'#4caf50':'#ef5350'),text:(e.type==='stop'?'STOP ':'')+(e.pnl>=0?'WIN':'LOSS')+s});});
 cs1.setMarkers(mk.sort(function(a,b){return a.time-b.time;}));
 var lock=false;
 ch1.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(lock||!r||!ch2)return;lock=true;ch2.timeScale().setVisibleLogicalRange(r);lock=false;});
 ch2.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(lock||!r||!ch1)return;lock=true;ch1.timeScale().setVisibleLogicalRange(r);lock=false;});});}
document.addEventListener('DOMContentLoaded',function(){
 $('bLog').onclick=function(){lgin(false);};$('bNew').onclick=function(){lgin(true);};
 $('btnRun').onclick=toggleRun;$('bSave').onclick=saveCfg;
 $('bRefresh').onclick=drawChart;$('chSel').onchange=drawChart;
 document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){document.querySelectorAll('nav button,.tab').forEach(function(x){x.classList.remove('on');});b.classList.add('on');$('tab-'+b.dataset.t).classList.add('on');if(b.dataset.t==='grafico')openChart();};});
 var sv=(localStorage.moneyai||'').split('|');if(sv.length===2&&sv[0]){U=sv[0];P=sv[1];boot();}
 $('posTb').addEventListener('click',function(e){if(e.target.tagName==='BUTTON')closePos(e.target.getAttribute('data-sym'));});});
function lgin(){var novo=this===document.getElementById('bNew');}
function lginFn(novo){U=$('lu').value.trim();P=$('lp').value;
 api('/api/login',{u:U,p:P,novo:novo}).then(function(j){if(j.ok){localStorage.moneyai=U+'|'+P;boot();}else{$('lerr').textContent=j.err||'Erro';}});}
</script></body></html>`;

http.createServer(async function(req,res){
 const q=new URL(req.url,'http://x').searchParams;
 const J=function(o){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
 const body=function(){return new Promise(function(ok){let b='';req.on('data',function(c){b+=c;});req.on('end',function(){try{ok(JSON.parse(b||'{}'));}catch(e){ok({});}});});};
 const AU=function(){const u=DB.users[q.get('u')];return (u&&u.p===q.get('p'))?u:null;};
 try{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end(PAGE);}
  if(req.url==='/healthz')return J({ok:1});
  if(req.url.startsWith('/api/login')){const b=await body();if(!b.u||!b.p)return J({err:'preencha usuário e senha'});
   const u=b.u.trim();
   if(b.novo){if(DB.users[u])return J({err:'usuário já existe'});
    DB.users[u]={p:b.p,cfg:Object.assign({},DEF),bal:10000,pos:{},trades:[],logs:[],run:0,stats:{w:0,l:0,usdt:0},tradesToday:0,tradesDay:'',lossSeq:0,pauseUntil:0};
    save();return J({ok:1});}
   return (DB.users[u]&&DB.users[u].p===b.p)?J({ok:1}):J({err:'usuário/senha inválidos'});}
  if(req.url.startsWith('/api/state')){const x=AU();if(!x)return J({err:'auth'});
   const eq=x.bal+Object.keys(x.pos).reduce(function(s,k){return s+x.pos[k].qty*(M[k]?M[k].price:0);},0);
   return J({run:x.run,cfg:CFG(x),bal:+x.bal.toFixed(2),eq:+eq.toFixed(2),stats:x.stats,pause:x.pauseUntil||0,
    pos:Object.keys(x.pos).map(function(k){var p=x.pos[k],m=M[k];return{sym:k,qty:p.qty,entry:p.entry,stop:p.stop,partial:p.partial,now:m?m.price:null,pnl:(m&&m.price)?+(((m.price/p.entry)-1)*100).toFixed(2):null};}),
    trades:(x.trades||[]).slice(-30).reverse(),logs:(x.logs||[]).slice(-40),sys:DB.sysLogs.slice(-40),
    mkt:PAIRS.map(function(s){return{sym:s,price:M[s]?M[s].price:null,rsi:M[s]?M[s].rsi:null};})});}
  if(req.url.startsWith('/api/cfg')){const x=AU();if(!x)return J({err:'auth'});const b=await body();
   Object.keys(DEF).forEach(function(kk){if(b[kk]!==undefined)x.cfg[kk]=(kk==='m15')?(b[kk]?1:0):+b[kk];});x.cfg=CFG(x);save();return J({ok:1});}
  if(req.url.startsWith('/api/run')){const x=AU();if(!x)return J({err:'auth'});const b=await body();x.run=b.on?1:0;ulog(q.get('u'),x.run?'▶ INICIADO':'⏹ PARADO');return J({ok:1});}
  if(req.url.startsWith('/api/close')){const x=AU();if(!x)return J({err:'auth'});const b=await body();if(x.pos[b.sym])sellPart(q.get('u'),x.pos[b.sym],1,'manual');return J({ok:1});}
  if(req.url.startsWith('/api/symbols'))return J({symbols:PAIRS.map(function(p){return p+'USDT';})});
  if(req.url.startsWith('/api/chart')){const u=q.get('u');const sym=(q.get('symbol')||'').replace('USDT','');
   const ev=DB.events.filter(function(e){return e.sym===sym&&(!u||e.user===u);}).slice(-120);
   return J({candles:H[sym]||[],events:ev});}
 }catch(e){return J({err:'erro'});}
 res.statusCode=404;res.end();
}).listen(PORT,'0.0.0.0',function(){console.log('MoneyAI no ar na porta '+PORT);});
