// ================================================================
// MONEYAI v8.6 — arquivo único
// ================================================================
'use strict';
const http=require('http'),https=require('https'),fs=require('fs');
const FILE='data.json';
let DB={users:{},events:[],sysLogs:[]};
try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));DB={users:d.users||{},events:d.events||[],sysLogs:d.sysLogs||[]}}catch(e){}
function save(){cleartimeout:0;clearTimeout(save._t);save._t=setTimeout(function(){try{fs.writeFileSync(FILE,JSON.stringify(DB))}catch(e){}},500)}
const stamp=function(){return new Date().toLocaleTimeString('pt-BR')};
function slog(m){DB.sysLogs.push('['+stamp()+'] '+m);if(DB.sysLogs.length>150)DB.sysLogs.splice(0,DB.sysLogs.length-100);save()}
function ulog(u,m){const x=DB.users[u];if(x){x.logs.push(stamp()+' '+m);if(x.logs.length>150)x.logs.splice(0,x.logs.length-100);save()}}

const PAIRS=['BTC','ETH','BNB','SOL','XRP','DOGE','ADA','AVAX','LINK','DOT','LTC','TRX','ATOM','SUI','NEAR','UNI'];
const FEE=0.00075;
const DEF={m15:1,rsiPeriod:9,rsiBuy:20,rsiPump:85,rsiPartial:50,rsiTarget:75,maxPos:5,tradeValue:1,stopWickPct:1.5,maxTradesDay:60};
const H={},M={},LC={},C15={};

// ---------- indicadores ----------
function rsiS(cl,p){const out=[];let g=0,l=0;
 for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1],up=d>0?d:0,dn=d<0?-d:0;
  if(i<=p){g+=up;l+=dn;if(i===p){g/=p;l/=p;out[i]=100-100/(1+g/(l>0?l:1e-9))}}
  else{g=(g*(p-1)+up)/p;l=(l*(p-1)+dn)/p;out[i]=100-100/(1+g/(l>0?l:1e-9))}}
 return out}
function sma(cl,p){if(!cl||cl.length<p)return null;let s=0;for(let i=cl.length-p;i<cl.length;i++)s+=cl[i];return s/p}

// ---------- eventos do gráfico ----------
function evPush(u,sym,type,price,pnl){DB.events.push({user:u,sym:sym,type:type,price:price,pnl:(typeof pnl==='number')?+pnl.toFixed(2):null,t:Date.now()});if(DB.events.length>400)DB.events.splice(0,DB.events.length-300);save()}

// ---------- compra ----------
function buyTicket(u,sym){const us=DB.users[u];if(!us)return;const cfg=us.cfg,m=M[sym];
 if(!m||!m.price||us.pos[sym])return;
 if(Object.keys(us.pos).length>=cfg.maxPos){ulog(u,'Máx. posições — '+sym+' pulado');return}
 const today=new Date().toISOString().slice(0,10);
 if(us.tradesDay!==today){us.tradesDay=today;us.tradesToday=0}
 if(us.tradesToday>=cfg.maxTradesDay)return;
 const hist=H[sym]||[];
 const lows=hist.length>12?hist.slice(-12).map(function(c){return c.low}):[m.price];
 const stop=Math.min.apply(null,lows)*(1-cfg.stopWickPct/100);
 const n=cfg.tradeValue,pr=m.price,qty=n*(1-FEE)/pr;
 us.pos[sym]={sym:sym,qty:qty,entry:pr,stop:stop,partial:false,ts:Date.now()};
 us.tradesToday++;
 evPush(u,sym,'buy',pr,null);
 ulog(u,'ENTRADA '+sym+' @ '+pr.toFixed(6)+' | stop '+stop.toFixed(6));
 slog('💰 '+sym+' compra @ '+pr.toFixed(6))}
