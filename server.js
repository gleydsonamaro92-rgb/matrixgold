// MoneyAI v9.1 — correções: clearTimeout + login aceita GET + cliente com fallback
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
  for(var i=0;i<j.length;i++){data.push(kparse(j[i]);}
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
   <circle cx="9" cy="36" r="3.2" fill="#00e5ff"/><circle cx="16" cy="24" r="3.2" fill="#00e5ff"/><circle cx="24" cy="31" r="3.2" fill="#00ffa3">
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
function \$(id){return document.getElementById(id);}
function fmt(n,d){return (n==null)?'—':(+n).toFixed((d==null)?2:d);}
function hhmm(t){return new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
function api(p,o){return fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o||{})}).then(function(r){return r.json();});}
window.onerror=function(m){var e=\$('lerr');if(e){e.textContent='ERRO JS: '+m;}return false;};
function boot(){\$('login').style.display='none';\$('app').style.display='block';poll();setInterval(poll,10000);}
function fail(m){localStorage.removeItem('moneyai');\$('app').style.display='none';\$('login').style.display='flex';\$('lerr').textContent=m;}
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
 \$('stStatus').textContent=state.run?'RODANDO':'PARADO';
 \$('stStatus').className='pill'+(state.run?' on':'');
 \$('btnRun').textContent=state.run?'PARAR':'INICIAR';
 \$('kSaldo').textContent=fmt(state.bal)+' U';
 \$('kEq').textContent=fmt(state.eq)+' U';
 var pnl=state.stats.usdt||0;
 \$('kPnl').textContent=(pnl>=0?'+':'')+fmt(pnl)+' U';
 \$('kPnl').className=pnl>=0?'g':'r';
 \$('kPos').textContent=state.pos.length+' / '+state.stats.w+'W '+state.stats.l+'L';
 if(state.pause&&state.pause>Date.now()){\$('kPause').textContent='freio ativo até '+hhmm(state.pause);}
 else{\$('kPause').textContent='janela '+cfg.hourStart+'h às '+cfg.hourEnd+'h';}
 var mrows='<tr><th>Par</th><th>Preço</th><th>RSI</th></tr>';
 state.mkt.forEach(function(m){
  mrows+='<tr><td>'+m.sym+'</td><td>'+fmt(m.price,4)+'</td><td>'+(m.rsi==null?'—':fmt(m.rsi,1))+'</td></tr>';
 });
 \$('mktTb').innerHTML='<table>'+mrows+'</table>';
 var hist=state.trades.map(function(t){return '<span class="'+(t.pnl>=0?'g':'r')+'">'+t.sym+' '+(t.pnl>=0?'+':'')+fmt(t.pnl)+'% '+t.reason+'</span>';});
 \$('hHist').innerHTML=hist.join('<br>')||'—';
 var pt='<tr><th>Par</th><th>Qtd</th><th>Ent.</th><th>Agora</th><th>Stop</th><th>PnL</th><th></th></tr>';
 state.pos.forEach(function(p){
  pt+='<tr><td>'+p.sym+'</td><td>'+fmt(p.qty,4)+'</td><td>'+fmt(p.entry,4)+'</td><td>'+fmt(p.now,4)+'</td><td>'+fmt(p.stop,4)+'</td><td class="'+(p.pnl>=0?'g':'r')+'">'+(p.pnl==null?'—':(p.pnl>=0?'+':'')+fmt(p.pnl)+'%')+'</td><td><button data-sym="'+p.sym+'">fechar</button></td></tr>';
 });
 \$('posTb').innerHTML='<table>'+pt+'</table>';
 \$('logsMe').textContent=(state.logs||[]).join(NL)||'—';
 \$('logsSys').textContent=(state.sys||[]).join(NL)||'—';
 if(\$('tab-cfg').classList.contains('on')&&!cfgOn){
  cfgOn=true;
  \$('c15').checked=!!cfg.m15;\$('cPer').value=cfg.rsiPeriod;\$('cBuy').value=cfg.rsiBuy;
  \$('cParc').value=cfg.rsiPartial;\$('cTgt').value=cfg.rsiTarget;\$('cMax').value=cfg.maxPos;
  \$('cVal').value=cfg.tradeValue;\$('cWick').value=cfg.stopWickPct;\$('cDay').value=cfg.maxTradesDay;
  \$('cTStop').value=cfg.timeStopBars;\$('cLoss').value=cfg.lossStreak;\$('cCool').value=cfg.coolDownMin;
  \$('cHStart').value=cfg.hourStart;\$('cHEnd').value=cfg.hourEnd;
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
 api('/api/cfg?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{m15:\$('c15').checked?1:0,rsiPeriod:+\$('\u0070rimeiro'){ },rsiPeriod:+\$('\u0020'.trim()||'cPer').value});
}
function saveCfg2(){
 api('/api/cfg?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{m15:\$('c15').checked?1:0,rsiPeriod:+\$('\u0027')||0,rsiPeriod:+\$('cPer').asFloat});
}
</script>
</body>
</html>
`;
