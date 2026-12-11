// MATRIXGOLD 3.0 — auto-liga · scanner de moedas · melhor entrada · velas 🎯 · stats
const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const app=express();app.use(express.json());app.use(express.urlencoded({extended:true}));
const PORT=process.env.PORT||3000,HOST='https://api.binance.com';
const MS={'5m':300000,'15m':900000,'1h':3600000};
const D=path.join(__dirname,'data'),F=path.join(D,'config.json');
if(!fs.existsSync(D))fs.mkdirSync(D,{recursive:true});
const PADRAO={apiKey:process.env.BINANCE_API_KEY||'',apiSecret:process.env.BINANCE_API_SECRET||'',modo:'simulacao',
 pares:['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','LTCUSDT'],
 intervalo:'15m',rsiPeriodo:14,rsiCompra:30,rsiVenda:70,rsiNeutro:50,valorOperacao:1,saldoSim:100,pin:'',
 posicoes:{},mg:{},stats:{w:0,l:0,pnl:0},hist:[],melhor:true};
let config;
try{config=Object.assign({},PADRAO,JSON.parse(fs.readFileSync(F,'utf8')));}
catch(e){config=JSON.parse(JSON.stringify(PADRAO));}
if(!config.mg)config.mg={};if(!config.posicoes)config.posicoes={};
if(!config.stats)config.stats={w:0,l:0,pnl:0};if(!config.hist)config.hist=[];
function persistir(){try{fs.writeFileSync(F,JSON.stringify(config));}catch(e){}}
const bot={inicio:Date.now(),ultimoCiclo:null,erro:null,ultimoRSI:{}};
function registrar(txt,tipo,par,preco){
 config.hist.unshift({t:Date.now(),txt:String(txt).slice(0,140),tipo:tipo||'in',par:par||null,preco:preco||null});
 if(config.hist.length>80)config.hist.pop();persistir();
 console.log('['+new Date().toLocaleTimeString('pt-BR')+'] '+txt);
}
// ---------- Binance ----------
async function fetchJSON(url,opts={}){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
 try{const r=await fetch(url,Object.assign({},opts,{signal:c.signal}));const tx=await r.text();let d;
  try{d=JSON.parse(tx);}catch(e){throw new Error('Não-JSON: '+tx.slice(0,100));}
  if(!r.ok)throw new Error('Binance '+r.status+': '+(d.msg||tx.slice(0,100)));return d;
 }finally{clearTimeout(t);}
}
const assinar=q=>crypto.createHmac('sha256',config.apiSecret).update(q).digest('hex');
async function assinada(m,caminho,p={}){p.timestamp=Date.now();p.recvWindow=10000;
 const q=new URLSearchParams(p).toString();
 return fetchJSON(HOST+caminho+'?'+q+'&signature='+assinar(q),{method:m,headers:{'X-MBX-APIKEY':config.apiKey}});}
const cacheK={};
async function klines(par){const n=Date.now();
 if(cacheK[par]&&n-cacheK[par].t<30000)return cacheK[par].d;
 const d=await fetchJSON(HOST+'/api/v3/klines?symbol='+par+'&interval='+config.intervalo+'&limit=100');
 cacheK[par]={t:n,d};return d;}
function rsi(f,p){if(f.length<p+1)return null;let g=0,l=0;
 for(let i=1;i<=p;i++){const d=f[i]-f[i-1];if(d>=0)g+=d;else l-=d;}
 let mg=g/p,mp=l/p;
 for(let i=p+1;i<f.length;i++){const d=f[i]-f[i-1];mg=(mg*(p-1)+Math.max(d,0))/p;mp=(mp*(p-1)+Math.max(-d,0))/p;}
 if(mp===0)return 100;return 100-100/(1+mg/mp);}
const passoP={};
async function passo(s){if(passoP[s])return passoP[s];
 const i=await fetchJSON(HOST+'/api/v3/exchangeInfo?symbol='+s);
 passoP[s]=i.symbols[0].filters.find(f=>f.filterType==='LOT_SIZE').stepSize;return passoP[s];}
function ajustarQty(q,p){const v=parseFloat(p),c=(String(p).split('.')[1]||'').length;
 return Number((Math.floor(q/v)*v).toFixed(c));}
