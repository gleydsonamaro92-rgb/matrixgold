// MATRIXGOLD CYBER 7.1 JARVIS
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
for(const v of arr){const q=(v-lo)/rng*100;h+='<div style="flex:1;background:'+cor+';opacity:.85;height:'+Math.max(q,4)+'%"></div>';}
return '<div class="spark">'+h+'</div>';}
function curvaHTML(){const ops=cfg.ops||[];let ult='AGUARDANDO PRIMEIRA OPERACAO';let bars='';
if(ops.length){const o=ops[ops.length-1];
ult='<span style="color:'+(o.pnl>=0?'#0f0':'#f33')+';font-weight:bold">ULTIMO TRADE :: '+(o.pnl>=0?'WIN':'LOSS')+' :: '+o.s+' :: '+(o.pnl>=0?'+':'')+o.pnl.toFixed(4)+' USDT :: '+new Date(o.t).toLocaleTimeString('pt-BR',TZ)+'</span>';
const u=ops.slice(-30);let mx=0.0001;for(const x of u)if(Math.abs(x.pnl)>mx)mx=Math.abs(x.pnl);
for(const x of u){const hp=Math.max(Math.round(Math.abs(x.pnl)/mx*100),8);
bars+='<div style="flex:1;height:100%;position:relative"><div title="'+x.s+' '+(x.pnl>=0?'+':'')+x.pnl.toFixed(4)+' USDT" style="position:absolute;bottom:0;width:100%;height:'+hp+'%;background:'+(x.pnl>=0?'#0f0':'#f33')+'"></div></div>';}}
else{bars='<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#060;font-size:11px">SEM OPERACOES AINDA</div>';}
return '<div class="big">'+ult+'</div>'
+'<div class="panel"><div class="ptitle">CURVA DE CAPITAL :: ULTIMAS '+Math.min((ops.length||0),30)+' OPERACOES</div><div class="curv">'+bars+'</div></div>';}
async function painel(req){const st=cfg.stats;const tot=st.w+st.l;const taxa=tot?Math.round(st.w/tot*100):0;
const up=Math.floor((Date.now()-BOOT)/60000);
let t24={};try{t24=await tickers();}catch(e){}
let bt='CARREGANDO TICKER... ';
if(Object.keys(t24).length){bt='';
for(const s of cfg.pares){const t=t24[s];if(!t)continue;
const upn=t.c>=0;const set=upn?'&#9650;':'&#9662;';
bt+=s+' '+t.p+' <span style="color:'+(upn?'#0f0':'#f33')+'">'+set+' '+Math.abs(t.c).toFixed(2)+'%</span> &nbsp;&nbsp; ';}}
const tick='<div class="tick"><div class="tickin">'+bt+bt+'</div></div>';
const ordem=[];for(const s in rsis)ordem.push({s:s,v:rsis[s]});
ordem.sort(function(a,b){return a.v-b.v;});
let scan='';
if(!ordem.length)scan='<div class="term" style="color:#060">&gt; INICIANDO SISTEMA... PRIMEIRO CICLO EM ~1 MIN</div>';
ordem.forEach(function(r){let sit='AGUARDANDO',sco='#070';
if(cfg.posicoes[r.s]){sit='POSICAO ABERTA';sco='#ff0';}
else if(r.v<=Number(cfg.rsiCompra)){sit='SINAL DE COMPRA';sco='#0f0';}
else if(r.v>=Number(cfg.rsiVenda)){sit='SOBRECOMPRADO';sco='#f33';}
const t=t24[r.s];const pct=t?((t.c>=0?'+':'')+t.c.toFixed(2)+'% 24h'):'';
const cor=r.v<=Number(cfg.rsiCompra)?'#0f0':(r.v>=Number(cfg.rsiVenda)?'#f33':'#090');
scan+='<div class="row"><a class="sym" href="/?m='+r.s+'">'+r.s+'</a>'+sparkHTML(sparks[r.s])+'<div class="bar"><div class="fill" style="width:'+Math.round(r.v)+'%;background:'+cor+'"></div></div><span class="val" style="color:'+sco+'">RSI '+r.v+' :: '+pct+' :: '+sit+'</span></div>';});
let pos='';
for(const s in cfg.posicoes){const p=cfg.posicoes[s];
pos+='<div class="term"><div>&gt; '+s+' @ '+p.preco.toFixed(4)+' :: '+Number(p.valor).toFixed(2)+' USDT'+(p.esc?' :: RECUPERACAO x2':'')+'</div></div>';}
if(!pos)pos='<div class="term" style="color:#060">&gt; NENHUMA POSICAO :: PROCURANDO O MELHOR SINAL</div>';
let hist='';
cfg.hist.slice(0,30).forEach(function(h){
const cor=h.txt.indexOf('WIN')>=0?'#0f0':(h.txt.indexOf('LOSS')>=0?'#f33':(h.txt.indexOf('STOP')>=0?'#ff0':'#090'));
hist+='<div class="term"><div><span class="t">['+new Date(h.t).toLocaleTimeString('pt-BR',TZ)+']</span> <span style="color:'+cor+'">'+esc(h.txt)+'</span></div></div>';});
if(!hist)hist='<div class="term" style="color:#060">&gt; SEM REGISTROS</div>';
let foco=null;const m=req&&req.query&&req.query.m;
if(m&&cfg.pares.indexOf(m)>=0)foco=m;
else{const ab=Object.keys(cfg.posicoes);if(ab.length)foco=ab[0];else if(ordem.length)foco=ordem[0].s;}
let graf='<div class="panel"><div class="term" style="color:#060">&gt; CARREGANDO GRAFICO...</div></div>';
if(foco){try{graf=velasHTML(await klines(foco),foco);}catch(e){}}
const stopN=Number(cfg.stopPercent)||0;
const upH=Math.floor(up/60),upM=up%60;
const upTx=upH>0?(upH+' hora'+(upH>1?'s':'')+' e '+upM+' minutos'):(up+' minutos');
const pnlTx=Number(st.pnl).toFixed(4).replace('.',',');
const saldoTx=Number(cfg.saldoSim).toFixed(2).replace('.',',');
const abre=Object.keys(cfg.posicoes);
const txtPos=abre.length===0?'nenhuma posicao em andamento':(abre.length===1?'ha uma posicao em andamento, na moeda '+abre[0]:'ha '+abre.length+' posicoes em andamento');
let nSin=0;for(const s in rsis)if(rsis[s]<=Number(cfg.rsiCompra))nSin++;
const nSinTxt=nSin===0?'e nenhuma sinalizacao de compra no radar':(nSin===1?'e detecto 1 sinal de compra no radar':'e detecto '+nSin+' sinais de compra no radar');
const stopTxt=stopN>0?('Stop de seguranca armado em '+stopN+' por cento. '):'';
return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="15"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MATRIXGOLD CYBER 7.1</title>'+CSS+'</head><body><div class="wrap">'
+'<h1>MATRIXGOLD</h1><div class="sub">SISTEMA AUTONOMO DE TRADING :: RSI '+cfg.rsiPeriodo+' :: VELA '+cfg.intervalo+' :: FUSO BRASILIA</div>'
+tick
+(erroMsg?'<div class="msg">ERRO NO CICLO: '+esc(erroMsg)+'</div>':'')
+(cfg.modo==='real'?'<div class="msg">MODO REAL :: ORDENS REAIS NA BINANCE</div>':'')
+'<p style="text-align:center"><span class="tag blink">ROBO ONLINE</span><span class="tag">UPTIME <b>'+up+' min</b></span><span class="tag">MODO <b>'+(cfg.modo==='real'?'REAL':'SIMULACAO')+'</b></span><span class="tag">SALDO <b>'+Number(cfg.saldoSim).toFixed(2)+'</b></span><span class="tag">W <b>'+st.w+'</b> L <b>'+st.l+'</b> ACERTO <b>'+taxa+'%</b></span><span class="tag">PNL <b>'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+'</b></span><span class="tag">STOP <b>'+(stopN>0?stopN+'%':'OFF')+'</b></span><span class="tag">CICLO <b>'+(cicloHora||'--')+'</b></span></p>'
+curvaHTML()
+graf
+'<div class="panel"><div class="ptitle">SCANNER RSI :: '+cfg.pares.length+' MOEDAS :: clique no nome para ver o grafico</div>'+scan+'</div>'
+'<div class="panel"><div class="ptitle">POSICOES ATIVAS</div>'+pos+'</div>'
+'<div class="panel"><div class="ptitle">TERMINAL DE OPERACOES</div>'+hist+'</div>'
+'<p style="text-align:center"><a href="/config">&gt;&gt; CONFIGURACOES &lt;&lt;</a></p>'
+'<p style="text-align:center"><button onclick="falarPM()" style="padding:8px 18px;font-size:11px">TESTAR VOZ</button></p>'
+'<script>function vozJARVIS(){try{const vs=speechSynthesis.getVoices();'
+'for(let i=0;i<vs.length;i++){if(vs[i].lang.search(/pt/i)<0)continue;if(vs[i].name.search(/daniel|felipe|ricardo|male|masculin/i)>=0)return vs[i];}'
+'for(let i=0;i<vs.length;i++){if(vs[i].lang.search(/pt/i)<0)continue;if(vs[i].name.search(/female|feminin|luciana|francisca|maria|julia|joana|ana/i)<0)return vs[i];}'
+'for(let i=0;i<vs.length;i++){if(vs[i].lang.search(/pt/i)>=0)return vs[i];}}catch(e){}return null;}'
+'function falarPM(){try{speechSynthesis.cancel();const h=new Date().getHours();const sd=h<12?"Bom dia":(h<18?"Boa tarde":"Boa noite");const u=new SpeechSynthesisUtterance(sd+", "+fpm);const v=vozJARVIS();if(v)u.voice=v;u.lang="pt-BR";u.rate=0.92;u.pitch=0.8;u.volume=1;speechSynthesis.speak(u);}catch(e){}}'
+'var fpm="Senhor Gleydson. Sistema Matrix Gold a postos; operando ha '+upTx+', sem incidentes. Registro da operacao: '+st.w+' vitorias e '+st.l+' derrotas, com aproveitamento de '+taxa+' por cento. Lucro acumulado de '+pnlTx+' dolares, e saldo atual de '+saldoTx+' dolares. Neste momento, '+txtPos+', '+nSinTxt+'. '+stopTxt+'O scanner segue vigilante, ciclo apos ciclo. Estou a sua inteira disposicao, senhor.";'
+'if(!sessionStorage.getItem("mgvoz")){sessionStorage.setItem("mgvoz","1");document.addEventListener("click",function(){falarPM();},{once:true});}'
+'</script>'
+'</div></body></html>';}
function formCfg(msg){const ms=msg?'<div class="'+(String(msg).indexOf('Salvo')===0?'msg msgok':'msg')+'">'+esc(msg)+'</div>':'';
return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CONFIG</title>'+CSS+'</head><body><div class="wrap"><h1>CONFIGURACOES</h1>'+ms
+'<form method="post" action="/config">'
+'<label>API Key (vazio = manter):<br><input name="apiKey" style="width:100%"></label>'
+'<label>API Secret (vazio = manter):<br><input type="password" name="apiSecret" style="width:100%"></label>'
+'<label><input type="checkbox" name="melhor"'+(cfg.melhor?' checked':'')+'> Entrar somente na melhor moeda</label>'
+'<label>Modo: <input type="radio" name="modo" value="simulacao"'+(cfg.modo!=='real'?' checked':'')+'> Simulacao &nbsp; <input type="radio" name="modo" value="real"'+(cfg.modo==='real'?' checked':'')+'> REAL</label>'
+'<label>Moedas (virgula):<br><input name="pares" value="'+cfg.pares.join(',')+'" style="width:100%"></label>'
+'<label>Vela: <select name="intervalo"><option value="1m"'+(cfg.intervalo==='1m'?' selected':'')+'>1m</option><option value="5m"'+(cfg.intervalo==='5m'?' selected':'')+'>5m</option><option value="15m"'+(cfg.intervalo==='15m'?' selected':'')+'>15m</option><option value="1h"'+(cfg.intervalo==='1h'?' selected':'')+'>1h</option></select></label>'
+'<label>Periodo RSI: <input name="rsiPeriodo" value="'+cfg.rsiPeriodo+'" size="4"></label>'
+'<label>Comprar quando RSI &lt;= : <input name="rsiCompra" value="'+cfg.rsiCompra+'" size="4"></label>'
+'<label>Fechar quando RSI voltar a: <input name="rsiNeutro" value="'+cfg.rsiNeutro+'" size="4"></label>'
+'<label>STOP de seguranca em % (0 = desligado): <input name="stopPercent" value="'+(cfg.stopPercent||0)+'" size="4"></label>'
+'<label>Valor por operacao (USDT): <input name="valorOperacao" value="'+cfg.valorOperacao+'" size="6"></label>'
+'<label>Saldo simulacao: <input name="saldoSim" value="'+cfg.saldoSim+'" size="6"></label>'
+'<label>PIN: <input type="password" name="pin"></label>'
+'<label><input type="checkbox" name="zerar"> Zerar estatisticas</label>'
+'<button>SALVAR</button></form>'
+'<p style="text-align:center"><a href="/">VOLTAR AO PAINEL</a></p></div></body></html>';}
app.get('/',function(req,res){painel(req).then(function(h){res.send(h);}).catch(function(e){res.send('Erro: '+String(e.message));});});
app.get('/status',function(req,res){painel(req).then(function(h){res.send(h);}).catch(function(e){res.send('Erroado: '+String(e.message));});});
app.get('/config',function(req,res){res.send(formCfg(req.query.msg||''));});
app.post('/config',function(req,res){const b=req.body;
function volta(m){res.redirect('/config?msg='+encodeURIComponent(m));}
if(cfg.pin&&b.pin!==cfg.pin)return volta('PIN incorreto');
const pares=String(b.pares||'').split(',').map(function(x){return x.trim().toUpperCase();}).filter(Boolean);
if(!pares.length)return volta('Informe ao menos uma moeda');
if(b.apiKey)cfg.apiKey=b.apiKey.trim();
if(b.apiSecret)cfg.apiSecret=b.apiSecret.trim();
if(!cfg.apiKey)return volta('Informe a API Key');
cfg.melhor=b.melhor==='on';
cfg.modo=b.modo==='real'?'real':'simulacao';
cfg.pares=pares;
cfg.intervalo=(b.intervalo==='1m'||b.intervalo==='5m'||b.intervalo==='1h')?b.intervalo:'15m';
cfg.rsiPeriodo=Number(b.rsiPeriodo)||14;
cfg.rsiCompra=Number(b.rsiCompra)||30;
cfg.rsiVenda=70;
let n=Number(b.rsiNeutro)||50;if(n<=cfg.rsiCompra)n=cfg.rsiCompra+1;if(n>=cfg.rsiVenda)n=cfg.rsiVenda-1;cfg.rsiNeutro=n;
cfg.stopPercent=Number(b.stopPercent)>=0?Number(b.stopPercent):3;
cfg.valorOperacao=Number(b.valorOperacao)||1;
cfg.saldoSim=Number(b.saldoSim)||100;
if(!cfg.pin&&b.pin)cfg.pin=String(b.pin).trim();
if(b.zerar==='on'){cfg.stats={w:0,l:0,pnl:0};cfg.hist=[];cfg.mg={};cfg.posicoes={};cfg.ops=[];}
salvar();log('Config salvas. Modo '+cfg.modo+' :: '+pares.length+' moedas :: Vela '+cfg.intervalo+' :: STOP '+(cfg.stopPercent>0?cfg.stopPercent+'%':'OFF'));
volta('Salvo com sucesso');});
setInterval(ciclo,60000);
setTimeout(ciclo,3000);
app.listen(PORT,function(){console.log('MatrixGold Cyber 7.1 Jarvis rodando na porta '+PORT);});