// ---------- venda ----------
function sellPart(u,pos,frac,reason){const us=DB.users[u],m=M[pos.sym];if(!us||!m||!m.price)return;
 const pr=m.price,pnl=((pr/pos.entry)-1)*100-0.15,qty=pos.qty*frac;
 const usdt=qty*pr*(1-FEE)-qty*pos.entry*(1+FEE);
 us.bal+=qty*pr*(1-FEE);us.stats.pnl=+((us.stats.pnl||0)+usdt).toFixed(4);
 pos.qty-=qty;
 evPush(u,pos.sym,(reason==='stop'?'stop':(frac===1?'sell':'partial')),pr,pnl);
 us.trades.push({sym:pos.sym,entry:pos.entry,exit:pr,pnl:+pnl.toFixed(2),reason:reason,ts:Date.now()});
 ulog(u,'['+reason+'] '+pos.sym+' | PnL '+(pnl>=0?'+':'')+pnl.toFixed(2)+'%'+(frac<1?' (50%)':''));
 if(pnl>=0)us.stats.w++;else us.stats.l++;
 if(frac===1)delete us.pos[pos.sym];else pos.partial=true;save()}
function manage(u){const us=DB.users[u];if(!us||!us.run)return;
 Object.keys(us.pos).forEach(function(k){const p=us.pos[k],m=M[k];if(!m||m.price==null)return;
  if(m.price<=p.stop)sellPart(u,p,1,'stop');
  else if(!p.partial&&m.rsi!=null&&m.rsi>=us.cfg.rsiPartial)sellPart(u,p,0.5,'parcial RSI');
  else if(p.partial&&m.rsi!=null&&m.rsi>=us.cfg.rsiTarget)sellPart(u,p,1,'alvo RSI')})}
// ---------- sinal ----------
function checkEntry(u,sym){const us=DB.users[u];if(!us||!us.run)return;
 const cfg=us.cfg,hist=H[sym];
 if(!hist||hist.length<35||us.pos[sym])return;
 const rs=rsiS(hist.map(function(c){return c.close}),cfg.rsiPeriod);
 const r1=rs[hist.length-2],r2=rs[hist.length-1];
 if(r1==null||r2==null)return;
 const m=M[sym],last=hist[hist.length-1];
 if(r2>cfg.rsiPump){slog('⚠️ '+sym+'USDT PUMP RSI '+r2.toFixed(0)+' — pulado');return}
 if(r1<=cfg.rsiBuy&&r2>cfg.rsiBuy&&last.close>=last.open){
  if(cfg.m15&&m&&m.sma15&&m.price<m.sma15){ulog(u,sym+' gatilho ok, M15 contra — pulado');return}
  buyTicket(u,sym);return}
 if(r2<=cfg.rsiBuy)slog('🎯 '+sym+'USDT ARMADO (RSI '+r2.toFixed(1)+')')}

// ---------- OKX ----------
function okx(p){return new Promise(function(ok,no){https.get({hostname:'www.okx.com',path:p,headers:{'User-Agent':'Mozilla/5.0'}},function(r){let b='';r.on('data',function(c){b+=c});r.on('end',function(){try{ok(JSON.parse(b))}catch(e){no(e)}})}).on('error',no)})}
async function fetchCandles(inst,bar,limit){const j=await okx('/api/v5/market/candles?instId='+inst+'&bar='+bar+'&limit='+limit);if(!j||!j.data)throw new Error('okx');return j.data}

// ---------- ciclo ----------
async function tick(){const t0=Date.now();
 for(const sym of PAIRS){
  try{
   const raw=await fetchCandles(sym+'-USDT','5m',100);
   if(!H[sym])H[sym]=[];
   const seen={};H[sym].forEach(function(c){seen[c.time]=1});
   let live=null;
   for(const r of raw){if(r[8]==='0'){live=r;continue}
    if(!seen[+r[0]])H[sym].push({time:+r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4]})}
   H[sym].sort(function(a,b){return a.time-b.time});
   while(H[sym].length>300)H[sym].shift();
   const rs=rsiS(H[sym].map(function(c){return c.close}),9);
   H[sym].forEach(function(c,i){c.rsi=rs[i]==null?null:+rs[i].toFixed(1)});
   const last=H[sym][H[sym].length-1];
   let pr=last?last.close:null,rn=rs[H[sym].length-1];
   if(live){pr=+live[4];
    const cl=H[sym].slice(0,-1).map(function(c){return c.close});cl.push(pr);
    const r2=rsiS(cl,9);rn=r2[cl.length-1]}
   let sma15=(C15[sym]&&t0-C15[sym].t<600000)?C15[sym].v:null;
   if(sma15==null){try{const r15=await fetchCandles(sym+'-USDT','15m',25);
    const cl=r15.filter(function(x){return x[8]==='1'}).map(function(x){return +x[4]});
    sma15=sma(cl,20)}catch(e){}
    C15[sym]={t:t0,v:sma15}}
   M[sym]={price:pr,rsi:rn==null?null:+rn.toFixed(1),sma15:sma15};
   if(last&&LC[sym]!==last.time){LC[sym]=last.time;Object.keys(DB.users).forEach(function(u){checkEntry(u,sym)})}
  }catch(e){}}
 Object.keys(DB.users).forEach(function(u){manage(u)});
 slog('Ciclo OK ('+PAIRS.length+' pares)');save()}
