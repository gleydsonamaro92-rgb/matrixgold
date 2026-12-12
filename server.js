// MATRIXGOLD CYBER 7.2 CLEAN
const express=require('express');
const crypto=require('crypto');
const fs=require('fs');
const app=express();
app.use(express.json());
app.use(express.urlencoded({extended:true}));
const PORT=process.env.PORT||3000;
const HOST='https://api.binance.com';
const DIR=__dirname+'/data';
if(!fs.existsSync(DIR))fs.mkdirSync(DIR);
const ARQ=DIR+'/config.json';
const BASE={apiKey:'',apiSecret:'',pin:'',modo:'simulacao',melhor:true,intervalo:'15m',pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,stopPercent:3,posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[],ops:[]};
let cfg;
try{cfg=JSON.parse(fs.readFileSync(ARQ,'utf8'));}catch(e){cfg={};}
for(const k in BASE)if(cfg[k]===undefined)cfg[k]=JSON.parse(JSON.stringify(BASE[k]));
if(!cfg.pares.length)cfg.pares=BASE.pares;
if(!cfg.ops)cfg.ops=[];
const BOOT=Date.now();
const TZ={timeZone:'America/Sao_Paulo'};
function salvar(){try{fs.writeFileSync(ARQ,JSON.stringify(cfg));}catch(e){}}
function log(txt){cfg.hist.unshift({t:Date.now(),txt:String(txt).slice(0,140)});if(cfg.hist.length>80)cfg.hist.pop();salvar();console.log(txt);}
async function get(url,met,heads){const r=await fetch(url,{method:met||'GET',headers:heads||{}});const tx=await r.text();let j;try{j=JSON.parse(tx);}catch(e){throw new Error('resposta invalida');}if(!r.ok)throw new Error('Binance: '+(j.msg||r.status));return j;}
async function api(met,cam,params){params=params||{};params.timestamp=Date.now();params.recvWindow=20000;const q=new URLSearchParams(params).toString();const sg=crypto.createHmac('sha256',cfg.apiSecret).update(q).digest('hex');return get(HOST+cam+'?'+q+'&signature='+sg,met,{'X-MBX-APIKEY':cfg.apiKey});}
function calcRSI(c,p){if(!c||c.length<p+1)return null;let g=0,l=0;for(let i=1;i<=p;i++){const d=c[i]-c[i-1];if(d>=0)g+=d;else l-=d;}let ag=g/p,al=l/p;for(let i=p+1;i<c.length;i++){const d=c[i]-c[i-1];ag=(ag*(p-1)+(d>0?d:0))/p;al=(al*(p-1)+(d<0?-d:0))/p;}if(al===0)return 100;return 100-100/(1+ag/al);}
function mgGet(s){if(!cfg.mg[s])cfg.mg[s]={esc:false};return cfg.mg[s];}
function mgFim(s,pnl,eraEsc){const m=mgGet(s);if(pnl>=0)m.esc=false;else m.esc=eraEsc?false:true;salvar();}
async function abrir(s,preco){if(cfg.posicoes[s])return;const base=Number(cfg.valorOperacao)||1;const m=mgGet(s);const val=m.esc?base*2:base;
if(cfg.modo==='real'){if(val<10){log('Valor '+val+' abaixo do minimo de 10 USDT. Pulando '+s);return;}
const o=await api('POST','/api/v3/order',{symbol:s,side:'BUY',type:'MARKET',quoteOrderQty:val});
const q=parseFloat(o.executedQty);const tot=parseFloat(o.cummulativeQuoteQty);
if(!q||!tot)throw new Error('ordem sem execucao');
cfg.posicoes[s]={qty:q,preco:tot/q,valor:tot,esc:m.esc};}
else{if(cfg.saldoSim<val){log('Saldo insuficiente para '+s);return;}
cfg.saldoSim=cfg.saldoSim-val;cfg.posicoes[s]={qty:val/preco,preco:preco,valor:val,esc:m.esc};}
salvar();log('ENTRADA '+s+' de '+val.toFixed(2)+' USDT @ '+cfg.posicoes[s].preco.toFixed(4)+(m.esc?' [RECUPERACAO]':''));}
async function fechar(s,preco){const p=cfg.posicoes[s];if(!p)return;const eraEsc=!!p.esc;let pnl=0;
if(cfg.modo==='real'){const inf=await get(HOST+'/api/v3/exchangeInfo?symbol='+s);
let step='1';for(const f of inf.symbols[0].filters)if(f.filterType==='LOT_SIZE')step=f.stepSize;
const sv=parseFloat(step);const cs=(String(step).split('.')[1]||'').length;
const q=parseFloat((Math.floor(p.qty/sv)*sv).toFixed(cs));
if(q<sv){delete cfg.posicoes[s];salvar();log('Quantidade muito baixa em '+s);return;}
const o=await api('POST','/api/v3/order',{symbol:s,side:'SELL',type:'MARKET',quantity:q});
pnl=parseFloat(o.cummulativeQuoteQty)-Number(p.valor);}
else{const rec=p.qty*preco;cfg.saldoSim=cfg.saldoSim+rec;pnl=rec-Number(p.valor);}
delete cfg.posicoes[s];
if(pnl>=0)cfg.stats.w++;else cfg.stats.l++;
cfg.stats.pnl=(Number(cfg.stats.pnl)||0)+pnl;
cfg.ops.push({t:Date.now(),s:s,pnl:pnl,saldo:Number(cfg.saldoSim)});
if(cfg.ops.length>200)cfg.ops.shift();
mgFim(s,pnl,eraEsc);salvar();
log((pnl>=0?'WIN ':'LOSS ')+s+' '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT');}
const KC={};
async function klines(s){const n=Date.now();if(KC[s]&&n-KC[s].t<30000)return KC[s].d;
const d=await get(HOST+'/api/v3/klines?symbol='+s+'&interval='+cfg.intervalo+'&limit=100');
KC[s]={t:n,d:d};return d;}
const T24={};
async function tickers(){const n=Date.now();if(T24.d&&n-T24.t<60000)return T24.d;
const u=HOST+'/api/v3/ticker/24hr?symbols='+encodeURIComponent(JSON.stringify(cfg.pares));
const d=await get(u);const m={};for(const t of d)m[t.symbol]={p:parseFloat(t.lastPrice),c:parseFloat(t.priceChangePercent)};
T24.d=m;T24.t=n;return m;}
let rodando=false,erroMsg=null,cicloHora=null,rsis={},sparks={};
async function ciclo(){if(rodando)return;rodando=true;
try{const lista=[];
for(const s of cfg.pares){try{const k=await klines(s);const cl=[];for(const c of k)cl.push(parseFloat(c[4]));
const r=calcRSI(cl,Number(cfg.rsiPeriodo)||14);
if(r!==null){rsis[s]=Math.round(r*10)/10;sparks[s]=cl.slice(-24);lista.push({s:s,r:r,p:cl[cl.length-1]});}}catch(e){}}
for(const g of lista){const p=cfg.posicoes[g.s];
if(p){const st=Number(cfg.stopPercent)||0;
if(st>0&&g.p<=p.preco*(1-st/100)){log('STOP ACIONADO '+g.s+' :: queda de '+st+'%');await fechar(g.s,g.p);}
else if(g.r>=Number(cfg.rsiNeutro))await fechar(g.s,g.p);}}
const livres=[];for(const g of lista)if(!cfg.posicoes[g.s]&&g.r<=Number(cfg.rsiCompra))livres.push(g);
livres.sort(function(a,b){return a.r-b.r;});
if(livres.length){if(cfg.melhor)await abrir(livres[0].s,livres[0].p);else for(const g of livres)await abrir(g.s,g.p);}
cicloHora=new Date().toLocaleTimeString('pt-BR',TZ);erroMsg=null;}
catch(e){erroMsg=String(e.message||e);}finally{rodando=false;}}
const esc=function(x){return String(x).replace(/</g,'&lt;');};
const CSS='<style>@keyframes bl{0%,100%{opacity:1}50%{opacity:.2}}@keyframes glow{0%,100%{box-shadow:0 0 4px #0f0}50%{box-shadow:0 0 14px #0f0}}@keyframes mv{from{transform:translateX(0)}to{transform:translateX(-50%)}}'
+'*{box-sizing:border-box}body{font-family:"Courier New",monospace;background:#000;color:#0f0;padding:12px;margin:0;font-size:13px}'
+'body:after{content:"";position:fixed;top:0;left:0;right:0;bottom:0;background:repeating-linear-gradient(0deg,transparent 0 2px,rgba(0,255,0,.05) 2px 4px);pointer-events:none;z-index:9}'
+'.wrap{max-width:900px;margin:auto;position:relative;z-index:2}'
+'h1{font-size:24px;letter-spacing:6px;text-align:center;margin:6px 0 2px;text-shadow:0 0 10px #0f0,0 0 40px #050}'
+'.sub{text-align:center;letter-spacing:2px;color:#090;margin-bottom:10px;font-size:11px}'
+'.tick{overflow:hidden;border:1px solid #060;background:#010;padding:7px 0;white-space:nowrap;margin-bottom:10px}'
+'.tickin{display:inline-block;animation:mv 45s linear infinite;font-size:12px;letter-spacing:1px}'
+'.tag{display:inline-block;border:1px solid #0f0;padding:4px 10px;margin:3px;font-size:11px}.tag b{color:#ff0}'
+'.blink{animation:bl 1.2s infinite;background:#010}'
+'.panel{border:1px solid #0f0;background:#010601;animation:glow 3s infinite;padding:10px;margin-bottom:12px}'
+'.ptitle{border-bottom:1px dashed #060;padding-bottom:6px;margin-bottom:8px;letter-spacing:3px;font-size:12px}'
+'.row{display:flex;align-items:center;gap:8px;margin:7px 0}.sym{width:105px;font-weight:bold;color:#0f0;text-decoration:none}.val{width:255px;font-size:11px}'
+'.bar{flex:1;height:13px;border:1px solid #060;background:#020a02}.fill{height:100%}'
+'.spark{width:70px;height:22px;display:flex;align-items:flex-end;gap:1px;flex:none}'
+'.term{font-size:12px;line-height:1.8}.term div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.term .t{color:#070}'
+'a{color:#0ff}input,select{background:#010;color:#0f0;border:1px solid #060;padding:6px;font-family:monospace;font-size:12px}'
+'label{display:block;margin:10px 0;font-size:12px}'
+'button{background:#0f0;color:#000;border:0;padding:12px 30px;font-weight:bold;letter-spacing:3px;cursor:pointer;margin-top:8px;font-family:monospace}'
+'.msg{border:1px solid #f33;background:#100;color:#f33;padding:8px;margin-bottom:10px}.msgok{border-color:#0f0;background:#010;color:#0f0}'
+'.chart{display:flex;height:190px;padding:24px 3px 4px;border:1px solid #060;background:#000;overflow:hidden}'
+'.curv{display:flex;height:110px;align-items:flex-end;padding:4px 2px;border:1px solid #060;background:#000;overflow:hidden}'
+'.big{text-align:center;font-size:15px;letter-spacing:2px;padding:4px 0}'
+'@media(max-width:600px){.val{width:150px;font-size:10px}.sym{width:85px}.spark{display:none}h1{font-size:18px;letter-spacing:3px}}</style>';
function velasHTML(k,par){const c=k.slice(-48);let lo=Infinity,hi=-Infinity;
for(const x of c){const l=parseFloat(x[3]),h=parseFloat(x[2]);if(l<lo)lo=l;if(h>hi)hi=h;}
const rng=(hi-lo)||1;
const P=function(v){const x=(v-lo)/rng*100;return x<0?0:(x>100?100:x);};
let inner='';
for(const x of c){const o=parseFloat(x[1]),cl=parseFloat(x[4]),h=parseFloat(x[2]),l=parseFloat(x[3]);
const cor=cl>=o?'#0f0':'#f33';
const yA=P(Math.max(o,cl)),yB=P(Math.min(o,cl));
inner+='<div style="flex:1;position:relative">'
+'<div style="position:absolute;bottom:'+P(l)+'%;height:'+Math.max(P(h)-P(l),0.3)+'%;left:4px;width:2px;background:'+cor+'"></div>'
+'<div style="position:absolute;bottom:'+yB+'%;height:'+Math.max(yA-yB,0.7)+'%;left:2px;width:6px;background:'+cor+'"></div></div>';}
const ult=parseFloat(c[c.length-1][4]);
return '<div class="panel"><div class="ptitle">GRAFICO '+par+' :: 48 VELAS '+cfg.intervalo+' :: FECHAMENTO '+ult+' :: RSI '+(rsis[par]!=null?rsis[par]:'--')+'</div><div class="chart">'+inner+'</div></div>';}
function sparkHTML(arr){if(!arr||arr.length<2)return '<div class="spark"></div>';
let lo=Infinity,hi=-Infinity;for(const v of arr){if(v<lo)lo=v;if(v>hi)hi=v;}
const rng=(hi-lo)||1;const cor=arr[arr.length-1]>=arr[0]?'#0f0':'#f33';let h='';
for(const v of arr){const q=(v-lo)/rng*100;h+='<div style="flex:1;background:'+cor+';opacity:.85;height:'+Math.max(q
