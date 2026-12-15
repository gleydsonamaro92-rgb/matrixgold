'use strict';
const crypto = require('crypto');

// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — MOTOR DE TRADING (OKX + RSI)
// ...
// ═══════════════════════════════════════════════════════════
//  MoneyAI — server.js : BLOCO 1/4 — MOTOR DE TRADING (OKX + RSI)
//  v1.1 — msg de status atualiza a cada ciclo
// ═══════════════════════════════════════════════════════════
'use strict';
const crypto = require('crypto');

// ---------- CONFIG (variáveis de ambiente do Render) ----------
const CONFIG = {
  INST_ID:    process.env.OKX_INST || 'BTC-USDT',
  BAR:        process.env.OKX_BAR  || '15m',
  RSI_PERIOD: 14,
  RSI_VENDA:  70,   // RSI acima disso → fecha a posição
  RSI_COMPRA: 30,   // RSI abaixo disso → abre posição
  TRADE_USDT: Number(process.env.TRADE_USDT || 100),
  CICLO_MS:   Number(process.env.CICLO_MS  || 60000),
};

const OKX = {
  KEY:    process.env.OKX_API_KEY        || '',
  SECRET: process.env.OKX_API_SECRET     || '',
  PASS:   process.env.OKX_API_PASSPHRASE || '',
  BASE:   'https://www.okx.com',
};

const MODO_REAL = Boolean(OKX.KEY && OKX.SECRET && OKX.PASS);

// ---------- ESTADO GLOBAL (compartilhado com Bloco 4) ----------
const state = {
  botLigado: true,
  modoReal:  MODO_REAL,
  preco:     null,
  rsi:       null,
  posicao:   null,      // { entrada, qtd, abertura }
  realizado: 0,
  ciclos:    0,
  abertoEm:  Date.now(),
  ultimaMsg: 'inicializando…',
  Serie:     [],
};

const tradeHistory = [];  // { t, tipo:'BUY'|'SELL', preco, qtd, motivo, pnl }
const botLogs = [];       // { t, nivel, msg }

function log(nivel, msg) {
  botLogs.unshift({ t: Date.now(), nivel, msg });
  if (botLogs.length > 300) botLogs.length = 300;
  console.log(`[${nivel}] ${msg}`);
}

