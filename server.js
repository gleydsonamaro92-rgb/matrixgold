// MATRIXGOLD CYBER 7.2 CLEAN - ARQUIVO COMPLETO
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
const BASE={apiKey:'',apiSecret:'',pin:'',modo:'simulacao',melhor:true,intervalo:'1m',pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,stopPercent:3,posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[],ops:[]};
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
let rodando=false,erroMsg=null,cicloHora='--',rsis={},sparks={},tk={};
async function ciclo(){if(rodando)return;rodando=true;
try{tk=await tickers();const lista=[];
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
+'.panel{border:1px solid #0f0;background:#010601;animation:glow 3s infinite;padding:10px;margin-bottom:12px}'
+'.ptitle{border-bottom:1px dashed #060;padding-bottom:6px;margin-bottom:8px;letter-spacing:3px;font-size:12px}'
+'.row{display:flex;align-items:center;gap:8px;margin:7px 0}.sym{width:105px;font-weight:bold;color:#0f0;text-decoration:none}.val{width:255px;font-size:11px}'
+'.bar{flex:1;height:13px;border:1px solid #060;background:#020a02}.fill{height:100%}'
+'.spark{width:70px;height:22px;display:flex;align-items:flex-end;gap:1px;flex:none}'
+'.term{font-size:12px;line-height:1.8}.term div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.term .t{color:#070}'
+'a{color:#0ff}input,select{background:#010;color:#0f0;border:1px solid #060;padding:6px;font-family:monospace;font-size:12px}'
+'label{display:block;margin:10px 0;font-size:12px}'
+'button{background:#0f0;color:#000;border:0;padding:12px 30px;font-weight:bold;letter-spacing:3px;cursor:pointer;margin-top:8px;font-family:monospace}'
+'.mini{padding:5px 12px;font-size:10px;margin-top:4px}'
+'.msg{border:1px solid #f33;background:#100;color:#f33;padding:8px;margin-bottom:10px}'
+'.chart{display:flex;height:190px;padding:24px 3px 4px;border:1px solid #060;background:#000;overflow:hidden}'
+'.curv{display:flex;height:110px;align-items:flex-end;padding:4px 2px;border:1px solid #060;background:#000;overflow:hidden}'
+'.big{text-align:center;font-size:15px;letter-spacing:2px;padding:4px 0}'
+'.grid2{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}'
+'@media(max-width:600px){.val{width:150px;font-size:10px}.sym{width:85px}.spark{display:none}h1{font-size:18px;letter-spacing:3px}}</style>';
function sparkHTML(arr){if(!arr||arr.length<2)return '';
let lo=Infinity,hi=-Infinity;for(const v of arr){if(v<lo)lo=v;if(v>hi)hi=v;}
const rng=(hi-lo)||1;const cor=arr[arr.length-1]>=arr[0]?'#0f0':'#f33';let h='';
for(const v of arr){const q=(v-lo)/rng*100;h+='<div style="flex:1;background:'+cor+';opacity:.85;height:'+Math.max(q,4)+'%"></div>';}
return '<div class="spark">'+h+'</div>';}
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
function curvaHTML(){const ops=cfg.ops.slice(-70);
if(ops.length<2)return '<div class="big">AGUARDANDO OPERACOES...</div>';
let lo=Infinity,hi=-Infinity;for(const o of ops){if(o.saldo<lo)lo=o.saldo;if(o.saldo>hi)hi=o.saldo;}
const rng=(hi-lo)||1;let h='';
for(const o of ops){const q=(o.saldo-lo)/rng*100;const cor=o.pnl>=0?'#0f0':'#f33';
h+='<div title="'+o.s+' '+(o.pnl>=0?'+':'')+o.pnl.toFixed(2)+'" style="flex:1;background:'+cor+';opacity:.8;height:'+Math.max(q,2)+'%"></div>';}
return '<div class="curv">'+h+'</div>';}
function fmtHora(t){return new Date(t).toLocaleTimeString('pt-BR',TZ);}
function sel(nm,opts,val){let h='<select name="'+nm+'">';for(const o of opts)h+='<option value="'+o+'"'+(String(val)===String(o)?' selected':'')+'>'+o+'</option>';return h+'</select>';}
function rsiRow(s){const r=rsis[s];const t=tk[s]||{p:0,c:0};const n=Number(cfg.rsiCompra),x=Number(cfg.rsiVenda);
const cor=r!=null?(r<=n?'#0f0':(r>=x?'#f33':'#ff0')):'#060';
const pos=cfg.posicoes[s]?' <span style="color:#ff0">[POS]</span>':'';
return '<div class="row"><a class="sym" href="/?g='+s+'">'+s+'</a>'
+'<div class="val">$ '+t.p.toFixed(2)+' :: '+(t.c>=0?'+'+t.c.toFixed(2):t.c.toFixed(2))+'% 24h</div>'
+'<div class="bar"><div class="fill" style="width:'+Math.min(r||0,100)+'%;background:'+cor+'"></div></div>'
+'<span style="width:34px;text-align:right">'+(r!=null?r:'--')+'</span>'+sparkHTML(sparks[s])+pos+'</div>';}
function adminHTML(){const i=function(nm,v,ty,ph){return '<input name="'+nm+'" type="'+(ty||'text')+'" value="'+esc(v)+'" placeholder="'+esc(ph||'')+'">';};
return '<div class="grid2">'
+'<label>Modo: '+sel('modo',['simulacao','real'],cfg.modo)+'</label>'
+'<label>Melhor par: '+sel('melhor',['true','false'],String(cfg.melhor))+'</label>'
+'<label>Velas: '+sel('intervalo',['1m','5m','15m','30m','1h'],cfg.intervalo)+'</label>'
+'<label>Stop %: '+i('stopPercent',cfg.stopPercent)+'</label>'
+'<label>RSI periodo: '+i('rsiPeriodo',cfg.rsiPeriodo)+'</label>'
+'<label>RSI compra: '+i('rsiCompra',cfg.rsiCompra)+'</label>'
+'<label>RSI neutro (venda): '+i('rsiNeutro',cfg.rsiNeutro)+'</label>'
+'<label>Valor op (USDT): '+i('valorOperacao',cfg.valorOperacao)+'</label>'
+'<label>Saldo simulado: '+i('saldoSim',cfg.saldoSim)+'</label>'
+'<label>PIN: '+i('pin',cfg.pin)+'</label></div>'
+'<label>Pares: <input name="pares" style="width:100%" value="'+esc(cfg.pares.join(','))+'"></label>'
+'<label>API Key: '+i('apiKey',cfg.apiKey)+'</label>'
+'<label>API Secret: <input name="apiSecret" type="password" value="'+esc(cfg.apiSecret)+'"></label>'
+'<button>SALVAR CONFIG</button></form>';}
app.get('/',async(req,res)=>{
try{tk=await tickers();}catch(e){}
const g=String(req.query.g||'').toUpperCase();let par='';
if(cfg.pares.indexOf(g)>=0)par=g;
if(!par)for(const s in cfg.posicoes)if(cfg.pares.indexOf(s)>=0){par=s;break;}
if(!par)par=cfg.pares[0]||'BTCUSDT';
let k=null;try{k=await klines(par);}catch(e){}
let barra='';for(const s of cfg.pares){const t=tk[s]||{p:0,c:0};
barra+='<span class="tag">'+s+' <b>'+t.p.toFixed(2)+'</b> '+(t.c>=0?'+':'')+t.c.toFixed(2)+'%</span>';}
const saldo=cfg.modo==='real'?'CONTA REAL (API)':Number(cfg.saldoSim).toFixed(2)+' USDT';
let posHTML='';const ks=Object.keys(cfg.posicoes);
if(!ks.length)posHTML='<div class="big">NENHUMA POSICAO ABERTA</div>';
else for(const s of ks){const p=cfg.posicoes[s];posHTML+='<div class="row"><span class="sym">'+s+'</span><div class="val">'+Number(p.qty).toFixed(6)+' @ '+Number(p.preco).toFixed(4)+(p.esc?' <b style="color:#ff0">[RECUPERACAO]</b>':'')+'</div></div>';}
let termHTML='';for(const h of cfg.hist)termHTML+='<div><span class="t">['+fmtHora(h.t)+']</span> '+esc(h.txt)+'</div>';
const st=cfg.stats;
const html='<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
+'<title>MATRIXGOLD CYBER 7.2</title>'+CSS+'</head><body><div class="wrap">'
+'<h1>MATRIXGOLD CYBER</h1><div class="sub">7.2 CLEAN :: MODO '+cfg.modo.toUpperCase()+' :: RSI '+cfg.rsiPeriodo+'p ('+cfg.rsiCompra+'/'+cfg.rsiNeutro+') :: VELAS '+cfg.intervalo+'</div>'
+'<div class="tick"><div class="tickin">'+barra+'</div></div>'
+(erroMsg?'<div class="msg">ERRO: '+esc(erroMsg)+'</div>':'')
+'<div class="panel"><div class="ptitle">STATUS :: CICLO '+cicloHora+' :: UPTIME '+Math.floor((Date.now()-BOOT)/60000)+' MIN</div>'
+'<div class="grid2"><span>SALDO: <b>'+saldo+'</b></span><span>WIN/LOSS: <b>'+st.w+'/'+st.l+'</b></span>'
+'<span>PNL TOTAL: <b style="color:'+(st.pnl>=0?'#0f0':'#f33')+'">'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+' USDT</b></span>'
+'<span>CAPITAL VIRTUAL: <b>'+Number(cfg.saldoSim).toFixed(2)+' USDT</b></span></div>'+posHTML+'</div>'
+'<div class="panel"><div class="ptitle">RSI SCANNER</div>'+cfg.pares.map(rsiRow).join('')+'</div>'
+(k?velasHTML(k,par):'')
+'<div class="panel"><div class="ptitle">CURVA DE CAPITAL ('+cfg.ops.length+' OPS)</div>'+curvaHTML()+'</div>'
+'<div class="panel"><div class="ptitle">TERMINAL</div><div class="term">'+(termHTML||'AGUARDANDO...')+'</div></div>'
+'<div class="panel"><div class="ptitle">CONFIGURACAO</div>'
+'<form method="POST" action="/salvar">'+adminHTML()
+'<form method="POST" action="/reset" onsubmit="return confirm(\'Zerar estatisticas?\')"><input name="pin" type="password" placeholder="PIN p/ zerar stats"> <button class="mini">ZERAR STATS</button></form>'
+'</div></div></body></html>';
res.send(html);});
app.post('/salvar',(req,res)=>{const b=req.body||{};
if(cfg.pin&&b.pin!==cfg.pin){log('TENTATIVA DE SALVAR COM PIN ERRADO');return res.redirect('/');}
cfg.apiKey=(b.apiKey||'').trim();cfg.apiSecret=(b.apiSecret||'').trim();
if((b.pin||'').trim())cfg.pin=b.pin.trim();
cfg.modo=b.modo==='real'?'real':'simulacao';
cfg.melhor=b.melhor==='true';
cfg.intervalo=['1m','5m','15m','30m','1h'].indexOf(b.intervalo)>=0?b.intervalo:cfg.intervalo;
const pares=String(b.pares||'').toUpperCase().replace(/[^A-Z0-9,]/g,'').split(',').filter(Boolean);
if(pares.length)cfg.pares=pares;
cfg.rsiPeriodo=+b.rsiPeriodo||14;cfg.rsiCompra=+b.rsiCompra||30;cfg.rsiVenda=+b.rsiVenda||70;cfg.rsiNeutro=+b.rsiNeutro||50;
cfg.valorOperacao=Math.max(+b.valorOperacao||1,1);
cfg.saldoSim=+b.saldoSim||100;cfg.stopPercent=Math.max(+b.stopPercent||0,0);
salvar();log('CONFIG SALVA :: '+cfg.modo+' :: velas '+cfg.intervalo+' :: valor '+cfg.valorOperacao);
res.redirect('/');});
app.post('/reset',(req,res)=>{const b=req.body||{};
if(cfg.pin&&b.pin!==cfg.pin)return res.redirect('/');
cfg.stats={w:0,l:0,pnl:0};cfg.ops=[];salvar();log('ESTATISTICAS ZERADAS');res.redirect('/');});
app.get('/ping',(req,res)=>res.type('text/plain').send('OK'));
setInterval(ciclo,60000);ciclo();
app.listen(PORT,()=>console.log('MATRIXGOLD 7.2 CLEAN ONLINE NA PORTA '+PORT));
