// MATRIXGOLD LITE — compacto e robusto
const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const app=express();app.use(express.json());app.use(express.urlencoded({extended:true}));
const PORT=process.env.PORT||3000,HOST='https://api.binance.com';
const D=path.join(__dirname,'data'),F=path.join(D,'config.json');
if(!fs.existsSync(D))fs.mkdirSync(D,{recursive:true});
const PADRAO={apiKey:'',apiSecret:'',pin:'',modo:'simulacao',melhor:true,intervalo:'15m',
pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],
rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,
posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[]};
let config;
try{config=Object.assign(JSON.parse(JSON.stringify(PADRAO)),JSON.parse(fs.readFileSync(F,'utf8')));}
catch(e){config=JSON.parse(JSON.stringify(PADRAO));}
if(!config.pares||!config.pares.length)config.pares=PADRAO.pares;
const salvar=()=>{try{fs.writeFileSync(F,JSON.stringify(config));}catch(e){}};
function log(txt,tipo,par,preco){config.hist.unshift({t:Date.now(),txt:String(txt).slice(0,140),tipo:tipo||'in',par:par||null,preco:preco||null});
if(config.hist.length>80)config.hist.pop();salvar();console.log(txt);}
async function get(url,m,h){const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
try{const r=await fetch(url,{method:m||'GET',headers:h||{},signal:c.signal});
const tx=await r.text();let j;try{j=JSON.parse(tx);}catch(e){j={msg:tx.slice(0,100)};}
if(!r.ok)throw new Error('Binance '+r.status+' '+(j.msg||''));return j;}finally{clearTimeout(t);}}
const sig=q=>crypto.createHmac('sha256',config.apiSecret).update(q).digest('hex');
function assinado(met,cam,p){p=p||{};p.timestamp=Date.now();p.recvWindow=10000;
const q=new URLSearchParams(p).toString();
return get(HOST+cam+'?'+q+'&signature='+sig(q),met,{'X-MBX-APIKEY':config.apiKey});}
const ck={};
async function velas(par){const n=Date.now();if(ck[par]&&n-ck[par].t<30000)return ck[par].d;
const d=await get(HOST+'/api/v3/klines?symbol='+par+'&interval='+config.intervalo+'&limit=100');
ck[par]={t:n,d};return d;}
function RSI(f,p){if(f.length<p+1)return null;let g=0,l=0;
for(let i=1;i<=p;i++){const d=f[i]-f[i-1];if(d>=0)g+=d;else l-=d;}
let a=g/p,b=l/p;
for(let i=p+1;i<f.length;i++){const d=f[i]-f[i-1];a=(a*(p-1)+Math.max(d,0))/p;b=(b*(p-1)+Math.max(-d,0))/p;}
if(b===0)return 100;return 100-100/(1+a/b);}
const stMG=s=>config.mg[s]||{escalado:false,ultimo:null};
function fimMG(s,pnl,dob){const m=config.mg[s]=stMG(s);
if(pnl>=0){m.ultimo='win';m.escalado=false;}else{m.ultimo='loss';m.escalado=dob?false:true;}
salvar();return m;}
async function abrir(s,preco){
const base=Number(config.valorOperacao)||1,m=stMG(s),v=m.escalado?base*2:base,tag=m.escalado?' [RECUPERACAO]':'';
if(config.modo==='real'&&v<10){log('Valor '+v+' abaixo do minimo de 10 USDT. Entrada pulada em '+s,'er');return;}
if(config.modo==='simulacao'&&Number(config.saldoSim)<v){log('Saldo insuficiente para '+s,'er');return;}
if(config.modo==='real'){const o=await assinado('POST','/api/v3/order',{symbol:s,side:'BUY',type:'MARKET',quoteOrderQty:v});
const q=parseFloat(o.executedQty);if(!q)throw new Error('Ordem sem execucao');
config.posicoes[s]={dir:'compra',qty:q,preco:parseFloat(o.cummulativeQuoteQty)/q,valor:parseFloat(o.cummulativeQuoteQty),esc:m.escalado};}
else{config.saldoSim=Number(config.saldoSim)-v;config.posicoes[s]={dir:'compra',qty:v/preco,preco:preco,valor:v,esc:m.escalado};}
salvar();log('ENTRADA '+s+' '+v.toFixed(2)+' USDT @ '+config.posicoes[s].preco.toFixed(4)+tag,'en',s,config.posicoes[s].preco);}
async function fechar(s,preco){
const p=config.posicoes[s];if(!p)return;const dob=!!p.esc;let pnl;
if(config.modo==='real'){const i=await get(HOST+'/api/v3/exchangeInfo?symbol='+s);
const stp=i.symbols[0].filters.find(x=>x.filterType==='LOT_SIZE').stepSize;
const q=Number((Math.floor(p.qty/parseFloat(stp))*parseFloat(stp)).toFixed(8));
if(q<parseFloat(stp)){delete config.posicoes[s];salvar();log('Quantidade muito pequena em '+s,'er');return;}
const o=await assinado('POST','/api/v3/order',{symbol:s,side:'SELL',type:'MARKET',quantity:q});
pnl=parseFloat(o.cummulativeQuoteQty)-Number(p.valor);}
else{const rec=p.qty*preco;config.saldoSim=Number(config.saldoSim)+rec;pnl=rec-p.valor;}
delete config.posicoes[s];config.stats.pnl+=pnl;if(pnl>=0)config.stats.w++;else config.stats.l++;
const m=fimMG(s,pnl,dob),base=Number(config.valorOperacao)||1;
salvar();log((pnl>=0?'WIN ':'LOSS ')+s+' '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT. Proxima operacao: '+(m.escalado?base*2:base)+(dob&&pnl<0?' (loss aceito)':''),pnl>=0?'wt':'ls',s,preco);}
let rodando=false,er=null,ultimo=null,rsiMap={};
async function ciclo(){if(rodando)return;rodando=true;
try{const C=+config.rsiCompra,N=+config.rsiNeutro,lista=[];
for(const s of config.pares){try{const k=await velas(s),f=k.map(x=>+x[4]),r=RSI(f,+config.rsiPeriodo||14);
if(r!==null){rsiMap[s]=Math.round(r*10)/10;lista.push({s:s,r:r,p:f[f.length-1]});}}catch(e){}}
for(const g of lista){if(config.posicoes[g.s]&&g.r>=N)await fechar(g.s,g.p);}
const livres=lista.filter(g=>!config.posicoes[g.s]);
const compra=livres.filter(g=>g.r<=C).sort((a,b)=>a.r-b.r);
if(compra.length){if(config.melhor)await abrir(compra[0].s,compra[0].p);
else{for(const g of compra)await abrir(g.s,g.p);}}
ultimo=new Date().toLocaleTimeString('pt-BR');er=null;}
catch(e){er=e.message;console.log('ERRO CICLO: '+e.message);}finally{rodando=false;}}
const e=s=>String(s).replace(/</g,'&lt;');
const CSS='<style>body{font-family:sans-serif;background:#111;color:#eee;padding:16px;max-width:760px;margin:auto}h1{color:#ffd700;font-size:22px}h3{color:#ffd700;margin:14px 0 6px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:5px;border-bottom:1px solid #333}a{color:#ffd700}button{padding:10px 24px;background:#ffd700;border:0;font-weight:bold;border-radius:16px;margin-top:8px}input,select{background:#222;color:#eee;border:1px solid #444;padding:6px;border-radius:4px}label{display:block;margin:8px 0}.ban{padding:8px;border-radius:6px;background:#411;border:1px solid #833;margin-bottom:8px}.ok{background:#141}</style>';
function painel(){const st=config.stats,tot=st.w+st.l,ac=tot?Math.round(st.w/tot*100):0;
const rk=Object.keys(rsiMap).map(s=>({s:s,v:rsiMap[s]})).sort((a,b)=>a.v-b.v);
let linhas='';rk.forEach((r,i)=>{const poc=config.posicoes[r.s];
const sit=poc?'POSICAO ABERTA':r.v<=+config.rsiCompra?'COMPRAR':r.v>=+config.rsiVenda?'VENDER':'aguardando';
linhas+='<tr><td>'+(i+1)+'</td><td>'+r.s+'</td><td>'+r.v+'</td><td>'+sit+'</td></tr>';});
const pos=Object.keys(config.posicoes).map(s=>'<tr><td>'+s+'</td><td>'+config.posicoes[s].preco.toFixed(4)+'</td><td>'+config.posicoes[s].valor+'</td></tr>').join('');
const hist=config.hist.slice(0,30).map(h=>'<tr><td>'+new Date(h.t).toLocaleTimeString('pt-BR')+'</td><td>'+e(h.txt)+'</td></tr>').join('');
return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="15"><title>MatrixGold</title>'+CSS+'</head><body>'
+'<h1>MATRIXGOLD LITE</h1>'+(er?'<div class="ban">Erro: '+e(er)+'</div>':'')
+'<p>Modo: <b>'+(config.modo==='real'?'REAL':'SIMULACAO')+'</b> | Saldo: <b>'+Number(config.saldoSim).toFixed(2)+'</b> | Win '+st.w+' / Loss '+st.l+' ('+ac+'%) | PnL <b>'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+'</b> | Ciclo: '+(ultimo||'inicio...')+'</p>'
+'<h3>SCANNER RSI ('+config.intervalo+')</h3><table><tr><th>#</th><th>Moeda</th><th>RSI</th><th>Situacao</th></tr>'+(linhas||'<tr><td colspan="4">escaneando...</td></tr>')+'</table>'
+'<h3>POSICOES ABERTAS</h3><table><tr><th>Par</th><th>Entrada</th><th>USDT</th></tr>'+(pos||'<tr><td colspan="3">nenhuma — cacando a melhor moeda</td></tr>')+'</table>'
+'<h3>HISTORICO</h3><table>'+(hist||'<tr><td>aguardando operacoes</td></tr>')+'</table>'
+'<p><a href="/config">CONFIGURACOES</a></p></body></html>';}
app.get('/',(req,res)=>res.send(painel()));
app.get('/status',(req,res)=>res.send(painel()));
app.get('/config',(req,res)=>{const msg=req.query.msg?e(req.query.msg):'';
const ic=parseInt(config.intervalo)===1;
res.send('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Config</title>'+CSS+'</head><body><h1>CONFIGURACOES</h1>'
+(msg?'<div class="ban">'+msg+'</div>':'')
+'<form method="POST" action="/config">'
+'<label>API Key (vazio = manter)<br><input name="apiKey" style="width:100%"></label>'
+'<label>API Secret (vazio = manter)<br><input type="password" name="apiSecret" style="width:100%"></label>'
+'<label><input type="checkbox" name="melhor"'+(config.melhor?' checked':'')+'> Escolher a melhor moeda (1 entrada por vez)</label>'
+'<label>Modo: <input type="radio" name="modo" value="simulacao"'+(config.modo==='simulacao'?' checked':'')+'> Simulacao &nbsp; <input type="radio" name="modo" value="real"'+(config.modo==='real'?' checked':'')+'> REAL</label>'
+'<label>Moedas (separadas por virgula)<br><input name="pares" value="'+config.pares.join(',')+'" style="width:100%"></label>'
+'<label>Vela: <select name="intervalo"><option value="5m"'+(config.intervalo==='5m'?' selected':'')+'>5 min</option><option value="15m"'+(config.intervalo==='15m'?' selected':'')+'>15 min</option><option value="1h"'+(config.intervalo==='1h'?' selected':'')+'>1 hora</option></select></label>'
+'<label>RSI periodo <input name="rsiPeriodo" value="'+config.rsiPeriodo+'" style="width:60px"></label>'
+'<label>Comprar quando RSI for &lt;= <input name="rsiCompra" value="'+config.rsiCompra+'" style="width:60px"></label>'
+'<label>Vender quando RSI for &gt;= <input name="rsiVenda" value="'+config.rsiVenda+'" style="width:60px"></label>'
+'<label>Fechar posicao quando RSI voltar a <input name="rsiNeutro" value="'+config.rsiNeutro+'" style="width:60px"></label>'
+'<label>Valor base por operacao (USDT) <input name="valorOperacao" value="'+config.valorOperacao+'" style="width:80px"></label>'
+'<label>Saldo da simulacao <input name="saldoSim" value="'+config.saldoSim+'" style="width:90px"></label>'
+'<label>PIN<br><input type="password" name="pin" style="width:120px"></label>'
+'<label><input type="checkbox" name="zerar"> Zerar estatisticas e historico</label>'
+'<button>SALVAR</button></form></body></html>';});
app.post('/config',(req,res)=>{const b=req.body;
const volta=m=>res.redirect('/config?msg='+encodeURIComponent(m));
if(config.pin&&String(b.pin||'')!==config.pin)return volta('PIN incorreto');
const pares=String(b.pares||'').split(',').map(x=>x.trim().toUpperCase()).filter(Boolean);
if(!pares.length)return volta('Informe ao menos uma moeda');
if(String(b.apiKey||'').trim())config.apiKey=String(b.apiKey).trim();
if(String(b.apiSecret||'').trim())config.apiSecret=String(b.apiSecret).trim();
if(!config.apiKey)return volta('Informe a API Key');
config.melhor=b.melhor==='on';config.modo=b.modo==='real'?'real':'simulacao';
config.pares=pares;config.intervalo=['5m','15m','1h'].indexOf(b.intervalo)>=0?b.intervalo:'15m';
config.rsiPeriodo=Number(b.rsiPeriodo)||14;config.rsiCompra=Number(b.rsiCompra)||30;
config.rsiVenda=Number(b.rsiVenda)||70;
config.rsiNeutro=Math.min(Math.max(Number(b.rsiNeutro)||50,config.rsiCompra+1),config.rsiVenda-1);
config.valorOperacao=Number(b.valorOperacao)>0?Number(b.valorOperacao):1;
config.saldoSim=Number(b.saldoSim)>=0?Number(b.saldoSim):100;
if(!config.pin&&String(b.pin||'').trim())config.pin=String(b.pin).trim();
if(b.zerar==='on'){config.stats={w:0,l:0,pnl:0};config.hist=[];config.mg={};}
salvar();log('Config salva: modo '+config.modo+' com '+pares.length+' moedas no scanner');
volta('Salvo com sucesso! Robo aplicando agora.');});
setInterval(ciclo,60000);setTimeout(ciclo,3000);
app.listen(PORT,()=>console.log('MatrixGold ligado na porta '+PORT));
