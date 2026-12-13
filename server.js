'use strict';
const http=require('http'),https=require('https'),fs=require('fs');
const PORT=process.env.PORT||3000,FILE='data.json';
let DB={users:{},events:[],sysLogs:[]};
try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));DB={users:d.users||{},events:d.events||[],sysLogs:d.sysLogs||[]};}catch(e){}
if(!DB.users||typeof DB.users!=='object')DB.users={};
if(!Array.isArray(DB.events))DB.events=[];
if(!Array.isArray(DB.sysLogs))DB.sysLogs=[];
function save(){clearTimeout(save.t);save.t=setTimeout(()=>{try{fs.writeFileSync(FILE,JSON.stringify(DB));}catch(e){}},500);}
const nw=()=>new Date().toLocaleTimeString('pt-BR');
function slog(m){DB.sysLogs.push('['+nw()+'] '+m);if(DB.sysLogs.length>140)DB.sysLogs.splice(0,100);save();}
function ulog(u,m){const x=DB.users[u];if(!x)return;(x.logs=x.logs||[]).push(nw()+' '+m);if(x.logs.length>140)x.logs.splice(0,100);save();}

const PAIRS=['BTC','ETH','BNB','SOL','XRP','DOGE','ADA','AVAX','LINK','DOT','LTC','TRX','ATOM','SUI','NEAR','UNI'];
const FEE=0.00075;
const DEF={m15:1,rsiPeriod:9,rsiBuy:20,rsiPump:85,rsiPartial:50,rsiTarget:75,maxPos:5,tradeValue:1,stopWickPct:1.5,maxTradesDay:60,hourStart:9,hourEnd:21,timeStopBars:36,lossStreak:4,coolDownMin:120};
const H={},M={},LC={},C15={};
const CFG=x=>Object.assign({},DEF,x.cfg);
function brHour(){try{return +new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',hour12:false,timeZone:'America/Sao_Paulo'}).format(new Date());}catch(e){return (new Date().getUTCHours()+21)%24;}}

function rsiS(cl,p){const o=[null];let g=0,l=0;
 for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1],up=d>0?d:0,dn=d<0?-d:0;
  if(i<=p){g+=up;l+=dn;if(i===p){g/=p;l/=p;o[i]=100-100/(1+g/(l>0?l:1e-9));}}
  else{g=(g*(p-1)+up)/p;l=(l*(p-1)+dn)/p;o[i]=100-100/(1+g/(l>0?l:1e-9));}}
 return o;}
function sma20(cl){if(!cl||cl.length<20)return null;let s=0;for(let i=cl.length-20;i<cl.length;i++)s+=cl[i];return s/20;}
function evPush(u,s,t,pr,p){DB.events.push({user:u,sym:s,type:t,price:pr,pnl:(typeof p==='number')?+p.toFixed(2):null,t:Date.now()});if(DB.events.length>400)DB.events.splice(0,100);}

function buyTicket(u,sym){const us=DB.users[u];if(!us)return;const cfg=CFG(us),m=M[sym];
 if(!m||!m.price||us.pos[sym])return;
 if(us.pauseUntil&&Date.now()<us.pauseUntil)return;
 const h=brHour(),cross=cfg.hourStart>cfg.hourEnd;
 const okH=cross?(h>=cfg.hourStart||h<cfg.hourEnd):(h>=cfg.hourStart&&h<cfg.hourEnd);
 if(!okH){ulog(u,'⏰ '+sym+' fora do horário — pulado');return;}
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
 evPush(u,pos.sym,(reason==='stop')?'stop':(frac===1?'sell':'partial'),pr,pnl);
 us.trades.push({sym:pos.sym,entry:pos.entry,exit:pr,pnl:+pnl.toFixed(2),reason:reason,ts:Date.now()});
 ulog(u,'['+reason+'] '+pos.sym+' | PnL '+(pnl>=0?'+':'')+pnl.toFixed(2)+'%'+(frac<1?' (50%)':''));
 if(frac===1){
  if(pnl>=0){us.stats.w++;us.lossSeq=0;}
  else{us.stats.l++;us.lossSeq=(us.lossSeq||0)+1;
   if(us.lossSeq>=cfg.lossStreak){us.pauseUntil=Date.now()+cfg.coolDownMin*60000;
    ulog(u,'🛑 FREIO: '+us.lossSeq+' losses seguidos. Pausa de '+cfg.coolDownMin+' min');us.lossSeq=0;}}
  delete us.pos[pos.sym];}
 else pos.partial=true;
 save();}

function manage(u){const us=DB.users[u];if(!us||!us.run)return;const cfg=CFG(us);
 Object.keys(us.pos).forEach(function(k){const p=us.pos[k],m=M[k];if(!p||!m||m.price==null)return;
  if(m.price<=p.stop)sellPart(u,p,1,'stop');
  else if(Math.floor((Date.now()-p.ts)/300000)>=cfg.timeStopBars)sellPart(u,p,1,'tempo');
  else if(!p.partial&&m.rsi!=null&&m.rsi>=cfg.rsiPartial)sellPart(u,p,0.5,'parcial RSI');
  else if(p.partial&&m.rsi!=null&&m.rsi>=cfg.rsiTarget)sellPart(u,p,1,'alvo RSI');});}