// ---------- Recuperação 1→2→aceita ----------
const stMG=s=>config.mg[s]||{escalado:false,ultimo:null,pnl:0};
function resultMG(s,pnl,dob){const m=config.mg[s]=stMG(s);m.pnl=pnl;
 if(pnl>=0){m.ultimo='win';m.escalado=false;}else{m.ultimo='loss';m.escalado=dob?false:true;}
 persistir();return m;}
// ---------- ABRIR ----------
async function abrir(s,dir,preco){
 const base=Number(config.valorOperacao)||1,m=stMG(s),valor=m.escalado?base*2:base,tag=m.escalado?' (🔁 RECUPERAÇÃO)':'';
 if(config.modo==='real'&&valor<10){registrar('⚠️ Valor '+valor+' USDT < mínimo Binance (~10) — entrada pulada em '+s,'er');return;}
 if(config.modo==='simulacao'&&Number(config.saldoSim)<valor){registrar('⚠️ Saldo insuficiente p/ '+dir+' em '+s+' ('+valor+')','er');return;}
 if(dir==='compra'&&config.modo==='real'){
  const o=await assinada('POST','/api/v3/order',{symbol:s,side:'BUY',type:'MARKET',quoteOrderQty:valor});
  const q=parseFloat(o.executedQty),g=parseFloat(o.cummulativeQuoteQty);if(!q)throw new Error('compra sem exec');
  config.posicoes[s]={direcao:dir,qty:q,preco:g/q,valor:g,escalada:m.escalado,ts:Date.now()};persistir();
  registrar('💰 MELHOR ENTRADA 📈 '+s+' — '+g.toFixed(2)+' USDT @ '+(g/q).toFixed(4)+tag,'en',s,g/q);return;}
 if(dir==='compra')config.saldoSim=Number(config.saldoSim)-valor;
 config.posicoes[s]={direcao:dir,qty:valor/preco,preco,valor,escalada:m.escalado,ts:Date.now()};persistir();
 registrar('💰 MELHOR ENTRADA '+(dir==='compra'?'📈':'📉')+' '+s+' — '+valor.toFixed(2)+' USDT @ '+preco.toFixed(4)+tag,'en',s,preco);}
// ---------- FECHAR ----------
async function fechar(s,preco){
 const pos=config.posicoes[s];if(!pos)return;const dob=!!pos.escalada;let pnl;
 if(pos.direcao==='compra'&&config.modo==='real'){
  const q=ajustarQty(pos.qty,await passo(s));
  if(q<=0){delete config.posicoes[s];persistir();registrar('⚠️ Dust em '+s,'er');return;}
  const o=await assinada('POST','/api/v3/order',{symbol:s,side:'SELL',type:'MARKET',quantity:q});
  pnl=parseFloat(o.cummulativeQuoteQty)-Number(pos.valor);}
 else if(pos.direcao==='compra'){const rec=pos.qty*preco;config.saldoSim=Number(config.saldoSim)+rec;pnl=rec-pos.valor;}
 else{pnl=(pos.preco-preco)*pos.qty;config.saldoSim=Number(config.saldoSim)+pnl;}
 delete config.posicoes[s];
 config.stats.pnl+=pnl;if(pnl>=0)config.stats.w++;else config.stats.l++;
 const m=resultMG(s,pnl,dob),base=Number(config.valorOperacao)||1;
 registrar((pnl>=0?'✅ WIN ':'❌ LOSS ')+s+' ('+pos.direcao+') '+(pnl>=0?'+':'')+pnl.toFixed(4)+' USDT — próxima: '+(m.escalado?base*2+' 🔁':base)+(dob&&pnl<0?' (ACEITO ✅)':''),pnl>=0?'wt':'ls',s,preco);}
