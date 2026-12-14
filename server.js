// MoneyAI v9.0 — correção do SyntaxError do cliente + diagnóstico visível
// ═══════════ BLOCO 1 — DADOS + MERCADO + ROBÔ ═══════════
const fs=require('fs');
const https=require('https');
const SYMBOLS=['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','DOGEUSDT'];
var DB={users:{}};
try{DB=JSON.parse(fs.readFileSync('data.json','utf8'));}catch(e){DB={users:{}};}
if(!DB.users){DB.users={};}
function save(){try{fs.writeFileSync('data.json',JSON.stringify(DB));}catch(e){}}
setInterval(function(){try{save();}catch(e){}},20000);
function log(us,msg){us.logs=us.logs||[];us.logs.push(msg);if(us.logs.length>40){us.logs=us.logs.slice(-40);}}
function defCfg(){return {m15:0,rsiPeriod:9,rsiBuy:32,rsiPartial:38,rsiTarget:48,maxPos:3,tradeValue:50,stopWickPct:0.5,maxTradesDay:12,hourStart:7,hourEnd:22,timeStopBars:2,lossStreak:3,coolDownMin:60};}
function jget(url){
 return new Promise(function(res){
  var ok=false;
  function fin(v){if(ok){return;}ok=true;res(v);}
  var r=https.get(url,function(resp){
   var b='';
   resp.on('data',function(c){b+=c;});
   resp.on('end',function(){try{fin(JSON.parse(b));}catch(e){fin(null);}});
  });
  r.on('error',function(){fin(null);});
  r.setTimeout(5000,function(){r.destroy();fin(null);});
 });
}
var CANDLES={};
function kparse(k){return {time:k[0],open:+k[1],high:+k[2],low:+k[3],close:+k[4]};}
async function getCandles(sym){
 var m=Math.floor(Date.now()/60000);
 if(CANDLES[sym]&&CANDLES[sym].m===m){return CANDLES[sym].data;}
 var j=await jget('https://api.binance.com/api/v3/klines?symbol='+sym+'&interval=1m&limit=300');
 if(j&&Array.isArray(j)&&j.length>0){
  var data=[];
  for(var i=0;i<j.length;i++){data.push(kparse(j[i]));}
  CANDLES[sym]={m:m,data:data};
  return data;
 }
 if(CANDLES[sym]&&CANDLES[sym].data){return CANDLES[sym].data;}
 return [];
}
function rsiCalc(cl,per){
 per=per||9;
 var out=[];
 for(var i=0;i<cl.length;i++){out.push(null);}
 if(cl.length<=per){return out;}
 var g=0,l=0,ag,al,d;
 for(i=1;i<=per;i++){d=cl[i]-cl[i-1];if(d>0){g+=d;}else{l-=d;}}
 ag=g/per;al=l/per;
 out[per]=100-100/(1+ag/(al+1e-9));
 for(i=per+1;i<cl.length;i++){
  d=cl[i]-cl[i-1];
  ag=(ag*(per-1)+(d>0?d:0))/per;
  al=(al*(per-1)+(d<0?-d:0))/per;
  out[i]=100-100/(1+ag/(al+1e-9));
 }
 return out;
}
var MKT={};
function tradesHoje(us){
 var ini=new Date();ini.setHours(0,0,0,0);
 return (us.trades||[]).filter(function(t){return (t.ts||0)>=ini.getTime();}).length;
}
async function tick(){
 try{
  var j=await jget('https://api.binance.com/api/v3/ticker/price');
  if(j&&Array.isArray(j)){
   var map={};
   j.forEach(function(t){map[t.symbol]=+t.price;});
   SYMBOLS.forEach(function(s){if(map[s]!==undefined){MKT[s]={price:map[s],rsi:(MKT[s]&&MKT[s].rsi)||null;};}});
  }
  var names=Object.keys(DB.users);
  for(var ui=0;ui<names.length;ui++){
   var us=DB.users[names[ui]];
   if(!us||!us.run){continue;}
   if(!us.cfg){us.cfg=defCfg();}
   var cfg=us.cfg;
   for(var si=0;si<SYMBOLS.length;si++){
    var cd=await getCandles(SYMBOLS[si]);
    if(cd.length>10){
     var r=rsiCalc(cd.map(function(c){return c.close;}),cfg.rsiPeriod);
     MKT[SYMBOLS[si]]={price:cd[cd.length-1].close,rsi:r[r.length-1]};
    }
   }
   for(var pi=(us.pos||[]).length-1;pi>=0;pi--){
    var p=us.pos[pi];
    if(!p){continue;}
    var m=MKT[p.sym];
    if(!m){continue;}
    p.now=m.price;
    var rsi=m.rsi;
    var pnl=p.entry?((m.price-p.entry)/p.entry*100):0;
    if(!p.partial&&rsi!=null&&rsi>=cfg.rsiPartial){
     p.partial=true;p.qty=p.qty/2;
     us.bal=(us.bal||0)+p.qty*p.entry;
     us.events=us.events||[];
     us.events.push({t:Date.now(),type:'partial',pnl:+pnl.toFixed(2),sym:p.sym});
    }
    if(rsi!=null&&rsi>=cfg.rsiTarget){fechar(names[ui],us,p,m.price,'alvo RSI');continue;}
    if(p.entry&&m.price<p.entry*(1-cfg.stopWickPct/100)){fechar(names[ui],us,p,m.price,'stop pavio');continue;}
    if(p.t&&Math.floor((Date.now()-p.t)/((cfg.m15?15:1)*60000))>=cfg.timeStopBars){fechar(names[ui],us,p,m.price,'tempo');continue;}
   }
   var hora=new Date().getHours();
   var naJanela=(cfg.hourStart<=cfg.hourEnd)?(hora>=cfg.hourStart&&hora<cfg.hourEnd):(hora>=cfg.hourStart||hora<cfg.hourEnd);
   if(us.pause&&us.pause>Date.now()){naJanela=false;}
   if(!naJanela||(us.pos||[]).length>=cfg.maxPos||tradesHoje(us)>=cfg.maxTradesDay){continue;}
   for(var sj=0;sj<SYMBOLS.length;sj++){
    var s2=SYMBOLS[sj];
    var ocupado=false;
    for(var k=0;k<(us.pos||[]).length;k++){if(us.pos[k]&&us.pos[k].sym===s2){ocupado=true;break;}}
    if(ocupado){continue;}
    var m2=MKT[s2];
    if(!m2||m2.rsi==null){continue;}
    if(m2.rsi<=cfg.rsiBuy){
     var q=cfg.tradeValue/m2.price;
     us.pos=(us.pos||[]).concat([{sym:s2,qty:+q.toFixed(6),entry:m2.price,now:m2.price,stop:m2.price*(1-cfg.stopWickPct/100),t:Date.now(),partial:false}]);
     us.events=us.events||[];
     us.events.push({t:Date.now(),type:'buy',sym:s2});
     log(us,'compra '+s2+' RSI '+Math.round(m2.rsi)+' @ '+m2.price);
     break;
    }
   }
  }
  save();
 }catch(e){}
}
function fechar(u,us,p,preco,motivo){
 var i=(us.pos||[]).indexOf(p);
 if(i<0){return;}
 us.pos.splice(i,1);
 var pnl=p.entry?((preco-p.entry)/p.entry*100):0;
 us.bal=(us.bal||0)+p.qty*preco;
 us.trades=us.trades||[];
 us.trades.push({sym:p.sym,pnl:+pnl.toFixed(2),reason:motivo,ts:Date.now()});
 us.trades=us.trades.slice(-300);
 us.stats=us.stats||{w:0,l:0,usdt:0};
 us.stats.usdt=(us.stats.usdt||0)+p.qty*(preco-p.entry);
 if(pnl>=0){us.stats.w=(us.stats.w||0)+1;us.lossSeq=0;}
 else{
  us.stats.l=(us.stats.l||0)+1;
  us.lossSeq=(us.lossSeq||0)+1;
  if(us.cfg&&us.lossSeq>=us.cfg.lossStreak){us.pause=Date.now()+us.cfg.coolDownMin*60000;us.lossSeq=0;log(us,'freio ativado');}
 }
 us.events=us.events||[];
 us.events.push({t:Date.now(),type:'stop',pnl:+pnl.toFixed(2),sym:p.sym});
 us.events=us.events.slice(-400);
 log(us,p.sym+' '+motivo+' '+(pnl>=0?'+':'')+pnl.toFixed(2)+'%');
 save();
}
function closePos(u,sym){
 var us=DB.users[u];
 if(!us){return;}
 var arr=us.pos||[];
 for(var i=0;i<arr.length;i++){
  if(arr[i]&&arr[i].sym===sym){
   var pr=(MKT[sym]&&MKT[sym].price)||arr[i].entry||0;
   fechar(u,us,arr[i],pr,'manual');
   return;
  }
 }
}
setInterval(tick,30000);
tick();