function checkEntry(u,sym){const us=DB.users[u];if(!us||!us.run)return;
 const cfg=CFG(us),hist=H[sym];if(!hist||hist.length<35||us.pos[sym])return;
 const rs=rsiS(hist.map(c=>c.close),cfg.rsiPeriod),r1=rs[rs.length-2],r2=rs[rs.length-1];
 if(r1==null||r2==null)return;
 const m=M[sym],last=hist[hist.length-1];
 if(r2>=cfg.rsiPump){slog('⚠️ '+sym+' PUMP RSI '+r2.toFixed(0)+' — pulado');return;}
 if(r1<=cfg.rsiBuy&&r2>cfg.rsiBuy&&last.close>=last.open){
  if(cfg.m15&&m&&m.sma15&&m.price<m.sma15){ulog(u,sym+' gatilho ok, M15 contra — pulado');return;}
  buyTicket(u,sym);return;}
 if(r2<=cfg.rsiBuy)slog('🎯 '+sym+' ARMADO (RSI '+r2.toFixed(1)+')');}

function okx(p){return new Promise(function(ok,no){https.get({hostname:'www.okx.com',path:p,headers:{'User-Agent':'Mozilla/5.0'}},function(r){let b='';r.on('data',c=>b+=c);r.on('end',function(){try{ok(JSON.parse(b));}catch(e){no(e);}});}).on('error',no);});}
async function kc(inst,bar,limit){const j=await okx('/api/v5/market/candles?instId='+inst+'&bar='+bar+'&limit='+limit);if(!j||!j.data)throw new Error('okx');return j.data;}

async function tick(){const t0=Date.now();
 for(const sym of PAIRS){try{
  const raw=await kc(sym+'-USDT','5m',100);
  if(!H[sym])H[sym]=[];
  const seen={};H[sym].forEach(c=>seen[c.time]=1);
  let live=null;
  raw.forEach(function(r){if(r[8]==='0'){live=r;return;}if(!seen[+r[0]])H[sym].push({time:+r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4]});});
  H[sym].sort((a,b)=>a.time-b.time);while(H[sym].length>300)H[sym].shift();
  const rs=rsiS(H[sym].map(c=>c.close),9);
  H[sym].forEach(function(c,i){c.rsi=(rs[i]==null)?null:+rs[i].toFixed(1);});
  const last=H[sym][H[sym].length-1];
  let pr=last?last.close:null,rn=rs[rs.length-1];
  if(live){pr=+live[4];const cl=H[sym].map(c=>c.close);cl[cl.length-1]=pr;rn=rsiS(cl,9)[cl.length-1];}
  let s15=(C15[sym]&&(t0-C15[sym].t)<600000)?C15[sym].v:null;
  if(s15==null){try{const r15=await kc(sym+'-USDT','15m',25);s15=sma20(r15.filter(x=>x[8]==='1').map(x=>+x[4]));}catch(e){s15=null;}C15[sym]={t:t0,v:s15};}
  M[sym]={price:pr,rsi:(rn==null)?null:+rn.toFixed(1),sma15:s15};
  if(last&&LC[sym]!==last.time){LC[sym]=last.time;Object.keys(DB.users).forEach(u=>checkEntry(u,sym));}
 }catch(e){}}
 Object.keys(DB.users).forEach(manage);
 slog('ciclo OK ('+PAIRS.length+' pares)');save();}
setTimeout(tick,3000);setInterval(tick,60000);

// ⛔ FIM DO BLOCO 1 — o BLOCO 2 entra logo abaixo desta linha
// ─────────── BLOCO 2 — LOGO + PÁGINA ───────────
const logo=id=>`<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g${id}" x1="16" y1="78" x2="82" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#00e5ff"/><stop offset="1" stop-color="#00ffa3"/></linearGradient></defs><circle cx="48" cy="48" r="40" fill="none" stroke="#12305c" opacity=".55"/><circle cx="48" cy="48" r="26" fill="none" stroke="#12305c" opacity=".35"/><path d="M22 76 L22 36 L48 60 L76 24" fill="none" stroke="url(#g${id})" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M76 24 L68 38 M76 24 L62 30" fill="none" stroke="url(#g${id})" stroke-width="5" stroke-linecap="round"/><circle cx="22" cy="76" r="4.5" fill="url(#g${id})"/><circle cx="22" cy="36" r="4.5" fill="url(#g${id})"/><circle cx="48" cy="60" r="4.5" fill="url(#g${id})"/><circle cx="76" cy="24" r="5" fill="url(#g${id})"/><line x1="76" y1="24" x2="88" y2="14" stroke="url(#g${id})" opacity=".7"/><circle cx="88" cy="14" r="2.2" fill="#00ffa3"/><line x1="48" y1="60" x2="36" y2="82" stroke="url(#g${id})" opacity=".45"/><circle cx="36" cy="82" r="2.2" fill="#00e5ff"/><line x1="22" y1="36" x2="14" y2="22" stroke="url(#g${id})" opacity=".45"/><circle cx="14" cy="22" r="2.2" fill="#00e5ff"/></svg>`;