// ---------- CICLO (roda sozinho a cada 1 min) ----------
let rodando=false;
async function ciclo(){
 if(rodando||!config.pares.length)return;rodando=true;
 try{
  const C=+config.rsiCompra,V=+config.rsiVenda,N=+config.rsiNeutro,sinais=[];
  for(const s of config.pares){
   try{const kl=await klines(s),fech=kl.map(k=>+k[4]),r=rsi(fech,+config.rsiPeriodo||14);
    if(r===null)continue;
    bot.ultimoRSI[s]=Math.round(r*10)/10;
    sinais.push({s,r:r,p:fech[fech.length-1]});}catch(e){}
  }
  for(const g of sinais){const pos=config.posicoes[g.s];if(!pos)continue;
   if(pos.direcao==='compra'&&g.r>=N)await fechar(g.s,g.p);
   else if(pos.direcao==='venda'&&g.r<=N)await fechar(g.s,g.p);}
  const livres=sinais.filter(g=>!config.posicoes[g.s]);
  const cC=livres.filter(g=>g.r<=C).sort((a,b)=>a.r-b.r);
  const cV=livres.filter(g=>g.r>=V).sort((a,b)=>b.r-a.r);
  if(config.melhor){
   if(cC[0])await abrir(cC[0].s,'compra',cC[0].p);
   else if(cV[0]&&config.modo!=='real')await abrir(cV[0].s,'venda',cV[0].p);
   else if(cV[0])registrar('👉 Venda sinalizada em '+cV[0].s+' (RSI '+bot.ultimoRSI[cV[0].s]+') — Spot real não faz short','in');
  }else{
   for(const g of cC)await abrir(g.s,'compra',g.p);
   for(const g of cV){if(config.modo!=='real')await abrir(g.s,'venda',g.p);}
  }
  bot.ultimoCiclo=new Date().toLocaleTimeString('pt-BR');bot.erro=null;
  if(config.modo==='real'){try{const c=await assinada('GET','/api/v3/account');
   const u=(c.balances||[]).find(b=>b.asset==='USDT');bot.saldoReal=u?Number(u.free):null;}catch(e){}}
 }catch(e){bot.erro=e.message||String(e);registrar('⚠️ Erro no ciclo: '+bot.erro,'er');}
 finally{rodando=false;}}
// ---------- Página ----------
const CSS='<style>*{box-sizing:border-box}body{margin:0;font-family:sans-serif;color:#eee;background:radial-gradient(ellipse at top,#1a1a2e,#0d0d0d 65%);padding:20px}'
+'.wrap{max-width:860px;margin:auto}h1{text-align:center;color:#ffd700;font-size:26px;margin:8px;letter-spacing:2px;text-shadow:0 0 14px rgba(255,215,0,.4)}'
+'.sub{text-align:center;color:#8a8a8a;font-size:12px;margin-bottom:12px}'
+'.pill{display:inline-block;background:#16161e;border:1px solid #2c2c3a;border-radius:20px;padding:6px 12px;font-size:12px;margin:3px}.pill b{color:#ffd700}'
+'.card{background:#16161e;border:1px solid #2c2c3a;border-radius:10px;padding:12px;font-size:13px;margin-bottom:10px}h3{margin:0 0 8px;color:#ffd700;font-size:13px}'
+'table{width:100%;border-collapse:collapse;font-size:12px}th{color:#777;text-align:left;padding:5px;border-bottom:1px solid #2c2c3a}td{padding:5px;border-bottom:1px solid #22222e}'
+'.hora{color:#8a8a8a;white-space:nowrap}.vazio{color:#777;font-size:12px}.ban{padding:10px;border-radius:8px;margin-bottom:10px;font-size:13px}'
+'.e{background:#4a1f1f;border:1px solid #7a3030}.o{background:#1e3a1e;border:1px solid #2f5a2f}.a{background:#4a3a1f;border:1px solid #7a5a30}'
+'.ve{display:flex;align-items:flex-end;height:230px;padding:34px 4px 8px;background:#0c0c14;border:1px solid #222;border-radius:8px;overflow:hidden}'
+'label{display:block;color:#ccc;margin-bottom:9px;font-size:13px}input,select{background:#22222e;border:1px solid #3a3a4a;color:#eee;padding:7px;border-radius:6px;font-size:13px;margin-top:3px}'
+'button{padding:12px 26px;background:#ffd700;border:0;font-weight:bold;border-radius:20px;cursor:pointer;margin-top:6px}a{color:#ffd700}</style>';
function esc(s){return String(s).replace(/</g,'&lt;');}
function velasHTML(kl,par){
 const k=kl.slice(-48);
 const lo=Math.min.apply(null,k.map(x=>+x[3])),hi=Math.max.apply(null,k.map(x=>+x[2]));
 const rng=(hi-lo)||1,P=v=>Math.max(0,Math.min(100,(v-lo)/rng*100));
 const ms=MS[config.intervalo]||900000,marc=[];
 for(const h of config.hist)if(h.par===par&&(h.tipo==='en'||h.tipo==='wt'||h.tipo==='ls')&&h.preco)
  marc.push({t:h.t,sym:h.tipo==='en'?'🎯':h.tipo==='wt'?'✅':'❌',y:P(h.preco)});
 const pos=config.posicoes[par];
 let inner='';
 k.forEach(c=>{
  const o=+c[1],cl=+c[4],h2=+c[2],l2=+c[3],t0=+c[0];
  const cor=cl>=o?'#26a69a':'#ef5350';
  const yA=P(Math.max(o,cl)),yB=P(Math.min(o,cl));
  let m='';
  for(const mm of marc)if(mm.t>=t0&&mm.t<t0+ms)m='<div style="position:absolute;bottom:'+mm.y+'%;left:50%;transform:translate(-50%,50%);font-size:13px;z-index:2">'+mm.sym+'</div>';
  inner+='<div style="flex:1;position:relative">'+m
   +'<div style="position:absolute;bottom:'+P(l2)+'%;height:'+(P(h2)-P(l2))+'%;left:calc(50% - 1px);width:2px;background:'+cor+';opacity:.75"></div>'
   +'<div style="position:absolute;bottom:'+yB+'%;height:'+Math.max(yA-yB,0.6)+'%;left:25%;width:50%;background:'+cor+';border-radius:1px"></div></div>';});
 const ult=+k[k.length-1][4];
 return '<div class="card"><h3>🕯️ '+par+' — velas de '+config.intervalo+' · preço '+ult.toFixed(4)+' · RSI '+(bot.ultimoRSI[par]!=null?bot.ultimoRSI[par]:'—')+' <span style="font-size:11px;color:#888">(🎯 entrada · ✅ win · ❌ loss)</span></h3><div class="ve">'+inner+'</div></div>';}