// ═══════════ BLOCO 2+3 — PÁGINA HTML + SCRIPT DO CLIENTE ═══════════
const PAGE=`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MoneyAI</title>
<style>
:root{--bg:#081226;--card:#0d1b35;--line:#1b2b4d;--tx:#e8eefc;--sub:#8fa3c8;--a1:#00e5ff;--a2:#00ffa3;--up:#00ffa3;--dn:#ff5b6e;--yl:#ffb300}
*{box-sizing:border-box;margin:0;padding:0;font-family:'Segoe UI',system-ui,sans-serif}
body{background:linear-gradient(160deg,#060f22,#081226 55%,#0a1a33);color:var(--tx);min-height:100vh}
button{cursor:pointer;border:none;border-radius:10px;font-weight:600;color:#fff;background:#1a2b52}
input,select{background:#0a1428;border:1px solid var(--line);color:var(--tx);border-radius:10px;padding:9px 11px;font-size:14px;width:100%}
input:focus,select:focus{outline:1px solid var(--a1)}
.g{color:var(--up)}.r{color:var(--dn)}.y{color:var(--yl)}.k{color:var(--sub);font-size:12px}
label{font-size:12px;color:var(--sub);display:block;margin:8px 0 3px}
#login{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px}
.lbox{background:var(--card);border:1px solid var(--line);padding:30px;border-radius:18px;width:360px;box-shadow:0 18px 60px rgba(0,0,0,.5)}
.lbox h1{font-size:22px;text-align:center;margin:12px 0 2px}
.lbox .sub{text-align:center;color:var(--sub);font-size:12px;margin-bottom:18px}
.lbox input{margin-bottom:9px}
.lerr{color:var(--dn);font-size:13px;text-align:center;min-height:18px;margin:4px 0 10px}
.brow{display:flex;gap:8px}
.brow button{flex:1;padding:11px;font-size:14px}
.bprime{background:linear-gradient(90deg,var(--a1),var(--a2));color:#041423}
.ver{color:var(--sub);font-size:10px;text-align:center;margin-top:10px}
#app{max-width:1080px;margin:0 auto;padding:14px}
header{display:flex;align-items:center;justify-content:space-between;padding:10px 4px}
.brand{display:flex;align-items:center;gap:10px;font-size:18px}
nav{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px}
nav button{padding:9px 14px;font-size:13px;color:var(--sub);background:#0d1b35;border:1px solid var(--line);border-radius:10px}
nav button.on{background:linear-gradient(90deg,rgba(0,229,255,.18),rgba(0,255,163,.18));color:var(--tx);border-color:var(--a1)}
.tab{display:none}.tab.on{display:block}
.runrow{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.pill{padding:5px 12px;border-radius:20px;font-size:12px;background:#241a2e;color:#d8b4fe}
.pill.on{background:rgba(0,255,163,.12);color:var(--up)}
#btnRun{padding:11px 22px;font-size:14px;background:linear-gradient(90deg,var(--a1),var(--a2));color:#041621}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:13px;margin-bottom:6px}
.kpi span{font-size:11px;color:var(--sub);display:block}
.kpi b{font-size:17px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin:8px 0}
.card h3{font-size:13px;color:var(--sub);margin-bottom:8px;font-weight:600}
table{width:100%;border-collapse:collapse;font-size:12px}
th{text-align:left;color:var(--sub);font-weight:400;padding:4px 6px;border-bottom:1px solid var(--line)}
td{padding:5px 6px;border-bottom:1px solid #12203c}
button[data-sym]{background:none;color:var(--dn);font-size:13px;padding:2px 6px}
.chrow select{width:150px;display:inline-block}
.chrow button{padding:9px 14px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
.chk{display:flex;align-items:center;gap:8px;margin:10px 0}
.chk input{width:auto}
.pre{white-space:pre-wrap;font-family:Consolas,monospace;font-size:12px;color:var(--sub);max-height:340px;overflow:auto}
</style></head><body>
<div id="login">
 <div class="lbox">
  <svg viewBox="0 0 48 48" width="52" height="52" style="display:block;margin:0 auto">
   <defs><linearGradient id="gr" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#00e5ff"/><stop offset="1" stop-color="#00ffa3"/></linearGradient></defs>
   <path d="M9 36 L16 24 L24 31 L33 12" fill="none" stroke="url(#gr)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
   <circle cx="9" cy="36" r="3.2" fill="#00e5ff"/><circle cx="16" cy="24" r="3.2" fill="#00e5ff"/><circle cx="24" cy="31" r="3.2" fill="#00ffa3"/>
  </svg>
  <h1>MoneyAI</h1>
  <div class="sub">robô de scalping RSI</div>
  <input id="lu" placeholder="usuário">
  <input id="lp" type="password" placeholder="senha">
  <div class="lerr" id="lerr"></div>
  <div class="brow"><button id="bLog" class="bprime" onclick="lgin(false)">Entrar</button><button id="bNew" onclick="lgin(true)">Criar conta</button></div>
  <div class="ver" id="verTag">carregando…</div>
 </div>
</div>
<div id="app" style="display:none">
<header><span class="brand"><b>Money</b>AI</span><button id="btnOut">sair</button></header>
<nav>
 <button class="on" data-t="home">🏠 Home</button>
 <button data-t="posicoes">💼 Posições</button>
 <button data-t="grafico">📈 Gráfico</button>
 <button data-t="cfg">⚙️ Config</button>
 <button data-t="logs">📜 Logs</button>
</nav>
<div id="tab-home" class="tab on">
 <div class="runrow"><span id="stStatus" class="pill">—</span><button id="btnRun">▶ INICIAR</button></div>
 <div class="kpis">
  <div class="kpi"><span>Saldo</span><b id="kSaldo">—</b></div>
  <div class="kpi"><span>Equivalência</span><b id="kEq">—</b></div>
  <div class="kpi"><span>PnL</span><b id="kPnl">—</b></div>
  <div class="kpi"><span>Abertas</span><b id="kPos">—</b></div>
 </div>
 <div class="k" id="kPause"></div>
 <div class="card"><h3>💹 mercado</h3><div id="mktTb"></div></div>
 <div class="card"><h3>🗂 histórico</h3><div id="hHist"></div></div>
</div>
<div id="tab-posicoes" class="tab"><div class="card"><h3>posições abertas</h3><div id="posTb"></div></div></div>
<div id="tab-grafico" class="tab"><div class="chrow"><select id="chSel"></select><button id="bRefresh">🔄</button><span class="k" id="chMsg"></span></div><div id="chartMain" style="height:300px"></div><div id="chartRsi" style="height:130px"></div></div>
<div id="tab-cfg" class="tab"><div class="card">
 <div class="chk"><input type="checkbox" id="c15"><span>velas de 15 min</span></div>
 <div class="grid2">
  <div><label>RSI período</label><input id="cPer" type="number"></div>
  <div><label>RSI compra (abaixo de)</label><input id="cBuy" type="number"></div>
  <div><label>Venda parcial (RSI)</label><input id="cParc" type="number"></div>
  <div><label>Alvo total (RSI)</label><input id="cTgt" type="number"></div>
  <div><label>Máx. posições</label><input id="cMax" type="number"></div>
  <div><label>Valor por trade (U)</label><input id="cVal" type="number"></div>
  <div><label>Stop pavio (%)</label><input id="cWick" type="number" step="0.1"></div>
  <div><label>Máx. trades/dia</label><input id="cDay" type="number"></div>
  <div><label>Stop no tempo (velas)</label><input id="cTStop" type="number"></div>
  <div><label>Loss p/ freio</label><input id="cLoss" type="number"></div>
  <div><label>Cooldown (min)</label><input id="cCool" type="number"></div>
  <div><label>Janela início (h)</label><input id="cHStart" type="number"></div>
  <div><label>Janela fim (h)</label><input id="cHEnd" type="number"></div>
 </div>
 <button id="bSave" style="width:100%;padding:12px;background:linear-gradient(90deg,#00e5ff,#00ffa3);color:#041621;margin-top:10px">💾 Salvar</button>
</div></div>
<div id="tab-logs" class="tab"><div class="card"><h3>🗒 robô</h3><pre id="logsMe" class="pre"></pre></div><div class="card"><h3>🖥 sistema</h3><pre id="logsSys" class="pre"></pre></div></div>
</div>
<script>
var NL=String.fromCharCode(10);
var U='',P='',state=null,cfgOn=false;
var ch1=null,ch2=null,cs1=null,rsr=null,libLoaded=false;
function $(id){return document.getElementById(id);}
function fmt(n,d){return (n==null)?'—':(+n).toFixed((d==null)?2:d);}
function hhmm(t){return new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
function api(p,o){return fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o||{})}).then(function(r){return r.json();});}
window.onerror=function(m){var e=$('lerr');if(e){e.textContent='ERRO JS: '+m;}return false;};
function boot(){$('login').style.display='none';$('app').style.display='block';poll();setInterval(poll,10000);}
function fail(m){localStorage.removeItem('moneyai');$('app').style.display='none';$('login').style.display='flex';$('lerr').textContent=m;}
function poll(){
 fetch('/api/state?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P))
 .then(function(r){return r.json();})
 .then(function(s){
  if(s&&s.err==='auth'){fail('Sessão expirada');return;}
  if(s&&!s.err){state=s;render();}
 });
}
function render(){
 if(!state){return;}
 var cfg=state.cfg;
 $('stStatus').textContent=state.run?'RODANDO':'PARADO';
 $('stStatus').className='pill'+(state.run?' on':'');
 $('btnRun').textContent=state.run?'PARAR':'INICIAR';
 $('kSaldo').textContent=fmt(state.bal)+' U';
 $('kEq').textContent=fmt(state.eq)+' U';
 var pnl=state.stats.usdt||0;
 $('kPnl').textContent=(pnl>=0?'+':'')+fmt(pnl)+' U';
 $('kPnl').className=pnl>=0?'g':'r';
 $('kPos').textContent=state.pos.length+' / '+state.stats.w+'W '+state.stats.l+'L';
 if(state.pause&&state.pause>Date.now()){$('kPause').textContent='freio ativo até '+hhmm(state.pause);}
 else{$('kPause').textContent='janela '+cfg.hourStart+'h às '+cfg.hourEnd+'h';}
 var mrows='<tr><th>Par</th><th>Preço</th><th>RSI</th></tr>';
 state.mkt.forEach(function(m){
  mrows+='<tr><td>'+m.sym+'</td><td>'+fmt(m.price,4)+'</td><td>'+(m.rsi==null?'—':fmt(m.rsi,1))+'</td></tr>';
 });
 $('mktTb').innerHTML='<table>'+mrows+'</table>';
 var hist=state.trades.map(function(t){return '<span class="'+(t.pnl>=0?'g':'r')+'">'+t.sym+' '+(t.pnl>=0?'+':'')+fmt(t.pnl)+'% '+t.reason+'</span>';});
 $('hHist').innerHTML=hist.join('<br>')||'—';
 var pt='<tr><th>Par</th><th>Qtd</th><th>Ent.</th><th>Agora</th><th>Stop</th><th>PnL</th><th></th></tr>';
 state.pos.forEach(function(p){
  pt+='<tr><td>'+p.sym+'</td><td>'+fmt(p.qty,4)+'</td><td>'+fmt(p.entry,4)+'</td><td>'+fmt(p.now,4)+'</td><td>'+fmt(p.stop,4)+'</td><td class="'+(p.pnl>=0?'g':'r')+'">'+(p.pnl==null?'—':(p.pnl>=0?'+':'')+fmt(p.pnl)+'%')+'</td><td><button data-sym="'+p.sym+'">fechar</button></td></tr>';
 });
 $('posTb').innerHTML='<table>'+pt+'</table>';
 $('logsMe').textContent=(state.logs||[]).join(NL)||'—';
 $('logsSys').textContent=(state.sys||[]).join(NL)||'—';
 if($('tab-cfg').classList.contains('on')&&!cfgOn){
  cfgOn=true;
  $('c15').checked=!!cfg.m15;$('cPer').value=cfg.rsiPeriod;$('cBuy').value=cfg.rsiBuy;
  $('cParc').value=cfg.rsiPartial;$('cTgt').value=cfg.rsiTarget;$('cMax').value=cfg.maxPos;
  $('cVal').value=cfg.tradeValue;$('cWick').value=cfg.stopWickPct;$('cDay').value=cfg.maxTradesDay;
  $('cTStop').value=cfg.timeStopBars;$('cLoss').value=cfg.lossStreak;$('cCool').value=cfg.coolDownMin;
  $('cHStart').value=cfg.hourStart;$('cHEnd').value=cfg.hourEnd;
 }
}
function toggleRun(){
 api('/api/run?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{on:!(state&&state.run)});
}
function closeP(s){
 if(!confirm('Fechar '+s+'?')){return;}
 api('/api/close?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{sym:s});
}
function saveCfg(){
 api('/api/cfg?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{m15:$('c15').checked?1:0,rsiPeriod:+$('cPer').value,rsiBuy:+$('cBuy').value,rsiPartial:+$('cParc').value,rsiTarget:+$('cTgt').value,maxPos:+$('cMax').value,tradeValue:+$('cVal').value,stopWickPct:+$('cWick').value,maxTradesDay:+$('cDay').value,timeStopBars:+$('cTStop').value,lossStreak:+$('cLoss').value,coolDownMin:+$('cCool').value,hourStart:+$('cHStart').value,hourEnd:+$('cHEnd').value});
}
function lgin(novo){
 try{
  U=$('lu').value.trim();P=$('lp').value;
  if(!U||!P){$('lerr').textContent='preencha usuário e senha';return;}
  if(U.indexOf('|')>=0){$('lerr').textContent='usuário não pode ter |';return;}
  $('lerr').textContent='…';
  api('/api/login',{u:U,p:P,novo:!!novo})
  .then(function(j){
   if(j&&j.ok){localStorage.moneyai=U+'|'+P;boot();}
   else{$('lerr').textContent=(j&&j.err)?j.err:'erro';}
  }).catch(function(){$('lerr').textContent='falha de conexão';});
 }catch(e){$('lerr').textContent='ERRO: '+e;}
}
function loadLib(){
 return new Promise(function(res){
  if(window.LightweightCharts||libLoaded){libLoaded=true;res();return;}
  var s=document.createElement('script');
  s.src='https://unpkg.com/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js';
  s.onload=function(){libLoaded=true;res();};
  s.onerror=function(){res();};
  document.getElementsByTagName('head')[0].appendChild(s);
 });
}
function openChart(){
 loadLib().then(function(){
  return fetch('/api/symbols').then(function(r){return r.json();});
 }).then(function(j){
  var sel=$('chSel');
  sel.innerHTML='';
  (j.symbols||[]).forEach(function(s){
   var o=document.createElement('option');
   o.value=s;o.textContent=s;sel.appendChild(o);
  });
  drawChart();
 });
}
function drawChart(){
 var sym=$('chSel').value||'BTCUSDT';
 $('chMsg').textContent='carregando…';
 fetch('/api/chart?symbol='+encodeURIComponent(sym)+'&u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P))
 .then(function(r){return r.json();})
 .then(function(j){
  if(ch1){ch1.remove();ch2.remove();ch1=null;ch2=null;}
  if(!window.LightweightCharts||!j||!j.candles||!j.candles.length){$('chMsg').textContent='aguardando dados… (até 30s)';return;}
  var last=j.candles[j.candles.length-1];
  $('chMsg').textContent=sym+' · '+j.candles.length+' velas · RSI '+(last.rsi==null?'—':fmt(last.rsi,1));
  var dark={layout:{background:{color:'#081226'},textColor:'#9fb2d8'},grid:{vertLines:{color:'#13213c'},horzLines:{color:'#13213c'}},rightPriceScale:{borderColor:'#1b2b4d'},timeScale:{borderColor:'#1b2b4d'}};
  ch1=LightweightCharts.createChart($('chartMain'),Object.assign({height:260,timeScale:{timeVisible:true}},dark));
  cs1=ch1.addCandlestickSeries({upColor:'#00ffa3',downColor:'#ff5b6e',wickUpColor:'#00b36b',wickDownColor:'#b23848',borderVisible:false});
  var data=j.candles.map(function(c){return {time:Math.floor(c.time/1000),open:c.open,high:c.high,low:c.low,close:c.close};});
  cs1.setData(data);
  ch2=LightweightCharts.createChart($('chartRsi'),Object.assign({height:120},dark));
  rsr=ch2.addLineSeries({color:'#00e5ff',lineWidth:2});
  rsr.setData(j.candles.filter(function(c){return c.rsi!=null;}).map(function(c){return {time:Math.floor(c.time/1000),value:c.rsi};}));
  ch1.timeScale().fitContent();
  ch2.timeScale().fitContent();
  var times=data.map(function(x){return x.time;});
  var mk=[];
  (j.events||[]).forEach(function(e){
   if(e.type!=='buy'&&e.type!=='partial'&&e.type!=='stop'){return;}
   var t=Math.floor(e.t/1000),at=times[0],i;
   for(i=times.length-1;i>=0;i--){if(times[i]<=t){at=times[i];break;}}
   var sTxt=(e.pnl==null)?'':((e.pnl>=0?' +':' ')+e.pnl+'%');
   if(e.type==='buy'){mk.push({time:at,position:'belowBar',shape:'arrowUp',color:'#00ffa3',text:'BUY'});}
   else if(e.type==='partial'){mk.push({time:at,position:'aboveBar',shape:'circle',color:'#ffb300',text:'50%'});}
   else{
    var cor=(e.pnl==null||e.pnl>=0)?'#39ffa3':'#ff5b6e';
    var txt=(e.pnl==null||e.pnl>=0)?'WIN':'LOSS';
    mk.push({time:at,position:'aboveBar',shape:'arrowDown',color:cor,text:txt+sTxt});
   }
  });
  cs1.setMarkers(mk);
  ch1.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(r&&ch2){ch2.timeScale().setVisibleLogicalRange(r);}});
  ch2.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(r&&ch1){ch1.timeScale().setVisibleLogicalRange(r);}});
 }).catch(function(){});
}
document.addEventListener('DOMContentLoaded',function(){
 $('bLog').onclick=function(){lgin(false);};
 $('bNew').onclick=function(){lgin(true);};
 $('btnOut').onclick=function(){localStorage.removeItem('moneyai');location.reload();};
 $('btnRun').onclick=toggleRun;
 $('bSave').onclick=saveCfg;
 $('bRefresh').onclick=drawChart;
 $('chSel').onchange=drawChart;
 $('lu').onkeydown=function(e){if(e.key==='Enter'){lgin(false);}};
 $('lp').onkeydown=function(e){if(e.key==='Enter'){lgin(false);}};
 var nb=document.querySelectorAll('nav button');
 for(var i=0;i<nb.length;i++){
  nb[i].onclick=function(){
   var t=this.getAttribute('data-t');
   for(var k=0;k<nb.length;k++){nb[k].classList.remove('on');}
   this.classList.add('on');
   var tbs=document.querySelectorAll('.tab');
   for(var m=0;m<tbs.length;m++){tbs[m].classList.remove('on');}
   $('tab-'+t).classList.add('on');
   if(t==='grafico'){openChart();}
  };
 }
 $('posTb').addEventListener('click',function(e){
  if(e.target&&e.target.tagName==='BUTTON'){closeP(e.target.getAttribute('data-sym'));}
 });
 var sv=(localStorage.moneyai||'').split('|');
 if(sv.length===2&&sv[0]&&sv[1]){U=sv[0];P=sv[1];boot();}
 $('verTag').textContent='v9.0 · javascript OK';
});
</script></body></html>`;

