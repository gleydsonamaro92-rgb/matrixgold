// MONEYAI 7.8.1 MULTI-EXCHANGE + TESTAR CHAVES SEGURO + TAXA REAL NA SIMULACAO
const express=require('express');
const crypto=require('crypto');
const fs=require('fs');
const zlib=require('zlib');
const app=express();
app.use(express.json());
app.use(express.urlencoded({extended:true}));
const PORT=process.env.PORT||3000;
const HOST='https://api.binance.com';
const OKX='https://www.okx.com';
const TAXA=0.001; // 0,1% por perna -> 0,2% ida e volta
const DIR=__dirname+'/data';
if(!fs.existsSync(DIR))fs.mkdirSync(DIR);
const ARQ=DIR+'/config.json';
const BASE={corretora:'binance',apiKey:'',apiSecret:'',okxKey:'',okxSecret:'',okxPass:'',okxDemo:true,pin:'',modo:'simulacao',melhor:true,intervalo:'1m',pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,stopPercent:3,posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[],ops:[]};
let cfg;
try{cfg=JSON.parse(fs.readFileSync(ARQ,'utf8'));}catch(e){cfg={};}
for(const k in BASE)if(cfg[k]===undefined)cfg[k]=JSON.parse(JSON.stringify(BASE[k]));
if(!cfg.pares.length)cfg.pares=BASE.pares;
if(!cfg.ops)cfg.ops=[];
function salvar(){try{fs.writeFileSync(ARQ,JSON.stringify(cfg));}catch(e){}}
salvar();
const BOOT=Date.now();
// ---------- DETECTOR DE IP DE SAIDA ----------
let IPSA={};
function listaIPs(){const k=Object.keys(IPSA);return k.length?k.join(' | '):'detectando...';}
async function pegaIP(){for(let i=0;i<3;i++){try{const j=await(await fetch('https://api.ipify.org?format=json')).json();if(j&&j.ip)IPSA[j.ip]=1;}catch(e){}}}
pegaIP();setInterval(pegaIP,300000);
// --------------------------------------------
const TZ={timeZone:'America/Sao_Paulo'};
function log(txt){cfg.hist.unshift({t:Date.now(),txt:String(txt).slice(0,140)});if(cfg.hist.length>80)cfg.hist.pop();salvar();console.log(txt);}
async function get(url,met,heads){const r=await fetch(url,{method:met||'GET',headers:heads||{}});const tx=await r.text();let j;try{j=JSON.parse(tx);}catch(e){throw new Error('resposta invalida');}if(!r.ok){let m=tx;try{const e2=JSON.parse(tx);m=(e2.msg)||(e2.error&&e2.error.message)||tx;}catch(e){}throw new Error('HTTP '+r.status+' :: '+String(m).slice(0,110));}return j;}
async function api(met,cam,params){params=params||{};params.timestamp=Date.now();params.recvWindow=20000;const q=new URLSearchParams(params).toString();const sg=crypto.createHmac('sha256',cfg.apiSecret).update(q).digest('hex');return get(HOST+cam+'?'+q+'&signature='+sg,met,{'X-MBX-APIKEY':cfg.apiKey});}
function okxInst(s){return s.replace('USDT','-USDT');}
function okxHeaders(met,path,body){const ts=new Date().toISOString();const sg=crypto.createHmac('sha256',cfg.okxSecret).update(ts+met+path+(body||'')).digest('base64');const h={'OK-ACCESS-KEY':cfg.okxKey,'OK-ACCESS-SIGN':sg,'OK-ACCESS-TIMESTAMP':ts,'OK-ACCESS-PASSPHRASE':cfg.okxPass,'Content-Type':'application/json'};if(cfg.okxDemo)h['x-simulated-trading']='1';return h;}
async function okxReq(met,path,body){const b=body?JSON.stringify(body):'';const r=await fetch(OKX+path,{method:met,headers:okxHeaders(met,path,b),body:b||undefined});const j=await r.json();if(j.code!=='0')throw new Error('OKX: '+(j.msg||(j.data&&j.data[0]&&j.data[0].sMsg)||j.code));return j.data;}
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
function prTimeout(ms,msg){return new Promise(function(_,rej){setTimeout(function(){rej(new Error(msg));},ms);});}
async function okxOrdemPub(body){const o=await okxReq('POST','/api/v5/trade/order',body);const ordId=o[0].ordId;let d=null;for(let i=0;i<12;i++){await sleep(400);const t=await okxReq('GET','/api/v5/trade/order?instId='+body.instId+'&ordId='+ordId);if(t[0]&&t[0].state==='filled'){d=t[0];break;}if(t[0]&&(t[0].state==='canceled'))throw new Error('ordem cancelada');}if(!d)throw new Error('ordem sem confirmacao');return d;}
function calcRSI(c,p){if(!c||c.length<p+1)return null;let g=0,l=0;for(let i=1;i<=p;i++){const d=c[i]-c[i-1];if(d>=0)g+=d;else l-=d;}let ag=g/p,al=l/p;for(let i=p+1;i<c.length;i++){const d=c[i]-c[i-1];ag=(ag*(p-1)+(d>0?d:0))/p;al=(al*(p-1)+(d<0?-d:0))/p;}if(al===0)return 100;return 100-100/(1+ag/al);}
function mgGet(s){if(!cfg.mg[s])cfg.mg[s]={esc:false};return cfg.mg[s];}
function mgFim(s,pnl,eraEsc){const m=mgGet(s);if(pnl>=0)m.esc=false;else m.esc=eraEsc?false:true;salvar();}
async function abrir(s,preco){if(cfg.posicoes[s])return;const base=Number(cfg.valorOperacao)||1;const m=mgGet(s);const val=m.esc?base*2:base;
if(cfg.modo==='real'){
if(cfg.corretora==='okx'){if(val<1){log('Valor '+val+' abaixo do minimo de 1 USDT. Pulando '+s);return;}
const d=await okxOrdemPub({instId:okxInst(s),tdMode:'cash',side:'buy',ordType:'market',sz:String(val),tgtCcy:'quote_ccy'});
const q=Number(d.accSzVolume);const avg=Number(d.avgPx);if(!q||!avg)throw new Error('ordem sem execucao');cfg.posicoes[s]={qty:q,preco:avg,valor:val,esc:m.esc};}
else{if(val<10){log('Valor '+val+' abaixo do minimo de 10 USDT. Pulando '+s);return;}
const o=await api('POST','/api/v3/order',{symbol:s,side:'BUY',type:'MARKET',quoteOrderQty:val});
const q=parseFloat(o.executedQty);const tot=parseFloat(o.cummulativeQuoteQty);if(!q||!tot)throw new Error('ordem sem execucao');cfg.posicoes[s]={qty:q,preco:tot/q,valor:tot,esc:m.esc};}}
else{if(cfg.saldoSim<val){log('Saldo insuficiente para '+s);return;}
cfg.saldoSim=cfg.saldoSim-val;cfg.posicoes[s]={qty:(val*(1-TAXA))/preco,preco:preco,valor:val,esc:m.esc};}
salvar();log('ENTRADA '+s+' de '+val.toFixed(2)+' @ '+cfg.posicoes[s].preco.toFixed(4)+(m.esc?' [RECUPERACAO]':''));}
async function fechar(s,preco){const p=cfg.posicoes[s];if(!p)return;const eraEsc=!!p.esc;let pnl=0;
if(cfg.modo==='real'){
if(cfg.corretora==='okx'){const inf=await get(OKX+'/api/v5/public/instruments?instType=SPOT&instId='+okxInst(s));const st=inf.data[0].lotSz;const sv=parseFloat(st);const cs=(String(st).split('.')[1]||'').length;const q=parseFloat((Math.floor(p.qty/sv)*sv).toFixed(cs));if(q<sv){delete cfg.posicoes[s];salvar();log('Quantidade muito baixa em '+s);return;}
const d=await okxOrdemPub({instId:okxInst(s),tdMode:'cash',side:'sell',ordType:'market',sz:String(q),tgtCcy:'base_ccy'});const avg=Number(d.avgPx);pnl=avg*q*0.999-Number(p.valor);}
else{const inf=await get(HOST+'/api/v3/exchangeInfo?symbol='+s);let step='1';for(const f of inf.symbols[0].filters)if(f.filterType==='LOT_SIZE')step=f.stepSize;const sv=parseFloat(step);const cs=(String(step).split('.')[1]||'').length;const q=parseFloat((Math.floor(p.qty/sv)*sv).toFixed(cs));if(q<sv){delete cfg.posicoes[s];salvar();log('Quantidade muito baixa em '+s);return;}const o=await api('POST','/api/v3/order',{symbol:s,side:'SELL',type:'MARKET',quantity:q});pnl=parseFloat(o.cummulativeQuoteQty)-Number(p.valor);}}
else{const rec=p.qty*preco*(1-TAXA);cfg.saldoSim=cfg.saldoSim+rec;pnl=rec-Number(p.valor);}
delete cfg.posicoes[s];
if(pnl>=0)cfg.stats.w++;else cfg.stats.l++;
cfg.stats.pnl=(Number(cfg.stats.pnl)||0)+pnl;
cfg.ops.push({t:Date.now(),s:s,pnl:pnl,saldo:Number(cfg.saldoSim)});
if(cfg.ops.length>200)cfg.ops.shift();
mgFim(s,pnl,eraEsc);salvar();
log((pnl>=0?'WIN ':'LOSS ')+s+' '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT');}
const KC={};
async function klines(s){const n=Date.now();if(KC[s]&&n-KC[s].t<30000&&KC[s].c===cfg.corretora)return KC[s].d;let d;
if(cfg.corretora==='okx'){const j=await get(OKX+'/api/v5/market/candles?instId='+okxInst(s)+'&bar='+cfg.intervalo+'&limit=100');d=j.data.map(function(r){return[r[0],r[1],r[2],r[3],r[4],r[5],r[0]];}).reverse();}
else{d=await get(HOST+'/api/v3/klines?symbol='+s+'&interval='+cfg.intervalo+'&limit=100');}
KC[s]={t:n,c:cfg.corretora,d:d};return d;}
const T24={};
async function tickers(){const n=Date.now();if(T24.d&&n-T24.t<60000&&T24.c===cfg.corretora)return T24.d;let m={};
if(cfg.corretora==='okx'){const j=await get(OKX+'/api/v5/market/tickers?instType=SPOT');for(const t of j.data){if(t.instId&&t.instId.endsWith('-USDT')){const last=parseFloat(t.last);const op=parseFloat(t.open24h);m[t.instId.replace('-USDT','USDT')]={p:last,c:((last-op)/op)*100};}}
if(cfg.pares.length){const novo={};for(const s of cfg.pares)if(m[s])novo[s]=m[s];m=novo;}}
else{const u=HOST+'/api/ticker/24hr?symbols='+encodeURIComponent(JSON.stringify(cfg.pares));const d=await get(u);for(const t of d)m[t.symbol]={p:parseFloat(t.lastPrice),c:parseFloat(t.priceChangePercent)};}
T24.d=m;T24.t=n;T24.c=cfg.corretora;return m;}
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
if(cfg.modo==='real'&&corretoraPronta()===false){log('MODO REAL SEM CREDENCIAIS DA '+cfg.corretora.toUpperCase());}
else if(livres.length){if(cfg.melhor)await abrir(livres[0].s,livres[0].p);else for(const g of livres)await abrir(g.s,g.p);}
cicloHora=new Date().toLocaleTimeString('pt-BR',TZ);erroMsg=null;}
catch(e){erroMsg=String(e.message||e);}finally{rodando=false;}}
function corretoraPronta(){if(cfg.corretora==='okx')return !!(cfg.okxKey&&cfg.okxSecret&&cfg.okxPass);return !!(cfg.apiKey&&cfg.apiSecret);}
const esc=function(x){return String(x).replace(/</g,'&lt;');};
function crc32(b){let c,crc=0xFFFFFFFF;for(let i=0;i<b.length;i++){c=(crc^b[i])&255;for(let k=0;k<8;k++)c=(c&1)?((c>>>1)^0xEDB88320):(c>>>1);crc=(crc>>>8)^c;}return((crc^0xFFFFFFFF)>>>0);}
function pngChunk(t,d){const l=Buffer.alloc(4);l.writeUInt32BE(d.length,0);const t2=Buffer.from(t,'ascii');const c=Buffer.alloc(4);c.writeUInt32BE(crc32(Buffer.concat([t2,d])),0);return Buffer.concat([l,t2,d,c]);}
const ANG=Math.PI/180*8,CA=Math.cos(ANG),SA=Math.sin(ANG);
const SMAPA=['01110','10001','10000','11110','00001','00001','10001','01110'];
function pixel512(x,y){const tf=(x+y)/1024;let r=14-9*tf,g=59-54*tf,b=38-33*tf;
const dx=x-256,dy=y-256;const ax=dx*CA+dy*SA+256,ay=-dx*SA+dy*CA+256;
if(ax>=86&&ax<=426&&ay>=150&&ay<=366){const cx1=Math.max(110,Math.min(402,ax)),cy1=Math.max(174,Math.min(342,ay));const ddx=ax-cx1,ddy=ay-cy1;
if(ddx*ddx+ddy*ddy<=576){const tn=((ax-86)/340+(ay-150)/216)/2;r=0;g=230-46*tn;b=118-24*tn;
if((x-256)*(x-256)+(y-258)*(y-258)<=6084){r=r*0.72+1;g=g*0.72+6;b=b*0.72+3;}
const col=Math.floor((x-206)/20),row=Math.floor((y-154)/26);
if(col>=0&&col<5&&row>=0&&row<8&&SMAPA[row][col]==='1'){r=255;g=215;b=0;}}}
return[r,g,b];}
function gerarPNG(){const W=180,H=180,S=512/180;const raw=Buffer.alloc((W*4+1)*H);let p=0;
for(let y=0;y<H;y++){raw[p++]=0;for(let x=0;x<W;x++){const c=pixel512((x+0.5)*S,(y+0.5)*S);raw[p++]=Math.round(c[0]);raw[p++]=Math.round(c[1]);raw[p++]=Math.round(c[2]);raw[p++]=255;}}
const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=6;
return Buffer.concat([Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]),pngChunk('IHDR',ih),pngChunk('IDAT',zlib.deflateSync(raw,{level:9})),pngChunk('IEND',Buffer.alloc(0))]);}
const LOGOPNG=gerarPNG();
const CSS='<style>@import url("https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&display=swap");'
+'@keyframes rain{to{transform:translateY(110vh) rotate(320deg)}}'
+'@keyframes mv{from{transform:translateX(0)}to{transform:translateX(-50%)}}'
+'*{box-sizing:border-box}body{margin:0;padding:14px;background:#050505;color:#e8f5e9;font-family:"JetBrains Mono",ui-monospace,Consolas,monospace;font-size:13px;background-image:radial-gradient(70% 40% at 50% 0%,#0a2415 0%,#050505 65%)}'
+'.rain{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0}'
+'.rain span{position:absolute;top:-40px;animation:rain linear infinite;will-change:transform}'
+'.wrap{max-width:960px;margin:auto;position:relative;z-index:2}'
+'h1{font-size:30px;letter-spacing:4px;text-align:center;margin:8px 0 2px;background:linear-gradient(90deg,#00e676,#ffd700);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:700}'
+'.gold{color:#ffd700}.sub{text-align:center;color:#7fb894;margin-bottom:12px;font-size:11px}'
+'.tick{overflow:hidden;border:1px solid rgba(0,230,118,.25);background:rgba(10,15,10,.6);border-radius:10px;padding:8px 0;white-space:nowrap;margin-bottom:14px}'
+'.tickin{display:inline-block;animation:mv 45s linear infinite;font-size:11px;letter-spacing:1px}'
+'.tag{display:inline-block;border:1px solid rgba(0,230,118,.35);background:rgba(0,230,118,.06);border-radius:20px;padding:4px 12px;margin:2px 3px;font-size:11px}.tag b{color:#ffd700}'
+'.panel{border:1px solid rgba(0,230,118,.22);background:rgba(8,12,8,.78);border-radius:14px;padding:14px 16px;margin-bottom:14px;box-shadow:0 8px 30px rgba(0,0,0,.45)}'
+'.ptitle{border-bottom:1px solid rgba(0,230,118,.15);padding-bottom:8px;margin-bottom:10px;letter-spacing:2px;font-size:11px;text-transform:uppercase;color:#00e676}'
+'.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}'
+'.kpi{background:rgba(0,230,118,.07);border:1px solid rgba(0,230,118,.18);border-radius:10px;padding:10px;text-align:center}.kpi .k{display:block;font-size:9px;letter-spacing:1px;color:#7fb894;margin-bottom:4px}'
+'.row{display:flex;align-items:center;gap:10px;margin:8px 0}.sym{width:100px;font-weight:700;color:#00e676;text-decoration:none}.val{width:250px;font-size:11px;color:#9ab8a4}'
+'.bar{flex:1;height:8px;border-radius:6px;background:#0c0f0c;overflow:hidden}.fill{height:100%;border-radius:6px;transition:width .6s}'
+'.spark{width:70px;height:22px;display:flex;align-items:flex-end;gap:1px;flex:none}'
+'.chart{display:flex;height:190px;padding:24px 3px 4px;border:1px solid rgba(0,230,118,.15);border-radius:10px;background:#000;overflow:hidden}'
+'.curv{display:flex;height:110px;align-items:flex-end;padding:4px 2px;border:1px solid rgba(0,230,118,.15);border-radius:10px;background:#000;overflow:hidden}'
+'.term{font-size:12px;line-height:1.9}.term div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.term .t{color:#4e7a5e}'
+'a{color:#00e676}input,select{background:#0a0f0a;color:#e8f5e9;border:1px solid rgba(0,230,118,.25);border-radius:6px;padding:7px;font-family:inherit;font-size:12px;width:100%}'
+'label{display:block;margin:10px 0;font-size:12px;color:#9ab8a4}'
+'.grid2{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}'
+'.msg{border:1px solid #ff5252;background:rgba(255,82,82,.08);color:#ff5252;padding:10px;border-radius:8px;margin-bottom:10px;font-size:12px}'
+'.mini{padding:5px 14px;font-size:10px;margin-top:4px;opacity:.9}'
+'button{background:linear-gradient(135deg,#00e676,#00b85e);color:#04150a;border:0;padding:12px 30px;border-radius:8px;font-weight:700;letter-spacing:2px;cursor:pointer;margin-top:10px;font-family:inherit}'
+'@media(max-width:640px){.val{width:150px;font-size:10px}.sym{width:82px}.spark{display:none}.cards{grid-template-columns:1fr 1fr}h1{font-size:22px}}</style>';
function rainHTML(){const ch=['💵','$','🪙','$','💵','💰','$'];let h='';
for(let i=0;i<26;i++){const c=ch[i%ch.length];
h+='<span style="left:'+(Math.random()*96).toFixed(1)+'%;animation-duration:'+(7+Math.random()*9).toFixed(1)+'s;animation-delay:-'+(Math.random()*12).toFixed(1)+'s;font-size:'+(15+Math.random()*12).toFixed(0)+'px;opacity:'+(0.10+Math.random()*0.10).toFixed(2)+'">'+c+'</span>';}
return '<div class="rain">'+h+'</div>';}
function sparkHTML(arr){if(!arr||arr.length<2)return'';
let lo=Infinity,hi=-Infinity;for(const v of arr){if(v<lo)lo=v;if(v>hi)hi=v;}
const rng=(hi-lo)||1;const cor=arr[arr.length-1]>=arr[0]?'#00e676':'#ff5252';let h='';
for(const v of arr){const q=(v-lo)/rng*100;h+='<div style="flex:1;background:'+cor+';opacity:.75;height:'+Math.max(q,4)+'%;border-radius:1px"></div>';}
return '<div class="spark">'+h+'</div>';}
function velasHTML(k,par){const c=k.slice(-48);let lo=Infinity,hi=-Infinity;
for(const x of c){const l=parseFloat(x[3]),h=parseFloat(x[2]);if(l<lo)lo=l;if(h>hi)hi=h;}
const rng=(hi-lo)||1;const P=function(v){const x=(v-lo)/rng*100;return x<0?0:(x>100?100:x);};
let inner='';
for(const x of c){const o=parseFloat(x[1]),cl=parseFloat(x[4]),h=parseFloat(x[2]),l=parseFloat(x[3]);
const cor=cl>=o?'#00e676':'#ff5252';
const yA=P(Math.max(o,cl)),yB=P(Math.min(o,cl));
inner+='<div style="flex:1;position:relative">'
+'<div style="position:absolute;bottom:'+P(l)+'%;height:'+Math.max(P(h)-P(l),0.3)+'%;left:4px;width:2px;background:'+cor+';border-radius:1px"></div>'
+'<div style="position:absolute;bottom:'+yB+'%;height:'+Math.max(yA-yB,0.7)+'%;left:2px;width:6px;background:'+cor+';border-radius:1px"></div></div>';}
const ult=parseFloat(c[c.length-1][4]);
return '<div class="panel"><div class="ptitle">Gráfico '+par+' :: 48 velas '+cfg.intervalo+' :: fechamento '+ult+' :: RSI '+(rsis[par]!=null?rsis[par]:'--')+'</div><div class="chart">'+inner+'</div></div>';}
function curvaHTML(){const ops=cfg.ops.slice(-70);
if(ops.length<2)return '<div style="text-align:center;padding:16px;color:#7fb894">Aguardando operações para desenhar a curva...</div>';
let lo=Infinity,hi=-Infinity;for(const o of ops){if(o.saldo<lo)lo=o.saldo;if(o.saldo>hi)hi=o.saldo;}
const rng=(hi-lo)||1;let h='';
for(const o of ops){const q=(o.saldo-lo)/rng*100;const cor=o.pnl>=0?'#00e676':'#ff5252';
h+='<div title="'+o.s+'" style="flex:1;background:'+cor+';opacity:.8;height:'+Math.max(q,2)+'%;border-radius:2px"></div>';}
return '<div class="curv">'+h+'</div>';}
function fmtHora(t){return new Date(t).toLocaleTimeString('pt-BR',TZ);}
function sel(nm,opts,val){let h='<select name="'+nm+'">';for(const o of opts)h+='<option value="'+o+'"'+(String(val)===String(o)?' selected':'')+'>'+o+'</option>';return h+'</select>';}
function rsiRow(s){const r=rsis[s];const t=tk[s]||{p:0,c:0};const n=Number(cfg.rsiCompra),x=Number(cfg.rsiVenda);
const cor=r!=null?(r<=n?'#00e676':(r>=x?'#ff5252':'#ffd700')):'#333';
const pos=cfg.posicoes[s]?' <span style="color:#ffd700">◉</span>':'';
return '<div class="row"><a class="sym" href="/?g='+s+'">'+s+'</a>'
+'<div class="val">$ '+(t.c>=0?'▲':'▼')+' '+t.p.toFixed(2)+' :: '+(t.c>=0?'+':'')+t.c.toFixed(2)+'%</div>'
+'<div class="bar"><div class="fill" style="width:'+Math.min(r||0,100)+'%;background:'+cor+'"></div></div>'
+'<span style="width:36px;text-align:right;color:'+cor+'">'+(r!=null?r:'--')+'</span>'+sparkHTML(sparks[s])+pos+'</div>';}
function adminHTML(){const i=function(nm,v){return '<input name="'+nm+'" type="text" value="'+esc(v)+'">';};
const oc=function(s){return s?'●':'○';};
return '<div class="grid2">'
+'<label>Corretora: '+sel('corretora',['binance','okx'],cfg.corretora)+'</label>'
+'<label>Modo: '+sel('modo',['simulacao','real'],cfg.modo)+'</label>'
+'<label>Melhor par: '+sel('melhor',['true','false'],String(cfg.melhor))+'</label>'
+'<label>Velas: '+sel('intervalo',['1m','5m','15m','30m','1h'],cfg.intervalo)+'</label>'
+'<label>OKX demo: '+sel('okxDemo',['true','false'],String(cfg.okxDemo))+'</label>'
+'<label>Stop %: <input name="stopPercent" type="text" value="'+esc(cfg.stopPercent)+'"></label>'
+'<label>RSI período: <input name="rsiPeriodo" type="text" value="'+esc(cfg.rsiPeriodo)+'"></label>'
+'<label>RSI compra: <input name="rsiCompra" type="text" value="'+esc(cfg.rsiCompra)+'"></label>'
+'<label>RSI neutro: <input name="rsiNeutro" type="text" value="'+esc(cfg.rsiNeutro)+'"></label>'
+'<label>Valor op: <input name="valorOperacao" type="text" value="'+esc(cfg.valorOperacao)+'"></label>'
+'<label>Saldo sim: <input name="saldoSim" type="text" value="'+esc(cfg.saldoSim)+'"></label>'
+'<label>PIN: <input name="pin" type="text" value="'+esc(cfg.pin)+'"></label></div>'
+'<div class="grid2">'
+'<label>API Key Binance: '+i('apiKey',cfg.apiKey)+'</label>'
+'<label>API Secret Binance: <input name="apiSecret" type="password" value="'+esc(cfg.apiSecret)+'"></label>'
+'<label>OKX API Key ['+oc(cfg.okxKey)+']: '+i('okxKey',cfg.okxKey)+'</label>'
+'<label>OKX Secret ['+oc(cfg.okxSecret)+']: <input name="okxSecret" type="password" value="'+esc(cfg.okxSecret)+'"></label>'
+'<label>OKX Passphrase ['+oc(cfg.okxPass)+']: <input name="okxPass" type="password" value="'+esc(cfg.okxPass)+'"></label>'
+'<label>Pares: <input name="pares" style="width:100%" value="'+esc(cfg.pares.join(','))+'"></label></div>'
+'<button>SALVAR CONFIG</button> <button class="mini" formaction="/testar">TESTAR CHAVES</button></form>'
+'<form method="POST" action="/reset" onsubmit="return confirm(\'Zerar estatísticas?\')" style="display:flex;gap:6px;margin-top:2px"><input name="pin" type="password" placeholder="PIN p/ zerar"> <button class="mini">ZERAR STATS</button></form>';}
app.get('/',async(req,res)=>{
try{tk=await tickers();}catch(e){}
const g=String(req.query.g||'').toUpperCase();let par='';
if(cfg.pares.indexOf(g)>=0)par=g;
if(!par)for(const s in cfg.posicoes)if(cfg.pares.indexOf(s)>=0){par=s;break;}
if(!par)par=cfg.pares[0]||'BTCUSDT';
let k=null;try{k=await klines(par);}catch(e){}
let barra='';for(const s of cfg.pares){const t=tk[s]||{p:0,c:0};
barra+='<span class="tag">'+s+' <b>'+t.p.toFixed(2)+'</b> '+(t.c>=0?'+':'')+t.c.toFixed(2)+'%</span>';}
const saldo=cfg.modo==='real'?(corretoraPronta()?'CONTA REAL ('+cfg.corretora.toUpperCase()+(cfg.corretora==='okx'?(cfg.okxDemo?' DEMO':' REAL'):'')+')':'SEM CREDENCIAIS'):Number(cfg.saldoSim).toFixed(2)+' USDT';
let posHTML='';const ks=Object.keys(cfg.posicoes);
if(!ks.length)posHTML='<div style="text-align:center;color:#4e7a5e;padding:8px">Nenhuma posição aberta</div>';
else for(const s of ks){const p=cfg.posicoes[s];posHTML+='<div class="row"><span class="sym">'+s+'</span><div class="val">'+Number(p.qty).toFixed(6)+' @ '+Number(p.preco).toFixed(4)+(p.esc?' <b style="color:#ffd700">[RECUPERAÇÃO x2]</b>':'')+'</div></div>';}
let termHTML='';for(const h of cfg.hist)termHTML+='<div><span class="t">'+fmtHora(h.t)+'</span> '+esc(h.txt)+'</div>';
const st=cfg.stats;
const taxInfo=cfg.modo==='simulacao'?' :: taxa 0,2%':'';
const html='<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
+'<title>MoneyAI 7.8.1</title>'
+'<link rel="manifest" href="/manifest.json">'
+'<link rel="icon" type="image/png" href="/logo.png">'
+'<link rel="apple-touch-icon" href="/logo.png">'
+'<meta name="theme-color" content="#050505">'
+'<meta name="apple-mobile-web-app-capable" content="yes">'
+'<meta name="apple-mobile-web-app-title" content="MoneyAI">'
+CSS+'</head><body>'+rainHTML()+'<div class="wrap">'
+'<h1>MONEY<span class="gold">AI</span></h1>'
+'<div class="sub">MONEYAI v7.8.1 :: '+cfg.corretora.toUpperCase()+(cfg.corretora==='okx'?(cfg.okxDemo?' DEMO':''):'')+' :: '+cfg.modo.toUpperCase()+' :: RSI '+cfg.rsiPeriodo+'p ('+cfg.rsiCompra+'/'+cfg.rsiNeutro+') :: velas '+cfg.intervalo+'</div>'
+'<div class="tick"><div class="tickin">'+barra+'</div></div>'
+(erroMsg?'<div class="msg">ERRO: '+esc(erroMsg)+'</div>':'')
+'<div class="panel"><div class="ptitle">Status :: ciclo '+cicloHora+' :: uptime '+Math.floor((Date.now()-BOOT)/60000)+' min :: IP saída '+listaIPs()+taxInfo+'</div>'
+'<div class="cards">'
+'<div class="kpi"><span class="k">SALDO</span><b>'+saldo+'</b></div>'
+'<div class="kpi"><span class="k">WIN / LOSS</span><b>'+st.w+' / '+st.l+'</b></div>'
+'<div class="kpi"><span class="k">PNL TOTAL</span><b style="color:'+(st.pnl>=0?'#00e676':'#ff5252')+'">'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+'</b></div>'
+'<div class="kpi"><span class="k">CAPITAL VIRTUAL</span><b>'+Number(cfg.saldoSim).toFixed(2)+' USDT</b></div>'
+'</div>'+posHTML+'</div>'
+'<div class="panel"><div class="ptitle">RSI Scanner</div>'+cfg.pares.map(rsiRow).join('')+'</div>'
+(k?velasHTML(k,par):'')
+'<div class="panel"><div class="ptitle">Curva de capital ('+cfg.ops.length+' ops)</div>'+curvaHTML()+'</div>'
+'<div class="panel"><div class="ptitle">Terminal</div><div class="term">'+(termHTML||'Aguardando...')+'</div></div>'
+'<div class="panel"><div class="ptitle">Configuração</div><form method="POST" action="/salvar">'+adminHTML()+'</div></div></body></html>';
res.send(html);});
function aplicaConfig(b){
const novaCorretora=b.corretora==='okx'?'okx':'binance';
if(novaCorretora!==cfg.corretora){cfg.corretora=novaCorretora;if(Object.keys(cfg.posicoes).length){log('CORRETORA ALTERADA :: posicoes antigas descartadas (verifique manualmente)');cfg.posicoes={};}log('CORRETORA ALTERADA :: '+cfg.corretora.toUpperCase());}
cfg.okxDemo=b.okxDemo!=='false';
// protecao: campo em branco NUNCA apaga a credencial salva
if((b.apiKey||'').trim())cfg.apiKey=b.apiKey.trim();
if((b.apiSecret||'').trim())cfg.apiSecret=b.apiSecret.trim();
if((b.okxKey||'').trim())cfg.okxKey=b.okxKey.trim();
if((b.okxSecret||'').trim())cfg.okxSecret=b.okxSecret.trim();
if((b.okxPass||'').trim())cfg.okxPass=b.okxPass.trim();
if((b.pin||'').trim())cfg.pin=b.pin.trim();
cfg.modo=b.modo==='real'?'real':'simulacao';
cfg.melhor=b.melhor==='true';
cfg.intervalo=['1m','5m','15m','30m','1h'].indexOf(b.intervalo)>=0?b.intervalo:cfg.intervalo;
const pares=String(b.pares||'').toUpperCase().replace(/[^A-Z0-9,]/g,'').split(',').filter(Boolean);
if(pares.length)cfg.pares=pares;
cfg.rsiPeriodo=+b.rsiPeriodo||14;cfg.rsiCompra=+b.rsiCompra||30;cfg.rsiVenda=+b.rsiVenda||70;cfg.erroCfg=0;cfg.rsiNeutro=+b.rsiNeutro||50;
cfg.valorOperacao=Math.max(+b.valorOperacao||1,1);
cfg.saldoSim=+b.saldoSim||100;cfg.stopPercent=Math.max(+b.stopPercent||0,0);
salvar();}
app.post('/salvar',(req,res)=>{const b=req.body||{};
if(cfg.pin&&b.pin!==cfg.pin){log('TENTATIVA DE SALVAR COM PIN ERRADO');return res.redirect('/');}
aplicaConfig(b);log('CONFIG SALVA :: '+cfg.corretora.toUpperCase()+' :: '+cfg.modo);res.redirect('/');});
app.post('/testar',async(req,res)=>{const b=req.body||{};
if(cfg.pin&&(b.pin||'')!==cfg.pin){log('TESTE :: PIN ERRADO');return res.redirect('/');}
aplicaConfig(b);
let msg,ok=true;
try{
if(cfg.corretora==='okx'){
if(!(cfg.okxKey&&cfg.okxSecret&&cfg.okxPass)){const falta=[];if(!cfg.okxKey)falta.push('key');if(!cfg.okxSecret)falta.push('secret');if(!cfg.okxPass)falta.push('passphrase');
throw new Error('faltando OKX '+falta.join(' + ')+' (campo vazio)');}
const d=await Promise.race([okxReq('GET','/api/v5/account/balance'),prTimeout(12000,'tempo esgotado contatando OKX')]);
let usdt=null;if(d&&d[0]&&d[0].details)for(const det of d[0].details)if(det.ccy==='USDT')usdt=Number(det.availBal||det.bal||0);
msg='CREDENCIAIS OKX OK ✅ '+(cfg.okxDemo?'(DEMO)':'(REAL)')+(usdt!=null?' :: saldo USDT '+usdt.toFixed(2):'');}
else{
if(!(cfg.apiKey&&cfg.apiSecret))throw new Error('faltando API key/secret da Binance (campo vazio)');
const d=await Promise.race([api('GET','/api/v3/account'),prTimeout(12000,'tempo esgotado contatando Binance')]);
let usdt=null;if(d&&d.balances)for(const bl of d.balances)if(bl.asset==='USDT')usdt=parseFloat(bl.free);
msg='CREDENCIAIS BINANCE OK ✅'+(usdt!=null?' :: saldo USDT '+usdt.toFixed(2):'');
}}catch(e){ok=false;msg='TESTE CHAVES ⚠ '+String((e&&e.message)||e);}
log(msg);res.redirect('/');});
app.get('/logo.png',(req,res)=>{res.set('Cache-Control','no-store');res.type('image/png');res.send(LOGOPNG);});
app.get('/manifest.json',(req,res)=>{res.type('application/json');
res.send(JSON.stringify({name:'MoneyAI',short_name:'MoneyAI',start_url:'/',display:'standalone',background_color:'#050505',theme_color:'#00e676',
icons:[{src:'/logo.png',sizes:'180x180',type:'image/png',purpose:'any'},{src:'/logo.png',sizes:'180x180',type:'image/png',purpose:'maskable'}]}));});
app.post('/reset',(req,res)=>{const b=req.body||{};
if(cfg.pin&&b.pin!==cfg.pin)return res.redirect('/');
cfg.stats={w:0,l:0,pnl:0};cfg.ops=[];salvar();log('ESTATISTICAS ZERADAS');res.redirect('/');});
app.get('/ping',(req,res)=>res.type('text/plain').send('OK'));
setInterval(ciclo,60000);ciclo();
app.listen(PORT,()=>console.log('MONEYAI 7.8.1 NA PORTA '+PORT));