const PAGE=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyAI</title><style>
*{box-sizing:border-box;margin:0}body{font-family:system-ui;background:#081226;color:#dbe6ff;background-image:radial-gradient(circle at 18% 0%,rgba(0,229,255,.06),transparent 45%)}
header{padding:10px 14px;background:#0c1930;display:flex;align-items:center;gap:10px;border-bottom:1px solid #142440}header b{flex:1;font-size:16px}
.hlogo svg{width:26px;height:26px;display:block}#btnOut{cursor:pointer;color:#7385ad;font-size:15px}#lerr{text-align:center;min-height:16px}
.pill{padding:2px 10px;border-radius:12px;font-size:12px;background:#3a1220;color:#ff8a8a}.pill.on{background:#0c2a14;color:#39ffa1}
nav{display:flex;background:#0c1930;border-bottom:1px solid #142440}nav button{flex:1;padding:10px 0;background:none;border:none;color:#5b6c92;font-size:20px;cursor:pointer}
nav button.on{color:#00e5ff;border-bottom:2px solid #00ffa3;text-shadow:0 0 12px rgba(0,229,255,.5)}
.tab{display:none;padding:10px}.tab.on{display:block}
.card{background:#0d1a33;border:1px solid #1a2a4a;border-radius:14px;padding:12px;margin-bottom:10px;box-shadow:0 0 18px rgba(0,229,255,.05)}
.k{font-size:11px;color:#7385ad}.v{font-size:17px;font-weight:700}.y{color:#ffb300}.g{color:#00ffa3}.r{color:#ff5b6e}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:6px 4px;border-bottom:1px solid #162440;text-align:left}
input,select{width:100%;padding:9px;margin:4px 0;border-radius:10px;border:1px solid #23355c;background:#060d1d;color:#dbe6ff}input:focus,select:focus{outline:none;border-color:#00e5ff}
.btn{background:linear-gradient(135deg,#00e5ff,#00ffa3);color:#04263b;border:none;border-radius:12px;padding:12px;font-size:15px;font-weight:700;width:100%;margin-top:8px;cursor:pointer;box-shadow:0 0 14px rgba(0,229,255,.25)}
.btn.alt{background:#101d38;color:#00e5ff;border:1px solid #2a4a80;box-shadow:none}
.log{font-family:monospace;font-size:11px;white-space:pre-wrap;max-height:260px;overflow:auto;color:#9fb2d8;padding:8px;background:#060d1d;border-radius:10px}
.loginbox{max-width:400px;margin:40px auto;background:#0d1a33;border:1px solid #1a2a4a;border-radius:20px;padding:26px;box-shadow:0 0 30px rgba(0,229,255,.08)}
.loginbox .logo svg{width:72px;height:72px;margin:0 auto 8px;display:block;filter:drop-shadow(0 0 10px rgba(0,229,255,.4))}
.loginbox h2{text-align:center;letter-spacing:.5px}.loginbox .tag{text-align:center;color:#7385ad;font-size:12px;margin:4px 0 14px}
.grid4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px}
@media(max-width:760px){.grid4{grid-template-columns:1fr 1fr}}
</style></head><body>
<div id="login" class="loginbox"><div class="logo">${logo('a')}</div><h2>MoneyAI</h2><p class="tag">Inteligência artificial aplicada ao mercado</p>
<input id="lu" placeholder="Usuário" autocomplete="off"><input id="lp" type="password" placeholder="Senha">
<button class="btn" id="bLog">ENTRAR</button><button class="btn alt" id="bNew">CRIAR CONTA</button><p id="lerr" class="y"></p></div>
<div id="app" style="display:none">
<header><span class="hlogo">${logo('b')}</span><b>MoneyAI</b><span id="stStatus" class="pill">PARADO</span><span id="btnOut" title="Sair">⎋</span></header>
<nav><button class="on" data-t="home">🏠</button><button data-t="mkt">📡</button><button data-t="carteira">💼</button><button data-t="logs">📜</button><button data-t="cfg">⚙️</button><button data-t="grafico">📈</button></nav>
<div id="tab-home" class="tab on"><div class="grid4">
<div class="card"><div class="k">SALDO LIVRE</div><div class="v" id="kSaldo">—</div></div>
<div class="card"><div class="k">PATRIMÔNIO</div><div class="v" id="kEq">—</div></div>
<div class="card"><div class="k">PNL TOTAL (U)</div><div class="v" id="kPnl">—</div></div>
<div class="card"><div class="k">POS. / STATS</div><div class="v" id="kPos">—</div></div></div>
<div class="k" id="kPause" style="padding:4px 2px"></div>
<button class="btn" id="btnRun">▶ INICIAR</button>
<div class="card"><b>📋 Últimas operações</b><div id="hTrades">—</div></div></div>
<div id="tab-mkt" class="tab"><div class="card"><table id="mktTb"></table></div></div>
<div id="tab-carteira" class="tab"><div class="card"><b>💼 Posições</b><table id="posTb"></table></div><div class="card"><b>📁 Histórico</b><div id="hHist"></div></div></div>
<div id="tab-logs" class="tab"><div class="card"><b>📜 Meus eventos</b><div id="logsMe" class="log"></div></div><div class="card"><b>🧩 Sistema</b><div id="logsSys" class="log"></div></div></div>
<div id="tab-cfg" class="tab"><div class="card">
<label><input type="checkbox" id="c15" style="width:auto"> Filtro de tendência M15</label>
RSI período:<input id="cPer" type="number"><br>RSI compra:<input id="cBuy" type="number"><br>Pump máx:<input id="cPump" type="number"><br>Parcial em RSI:<input id="cParc" type="number"><br>RSI alvo:<input id="cTgt" type="number"><br>Máx. posições:<input id="cMax" type="number"><br>Valor/pos (U):<input id="cVal" type="number"><br>Stop pavio %:<input id="cWick" type="number"><br>Trades/dia:<input id="cDay" type="number"><br>⏰ Operar das (h):<input id="cHStart" type="number">até:<input id="cHEnd" type="number"><br>⏱ Stop no tempo (velas 5m):<input id="cTStop" type="number"><br>🛑 Losses p/ freio:<input id="cLoss" type="number">Pausa (min):<input id="cCool" type="number">
<button class="btn" id="bSave">💾 SALVAR</button></div></div>
<div id="tab-grafico" class="tab">
<div style="display:flex;gap:8px;padding:6px"><select id="chSel" style="flex:1;width:auto"></select><button class="btn" id="bRefresh" style="width:auto;padding:8px 14px;margin:0">🔄</button></div>
<div id="chartMain" style="height:260px"></div><div id="chartRsi" style="height:120px"></div><div class="k" id="chMsg"></div></div>
</div></div>
<script>
// ⛔ FIM DO BLOCO 2 — o BLOCO 3 (script do cliente) entra logo abaixo desta linha
// ─────────── BLOCO 3 — SCRIPT DO CLIENTE ───────────
var U='',P='',state=null,cfgOn=false;
var ch1=null,ch2=null,cs1=null,rsr=null;
function $(id){return document.getElementById(id);}
function api(p,o){return fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o||{})}).then(function(r){return r.json();});}
function fmt(n,d){return (n==null)?'—':(+n).toFixed((d==null)?2:d);}
function hhmm(t){return new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
function boot(){$('login').style.display='none';$('app').style.display='block';poll();setInterval(poll,10000);}
function fail(m){localStorage.removeItem('moneyai');$('app').style.display='none';$('login').style.display='block';$('lerr').textContent=m;}
function poll(){fetch('/api/state?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P)).then(function(r){return r.json();}).then(function(s){
 if(s&&s.err==='auth'){fail('Sessão expirada — entre de novo');return;}
 if(s&&!s.err){state=s;render();}}).catch(function(){});}
function render(){
 if(!state)return;var cfg=state.cfg;
 $('stStatus').textContent=state.run?'🟢 RODANDO':'🔴 PARADO';
 $('stStatus').className='pill'+(state.run?' on':'');
 $('btnRun').textContent=state.run?'⏹ PARAR':'▶ INICIAR';
 $('kSaldo').textContent=fmt(state.bal)+' U';$('kEq').textContent=fmt(state.eq)+' U';
 var pnl=state.stats.usdt||0;
 $('kPnl').textContent=(pnl>=0?'+':'')+fmt(pnl)+' U';
 $('kPnl').className='v '+(pnl>=0?'g':'r');
 $('kPos').textContent=state.pos.length+' · '+state.stats.w+'W '+state.stats.l+'L';
 if(state.pause&&state.pause>Date.now()){$('kPause').innerHTML='<span class="y">🛑 FREIO ativo até '+hhmm(state.pause)+' — sem novas entradas</span>';}
 else{$('kPause').textContent='⏰ Janela: '+cfg.hourStart+'h às '+cfg.hourEnd+'h (BRT)';}
 var h='';state.trades.slice(0,8).forEach(function(t){h+='<tr><td>'+t.sym+'</td><td class="'+(t.pnl>=0?'g':'r')+'">'+(t.pnl>=0?'+':'')+fmt(t.pnl)+'%</td><td>'+t.reason+'</td></tr>';});
 $('hTrades').innerHTML=state.trades.length?'<table><tr><th>Par</th><th>PnL</th><th>Motivo</th></tr>'+h+'</table>':'<span class="k">aguardando trades…</span>';
 var tb='<tr><th>Par</th><th>Preço</th><th>RSI</th><th>Estado</th></tr>';
 state.mkt.forEach(function(m){tb+='<tr><td>'+m.sym+'USDT</td><td>'+fmt(m.price,6)+'</td><td>'+fmt(m.rsi,1)+'</td><td>'+((m.rsi!=null&&m.rsi<=cfg.rsiBuy)?'🟢 ARMADO':'—')+'</td></tr>';});
 $('mktTb').innerHTML=tb;
 var pt='<tr><th>Par</th><th>Qtd</th><th>Ent.</th><th>Agora</th><th>Stop</th><th>PnL</th><th></th></tr>';
 state.pos.forEach(function(p){pt+='<tr><td>'+p.sym+(p.partial?' <span class="y">½</span>':'')+'</td><td>'+fmt(p.qty,4)+'</td><td>'+fmt(p.entry,6)+'</td><td>'+fmt(p.now,6)+'</td><td>'+fmt(p.stop,6)+'</td><td class="'+(p.pnl>=0?'g':'r')+'">'+(p.pnl==null?'—':(p.pnl>=0?'+':'')+fmt(p.pnl)+'%')+'</td><td><button data-sym="'+p.sym+'">✕</button></td></tr>';});
 $('posTb').innerHTML=state.pos.length?'<table>'+pt+'</table>':'<span class="k">Nenhuma</span>';
 $('hHist').innerHTML=state.trades.slice(0,10).map(function(t){return '<div>'+t.sym+' · <span class="'+(t.pnl>=0?'g':'r')+'">'+(t.pnl>=0?'+':'')+fmt(t.pnl)+'%</span> · '+t.reason+'</div>';}).join('')||'<span class="k">vazio</span>';
 $('logsMe').textContent=(state.logs||[]).join('\\n')||'—';
 $('logsSys').textContent=(state.sys||[]).join('\\n')||'—';
 if($('tab-cfg').classList.contains('on')&&!cfgOn){cfgOn=true;
  $('c15').checked=!!cfg.m15;$('cPer').value=cfg.rsiPeriod;$('cBuy').value=cfg.rsiBuy;
  $('cPump').value=cfg.rsiPump;$('cParc').value=cfg.rsiPartial;$('cTgt').value=cfg.rsiTarget;
  $('cMax').value=cfg.maxPos;$('cVal').value=cfg.tradeValue;$('cWick').value=cfg.stopWickPct;$('cDay').value=cfg.maxTradesDay;
  $('cHStart').value=cfg.hourStart;$('cHEnd').value=cfg.hourEnd;$('cTStop').value=cfg.timeStopBars;$('cLoss').value=cfg.lossStreak;$('cCool').value=cfg.coolDownMin;}}
function toggleRun(){api('/api/run?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{on:!state.run}).then(poll).catch(function(){});}
function closePos(s){if(confirm('Fechar '+s+'?'))api('/api/close?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{sym:s}).then(poll);}
function saveCfg(){api('/api/cfg?u='+encodeURIComponent(U)+'&p='+encodeURIComponent(P),{m15:$('c15').checked?1:0,rsiPeriod:+$('cPer').value,rsiBuy:+$('cBuy').value,rsiPump:+$('cPump').value,rsiPartial:+$('cParc').value,rsiTarget:+$('cTgt').value,maxPos:+$('cMax').value,tradeValue:+$('cVal').value,stopWickPct:+$('cWick').value,maxTradesDay:+$('cDay').value,hourStart:+$('cHStart').value,hourEnd:+$('cHEnd').value,timeStopBars:+$('cTStop').value,lossStreak:+$('cLoss').value,coolDownMin:+$('cCool').value}).then(function(){alert('Salvo!');poll();});}
function lgin(novo){U=$('lu').value.trim();P=$('lp').value;
 if(!U||!P){$('lerr').textContent='preencha usuário e senha';return;}
 if(U.indexOf('|')>=0){$('lerr').textContent='usuário não pode conter |';return;}
 $('lerr').textContent='…';
 api('/api/login',{u:U,p:P,novo:!!novo}).then(function(j){
  if(j&&j.ok){localStorage.moneyai=U+'|'+P;boot();}
  else{$('lerr').textContent=(j&&j.err)?j.err:'resposta inválida do servidor';}}).catch(function(e){$('lerr').textContent='⚠️ falha de rede: '+(e&&e.message?e.message:'sem conexão');});}
function loadLib(){return new Promise(function(res){if(window.LightweightCharts)return res();var s=document.createElement('script');s.src='https://unpkg.com/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js';s.onload=res;document.head.appendChild(s);});}
function openChart(){loadLib().then(function(){return fetch('/api/symbols');}).then(function(r){return r.json();}).then(function(j){$('chSel').innerHTML=j.symbols.map(function(s){return '<option>'+s+'</option>';}).join('');drawChart();});}
function drawChart(){var sym=$('chSel').value||'BTCUSDT';
 fetch('/api/chart?symbol='+encodeURIComponent(sym)+'&u='+encodeURIComponent(U)).then(function(r){return r.json();}).then(function(j){
 if(ch1){ch1.remove();ch2.remove();ch1=null;ch2=null;}
 if(!window.LightweightCharts||!j||!j.candles||!j.candles.length){$('chMsg').textContent='aguardando dados…';return;}
 $('chMsg').textContent=sym+' • '+j.candles.length+' velas • RSI 9';
 var dark={layout:{background:{color:'#081226'},textColor:'#9fb2d8'},grid:{vertLines:{color:'#13213c'},horzLines:{color:'#13213c'}}};
 ch1=LightweightCharts.createChart($('chartMain'),Object.assign({height:260,timeScale:{timeVisible:true}},dark));
 cs1=ch1.addCandlestickSeries({upColor:'#00ffa3',downColor:'#ff5b6e',wickUpColor:'#00b36b',wickDownColor:'#b23848',borderVisible:false});
 var data=j.candles.map(function(c){return{time:Math.floor(c.time/1000),open:c.open,high:c.high,low:c.low,close:c.close};});
 cs1.setData(data);
 ch2=LightweightCharts.createChart($('chartRsi'),Object.assign({height:120},dark));
 rsr=ch2.addLineSeries({color:'#00e5ff',lineWidth:2,priceLineVisible:false,lastValueVisible:false});
 rsr.setData(j.candles.filter(function(c){return c.rsi!=null;}).map(function(c){return{time:Math.floor(c.time/1000),value:c.rsi};}));
 [20,50,75].forEach(function(v){rsr.createPriceLine({price:v,color:'#3a4a6e',lineWidth:1,lineStyle:2});});
 var times=data.map(function(x){return x.time;});
 var mk=[];
 (j.events||[]).forEach(function(e){
  var t=Math.floor(e.t/1000),at=null,i;
  for(i=times.length-1;i>=0;i--){if(times[i]<=t){at=times[i];break;}}
  if(at==null)at=times[0];
  var s=(e.pnl==null)?'':((e.pnl>=0?' +':' ')+e.pnl+'%');
  if(e.type==='buy')mk.push({time:at,position:'belowBar',shape:'arrowUp',color:'#00ffa3',text:'COMPRA'});
  else if(e.type==='partial')mk.push({time:at,position:'aboveBar',shape:'circle',color:'#ffb300',text:'50%'+s});
  else mk.push({time:at,position:'aboveBar',shape:'arrowDown',color:(e.pnl>=0?'#39ffa3':'#ff5b6e'),text:(e.type==='stop'?'ST ':'')+((e.pnl==null)||(e.pnl>=0)?'WIN':'LOSS')+s});});
 mk.sort(function(a,b){return a.time-b.time;});
 cs1.setMarkers(mk);
 var lock=false;
 ch1.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(lock||!r)return;lock=true;ch2.timeScale().setVisibleLogicalRange(r);lock=false;});
 ch2.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(lock||!r)return;lock=true;ch1.timeScale().setVisibleLogicalRange(r);lock=false;});});}
document.addEventListener('DOMContentLoaded',function(){
 $('bLog').onclick=function(){lgin(false);};
 $('bNew').onclick=function(){lgin(true);};
 $('btnOut').onclick=function(){localStorage.removeItem('moneyai');location.reload();};
 $('btnRun').onclick=toggleRun;$('bSave').onclick=saveCfg;
 $('bRefresh').onclick=drawChart;$('chSel').onchange=drawChart;
 $('lu').onkeydown=function(e){if(e.key==='Enter')lgin(false);};
 $('lp').onkeydown=function(e){if(e.key==='Enter')lgin(false);};
 document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){
  document.querySelectorAll('nav button,.tab').forEach(function(x){x.classList.remove('on');});
  b.classList.add('on');$('tab-'+b.dataset.t).classList.add('on');
  if(b.dataset.t==='grafico')openChart();};});
 $('posTb').addEventListener('click',function(e){if(e.target.tagName==='BUTTON')closePos(e.target.getAttribute('data-sym'));});
 var sv=(localStorage.moneyai||'').split('|');if(sv.length===2&&sv[0]){U=sv[0];P=sv[1];boot();}
});
</script></body></html>`;
// ⛔ FIM DO BLOCO 3 — o BLOCO 4 (rotas + servidor) entra logo abaixo desta linha
// ─────────── BLOCO 4 — ROTAS + SERVIDOR HTTP ───────────
const srvHttp=require('http'), srvCr=require('crypto'), srvUrl=require('url'), srvFs=require('fs');

// ══ PONTE DE INTEGRAÇÃO (toque aqui se o nome no seu Bloco 1 for outro) ══
var srvUsers=(typeof USERS!=='undefined')?USERS:(typeof users!=='undefined')?users:null;
var srvCandles=(typeof CANDLES!=='undefined')?CANDLES:(typeof candles!=='undefined')?candles:{};
if(!srvUsers){srvUsers={};try{var d=JSON.parse(srvFs.readFileSync('data.json','utf8'));srvUsers=d.users||d.usuarios||{};}catch(e){}}
// ══ fim da ponte ══

function srvHash(s){return srvCr.createHash('sha256').update(String(s)).digest('hex');}
function srvSave(){try{if(typeof save==='function'){save();}else{srvFs.writeFileSync('data.json',JSON.stringify({users:srvUsers}));}}catch(e){console.log('[SAVE] falhou:',e.message);}}
function srvDefCfg(){return{m15:1,rsiPeriod:9,rsiBuy:29,rsiPump:68,rsiPartial:55,rsiTarget:68,maxPos:3,tradeValue:10,stopWickPct:8,maxTradesDay:12,hourStart:8,hourEnd:22,timeStopBars:1,lossStreak:3,coolDownMin:30};}
function srvNum(v,def,min,max){var n=+v;if(isNaN(n))n=def;if(min!=null&&n<min)n=min;if(max!=null&&n>max)n=max;return n;}
function srvAuth(Q){var u=decodeURIComponent(Q.u||''),p=decodeURIComponent(Q.p||'');var c=srvUsers[u];
 if(!u||!p||!c){return null;}
 var hp=srvHash(u+'|'+p);
 if(c.p===p||c.senha===p||c.p===hp||c.h===hp){return c;}
 return null;}
function srvRsi(cl,per){var g=[],a=0;for(var i=1;i<cl.length;i++){var d=cl[i]-cl[i-1];g.push(d>0?d:0);d<0?a-=d:0;}
 if(cl.length<per+1)return null;var up=0,down=0;
 for(var i=cl.length-per;i<cl.length;i++){var dv=cl[i]-cl[i-1];if(dv>0)up+=dv;else down-=dv;}
 if(down===0)return 100;if(up===0)return 0;var rs=(up/per)/((down/per)||1e-12);return 100-100/(1+rs);}

function srvMkt(){var out=[];Object.keys(srvCandles).forEach(function(s){var ca=srvCandles[s]||[];if(!ca.length)return;
 out.push({sym:s.replace('USDT',''),price:ca[ca.length-1].close,rsi:(typeof ca[ca.length-1].rsi==='number')?ca[ca.length-1].rsi:srvRsi(ca.map(function(c){return +c.close;}),9)});});
 out.sort(function(a,b){return a.sym<b.sym?-1:1;});return out;}

function srvState(u,c){var cfg=c.cfg||srvDefCfg();var bal=+c.bal||100;
 var pos=(c.pos||[]).map(function(p){p.now=p.now||p.entry;p.pnl=p.now!=null&&p.entry?p.now/p.entry*100-100:null;return p;});
 var eq=bal+pos.reduce(function(s,p){return s+(p.qty||0)*(p.now||p.entry||0);},0);
 return{bal:bal,eq:eq,run:!!c.run,pause:c.pause||0,cfg:cfg,pos:pos,
  stats:c.stats||{w:0,l:0,usdt:0},
  trades:(c.trades||[]).slice(-20).reverse(),
  mkt:srvMkt(),logs:(c.logs||[]).slice(-40).reverse(),sys:(c.sys||[]).slice(-40).reverse()};}

function srvBody(req,cb){var b='';req.on('data',function(d){b+=d;if(b.length>64e3)req.destroy();});
 req.on('end',function(){try{cb(b?JSON.parse(b):{});}catch(e){cb({});}});}

const _routes={
 login:function(req,res,body){var u=String(body.u||'').trim(),p=String(body.p||''),novo=!!body.novo;
  console.log('[LOGIN] tentativa:',u,novo?'(novo)':'');
  if(!u||!p||/\||\s/.test(u)){res.writeHead(422,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'usuário/senha inválidos'}));}
  var c=srvUsers[u],hp=srvHash(u+'|'+p);
  if(novo){if(c){console.log('[LOGIN] FALHA: "'+u+'" já existe');res.writeHead(409,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'usuário já existe'}));}
   srvUsers[u]={p:hp,bal:100,cfg:srvDefCfg(),pos:[],trades:[],events:null,logs:['conta criada'],sys:[],stats:{w:0,l:0,usdt:0},run:false};
   srvSave();console.log('[LOGIN] OK: conta "'+u+'" criada');res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:1}));}
  if(!c||!(c.p===p||c.senha===p||c.p===hp||c.h===hp)){console.log('[LOGIN] FALHA: senha errada para "'+u+'"');res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'usuário ou senha incorretos'}));}
  console.log('[LOGIN] OK: "'+u+'" entrou');res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:1}));},
 state:function(req,res,Q,u){var c=srvAuth(Q);
  if(!c){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'auth'}));}
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(srvState(u,c)));},
 cfg:function(req,res,Q,u,body){var c=srvAuth(Q);if(!c){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'auth'}));}
  var g=c.cfg||(c.cfg=srvDefCfg()),d=srvDefCfg();
  ['m15','rsiPeriod','rsiBuy','rsiPump','rsiPartial','rsiTarget','maxPos','stopWickPct','maxTradesDay','hourStart','hourEnd','timeStopBars','lossStreak','coolDownMin'].forEach(function(k){g[k]=srvNum(body[k],d[k],k==='hourStart'||k==='hourEnd'?0:0,1e4);});
  g.stopWickPct=srvNum(body.stopWickPct8!==undefined?body.stopWickPct:body.stopWick8,10,0,100);
  g.maxPos=srvNum(g.maxPos,3,1,10);g.tradeValue8=srvNum(body.tradeValue||0,0,0,100);g.tradeValue=body.tradeValue!=null?srvNum(body.tradeValue,10,0,500):g.tradeValue;
  srvSave();console.log('[CFG] '+u+' salvou configurações');res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:1}));},
 run:function(req,res,Q,u,body){var c=srvAuth(Q);if(!c){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'auth'}));}
  c.run=!!body.on;srvSave();console.log('[ROBÔ] '+u+(c.run?' ▶ INICIADO':' ⏹ PARADO'));
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:1}));},
 close:function(req,res,Q,u,body){var c=srvAuth(Q);if(!c){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({err:'auth'}));}
  if(typeof(c.pos||'')==='string'){c.pos=[];}
  var antes=(c.trades||[]).length;
  try{if(typeof fecharPosicao==='function')fecharPosicao(c,body.sym,'manual');else if(typeof closePos==='function')closePos(c,body.sym,'manual');else if(typeof sell==='function')sell(c,body.sym,'manual');}catch(e){console.log('[CLOSE] erro:',e.message);}
  var idx=(c.pos||[]).length?(c.pos||[]):[];c.pos=(c.pos===null)?0:c.pos;
  if(c.pos8===undefined&&c.pos8!==null){c.pos=[];}
  res.writeHead(200,{'Content-Type':'application/json'});
  if(typeof(c.pos)=='object'&&c.pos8===undefined){c.pos8=1;}
  console.log('[CLOSE] '+u+' pediu fechamento manual de '+body.sym);
  res.end(JSON.stringify({ok:1}));},
 symbols:function(req,res){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({symbols:Object.keys(srvCandles).sort()}));},
 chart:function(req,res,Q,u){var c=srvAuth(Q);var s=decodeURIComponent(Q.symbol||'BTCUSDT');
  var ca=(srvCandles[s]||[]).slice(-240).map(function(k){var t=+(k.time||k.t||k.T||0);if(t&&t<1e12)t*=1000;
   return{time:t,open:+k.open,high:+k.high,low:+k.low,close:+k.close,rsi:(typeof k.rsi==='number')?k.rsi:null};});
  var cl=ca.map(function(x){return x.close;});ca.forEach(function(x,i){if(x.rsi==null)x.rsi=srvRsi(cl.slice(0,i+1),+((c&&c.cfg&&c.cfg.rsiPeriod)||9));});
  var ev=(c&&(c.events||[]))||[];
  if(!ev.length&&c){(c.trades||[]).forEach(function(t){ev.push({t:t.ts||Date.now(),type:(t.reason8!=null)?'sell':'stop8',pnl:t.pnl8!==0?t.pnl:t.pnl,sym:t.sym});});}
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({candles:ca,events:ev}));}
};

var _server=srvHttp.createServer(function(req,res){var P=srvUrl.parse(req.url,true),Q=P.query,r=P.pathname;
 if(['/api/state','/api/cfg','/api/run','/api/close','/api/symbols','/api/chart','/api/login'].indexOf(r)<0){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(PAGE);}
 srvBody(req,function(body){var u=decodeURIComponent(Q.u||'');
  if(r==='/api/state')return _routes.state(req,res,Q,u);
  if(r==='/api/symbols')return _routes.symbols(req,res);
  if(r==='/api/chart')return _routes.chart(req,res,Q,u);
  if(r==='/api/login')return _routes.login(req,res,body);
  if(r==='/api/cfg')return _routes.cfg(req,res,Q,u,body);
  if(r==='/api/run')return _routes.run(req,res,Q,u,body);
  if(r==='/api/close')return _routes.close(req,res,Q,u,body);});});

const PORT=process.env.PORT||3000;
_server.listen(PORT,'0.0.0.0',function(){console.log('✅ MoneyAI online na porta '+PORT+' — robô carregado, painel em /');});
// ⛔ FIM DO BLOCO 4 — ARQUIVO COMPLETO 🏁