async function renderPainel(){
 const min=Math.floor((Date.now()-bot.inicio)/60000);
 const up=min>=60?Math.floor(min/60)+'h '+(min%60)+'m':min+' min';
 const real=config.modo==='real',base=Number(config.valorOperacao)||1,st=config.stats;
 const tot=st.w+st.l,acerto=tot?Math.round(st.w/tot*100):0;
 const saldo=real?(bot.saldoReal!=null?bot.saldoReal.toFixed(2)+' (Binance)':'—'):Number(config.saldoSim).toFixed(2)+' (simulado)';
 const modo=real?'<b style="color:#ff5252">💰 REAL</b>':'<b style="color:#69f0ae">🧪 SIMULAÇÃO</b>';
 let banner='';
 if(!config.apiKey)banner+='<div class="ban e">⚠️ Sem API Key — <a href="/config">configure aqui</a></div>';
 if(bot.erro)banner+='<div class="ban e">⚠️ Último erro: '+esc(bot.erro)+'</div>';
 if(real)banner+='<div class="ban a">⚠️ REAL (Spot): só COMPRAS · mínimo ~10 USDT por ordem</div>';
 let graf='<div class="card"><div class="vazio">Aguardando primeiro ciclo (até 1 min)…</div></div>';
 const ab=Object.keys(config.posicoes);
 let foco=null;
 if(ab.length)foco=ab[0];
 else{let m=null;for(const s of config.pares){const v=bot.ultimoRSI[s];if(v!=null&&(m===null||v<bot.ultimoRSI[m]))m=s;}foco=m||config.pares[0];}
 if(foco){try{graf=velasHTML(await klines(foco),foco);}catch(e){}}
 let rank='<div class="vazio">Escaneando…</div>';
 const rk=Object.keys(bot.ultimoRSI).map(s=>({s,v:bot.ultimoRSI[s]})).sort((a,b)=>a.v-b.v);
 if(rk.length)rank='<table><tr><th>#</th><th>Moeda</th><th>RSI</th><th>Situação</th></tr>'+rk.map((r,i)=>{
  const C=+config.rsiCompra,V=+config.rsiVenda;
  const sit=config.posicoes[r.s]?'💰 POSIÇÃO ABERTA':r.v<=C?'<span style="color:#69f0ae">🟢 COMPRAR</span>':r.v>=V?'<span style="color:#ff5252">🔴 '+(real?'VENDA (só sim)':'VENDER')+'</span>':'⏣ aguardando';
  const cor=r.v<=C?'#69f0ae':r.v>=V?'#ff5252':'#ffd700';
  return '<tr><td class="hora">'+(i+1)+'</td><td><b>'+r.s+'</b></td><td><b style="color:'+cor+'">'+r.v+'</b></td><td>'+sit+'</td></tr>';}).join('')+'</table>';
 const posL=ab.map(s=>{const p=config.posicoes[s];
  return '<tr><td><b>'+s+'</b></td><td>'+(p.direcao==='compra'?'📈':'📉')+'</td><td>'+Number(p.qty).toFixed(6)+'</td><td>'+Number(p.preco).toFixed(4)+'</td><td>'+Number(p.valor).toFixed(2)+(p.escalada?' 🔁':'')+'</td></tr>';}).join('');
 const tPos=posL?'<table><tr><th>Par</th><th>Dir</th><th>Qtd</th><th>Entrada</th><th>USDT</th></tr>'+posL+'</table>':'<div class="vazio">Nenhuma — o robô está caçando a melhor moeda…</div>';
 const ops=config.hist.slice(0,25).map(o=>'<tr><td class="hora">'+new Date(o.t).toLocaleTimeString('pt-BR')+'</td><td>'+esc(o.txt)+'</td></tr>').join('');
 const tOps=ops?'<table><tr><th>Hora</th><th>Ação</th></tr>'+ops+'</table>':'<div class="vazio">Nada ainda — compra RSI ≤ '+config.rsiCompra+' · vende ≥ '+config.rsiVenda+' · fecha em '+config.rsiNeutro+'</div>';
 return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="refresh" content="10"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MatrixGold 3.0</title>'+CSS+'</head><body><div class="wrap">'
 +'<h1>🪙 MATRIXGOLD 3.0</h1><div class="sub">'+(config.melhor?'🎯 Escolhe automaticamente a MELHOR moeda':'Opera todos os pares')+' · Recuperação '+base+'→'+(base*2)+' (máx.)</div>'
 +banner
 +'<div><span class="pill">🟢 Online <b>'+up+'</b></span><span class="pill">🤖 Robô <b>ATIVO</b></span><span class="pill">Modo '+modo+'</span><span class="pill">Saldo <b>'+saldo+'</b></span><span class="pill">Ciclo <b>'+(bot.ultimoCiclo||'—')+'</b></span><span class="pill">✅ <b>'+st.w+'</b> · ❌ <b>'+st.l+'</b> · 📊 <b>'+acerto+'%</b></span><span class="pill">💰 Total <b>'+(st.pnl>=0?'+':'')+Number(st.pnl).toFixed(4)+' USDT</b></span></div>'
 +graf
 +'<div class="card"><h3>🔎 ANÁLISE DO MERCADO — scanner RSI</h3>'+rank+'</div>'
 +'<div class="card"><h3>📦 POSIÇÃO ABERTA</h3>'+tPos+'</div>'
 +'<div class="card"><h3>📜 HISTÓRICO</h3>'+tOps+'</div>'
 +'<div class="sub" style="margin-top:12px">Atualiza a cada 10s · <a href="/config">⚙️ CONFIGURAÇÕES</a></div></div></body></html>';}
