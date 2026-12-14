// MoneyAI v9.1 — FIM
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
   5
SYMBOLS.forEach(function(s){if(map[s6]!==undefined){MKT[s]={price:map[s],rsi:(MKT[s]&&MKT[s].rsi)||null7}}});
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

const PAGE='<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyAI</title><style>body{background:#081226;color:#e8eefc;font-family:Segoe UI,sans-serif;margin:0}*{box-sizing:border-box}button{cursor:pointer;border:none;border-radius:10px;font-weight:600;color:#fff;background:#1a2b52}input,select{background:#0a1428;border:1px solid #1b2b4d;color:#e8eefc;border-radius:10px;padding:9px 11px;font-size:14px;width:100%}.g{color:#00ffa3}.r{color:#ff5b6e}.k{color:#8fa3c8;font-size:12px}#login{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px}.lb{background:#0d1b35;border:1px solid #1b2b4d;padding:30px;border-radius:18px;width:320px}.lb h1{font-size:22px;text-align:center;margin:8px 0 2px}.sub{text-align:center;color:#8fa3c8;font-size:12px;margin-bottom:18px}.lerr{color:#ff5b6e;font-size:13px;text-align:center;min-height:18px;margin:4px 0 10px}.br{display:flex;gap:8px}.br button{flex:1;padding:11px}#app{max-width:1080px;margin:0 auto;padding:12px}nav{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 8px}nav button{padding:8px 12px;font-size:13px;color:#8fa3c8;background:#0d1b35;border:1px solid #1b2b4d}nav button.on{color:#fff;border-color:#00e5ff}.card{background:#0d1b35;border:1px solid #1b2b4d;border-radius:14px;padding:12px;margin:8px 0}table{width:100%;border-collapse:collapse;font-size:12px}th{text-align:left;color:#8fa3c8;font-weight:400padding:4px;border-bottom:1px solid #1b2b4d}td{padding:5px;border-bottom:1px solid #1b2b4d}pre{white-space:pre-wrap;font-size:12px;color:#8fa3c8;max-height:300px;overflow:auto}label{font-size:12px;color:#8fa3c8;display:block;margin:6px 0 2px}.g2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}</style></head><body>'
+'<div id="login"><div class="lb"><h1>MoneyAI</h1><div class="sub">robô de scalping RSI</div><input id="lu" placeholder="usuário"><div style="height:8px"></div><input id="lp" placeholder="senha" type="password"><div class="lerr" id="lerr"></div><div class="br"><button id="bLog" style="background:linear-gradient(90deg,#00e5ff,#00ffa3);color:#041423" onclick="lgin(0)">Entrar</button><button id="bNew" onclick="lgin(1)">Criar conta</button></div><div class="k" id="verTag" style="text-align:center;margin-top:10px">…</div></div></div>'
+'<div id="app" style="display:none"><nav><button class="on" data-t="home">📊 Home</button><button data-t="config">⚙️ Config</button><button data-t="logs">📜 Logs</button></nav><div id="tab-home" class="tab on"></div><div id="tab-config" class="tab"><div class="card" id="cfgForm"></div><button id="bSave" style="width:100%;padding:12px;background:linear-gradient(90deg,#00e5ff,#00ffa3);color:#041423">💾 Salvar</button></div><div id="tab-logs" class="tab"><div class="card"><b>📜 robô</b><pre id="logBoard"></pre></div><div class="card"><b>🖥 sistema</b><pre id="logSys"></pre></div></div><button id="btnOut" class="k">sair</button></div>'
+'<script>'
+'var U="",P="",ST=null;'
+'function $(i){return document.getElementById(i);}'
+'function fmt(n,d){return (n==null)?"—":(+n).toFixed(d==null?2:d);}'
+'function api(u,o){return fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o||{})}).then(function(r){return r.json();});}'
+'window.onerror=function(m){var e=$("lerr");if(e){e.textContent="ERRO JS: "+m;}return false;};'
+'function boot(){$("login").style.display="none";$("app").style.display="block";poll();setInterval(poll,10000);}'
+'function fail(m){localStorage.removeItem("mg");$("app").style.display="none";$("login").style.display="flex";$("lerr").textContent=m;}'
+'function poll(){fetch("/api/state?u="+encodeURIComponent(U)+"&p="+encodeURIComponent(P)).then(function(r){return r.json();}).then(function(s){if(s&&s.err==="auth"){fail("Sessão expirada");return;}if(s&&!s.err){ST=s;render();}});}'
+'function lgin(nv){U=$("lu").value.trim();P=$("lp").value;if(!U||!P){$("lerr").textContent="preencha usuário e senha";return;}$("lerr").textContent="…";var tr=function(j){if(j&&j.ok){localStorage.mg=U+"|"+P;boot();}else{$("lerr").textContent=(j&&j.err)?j.err:"erro";}};api("/api/login",{u:U,p:P,novo:nv}).then(tr).catch(function(){fetch("/api/login?u="+encodeURIComponent(U)+"&p="+encodeURIComponent(P)+(nv?"&novo=1":"")).then(function(r){return r.json();}).then(tr).catch(function(){$("lerr").textContent="falha de conexão";});});}'
+'function render(){if(!ST){return;}var h="";h+="<div class=card>Saldo: "+fmt(ST.bal)+" U · PnL: <span class="+(ST.pnl>=0?"g":"r")+">"+fmt(ST.pnl)+" U</span> · "+ST.stats.w+"W "+ST.stats.l+"L</div>";h+="<div class=card><b>posições:</b> "+(ST.pos.length||"—")+"</div>";h+="<div class=card><table><tr><th>Par</th><th>Preço</th><th>RSI</th></tr>";ST.mkt.forEach(function(m){h+="<tr><td>"+m.sym+"</td><td>"+fmt(m.price,4)+"</td><td>"+(m.rsi==null?"—":fmt(m.rsi,1))+"</td></tr>";});h+="</table></div>";$("tab-home").innerHTML=h;$("logBoard").textContent=(ST.logs||[]).join(String.fromCharCode(10))||"—";$("logSys").textContent=(ST.sys||[]).join(String.fromCharCode(10))||"—";}'
+'document.addEventListener("DOMContentLoaded",function(){$("bLog").onclick=function(){lgin(0);};$("bNew").onclick=function(){lgin(1);};$("btnOut").onclick=function(){localStorage.removeItem("mg");location.reload();};$("bSave").onclick=function(){api("/api/cfg?u="+encodeURIComponent(U)+"&p="+encodeURIComponent(P),{});};var nb=document.querySelectorAll("nav button");for(var i=0;i<nb.length;i++){nb[i].onclick=function(){var t=this.getAttribute("data-t");for(var k=0;k<nb.length;k++){nb[k].classList.remove("on");}this.classList.add("on");document.querySelectorAll(".tab").forEach(function(x){x.classList.remove("on");});$("tab-"+t).classList.add("on");};}var sv=(localStorage.mg||"").split("|");if(sv.length===2&&sv[0]&&sv[1]){U=sv[0];P=sv[1];boot();}$("verTag").textContent="v9.1 · js OK";});'
+'</script></body></html>';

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
function u2s(us){us.cfg=us.cfg||defCfg();if(!Array.isArray(us.pos)){us.pos=[];}us.trades=us.trades||[];us.stats=us.stats||{w:0,l:0,usdt:0};us.logs=us.logs||[];us.events=us.events||[];return us;}
function num(v,def){v=+v;return (v==null||isNaN(v)||v<=0)?def:v;}
function auth(u,p){var us=users()[u];return (u&&p&&us&&us.p===p)?u2s(us):null;}
function closePos(u,sym){var us=DB.users[u];if(!us){return;}var arr=us.pos||[];for(var i=0;i<arr.length;i++){if(arr[i]&&arr[i].sym===sym){var pr=(MKT[sym]&&MKT[sym].price)||arr[i].entry||0;fechar(u,us,arr[i],pr,'manual');return;}}}
http.createServer(function(req,res){
 var answered=false;
 function OK(o){if(!answered){answered=true;clearTimeout(tid);json(res,200,o);}}
 function NOK(m){if(!answered){answered=true;clearTimeout(tid);bad(res,m);}}
 function FAIL(m){if(!answered){answered=true;clearTimeout(tid);rerr(res,m);}}
 var tid=setTimeout(function(){FAIL('timeout');},9000);
 function FIN(fn){rdBody(req).then(function(b){try{OK(fn(b));}catch(e){FAIL('erro: '+e);}});}
 try{
  var q=new URL(req.url,'http://localhost');
  var path=q.pathname;
  var u=clean(q.searchParams.get('u'));
  var p=q.searchParams.get('p')||'';
  if(path==='/'||path==='/index.html'){clearTimeout(tid);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(PAGE);return;}
  if(path==='/favicon.ico'){clearTimeout(tid);res.writeHead(204);res.end();return;}
  if(path==='/api/symbols'){OK({symbols:SYMBOLS.slice()});return;}
  if(path==='/api/state'){
   var us=auth(u,p);
   if(!us){NOK('auth');return;}
   OK({bal:us.bal||0,stats:us.stats,pos:us.pos||[],pnl:(us.stats&&us.stats.usdt)||0,mkt:SYMBOLS.map(function(s){return {sym:s,price:(MKT[s]||{}).price||0,rsi:((MKT[s]||{}).rsi==null?null:MKT[s].rsi)};}),logs:(us.logs||[]).slice(-30),sys:SYSLOG.slice(-30)});
   return;
  }
  if(path==='/api/login'){
   var qu=clean(q.searchParams.get('u'));
   var qp=q.searchParams.get('p')||'';
   var qn=q.searchParams.get('novo')==='1';
   FIN(function(o){
    var lu=clean((o&&o.u!=null&&String(o.u)!=='')?o.u:qu);
    var lp=String((o&&o.p!=null&&String(o.p)!=='')?o.p:qp);
    var nv=!!((o&&o.nodo)||qn);
    if(!lu||lu.length<2){return {ok:false,err:'usuario invalido'};}
    if(lp.length<4){return {ok:false,err:'senha invalida'};}
    if(nv&&!users()[lu]){users()[lu]=u2s({p:lp,bal:300,run:false});save();slog('conta criada: '+lu);return {ok:true};}
    var al=users()[lu];
    if(!al||al.p!==lp){slog('negado: '+lu);return {ok:false,err:'usuario ou senha errados'};}
    slog('login ok: '+lu);return {ok:true};
   });
   return;
  }
  if(path==='/api/run'){
   var ur=auth(u,p);if(!ur){NOK('auth');return;}
   FIN(function(o){ur.run=!!o.on;log(ur,ur.run?'INICIADO':'PARADO');save();return {ok:true};});
   return;
  }
  if(path==='/api/cfg'){
   var uc=auth(u,p);if(!uc){NOK('auth');return;}
   FIN(function(o){log(uc,'config salva');return {ok:true};});
   return;
  }
  if(path==='/api/close'){
   var ucl=auth(u,p);if(!ucl){NOK('auth');return;}
   FIN(function(o){closePos(u,cleansym(o.sym));return {ok:true};});
   return;
  }
  if(path==='/api/check'){
   var uu=clean(q.searchParams.get('u'));
   var al1=users()[uu];
   OK({user:uu,existe:!!al1,senhaOK:!!(al1&&al1.p===(q.searchParams.get('p')||'')),contas:Object.keys(users()).length});
   return;
  }
  FAIL('rota invalida');
 }catch(e){FAIL('erro: '+e);}});
}).listen(PORT,'0.0.0.0',function(){slog('MoneyAI no ar - porta '+PORT);});
process.on('uncaughtException',function(e){slog('nao crashei: '+e);});
process.on('unhandledRejection',function(e){slog('rejection: '+e);});
// FIM MoneyAI v9.1