// ---------- INDICADOR: RSI (suavização de Wilder) ----------
function calculateRSI(closes, period = CONFIG.RSI_PERIOD) {
  if (!Array.isArray(closes) || closes.length < period + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d; else l -= d;
  }
  let medG = g / period, medL = l / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    medG = (medG * (period - 1) + Math.max(d, 0)) / period;
    medL = (medL * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (medL === 0) return 100;
  return 100 - 100 / (1 + medG / medL);
}

// ---------- OKX: candles (API pública, sem chave) ----------
async function fetchCandles(limit = 100) {
  const path = `/api/v5/market/candles?instId=${CONFIG.INST_ID}&bar=${CONFIG.BAR}&limit=${limit}`;
  const res = await fetch(OKX.BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.code !== '0' || !Array.isArray(json.data)) {
    throw new Error('OKX ' + json.code + ': ' + (json.msg || 'erro desconhecido'));
  }
  // OKX retorna do mais novo → mais antigo; invertemos
  return { closes: json.data.map(c => Number(c[4])).reverse() };
}

// ---------- OKX: requisição assinada (ordens reais) ----------
async function okxRequest(method, path, body = '') {
  const ts = new Date().toISOString();
  const pre = ts + method + path + body;
  const sign = crypto.createHmac('sha256', OKX.SECRET).update(pre).digest('base64');
  const res = await fetch(OKX.BASE + path, {
    method,
    headers: {
      'OK-ACCESS-KEY': OKX.KEY,
      'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': ts,
      'OK-ACCESS-PASSPHRASE': OKX.PASS,
      'Content-Type': 'application/json',
    },
    body: body || undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (json.code !== '0') throw new Error('OKX ordem: ' + (json.msg || json.code));
  return json;
}

async function enviarOrdemOKX(side, qtd) {
  return okxRequest('POST', '/api/v5/trade/order', JSON.stringify({
    instId: CONFIG.INST_ID,
    tdMode: 'cash',
    side,            // 'buy' | 'sell'
    ordType: 'market',
    sz: String(qtd),
  }));
}

// ---------- REGISTRO DE TRADES ----------
function registrarTrade(tipo, preco, qtd, motivo, pnl) {
  tradeHistory.unshift({ t: Date.now(), tipo, preco, qtd, motivo, pnl: pnl === undefined ? null : pnl });
  if (tradeHistory.length > 200) tradeHistory.length = 200;
}

// ---------- ABRIR / FECHAR POSIÇÃO ----------
async function abrirPosicao(preco) {
  const qtd = CONFIG.TRADE_USDT / preco;
  if (MODO_REAL) await enviarOrdemOKX('buy', qtd);
  state.posicao = { entrada: preco, qtd, abertura: Date.now() };
  registrarTrade('BUY', preco, qtd, `RSI ${state.rsi} ≤ ${CONFIG.RSI_COMPRA}`);
  state.ultimaMsg = `Compra de ${CONFIG.TRADE_USDT} USDT executada @ ${preco}`;
  log('TRADE', `COMPRA ${qtd.toFixed(8)} ${CONFIG.INST_ID} @ ${preco} (RSI ${state.rsi.toFixed(1)})`);
}

async function fecharPosicao(preco, motivo) {
  const p = state.posicao;
  const pnl = (preco - p.entrada) * p.qtd;
  if (MODO_REAL) await enviarOrdemOKX('sell', p.qtd);
  state.posicao = null;
  state.realizado += pnl;
  registrarTrade('SELL', preco, p.qtd, motivo, pnl);
  state.ultimaMsg = `Venda executada: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USDT (${motivo})`;
  log('TRADE', `VENDA @ ${preco} — resultado ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USDT (${motivo})`);
}

// ---------- MOTOR PRINCIPAL (ciclo de decisão) ----------
let engineTimer = null;

async function engineCycle() {
  if (!state.botLigado) return;
  try {
    const { closes } = await fetchCandles();
    const preco = closes[closes.length - 1];
    const rsi = calculateRSI(closes);
    state.preco = preco;
    state.rsi = rsi;
    state.ciclos++;
    state.Serie.push({ t: Date.now(), preco, rsi });
    if (state.Serie.length > 240) state.Serie.shift();
    if (rsi === null) { log('WARN', 'Candles insuficientes para RSI'); return; }

    // ⭐ v1.1 — mensagem viva de status (a cada ciclo)
    state.ultimaMsg = state.posicao
      ? `Em posição @ ${state.posicao.entrada} — vende com RSI ≥ ${CONFIG.RSI_VENDA}`
      : `Vigilando: compra quando RSI ≤ ${CONFIG.RSI_COMPRA} · RSI atual ${rsi.toFixed(1)}`;

    if (state.posicao) {
      if (rsi >= CONFIG.RSI_VENDA) await fecharPosicao(preco, `RSI ${rsi.toFixed(1)} ≥ ${CONFIG.RSI_VENDA}`);
    } else if (rsi <= CONFIG.RSI_COMPRA) {
      await abrirPosicao(preco);
    }
  } catch (e) {
    log('ERRO', e.message);
  }
}

function startEngine() {
  if (engineTimer) return;
  engineCycle();
  engineTimer = setInterval(engineCycle, CONFIG.CICLO_MS);
  log('INFO', `Motor iniciado — ${CONFIG.INST_ID} ${CONFIG.BAR} | modo ${MODO_REAL ? 'REAL (ordens na OKX)' : 'SIMULADO (papel)'}`);
}

// ═══════════ FIM DO BLOCO 1/4 ═══════════
// → Cole o BLOCO 2/4 EXATAMENTE ABAIXO desta linha.
// MoneyAI v11 - BLOCO 2/3 (OKX + historico p/ grafico)
function fechar(u,us,p,preco,motivo){
 var i=(us.pos||[]).indexOf(p);
 if(i<0){return;}
 us.pos.splice(i,1);
 var pnl=p.entry?((preco-p.entry)/p.entry*100):0;
 us.bal=(us.bal||0)+p.qty*preco;
 us.trades=us.trades||[];
 us.trades.push({sym:p.sym,pnl:+pnl.toFixed(2),reason:motivo,ts:Date.now(),entry:p.entry,exit:+preco,entryTs:p.t||Date.now()});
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
 us.events.push({t:Date.now(),type:'stop',pnl:+pnl.toFixed(2),sym:p.sym,exit:+preco});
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
async function tick(){
 try{
  var j=await jget('https://aws.okx.com/api/v5/market/tickers?instType=SPOT');
  if(j&&j.data&&Array.isArray(j.data)){
   var map={};
   j.data.forEach(function(t){map[t.instId]=+t.last;});
   SYMBOLS.forEach(function(s){if(map[s]!==undefined){MKT[s]={price:map[s],rsi:(MKT[s]&&MKT[s].rsi)||null};}});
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
    if(p.entry&&m.price<p.entry*(1-cfg.stopPct/100)){fechar(names[ui],us,p,m.price,'stop');continue;}
    if(p.t&&Date.now()-p.t>=cfg.timeStopBars*60000){fechar(names[ui],us,p,m.price,'tempo');continue;}
   }
   var hora=new Date().getHours();
   var janela=(cfg.hourStart<=cfg.hourEnd)?(hora>=cfg.hourStart&&hora<cfg.hourEnd):(hora>=cfg.hourStart||hora<cfg.hourEnd);
   if(us.pause&&us.pause>Date.now()){janela=false;}
   if(!janela||(us.pos||[]).length>=cfg.maxPos||tradesHoje(us)>=cfg.maxTradesDay){continue;}
   for(var sj=0;sj<SYMBOLS.length;sj++){
    var s2=SYMBOLS[sj];
    var ocupado=false;
    var pp=us.pos||[];
    for(var k=0;k<pp.length;k++){if(pp[k]&&pp[k].sym===s2){ocupado=true;break;}}
    if(ocupado){continue;}
    var m2=MKT[s2];
    if(!m2||m2.rsi==null){continue;}
    if(m2.rsi<=cfg.rsiBuy){
     var q=cfg.tradeValue/m2.price;
     us.pos=(us.pos||[]).concat([{sym:s2,qty:+q.toFixed(6),entry:m2.price,now:m2.price,t:Date.now(),partial:false}]);
     us.events=us.events||[];
     us.events.push({t:Date.now(),type:'buy',sym:s2,price:m2.price});
     log(us,'compra '+s2+' RSI '+Math.round(m2.rsi)+' @ '+m2.price);
     break;
    }
   }
  }
  save();
 }catch(e){}
}
// === FIM BLOCO 2/3 ===
// MoneyAI v10 - BLOCO 3/3
const express=require('express');
var app=express();
app.use(express.json());
app.use(express.static('public'));
function tk(){return Date.now().toString(36)+Math.random().toString(36).slice(2,10);}
var SESS={};
function auth(req,res,next){
 var t=(req.headers['x-token']||(req.query&&req.query.tk))||'';
 var u=SESS[t];
 if(!u){return res.status(401).json({ok:false,err:'nao autenticado'});}
 req.user=u;
 next();
}
app.post('/api/register',function(req,res){
 try{
  var u=String((req.body&&req.body.user)||'').trim().toLowerCase();
  var p=String((req.body&&req.body.pass)||'');
  if(u.length<3||p.length<3){return res.json({ok:false,err:'usuario e senha: minimo 3 caracteres'});}
  if(u.length>30||p.length>60){return res.json({ok:false,err:'muito longo'});}
  if(DB.users[u]){return res.json({ok:false,err:'usuario ja existe'});}
  DB.users[u]={pass:p,bal:10000,pos:[],trades:[],logs:[],stats:{w:0,l:0,usdt:0},run:false,cfg:defCfg()};
  var t=tk();DB.users[u].tk=t;SESS[t]=u;
  save();
  res.json({ok:true,token:t});
 }catch(e){res.json({ok:false,err:'erro interno'});}
});
app.post('/api/login',function(req,res){
 try{
  var u=String((req.body&&req.body.user)||'').trim().toLowerCase();
  var p=String((req.body&&req.body.pass)||'');
  var us=DB.users[u];
  if(!us||us.pass!==p){return res.json({ok:false,err:'usuario ou senha invalidos'});}
  var t=tk();us.tk=t;SESS[t]=u;
  save();
  res.json({ok:true,token:t});
 }catch(e){res.json({ok:false,err:'erro interno'});}
});
app.get('/api/data',auth,function(req,res){
 var us=DB.users[req.user];
 res.json({ok:true,user:req.user,bal:us.bal||0,pos:us.pos||[],trades:(us.trades||[]).slice(-50).reverse(),logs:(us.logs||[]).slice(-30).reverse(),cfg:us.cfg||defCfg(),run:!!us.run,stats:us.stats||{w:0,l:0,usdt:0},mkt:MKT,pause:us.pause||0,now:Date.now()});
});
app.post('/api/action',auth,function(req,res){
 var us=DB.users[req.user];
 var a=req.body&&req.body.action;
 if(a==='start'){us.run=true;log(us,'robo iniciado');}
 else if(a==='stop'){us.run=false;log(us,'robo parado');}
 else if(a==='close'){closePos(req.user,String((req.body&&req.body.sym)||'').toUpperCase());}
 else if(a==='reset'){us.bal=10000;us.pos=[];us.trades=[];us.stats={w:0,l:0,usdt:0};us.pause=0;us.lossSeq=0;log(us,'conta resetada');}
 else{return res.json({ok:false,err:'acao invalida'});}
 save();
 res.json({ok:true});
});
app.post('/api/cfg',auth,function(req,res){
 var us=DB.users[req.user];
 var c=defCfg();
 var b=req.body||{};
 ['rsiPeriod','rsiBuy','rsiPartial','rsiTarget','maxPos','tradeValue','stopPct','maxTradesDay','hourStart','hourEnd','timeStopBars','lossStreak','coolDownMin'].forEach(function(k){
  if(b[k]!==undefined&&b[k]!==null&&isFinite(+b[k])){c[k]=+b[k];}
 });
 c.rsiPeriod=Math.max(2,Math.min(30,c.rsiPeriod|0));
 c.rsiBuy=Math.max(5,Math.min(45,c.rsiBuy));
 c.rsiPartial=Math.max(10,Math.min(60,c.rsiPartial));
 c.rsiTarget=Math.max(30,Math.min(80,c.rsiTarget));
 c.maxPos=Math.max(1,Math.min(10,c.maxPos|0));
 c.tradeValue=Math.max(10,c.tradeValue);
 c.stopPct=Math.max(0.1,Math.min(10,c.stopPct));
 c.maxTradesDay=Math.max(1,Math.min(200,c.maxTradesDay|0));
 us.cfg=c;
 save();
 res.json({ok:true});
});
// MoneyAI v11.4 - diagnostico
app.get('/ping',function(req,res){
 var p={};SYMBOLS.forEach(function(s){p[s]=(MKT[s]&&MKT[s].price)||null;});
 res.json({ok:true,uptime_min:+(process.uptime()/60).toFixed(1),prices:p});
});
app.get('/api/health',function(req,res){
 var out={uptime_min:+(process.uptime()/60).toFixed(1),prices:{},okx_http:null,okx_len:null,okx_err:null,candles_n:null};
 SYMBOLS.forEach(function(s){out.prices[s]=(MKT[s]&&MKT[s].price)||null;});
 fetch('https://www.okx.com/api/v5/market/tickers?instType=SPOT')
 .then(function(r){out.okx_http=r.status;return r.text();})
 .then(function(t){
  out.okx_len=t.length;
  return getCandles('BTC-USDT');
 })
 .then(function(cd){out.candles_n=(cd&&cd.length)||0;res.json(out);})
 .catch(function(e){out.okx_err=String((e&&e.message)||e);res.json(out);});
});
// MoneyAI v12 - AI Core
function aiRsi(cl,per){
 if(cl.length<=per){return null;}
 var g=0,l=0,d,ag,al;
 for(var i=1;i<=per;i++){d=cl[i]-cl[i-1];if(d>0){g+=d;}else{l-=d;}}
 ag=g/per;al=l/per;
 for(i=per+1;i<cl.length;i++){d=cl[i]-cl[i-1];ag=(ag*(per-1)+(d>0?d:0))/per;al=(al*(per-1)+(d<0?-d:0))/per;}
 return 100-100/(1+ag/(al+1e-9));
}
var AICache={};
function aiSym(sym){
 var now=Date.now();
 if(AICache[sym]&&now-AICache[sym].t<30000){return Promise.resolve(AICache[sym].cd);}
 return getCandles(sym).then(function(cd){AICache[sym]={t:now,cd:cd};return cd;});
}
function aiCalc(cd){
 if(!cd||cd.length<50){return null;}
 var n=cd.length,cl=[],i;
 for(i=0;i<n;i++){cl.push(cd[i].close);}
 var last=cl[n-1];
 var rsi=aiRsi(cl.slice(-80),7);
 var chg3=(last/cl[n-4]-1)*100;
 var chg10=(last/cl[n-11]-1)*100;
 var red=0;
 for(i=n-1;i>=(n-4);i--){if(cd[i].close<cd[i].open){red++;}}
 var bounce=(cd[n-1].close>cd[n-1].open)?1:0;
 var s=0;
 s+=35*Math.max(0,(60-Math.min(60,rsi))/40);
 s+=25*Math.max(0,-chg3/1.2);
 s+=20*Math.max(0,-chg10/3);
 s+=10*Math.min(3,red)/3;
 s+=10*bounce;
 return {score:Math.min(100,Math.round(s)),rsi:+(rsi==null?0:rsi).toFixed(1),chg3:+chg3.toFixed(2),chg10:+chg10.toFixed(2),red:red};
}
function aiAll(){
 var arr=[];
 return Promise.all(SYMBOLS.map(function(s){
  return aiSym(s).then(function(cd){
   var c=aiCalc(cd);
   if(c){c.sym=s;arr.push(c);}
  });
 })).then(function(){
  arr.sort(function(a,b){return b.score-a.score;});
  return arr;
 });
}
app.get('/api/ai/status',auth,function(req,res){
 aiAll().then(function(a){
  res.json({ok:true,items:a});
 });
});
app.post('/api/ai/toggle',auth,function(req,res){
 var us=DB.users[req.user];
 if(!us){return res.json({ok:false});}
 us.ai=!(us&&us.ai);
 save();
 res.json({ok:true,on:!!us.ai});
});
var aiCooldown={};
function aiManage(us,now){
 (us.pos||[]).forEach(function(p){
  if(!p.ai){return;}
  var pr=(MKT[p.sym]&&MKT[p.sym].price)||p.entry;
  p.now=pr;
  var chg=(pr/p.entry-1)*100;
  var age=(now-p.t)/60000;
  if(chg<=-0.5||chg>=0.7||age>=4){
   var pnl=(pr-p.entry)*p.qty;
   if(!us.trades){us.trades=[];}
   us.trades.push({sym:p.sym,entry:p.entry,exit:pr,qty:p.qty,pnl:+pnl.toFixed(4),ts:Date.now(),entryTs:p.t,reason:chg>=0.7?'alvo IA':'stop IA'});
   us.pos=(us.pos||[]).filter(function(x){return x!==p;});
   aiCooldown[p.sym]=Date.now();
   log(us,'IA fechou '+p.sym+' ('+(chg>=0.7?'WIN':'LOSS')+' '+chg.toFixed(2)+'%)');
  }
 });
}
function aiOpen(us,scores){
 var userPos=us.pos||[];
 if(userPos.length>=4){return;}
 for(var i=0;i<userPos.length;i++){
  for(var k=i+1;k<userPos.length;k++){
   if(userPos[i].sym===userPos[k].sym){return;}
  }
 }
 if(!us.bal||us.bal<60){return;}
 var now=Date.now();
 if(aiCooldown._lastTrade&&now-aiCooldown._lastTrade<30000){return;}
 var cand=null,j;
 for(j=0;j<scores.length;j++){
  if(scores[j].score>=78&&scores[j].rsi<=58&&!(aiCooldown[scores[j].sym]&&now-aiCooldown[scores[j].sym]<60000)){
   cand=scores[j];break;
  }
 }
 if(!cand){return;}
 var pr=(MKT[cand.sym]&&MKT[cand.sym].price)||0;
 if(!pr){return;}
 var usdt=Math.min(50,us.bal*0.1);
 var q=usdt/pr;
 us.pos=userPos.concat([{sym:cand.sym,qty:+q.toFixed(6),entry:pr,now:pr,t:Date.now(),partial:false,ai:true}]);
 us.events=us.events||[];
 us.events.push({t:Date.now(),type:'buy',sym:cand.sym,price:pr});
 log(us,'IA comprou '+cand.sym+' @ '+pr+' (score '+cand.score+')');
 aiCooldown._lastTrade=now;
}
setInterval(function(){
 var now=Date.now();
 Object.keys(DB.users).forEach(function(u){
  var us=DB.users[u];
  if(!us||!(us.pos)&&!us.trades){return;}
  if(us&&us.ai){
   aiManage(us,now);
   aiAll().then(function(s){
    aiOpen(us,scores2arrFix(scores));
    save();
   });
  }
 });
 if(Object.keys(DB.users).length){
  save();
 }
 function scores2arrFix(s){return s;}
},15000);
app.get('/api/candles',auth,function(req,res){
 var sym=String((req.query&&req.query.sym)||'BTC-USDT').toUpperCase();
 if(SYMBOLS.indexOf(sym)<0){return res.json({ok:false,err:'par invalido'});}
 getCandles(sym).then(function(cd){
  var us=DB.users[req.user];
  var trs=[],evs=[];
  if(us&&us.trades){trs=us.trades.filter(function(t){return t.sym===sym;}).slice(-40);}
  if(us&&us.events){evs=us.events.filter(function(e){return e.sym===sym;}).slice(-60);}
  res.json({ok:true,sym:sym,candles:cd.slice(-120),trades:trs,events:evs});
 });
});
app.use(function(req,res){res.status(404).send('MoneyAI v10');});
app.listen(PORT(),'0.0.0.0',function(){console.log('MoneyAI no ar - porta '+(process.env.PORT||3000));});
function PORT(){return process.env.PORT||3000;}
setInterval(function(){tick();},20000);
tick();
process.on('uncaughtException',function(e){console.log('nao crashei: '+e);});
process.on('unhandledRejection',function(e){console.log('rejection: '+e);});
// FIM MoneyAI v10