app.get('/',async(req,res)=>{try{res.send(await renderPainel());}catch(e){res.send('Erro: '+esc(e.message));}});
app.get('/status',async(req,res)=>{try{res.send(await renderPainel());}catch(e){res.send('Erro');}});
app.get('/config',(req,res)=>{
 const msg=req.query.msg?esc(req.query.msg):'';
 const kd=config.apiKey?'(salva: '+config.apiKey.slice(0,4)+'…) — vazio = manter':'';
 const pc=config.pin?'<label>🔑 PIN (obrigatório)<br><input type="password" name="pin" style="width:100%"></label>':'<label>🔑 Criar PIN<br><input type="text" name="pin" placeholder="ex: 1234"></label>';
 res.send('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Config</title>'+CSS+'</head><body><div class="wrap" style="max-width:600px">'
 +'<h1>⚙️ MatrixGold 3.0</h1><div class="sub">Configurações</div>'
 +(msg?'<div class="ban '+(String(req.query.msg).startsWith('✅')?'o':'e')+'">'+msg+'</div>':'')
 +'<form method="POST" action="/config">'
 +'<label>API Key '+kd+'<br><input type="text" name="apiKey" style="width:100%"></label>'
 +'<label>API Secret (vazio = manter)<br><input type="password" name="apiSecret" style="width:100%"></label>'
 +'<label><input type="checkbox" name="melhor"'+(config.melhor?' checked':'')+'> 🎯 Escolher automaticamente a MELHOR moeda (1 entrada por vez)</label>'
 +'<label>Modo: <input type="radio" name="modo" value="simulacao"'+(config.modo==='simulacao'?' checked':'')+'> 🧪 Simulação &nbsp;<input type="radio" name="modo" value="real"'+(config.modo==='real'?' checked':'')+'> 💰 Real</label>'
 +'<label>Moedas do scanner (vírgula)<br><input type="text" name="pares" value="'+config.pares.join(', ')+'" style="width:100%"></label>'
 +'<label>Vela: <select name="intervalo"><option value="5m"'+(config.intervalo==='5m'?' selected':'')+'>5 min</option><option value="15m"'+(config.intervalo==='15m'?' selected':'')+'>15 min</option><option value="1h"'+(config.intervalo==='1h'?' selected':'')+'>1 hora</option></select></label>'
 +'<label>RSI período <input type="number" name="rsiPeriodo" value="'+config.rsiPeriodo+'" style="width:60px"></label>'
 +'<label>Comprar RSI ≤ <input type="number" name="rsiCompra" value="'+config.rsiCompra+'" style="width:60px"></label>'
 +'<label>Vender RSI ≥ <input type="number" name="rsiVenda" value="'+config.rsiVenda+'" style="width:60px"></label>'
 +'<label>Fechar quando RSI volta a <input type="number" name="rsiNeutro" value="'+config.rsiNeutro+'" style="width:60px"></label>'
 +'<label>Valor base (USDT) <input type="number" name="valorOperacao" value="'+config.valorOperacao+'" style="width:80px"></label>'
 +'<label>Saldo da simulação <input type="number" name="saldoSim" value="'+config.saldoSim+'" style="width:90px"></label>'
 +pc
 +'<label><input type="checkbox" name="zerar"> 🧹 Zerar estatísticas e histórico</label>'
 +'<button>💾 SALVAR</button></form>'
 +'<div class="sub" style="margin-top:14px"><a href="/">← Voltar ao painel</a></div></div></body></html>';});
app.post('/config',(req,res)=>{
 const b=req.body,voltar=m=>res.redirect('/config?msg='+encodeURIComponent(m));
 if(config.pin&&String(b.pin||'')!==config.pin)return voltar('❌ PIN incorreto.');
 const pares=String(b.pares||'').split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
 if(!pares.length)return voltar('❌ Informe ao menos uma moeda.');
 if(String(b.apiKey||'').trim())config.apiKey=String(b.apiKey).trim();
 if(String(b.apiSecret||'').trim())config.apiSecret=String(b.apiSecret).trim();
 if(!config.apiKey)return voltar('❌ Informe a API Key.');
 config.melhor=b.melhor==='on';
 config.modo=b.modo==='real'?'real':'simulacao';
 config.pares=pares;
 config.intervalo=['5m','15m','1h'].includes(b.intervalo)?b.intervalo:'15m';
 config.rsiPeriodo=Number(b.rsiPeriodo)||14;
 config.rsiCompra=Number(b.rsiCompra)||30;
 config.rsiVenda=Number(b.rsiVenda)||70;
 config.rsiNeutro=Math.min(Math.max(Number(b.rsiNeutro)||50,config.rsiCompra+1),config.rsiVenda-1);
 config.valorOperacao=Number(b.valorOperacao)>0?Number(b.valorOperacao):1;
 config.saldoSim=Number(b.saldoSim)>=0?Number(b.saldoSim):100;
 if(!config.pin&&String(b.pin||'').trim())config.pin=String(b.pin).trim();
 if(b.zerar==='on'){config.stats={w:0,l:0,pnl:0};config.hist=[];config.mg={};}
 persistir();
 registrar('⚙️ Config salva — modo '+config.modo+' · '+(config.melhor?'melhor moeda automática':'todos os pares')+' · '+pares.length+' moedas no scanner','in');
 voltar('✅ Salvo! Robô aplicando agora.');});
setInterval(ciclo,60000);
setTimeout(ciclo,4000);
app.listen(PORT,()=>console.log('🚀 MatrixGold 3.0 — porta '+PORT));
