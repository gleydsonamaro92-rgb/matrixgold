// MatrixGold - versao compacta
const express=require('express');
const crypto=require('crypto');
const fs=require('fs');
const app=express();
const PORT=process.env.PORT||3000;
const HOST='https://api.binance.com';
app.use(express.json());
app.use(express.urlencoded({extended:true}));
const DIR=__dirname+'/data';
if(!fs.existsSync(DIR))fs.mkdirSync(DIR);
const ARQ=DIR+'/config.json';
const BASE={apiKey:'',apiSecret:'',pin:'',modo:'simulacao',melhor:true,intervalo:'15m',pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[]};
let cfg;
try{cfg=JSON.parse(fs.readFileSync(ARQ,'utf8'));}catch(e){cfg={};}
for(const k in BASE)if(cfg[k]===undefined)cfg[k]=JSON.parse(JSON.stringify(BASE[k]));
if(!cfg.pares.length)cfg.pares=BASE.pares;
function salvar(){try{fs.writeFileSync(ARQ,JSON.stringify(cfg));}catch(e){}}
function log(txt,tipo,par,preco){cfg.hist.unshift({t:Date.now(),txt:String(txt).slice(0,140),tipo:tipo,par:par,preco:preco});if(cfg.hist.length>80)cfg.hist.pop();salvar();console.log(txt);}
async function get(url,met,heads){const r=await fetch(url,{method:met||'GET',headers:heads||{}});const tx=await r.text();let j;try{j=JSON.parse(tx);}catch(e){throw new Error('resposta invalida');}if(!r.ok)throw new Error('Binance: '+(j.msg||r.status));return j;}
async function api(met,cam,params){params=params||{};params.timestamp=Date.now();params.recvWindow=20000;const q=new URLSearchParams(params).toString();const sg=crypto.createHmac('sha256',cfg.apiSecret).update(q).digest('hex');return get(HOST+cam+'?'+q+'&signature='+sg,met,{'X-MBX-APIKEY':cfg.apiKey});}
function calcRSI(c,p){if(!c||c.length<p+1)return null;let g=0,l=0;for(let i=1;i<=p;i++){const d=c[i]-c[i-1];if(d>=0)g+=d;else l-=d;}let ag=g/p,al=l/p;for(let i=p+1;i<c.length;i++){const d=c[i]-c[i-1];ag=(ag*(p-1)+(d>0?d:0))/p;al=(al*(p-1)+(d<0?-d:0))/p;}if(al===0)return 100;return 100-100/(1+ag/al);}
function mgGet(s){if(!cfg.mg[s])cfg.mg[s]={esc:false};return cfg.mg[s];}
function mgFim(s,pnl,eraEsc){const m=mgGet(s);if(pnl>=0)m.esc=false;else m.esc=eraEsc?false:true;salvar();}
async function abrir(s,preco){if(cfg.posicoes[s])return;const base=Number(cfg.valorOperacao)||1;const m=mgGet(s);const val=m.esc?base*2:base;
if(cfg.modo==='real'){if(val<10){log('Valor '+val+' abaixo do minimo de 10 USDT. Pulando '+s,'er',s,null);return;}
const o=await api('POST','/api/v3/order',{symbol:s,side:'BUY',type:'MARKET',quoteOrderQty:val});
const q=parseFloat(o.executedQty);const total=parseFloat(o.cummulativeQuoteQty);
if(!q||!total)throw new Error('ordem sem execucao');
cfg.posicoes[s]={dir:'compra',qty:q,preco:total/q,valor:total,esc:m.esc};}
else{if(cfg.saldoSim<val){log('Saldo insuficiente para '+s,'er',s,null);return;}
cfg.saldoSim=cfg.saldoSim-val;
cfg.posicoes[s]={dir:'compra',qty:val/preco,preco:preco,valor:val,esc:m.esc};}
salvar();
log('ENTRADA '+s+' de '+val.toFixed(2)+' USDT @ '+cfg.posicoes[s].preco.toFixed(4)+(m.esc?' [RECUPERACAO]':''),'en',s,cfg.posicoes[s].preco);}
async function fechar(s,preco){const p=cfg.posicoes[s];if(!p)return;const eraEsc=!!p.esc;let pnl=0;
if(cfg.modo==='real'){const inf=await get(HOST+'/api/v3/exchangeInfo?symbol='+s);
let step='1';for(const f of inf.symbols[0].filters)if(f.filterType==='LOT_SIZE')step=f.stepSize;
const sv=parseFloat(step);const casas=(String(step).split('.')[1]||'').length;
let q=parseFloat((Math.floor(p.qty/sv)*sv).toFixed(casas));
if(q<sv){delete cfg.posicoes[s];salvar();log('Quantidade muito baixa em '+s,'er',s,null);return;}
const o=await api('POST','/api/v3/order',{symbol:s,side:'SELL',type:'MARKET',quantity:q});
pnl=parseFloat(o.cummulativeQuoteQty)-Number(p.valor);}
else{const rec=p.qty*preco;cfg.saldoSim=cfg.saldoSim+rec;pnl=rec-Number(p.valor);}
delete cfg.posicoes[s];
if(pnl>=0)cfg.stats.w++;else cfg.stats.l++;
cfg.stats.pnl=(Number(cfg.stats.pnl)||0)+pnl;
mgFim(s,pnl,eraEsc);salvar();
log((pnl>=0?'WIN ':'LOSS ')+s+' '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT',pnl>=0?'wt':'ls',s,preco);}
let rodando=false,erroMsg=null,cicloHora=null,rsis={};
async function ciclo(){if(rodando)return;rodando=true;try{const lista=[];
for(const s of cfg.pares){try{const k=await get(HOST+'/api/v3/klines?symbol='+s+'&interval='+cfg.intervalo+'&limit=100');
const closes=[];for(const c of k)closes.push(parseFloat(c[4]));
const r=calcRSI(closes,Number(cfg.rsiPeriodo)||14);
if(r!==null){rsis[s]=Math.round(r*10)/10;lista.push({s:s,r:r,p:closes[closes.length-1]});}}catch(e){}}
for(const g of lista){if(cfg.posicoes[g.s]&&g.r>=Number(cfg.rsiNeutro))await fechar(g.s,g.p);}
const livres=[];
for(const g of lista)if(!cfg.posicoes[g.s]&&g.r<=Number(cfg.rsiCompra))livres.push(g);
livres.sort(function(a,b){return a.r-b.r;});
if(livres.length){if(cfg.melhor){await abrir(livres[0].s,livres[0].p);}else{for(const g of livres)await abrir(g.s,g.p);}}
cicloHora=new Date().toLocaleTimeString('pt-BR');erroMsg=null;}catch(e){erroMsg=String(e.message||e);}finally{rodando=false;}}
const esc=function(x){return String(x).replace(/</g,'&lt;');};
function estilo(){return '<style>body{font-family:sans-serif;background:#111;color:#eee;padding:16px;max-width:780px;margin:auto}h1{color:#ffd700;font-size:22px}h2{color:#ffd700;font-size:15px;margin:16px 0 6px}table{width:100%;border-collapse:collapse;font-size:13px}th{color:#888;text-align:left}td,th{padding:4px;border-bottom:1px solid #333}a{color:#ffd700}button{padding:10px 24px;background:#ffd700;border:0;font-weight:bold;font-size:14px;border-radius:16px;margin-top:10px}input,select{background:#222;color:#eee;border:1px solid #555;padding:6px;border-radius:4px}label{display:block;margin:10px 0;font-size:13px}.aviso{background:#511;border:1px solid #933;padding:8px;border-radius:6px;margin-bottom:10px}.okmsg{background:#141;border:1px solid #393;padding:8px;border-radius:6px;margin-bottom:10px}</style>';}
function painel(){const st=cfg.stats;const total=st.w+st.l;const taxa=total?Math.round(st.w/total*100):0;
const ordem=[];for(const s in rsis)ordem.push({s:s,v:rsis[s]});ordem.sort(function(a,b){return a.v-b.v;});
let tb='';
ordem.forEach(function(r,i){let sit='aguardando';
if(cfg.posicoes[r.s])sit='<b>POSICAO ABERTA</b>';
else if(r.v<=Number(cfg.rsiCompra))sit='<b style="color:#6f6">COMPRAR</b>';
tb+='<tr><td>'+(i+1)+'</td><td>'+r.s+'</td><td>'+r.v+'</td><td>'+sit+'</td></tr>';});
if(!tb)tb='<tr><td colspan="4">escaneando... aguarde 1 minuto</td></tr>';
let tp='';
for(const s in cfg.posicoes){const p=cfg.posicoes[s];tp+='<tr><td>'+s+'</td><td>'+p.preco.toFixed(4)+'</td><td>'+(p.esc?'SIM':'nao')+'</td></tr>';}
if(!tp)tp='<tr><td colspan="3">nenhuma. aguardando sinal de compra</td></tr>';
let th='';
cfg.hist.slice(0,30).forEach(function(h){th+='<tr><td>'+new Date(h.t).toLocaleTimeString('pt-BR')+'</td><td>'+esc(h.txt)+'</td></tr>';});
if(!th)th='<tr><td>sem operacoes ainda</td></tr>';
return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="15"><title>MatrixGold</title>'+estilo()+'</head><body><h1>MATRIXGOLD</h1>'
+(erroMsg?'<div class="aviso">Erro no ciclo: '+esc(erroMsg)+'</div>':'')
+'<p>Robo ATIVO | Modo: <b>'+(cfg.modo==='real'?'REAL':'SIMULACAO')+'</b> | Saldo: <b>'+Number(cfg.saldoSim).toFixed(2)+'</b> | Wins: <b>'+st.w+'</b> | Losses: <b>'+st.l+'</b> | Taxa: <b>'+taxa+'%</b> | Lucro: <b>'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+'</b> | Ultimo ciclo: <b>'+cicloHora+'</b></p>'
+'<h2>SCANNER RSI</h2><table><tr><th>#</th><th>Moeda</th><th>RSI</th><th>Situacao</th></tr>'+tb+'</table>'
+'<h2>POSICOES ABERTAS</h2><table><tr><th>Par</th><th>Preco entrada</th><th>Recuperacao</th></tr>'+tp+'</table>'
+'<h2>HISTORICO</h2><table><tr><th>Hora</th><th>Evento</th></tr>'+th+'</table>'
+'<p style="margin-top:14px"><a href="/config">CONFIGURACOES</a></p></body></html>';}
app.get('/',function(req,res){res.send(painel());});
app.get('/status',function(req,res){res.send(painel());});
app.get('/config',function(req,res){const msg=req.query.msg;
res.send('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Config</title>'+estilo()+'</head><body><h1>CONFIGURACOES</h1>'
+(msg?'<div class="'+(String(msg).indexOf('Salvo')===0?'okmsg':'aviso')+'">'+esc(msg)+'</div>':'')
+'<form method="post" action="/config">'
+'<label>API Key:<br><input name="apiKey" style="width:100%"></label>'
+'<label>API Secret:<br><input name="apiSecret" type="password" style="width:100%"></label>'
+'<label><input type="checkbox" name="melhor"'+(cfg.melhor?' checked':'')+'> Entrar somente na melhor moeda</label>'
+'<label>Modo:<br><input type="radio" name="modo" value="simulacao"'+(cfg.modo!=='real'?' checked':'')+'> Simulacao<br><input type="radio" name="modo" value="real"'+(cfg.modo==='real'?' checked':'')+'> REAL</label>'
+'<label>Moedas:<br><input name="pares" value="'+cfg.pares.join(',')+'" style="width:100%"></label>'
+'<label>Intervalo das velas:<br><select name="intervalo"><option value="5m"'+(cfg.intervalo==='5m'?' selected':'')+'>5m</option><option value="15m"'+(cfg.intervalo==='15m'?' selected':'')+'>15m</option><option value="1h"'+(cfg.intervalo==='1h'?' selected':'')+'>1h</option></select></label>'
+'<label>Periodo do RSI: <input name="rsiPeriodo" value="'+cfg.rsiPeriodo+'" size="4"></label>'
+'<label>Comprar quando RSI &lt;= <input name="rsiCompra" value="'+cfg.rsiCompra+'" size="4"></label>'
+'<label>Fechar quando RSI volta a <input name="rsiNeutro" value="'+cfg.rsiNeutro+'" size="4"></label>'
+'<label>Valor por operacao (USDT): <input name="valorOperacao" value="'+cfg.valorOperacao+'" size="6"></label>'
+'<label>Saldo da simulacao: <input name="saldoSim" value="'+cfg.saldoSim+'" size="6"></label>'
+'<label>PIN (crie ou repita o seu):<br><input name="pin" type="password"></label>'
+'<label><input type="checkbox" name="zerar"> Zerar estatisticas</label>'
+'<button>SALVAR</button></form>'
+'<p style="margin-top:14px"><a href="/">Voltar ao painel</a></p></body></html>');});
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
cfg.intervalo=(b.intervalo==='5m'||b.intervalo==='1h')?b.intervalo:'15m';
cfg.rsiPeriodo=Number(b.rsiPeriodo)||14;
cfg.rsiCompra=Number(b.rsiCompra)||30;
cfg.rsiVenda=70;
let n=Number(b.rsiNeutro)||50;if(n<=cfg.rsiCompra)n=cfg.rsiCompra+1;if(n>=cfg.rsiVenda)n=cfg.rsiVenda-1;cfg.rsiNeutro=n;
cfg.valorOperacao=Number(b.valorOperacao)||1;
cfg.saldoSim=Number(b.saldoSim)||100;
if(!cfg.pin&&b.pin)cfg.pin=String(b.pin).trim();
if(b.zerar==='on'){cfg.stats={w:0,l:0,pnl:0};cfg.hist=[];cfg.mg={};cfg.posicoes={};}
salvar();
log('Configuracoes salvas. Modo '+cfg.modo+'. '+pares.length+' moedas no scanner.','in',null,null);
volta('Salvo com sucesso');});
setInterval(ciclo,60000);
setTimeout(ciclo,3000);
app.listen(PORT,function(){console.log('MatrixGold rodando na porta '+PORT);});