// ═══════════ BLOCO 4 — SERVIDOR HTTP + ROTAS ═══════════
const http=require('http');
const PORT=process.env.PORT||3000;
var SYSLOG=[];
function slog(m){var l='['+new Date().toLocaleTimeString('pt-BR')+'] '+m;SYSLOG.push(l);if(SYSLOG.length>80){SYSLOG=SYSLOG.slice(-80);}console.log(l);}
function clean(s){return String(s==null?'':s).replace(/[^\w.-]/g,'').slice(0,24);}
function cleansym(s){return String(s==null?'':s).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);}
function json(res,code,obj){try{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}catch(e){}}
function bad(res,msg){json(res,401,{err:msg});}
function rerr(res,msg){json(res,500,{err:msg});}
function rdBody(req){
 return new Promise(function(r){
  var b='';
  req.on('data',function(c){b+=c;if(b.length>64000){req.destroy();r({});}});
  req.on('end',function(){try{r(JSON.parse(b||'{}'));}catch(e){r({});}});
  req.on('error',function(){r({});});
 });
}
function users(){return (DB&&DB.users)?DB.users:{};}
function u2s(us){
 us.cfg=us.cfg||defCfg();
 if(!Array.isArray(us.pos)){us.pos=[];}
 us.trades=us.trades||[];
 us.stats=us.stats||{w:0,l:0,usdt:0};
 us.logs=us.logs||[];
 us.events=us.events||[];
 return us;
}
function num(v,def){v=+v;return (v==null||isNaN(v)||v<=0)?def:v;}
function auth(u,p){var us=users()[u];return (u&&p&&us&&us.p===p)?u2s(us):null;}
function modCfg(us,c){
 var g=u2s(us).cfg;
 g.m15=c.m15?1:0;
 g.rsiPeriod=num(c.rsiPeriod,9);
 g.rsiBuy=num(c.rsiBuy,32);
 g.rsiPartial=num(c.rsiPartial,38);
 g.rsiTarget=num(c.rsiTarget,48);
 g.maxPos=Math.max(1,Math.min(6,num(c.maxPos,3)));
 g.tradeValue=num(c.tradeValue,50);
 g.stopWickPct=num(c.stopWickPct,0.5);
 g.maxTradesDay=num(c.maxTradesDay,12);
 g.hourStart=Math.max(0,Math.min(23,num(c.hourStart,7)));
 g.hourEnd=Math.max(1,Math.min(24,num(c.hourEnd,22)));
 g.timeStopBars=Math.max(1,Math.min(10,num(c.timeStopBars,2)));
 g.lossStreak=num(c.lossStreak,3);
 g.coolDownMin=num(c.coolDownMin,60);
 return g;
}
function snap(us){
 var pos=(us.pos||[]).map(function(p){
  var now=p.now||((MKT[p.sym]&&MKT[p.sym].price)||p.entry)||0;
  var pnl=(now&&p.entry)?((now-p.entry)/p.entry*100):null;
  return {sym:p.sym,qty:p.qty,entry:p.entry,stop:p.stop,now:now,pnl:pnl};
 });
 var mktArr=[];
 SYMBOLS.forEach(function(s){
  if(MKT[s]){mktArr.push({sym:s,price:MKT[s].price,rsi:MKT[s].rsi});}
 });
 return {cfg:us.cfg,bal:us.bal||0,eq:(us.eq!=null?us.eq:(us.bal||0)),stats:us.stats,pos:pos,trades:(us.trades||[]).slice().reverse().slice(0,20),mkt:mktArr,pause:us.pause||0,run:!!us.run,logs:(us.logs||[]).slice(-30),sys:SYSLOG.slice(-30)};
}
async function chartData(us,sym){
 var cd=[];
 try{cd=await getCandles(sym);}catch(e){cd=[];}
 if(!cd||!cd.length){cd=(CANDLES[sym]&&CANDLES[sym].data)||[];}
 var candles=[];
 for(var i=0;i<cd.length&&candles.length<500;i++){
  var c=cd[i];
  if(!c||!c.time){continue;}
  candles.push({time:c.time,open:c.open,high:c.high,low:c.low,close:c.close,rsi:null});
 }
 var per=+(((us&&us.cfg&&us.cfg.rsiPeriod)||9));
 if(candles.length>per){
  var rs=rsiCalc(candles.map(function(c){return c.close;}),per);
  for(var k=0;k<candles.length;k++){candles[k].rsi=rs[k];}
 }
 var evs=[];
 ((us&&us.events)||[]).forEach(function(e){
  if(e.sym&&e.sym!==sym){return;}
  evs.push({t:e.t||0,type:e.type,pnl:e.pnl});
 });
 return {candles:candles.slice(-500),events:evs.slice(-200)};
}
const srv=http.createServer(function(req,res){
 var answered=false;
 function OK(o){if(!answered){answered=true;json(res,200,o);}}
 function NOK(m){if(!answered){answered=true;bad(res,m);}}
 function FAIL(m){if(!answered){answered=true;rerr(res,m);}}
 var tid=setTimeout(function(){FAIL('timeout');},9000);
 function FIN(fn){
  rdBody(req).then(function(b){
   var out;
   try{out=fn(b);}catch(e){FAIL('erro: '+e);return;}
   OK(out);
  });
 }
 try{
  var q=new URL(req.url,'http://localhost');
  var path=q.pathname;
  var u=clean(q.searchParams.get('u'));
  var p=q.searchParams.get('p')||'';
  if(path==='/'||path==='/index.html'){clearTimeout(tid);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(PAGE);return;}
  if(path==='/favicon.ico'){clearTimeout(tid);res.writeHead(204);res.end();return;}
  if(path==='/api/symbols'){OK({symbols:SYMBOLS.slice()});return;}
  if(path==='/api/chart'){
   var sym=cleansym(q.searchParams.get('symbol'))||'BTCUSDT';
   chartData(auth(u,p),sym).then(function(j){OK(j);}).catch(function(){OK({candles:[],events:[]});});
   return;
  }
  if(path==='/api/new'){
   var nu=clean(q.searchParams.get('u'));
   var np=q.searchParams.get('p')||'';
   if(!nu||nu.length<2){NOK('usuario invalido');return;}
   if(users()[nu]){NOK('usuario ja existe');return;}
   if(String(np).length<4){NOK('senha invalida');return;}
   users()[nu]=u2s({p:String(np),bal:300,eq:300,run:false,pause:0});
   save();slog('conta criada: '+nu);OK({ok:true});return;
  }
  if(path==='/api/check'){
   var uu=clean(q.searchParams.get('u'));
   var al1=users()[uu];
   OK({user:uu,existe:!!al1,senhaOK:!!(al1&&al1.p===(q.searchParams.get('p')||'')),contas:Object.keys(users()).length});
   return;
  }
  if(path==='/api/login'){
   FIN(function(o){
    var lu=clean(o.u);
    var lp=String(o.p==null?'':o.p);
    if(!lu||lu.length<2){return {ok:false,err:'usuario invalido'};}
    if(lp.length<4){return {ok:false,err:'senha invalida'};}
    if(o.novo&&!users()[lu]){
     users()[lu]=u2s({p:lp,bal:300,eq:300,run:false,pause:0});
     save();slog('conta criada (login): '+lu);return {ok:true};
    }
    var al2=users()[lu];
    if(!al2||al2.p!==lp){slog('negado: '+lu);return {ok:false,err:'usuario ou senha errados'};}
    slog('login ok: '+lu);return {ok:true};
   });
   return;
  }
  var us=auth(u,p);
  if(!us){NOK('auth');return;}
  if(path==='/api/state'){OK(snap(us));return;}
  if(path==='/api/run'){
   FIN(function(o){us.run=!!o.on;log(us,us.run?'INICIADO':'PARADO');save();slog(u+(us.run?' iniciou':' parou')+' o robo');return {ok:true};});
   return;
  }
  if(path==='/api/cfg'){
   FIN(function(o){modCfg(us,o||{});save();log(us,'config salva');return {ok:true};});
   return;
  }
  if(path==='/api/close'){
   FIN(function(o){closePos(u,cleansym(o.sym));return {ok:true};});
   return;
  }
  FAIL('rota invalida');
 }catch(e){FAIL('erro: '+e);}
});
srv.listen(PORT,'0.0.0.0',function(){slog('MoneyAI no ar - porta '+PORT);});
process.on('uncaughtException',function(e){slog('nao crashei: '+e);});
process.on('unhandledRejection',function(e){slog('rejection: '+e);});
// 🏁 FIM DO ARQUIVO