setTimeout(tick,3000);setInterval(tick,60000);

// ================================================================
// PÁGINA
// ================================================================
const PAGE=`
<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MoneyAI v8.6</title>
<script src="https://unpkg.com/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js"></script>
<style>
*{box-sizing:border-box;margin:0}body{font-family:system-ui;background:#141422;color:#eee}
header{padding:12px;background:#1c2233;display:flex;justify-content:space-between;align-items:center;font-weight:700}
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
<div id="login" style="max-width:400px;margin:50px auto" class="card">
 <h2>💰 MoneyAI <span class="k">v8.6</span></h2>
 <input id="lu" placeholder="usuário"><input id="lp" type="password" placeholder="senha">
 <button class="btn" id="bLog">ENTRAR</button>
 <button class="btn" id="bNew" style="background:#26a69a">CRIAR CONTA</button><p id="lerr" class="y"></p>
</div>
<div id="app" style="display:none">
<header><span>💰 MoneyAI</span><span id="stStatus" class="pill">PARADO</span></header>
<nav><button class="on" data-t="home">🏠</button><button data-t="mkt">📡</button><button data-t="carteira">💼</button><button data-t="logs">📜</button><button data-t="cfg">⚙️</button><button data-t="grafico">📈</button></nav>
<div id="tab-home" class="tab on">
 <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px">
  <div class="card"><div class="k">SALDO LIVRE</div><div class="v" id="kSaldo">—</div></div>
  <div class="card"><div class="k">PATRIMÔNIO</div><div class="v" id="kEq">—</div></div>
  <div class="card"><div class="k">PNL TOTAL</div><div class="v" id="kPnl">—</div></div>
  <div class="card"><div class="k">POS. ABERTAS</div><div class="v" id="kPos">—</div></div>
 </div>
 <button class="btn" id="btnRun">▶ INICIAR</button>
 <div class="card"><b>📋 Últimas operações</b><div id="hTrades"></div></div>
</div>
<div id="tab-mkt" class="tab"><table id="mktTb"></table></div>
<div id="tab-carteira" class="tab"><div class="card"><b> Posições abertas</b><table id="posTb"></table></div>
<div class="card"><b> Histórico</b><div id="hHist"></div></div></div>
<div id="tab-logs" class="tab"><div class="card"><b>📜 Meus eventos</b><div id="logsMe" class="log"></div></div>
<div class="card"><b>📜 Sistema</b><div id="logsSys" class="log"></div></div></div>
<div id="tab-cfg" class="tab"><div class="card">
 <label><input type="checkbox" id="c15"> Filtro de tendência M15</label>
 RSI período:<input id="cPer" type="number"><br>RSI compra:<input id="cBuy" type="number">
 Pump máx:<input id="cPump" type="number"><br>Parcial no RSI:<input id="cParc" type="number">
 RSI alvo:<input id="cTgt" type="number"><br>Máx. posições:<input id="cMax" type="number">
 Valor/pos (USDT):<input id="cVal" type="number"><br>Stop pavio %:<input id="cWick" type="number">
 Trades/dia:<input id="cDay" type="number"><br><button class="btn" id="bSave">💾 SALVAR</button>
</div></div>
<div id="tab-grafico" class="tab">
 <div style="display:flex;gap:8px;padding:6px"><select id="chSel" style="flex:1"></select>
 <button class="btn" id="bRefresh" style="width:auto;padding:8px 14px;margin:0">🔄</button></div>
 <div id="chartMain" style="height:260px"></div><div id="chartRsi" style="height:120px"></div>
 <div class="k" id="chMsg" style="padding:6px"></div>
</div>
</div>
<script>
var U='',P='',state=null,ch1=null,ch2=null,cs1=null,rs1=null,sync=false,cfgOn=false;
function $(i){return document.getElementById(i)}
function apiPath(){return '?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P)}
function doLogin(novo){U=$('lu').value.trim();P=$('lp').value;
 api('/api/login',{u:U,p:P,novo:novo}).then(function(j){
  if(j.ok){localStorage.moneyai=U+'|'+P;boot()}else{$('lerr').textContent=j.err||'Erro'}})}
function api(p,o){return fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o||{})}).then(function(r){return r.json()})}
function boot(){$('login').style.display='none';$('app').style.display='block';poll();setInterval(poll,10000)}
document.addEventListener('DOMContentLoaded',function(){
 $('bLog').onclick=function(){doLogin(false)};$('bNew').onclick=function(){doLogin(true)};$('btnRun').onclick=toggleRun;
 $('bSave').onclick=saveCfg;$('bRefresh').onclick=drawChart;$('chSel').onchange=drawChart;
 var sv=(localStorage.moneyai||'').split('|');if(sv.length===2&&sv[0]){U=sv[0];P=sv[1];boot()}
 var nb=document.querySelectorAll('nav button');
 for(var i=0;i<nb.length;i++)nb[i].onclick=function(){var me=this;
  document.querySelectorAll('nav button,.tab').forEach(function(x){x.classList.remove('on')});
  me.classList.add('on');$('tab-'+me.dataset.t).classList.add('on');
  if(me.dataset.t==='grafico')openChart();};
});
function poll(){if(!U)return;
 fetch('/api/state'+apiPath()).then(function(r){return r.json()}).then(function(s){if(s&&!s.err){state=s;render()}})}
function fmt(n,d){return n==null?'—':(+n).toFixed(d==null?2:d)}
function render(){
 $('stStatus').textContent=state.run?'🟢 RODANDO':'🔴 PARADO';
 $('stStatus').style.background=state.run?'#1a5c1a':'#500';
 $('btnRun').textContent=state.run?'⏹ PARAR':'▶ INICIAR';
 $('kSaldo').textContent=fmt(state.bal)+' U';$('kEq').textContent=fmt(state.eq)+' U';
 var pnl=state.stats.pnl||0,kp=$('kPnl');kp.textContent=(pnl>=0?'+':'')+fmt(pnl)+' U';
 kp.className='v '+(pnl>=0?'g':'r');$('kPos').textContent=state.pos.length+' / '+state.stats.w+'W '+state.stats.l+'L';
 var h='<table><tr><th>Par</th><th>PnL</th><th>Motivo</th></tr>';
 state.trades.slice(0,8).forEach(function(t){h+='<tr><td>'+t.sym+'</td><td class="'+(t.pnl>=0?'g':'r')+'">'+(t.pnl>=0?'+':'')+fmt(t.pnl)+'%</td><td>'+t.reason+'</td></tr>'});
 $('hTrades').innerHTML=state.trades.length?h+'</table>':'<span class="k">aguardando trades…</span>';
 var tb='<tr><th>Par</th><th>Preço</th><th>RSI</th><th>Estado</th></tr>';
 state.mkt.forEach(function(m){
  tb+='<tr><td>'+m.sym+'USDT</td><td>'+fmt(m.price,6)+'</td><td>'+fmt(m.rsi,1)+'</td><td>'+
  (m.rsi!=null&&m.rsi<=state.cfg.rsiBuy?'🟢 ARMADO':'—')+'</td></tr>'});
 $('mktTb').innerHTML=tb;
 var pt='<tr><th>Par</th><th>Qtd</th><th>Ent.</th><th>Preço</th><th>Stop</th><th>PnL</th><th></th></tr>';
 state.pos.forEach(function(p){pt+='<tr><td>'+p.sym+(p.partial?' <span class="y">½</span>':'')+'</td><td>'+fmt(p.qty,4)+'</td><td>'+fmt(p.entry,6)+'</td><td>'+fmt(p.now,6)+'</td><td>'+fmt(p.stop,6)+'</td><td class="'+(p.pnl>=0?'g':'r')+'">'+(p.pnl>=0?'+':'')+fmt(p.pnl)+'%</td><td><button onclick="closePos(\\''+p.sym+'\\')">✕</button></td></tr>'});
 $('posTb').innerHTML=state.pos.length?pt+'</table>':'<span class="k">Nenhuma</span>';
 $('logsMe').textContent=(state.logs||[]).join('\\n')||'—';
 $('logsSys').textContent=(state.sys||[]).join('\\n')||'—';
 if($('tab-cfg').classList.contains('on')&&!cfgOn){cfgOn=true;
  $('c15').checked=!!state.cfg.m15;$('cPer').value=state.cfg.rsiPeriod;$('cBuy').value=state.cfg.rsiBuy;
  $('cPump').value=state.cfg.rsiPump;$('cParc').value=state.cfg.rsiPartial;$('cTgt').value=state.cfg.rsiTarget;
  $('cMax').value=state.cfg.maxPos;$('cVal').value=state.cfg.tradeValue;$('cWick').value=state.cfg.stopWickPct;$('cDay').value=state.cfg.maxTradesDay}}
function toggleRun(){api('/api/run'+apiPath(),{on:!state.run}).then(poll)}
function closePos(s){if(confirm('Fechar '+s+'?'))api('/api/close'+apiPath(),{sym:s}).then(poll)}
function saveCfg(){api('/api/cfg'+apiPath(),{m15:$('c15').checked,rsiPeriod:+$('cPer').value,rsiBuy:+$('cBuy').value,
 rsiPump:+$('cPump').value,rsiPartial:+$('cParc').value,rsiTarget:+$('cTgt').value,maxPos:+$('cMax').value,
 tradeValue:+$('cVal').value,stopWickPct:+$('cWick').value,maxTradesDay:+$('cDay').value})
 .then(function(){alert('✅ Salvo!')})}
// ---------- GRÁFICO ----------
function openChart(){
 fetch('/api/symbols').then(function(r){return r.json()}).then(function(j){
  $('chSel').innerHTML=j.symbols.map(function(s){return '<option>'+s+'</option>'}).join('');drawChart()})}
function drawChart(){var sym=$('chSel').value||'BTCUSDT';
 fetch('/api/chart?symbol='+sym+apiPath()).then(function(r){return r.json()}).then(function(j){
  $('chMsg').textContent=j.candles.length?sym+' • '+j.candles.length+' velas':'aguardando dados…';
  if(ch1){ch1.remove();ch2.remove()}
  var dark={layout:{background:{color:'#141422'},textColor:'#ccc'},grid:{vertLines:{color:'#1e1e30'},horzLines:{color:'#1e1e30'}}};
  ch1=LightweightCharts.createChart($('chartMain'),Object.assign({height:260,timeScale:{timeVisible:true}},dark));
  cs1=ch1.addCandlestickSeries({upColor:'#26a69a',downColor:'#ef5350'});
  var data=j.candles.map(function(c){return {time:Math.floor(c.time/1000),open:c.open,high:c.high,low:c.low,close:c.close}});
  cs1.setData(data);
  ch2=LightweightCharts.createChart($('chartRsi'),Object.assign({height:120},dark));
  rs1=ch2.addLineSeries({color:'#b39ddb',lineWidth:2,priceLineVisible:false,lastValueVisible:false});
  rs1.setData(j.candles.filter(function(c){return c.rsi!=null})
   .map(function(c){return {time:Math.floor(c.time/1000),value:c.rsi}}));
  [20,50,75].forEach(function(v){rs1.createPriceLine({price:v,color:'#555',lineWidth:1,lineStyle:2})});
  var ts=data.map(function(d){return d.time}),mk=[];
  j.events.forEach(function(e){var t=Math.floor(e.t/1000);
   var t2=ts.filter(function(x){return x<=t}).pop()||ts[0];
   var s=(e.pnl==null?'':(e.pnl>=0?' +':' ')+e.pnl+'%');
   if(e.type==='buy')mk.push({time:t2,position:'belowBar',shape:'arrowUp',color:'#4caf50',text:'COMPRA'});
   else if(e.type==='partial')mk.push({time:t2,position:'aboveBar',shape:'circle',color:'#ffb300',text:'50%'+s});
   else mk.push({time:t2,position:'aboveBar',shape:'arrowDown',color:e.pnl>=0?'#4caf50':'#ef5350',
    text:(e.type==='stop'?'STOP ':'')+ (e.pnl>=0?'WIN':'LOSS')+s});
  });
  cs1.setMarkers(mk.sort(function(a,b){return a.time-b.time}));
  ch1.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(sync||!r)return;sync=true;ch2.timeScale().setVisibleLogicalRange(r);sync=false});
  ch2.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(sync||!r)return;sync=true;ch1.timeScale().setVisibleLogicalRange(r);sync=false});
 })}
</script>`;
