// MATRIXGOLD v3.1 — server.js — espelho Binance + /config + DEBUG de conexao
const http=require('http'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const PORT=process.env.PORT||3000;
const CAB={'User-Agent':'Mozilla/5.0','Accept':'application/json'};
const FAVORITOS=['PAXGUSDT','BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','DOTUSDT','LTCUSDT','TRXUSDT'];

const estado={ligado:false,modo:'reversao',risco:'1to1',saldo:10000,pos:null,historico:[],log:[],preco:0,fonte:'',rsi:50,atualizado:0,ultimoFechamento:0,stats:{wins:0,losses:0},erro:'',par:'PAXGUSDT'};
let velas=[],rsiAnterior=50;
const RSI_P=14,ALVO=0.006,STOP=0.006,APOSTA=1000;

const ARQ_CH=path.join(__dirname,'chaves.json');
const ARQ_EST=path.join(__dirname,'estado.json');
let ch={modo:'desligado',key:'',secret:'',pin:'',ordem:20};
function carregaCh(){try{if(fs.existsSync(ARQ_CH))ch=Object.assign({modo:'desligado',key:'',secret:'',pin:'',ordem:20},JSON.parse(fs.readFileSync(ARQ_CH,'utf8')));}catch(e){}}
function salvaCh(){try{fs.writeFileSync(ARQ_CH,JSON.stringify(ch));}catch(e){}}
function conf(){return{modo:process.env.BINANCE_MODO||ch.modo,key:process.env.BINANCE_KEY||ch.key,secret:process.env.BINANCE_SECRET||ch.secret,usdt:Number(process.env.BINANCE_ORDEM_USDT||ch.ordem||20)};}
function bUrl(){const m=conf().modo;return m==='demo'?'https://testnet.binance.vision':'https://api.binance.com';}
function espAtivo(){const c=conf();return(c.modo==='demo'||c.modo==='real')&&!!c.key&&!!c.secret;}

function anota(m){estado.log.push(new Date().toISOString()+' | '+m);if(estado.log.length>60)estado.log=estado.log.slice(-60);console.log('LOG: '+m);}
function salva(){try{fs.writeFileSync(ARQ_EST,JSON.stringify(estado));}catch(e){}}
function carrega(){try{if(fs.existsSync(ARQ_EST))Object.assign(estado,JSON.parse(fs.readFileSync(ARQ_EST,'utf8')));}catch(e){}if(!estado.par)estado.par='PAXGUSDT';}

function rsiCalc(f){if(f.length<RSI_P+1)return 50;const u=f.slice(-(RSI_P+1));let g=0,p=0;for(let i=1;i<u.length;i++){const d=u[i]-u[i-1];if(d>=0)g+=d;else p-=d;}if(p===0)return 100;return Math.round((100-100/(1+g/p))*100)/100;}

async function pegaPreco(){
  const par=estado.par||'PAXGUSDT';
  try{
    const r=await fetch('https://api.binance.com/api/v3/klines?symbol='+par+'&interval=5m&limit=100',{headers:CAB});
    const d=await r.json();
    if(!Array.isArray(d)||d.length<20)throw new Error('resposta estranha');
    velas=d.map(v=>Number(v[4]));
    estado.preco=velas[velas.length-1];estado.fonte=par.replace('USDT','/USDT');
    estado.rsi=rsiCalc(velas);estado.atualizado=Date.now();estado.erro='';
  }catch(e){estado.erro='Sem resposta: '+e.message;}
}

function abrePos(lado){
  if(Date.now()-estado.ultimoFechamento<5*60*1000)return;
  const en=estado.preco;
  const al=lado==='compra'?en*(1+ALVO):en*(1-ALVO);
  const st=lado==='compra'?en*(1-STOP):en*(1+STOP);
  estado.pos={lado,entrada:en,abertura:Date.now(),alvo:al,stop:st,aposta:APOSTA,par:estado.par};
  anota('ABRIU '+lado.toUpperCase()+' '+estado.par+' a '+en.toFixed(4)+' | alvo '+al.toFixed(4)+' | stop '+st.toFixed(4));
  salva();
}
function fechaPos(saida,motivo){
  const p=estado.pos;if(!p)return;
  const un=p.aposta/p.entrada;
  let r=p.lado==='compra'?(saida-p.entrada)*un:(p.entrada-saida)*un;
  r=Math.round(r*100)/100;
  estado.saldo=Math.round((estado.saldo+r)*100)/100;
  if(r>=0)estado.stats.wins++;else estado.stats.losses++;
  estado.historico.push({par:p.par,lado:p.lado,entrada:p.entrada,saida,resultado:r,motivo,durouMin:Math.round((Date.now()-p.abertura)/60000)});
  if(estado.historico.length>100)estado.historico=estado.historico.slice(-100);
  estado.pos=null;estado.ultimoFechamento=Date.now();
  anota('FECHOU ('+motivo+'): '+(r>=0?'+':'')+r+' USD | saldo '+estado.saldo);salva();
}
async function pensa(){
  if(!estado.ligado){rsiAnterior=estado.rsi;return;}
  if(estado.preco<=0){rsiAnterior=estado.rsi;return;}
  if(!estado.pos){
    if(rsiAnterior>=70&&estado.rsi<70)abrePos('venda');
    else if(rsiAnterior<=30&&estado.rsi>30)abrePos('compra');
  }else{
    const p=estado.pos;
    if(p.lado==='compra'){if(estado.preco>=p.alvo)fechaPos(p.alvo,'alvo');else if(estado.preco<=p.stop)fechaPos(p.stop,'stop');}
    else{if(estado.preco<=p.alvo)fechaPos(p.alvo,'alvo');else if(estado.preco>=p.stop)fechaPos(p.stop,'stop');}
  }
  rsiAnterior=estado.rsi;
}

// -------- ESPELHO BINANCE (v3.1 com DEBUG) --------
async function espChamada(met,cam,params){
  if(!espAtivo())return null;
  const c=conf();
  try{
    const p=Object.assign({},params||{});p.timestamp=Date.now();p.recvWindow=20000;
    const qs=new URLSearchParams(p).toString();
    const sig=crypto.createHmac('sha256',c.secret).update(qs).digest('hex');
    const ac=new AbortController();const tm=setTimeout(()=>ac.abort(),12000);
    const r=await fetch(bUrl()+cam+'?'+qs+'&signature='+sig,{method:met,signal:ac.signal,headers:{'User-Agent':'Mozilla/5.0','X-MBX-APIKEY':c.key}});
    clearTimeout(tm);
    return await r.json();
  }catch(e){anota('DEBUG rede falhou: '+String(e.message||e).slice(0,90));return null;}
}
async function espTeste(){
  const c=conf();const falta=[];
  if(!c.key)falta.push('KEY vazia');
  if(!c.secret)falta.push('SECRET vazio');
  if(!falta.length&&c.modo!=='real'&&c.modo!=='demo')falta.push('modo "'+c.modo+'"');
  if(falta.length)return{ok:false,msg:'⚠️ CHAVES NAO CHEGARAM: '+falta.join(' + ')+' — cola tudo de novo e salva'};
  const r=await espChamada('GET','/api/v3/account',{});
  if(r&&Array.isArray(r.balances)){
    let u=0;r.balances.forEach(b=>{if(b.asset==='USDT')u+=Number(b.free)+Number(b.locked);});
    return{ok:true,msg:'CONECTADO ✅ Saldo USDT: '+u.toFixed(2)};
  }
  let causa,dica='';
  if(!r){causa='SEM RESPOSTA: o servidor nao conseguiu falar com a Binance (rede/timeout)';}
  else{
    const cod=(r.code!==undefined)?r.code:'(sem codigo)';
    const msg=String(r.msg||'').slice(0,80);
    causa='BINANCE RESPONDEU: codigo '+cod+' — '+msg;
    if(r.code===-2015||r.code===-2014)dica=' → KEY/SECRET errados ou IP restrito na chave';
    else if(r.code===-2018)dica=' → liga "Spot Trading" na chave';
    else if(r.code===-1021)dica=' → relogio: espera 1 min e testa de novo';
    else if(r.code===0||String(r.msg||'').indexOf('restricted location')>=0)dica=' → IP do RENDER bloqueado pela Binance — ME AVISA que trocamos a regiao do servidor!';
    else if(r.code===-1022)dica=' → SECRET nao bate com a KEY — confere se sao da mesma chave';
  }
  anota('DEBUG teste: '+causa+dica);
  return{ok:false,msg:causa+dica};
}
async function espSaldo(ativo){
  const r=await espChamada('GET','/api/v3/account',{});
  if(!r||!Array.isArray(r.balances))return 0;
  let t=0;for(const b of r.balances){if(b.asset===ativo)t=Number(b.free)+Number(b.locked);}
  return t;
}
async function espVende(tem,par){
  try{
    const r=await fetch(bUrl()+'/api/v3/exchangeInfo?symbol='+par,{headers:CAB});
    const d=await r.json();let step=0.001;
    (d.symbols||[]).forEach(s=>(s.filters||[]).forEach(f=>{if(f.filterType==='LOT_SIZE')step=Number(f.stepSize);}));
    const casas=Math.round(1/step);const qtd=Math.floor(tem*casas)/casas;
    if(qtd<=0)return;
    const res=await espChamada('POST','/api/v3/order',{symbol:par,side:'SELL',type:'MARKET',quantity:qtd});
    if(res&&res.orderId)anota('ESPELHO ('+par+'): VENDA ok, ordem '+res.orderId);
    else anota('ESPELHO ('+par+'): venda falhou '+(res?JSON.stringify(res).slice(0,110):'sem resposta'));
  }catch(e){}
}
setInterval(async()=>{
  if(!espAtivo())return;
  try{
    const par=estado.par||'PAXGUSDT',ativo=par.replace('USDT','');
    const comprado=estado.pos&&estado.pos.lado==='compra';
    const tem=await espSaldo(ativo);
    if(comprado&&tem<=0){
      const res=await espChamada('POST','/api/v3/order',{symbol:par,side:'BUY',type:'MARKET',quoteOrderQty:conf().usdt});
      if(res&&res.orderId)anota('ESPELHO REAL ('+par+'): COMPRA ok, ordem '+res.orderId);
      else anota('ESPELHO ('+par+'): compra falhou '+(res?JSON.stringify(res).slice(0,110):'sem resposta'));
    }else if(!comprado&&tem>0){await espVende(tem,par);}
  }catch(e){}
},60000);

// -------- PAGINA /config --------
function pagConfig(msg,ok){
  const c=conf(),salvo=!!ch.key;
  const st=espAtivo()?'<b style="color:#2ecc71">ESPELHO '+c.modo.toUpperCase()+' ARMADO ✅</b>':(salvo?'<b style="color:#f5c542">chave salva · modo '+c.modo+'</b>':'<b style="color:#ff6b6b">desligado</b>');
  const banner=msg?'<div style="background:'+(ok?'#0e2a1a':'#2a0f0f')+';border:1px solid '+(ok?'#2ecc71':'#ff6b6b')+';color:'+(ok?'#2ecc71':'#ff6b6b')+';padding:12px;border-radius:10px;font-weight:700;margin:10px 0">'+msg+'</div>':'';
  const pinLabel=salvo?'PIN atual:':'Escolhe um PIN (4 a 8 numeros) — tranca esta pagina:';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MatrixGold — Conta Binance</title>
<style>body{background:#090e13;color:#e8f0f7;font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:16px}h1{font-size:18px;color:#f5c542}
label{display:block;font-size:12px;color:#7f95a8;margin:12px 0 4px}input,select{width:100%;padding:11px;border-radius:10px;border:1px solid #1f2c3d;background:#0f1620;color:#e8f0f7;font-size:14px;box-sizing:border-box}
button{width:100%;padding:13px;margin-top:16px;border:0;border-radius:10px;background:#f5c542;color:#1a1400;font-weight:700;font-size:14px}
.st{font-size:13px;background:#0f1620;border:1px solid #1f2c3d;border-radius:10px;padding:10px;margin:8px 0}.nota{font-size:11px;color:#7f95a8;margin-top:14px;line-height:1.6}</style></head><body>
<h1>🔑 MatrixGold — Conta Binance</h1>
<div class="st">Agora: ${st} · ordem: ${c.usdt} USDT · par: ${estado.par}</div>${banner}
<form method="POST" action="/config">
<label>Modo</label><select name="modo">
<option value="real"${c.modo==='real'?' selected':''}>🔴 REAL — ordens de verdade</option>
<option value="demo"${c.modo==='demo'?' selected':''}>🟡 DEMO — testnet</option>
<option value="desligado"${c.modo==='desligado'?' selected':''}>⚫ DESLIGADO — só papel</option></select>
<label>API Key</label><input name="key" autocomplete="off" placeholder="${salvo?'*** salva — vazio pra manter':'cola tua API Key'}">
<label>API Secret</label><input name="secret" type="password" autocomplete="off" placeholder="${salvo?'*** salvo — vazio pra manter':'cola teu Secret'}">
<label>Valor por ordem (USDT)</label><input name="ordem" inputmode="numeric" value="${c.usdt}">
<label>${pinLabel}</label><input name="pin" type="password" inputmode="numeric" autocomplete="off">
<button>🔒 SALVAR E TESTAR CONEXÃO</button></form>
<div class="nota">Regras da chave: Leitura ✅ + Spot Trading ✅ + Saque ❌ + IP Unrestricted.<br>Chaves ficam SÓ no servidor. Anota teu PIN!</div>
</body></html>`;
}

// -------- SERVIDOR --------
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x');
  const rota=u.pathname;
  if(rota==='/api/estado'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(estado));return;}
  if(rota==='/api/pulse'){res.writeHead(200,{'Content-Type':'text/plain'});res.end('ok');return;}
  if(rota==='/api/ligar'){if(!estado.ligado){estado.ligado=true;anota('Robo LIGADO.');salva();}res.writeHead(200,{'Content-Type':'text/html'});res.end('<meta charset="UTF-8"><body style="background:#090e13;color:#2ecc71;font-family:sans-serif;text-align:center;padding-top:60px"><h1>✅ Robô LIGADO</h1><a style="color:#f5c542" href="/">← voltar</a></body>');return;}
  if(rota==='/api/desligar'){estado.ligado=false;anota('Robo DESLIGADO.');salva();res.writeHead(200,{'Content-Type':'text/html'});res.end('<meta charset="UTF-8"><body style="background:#090e13;color:#ff6b6b;font-family:sans-serif;text-align:center;padding-top:60px"><h1>⛔ Robô DESLIGADO</h1><a style="color:#f5c542" href="/">← voltar</a></body>');return;}
  if(rota==='/api/par'){
    const s=(u.searchParams.get('symbol')||'').toUpperCase();
    if(estado.pos){res.writeHead(200,{'Content-Type':'text/plain'});res.end('PAR TRAVADO: fecha a posicao primeiro!');return;}
    if(!/^[A-Z0-9]{2,16}USDT$/.test(s)){res.end('simbolo invalido');return;}
    try{const r=await fetch('https://api.binance.com/api/v3/ticker/price?symbol='+s,{headers:CAB});const d=await r.json();
      if(d.price){estado.par=s;anota('PAR TROCADO: '+s);salva();res.end('par trocado para '+s);}else res.end('par nao existe na Binance');
    }catch(e){res.end('erro ao conferir par');}
    return;
  }
  if(rota==='/config'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html'});res.end(pagConfig());return;}
  if(rota==='/config'&&req.method==='POST'){
    let b='';req.on('data',d=>b+=d);
    req.on('end',async()=>{
      const f=new URLSearchParams(b);
      const modo=f.get('modo')||'desligado',key=(f.get('key')||'').trim(),sec=(f.get('secret')||'').trim();
      const pin=(f.get('pin')||'').trim(),ordem=Number(f.get('ordem')||20);
      const jaTem=!!ch.key;
      if(jaTem&&ch.pin&&pin!==ch.pin){res.writeHead(200,{'Content-Type':'text/html'});res.end(pagConfig('❌ PIN errado!',false));return;}
      if(!jaTem&&!/^\d{4,8}$/.test(pin)){res.writeHead(200,{'Content-Type':'text/html'});res.end(pagConfig('❌ Escolhe um PIN de 4 a 8 numeros!',false));return;}
      if(!jaTem)ch.pin=pin;
      ch.modo=modo;
      if(key)ch.key=key;
      if(sec)ch.secret=sec;
      ch.ordem=ordem>0?ordem:20;
      salvaCh();
      anota('CONFIG: modo '+modo+' | key '+(key?key.length+' caracteres':'vazio')+' | secret '+(sec?sec.length+' caracteres':'vazio')+' | ordem '+ch.ordem+' USDT');
      const t=await espTeste();
      res.writeHead(200,{'Content-Type':'text/html'});res.end(pagConfig(t.msg,t.ok));
    });
    return;
  }
  if(rota==='/'||rota==='/index.html'){
    try{res.writeHead(200,{'Content-Type':'text/html'});res.end(fs.readFileSync(path.join(__dirname,'index.html')));}
    catch(e){res.writeHead(200,{'Content-Type':'text/plain'});res.end('MatrixGold v3.1 online. Faltando index.html');}
    return;
  }
  res.writeHead(404);res.end('nao achado');
}).listen(PORT,()=>console.log('MATRIXGOLD v3.1 online | porta '+PORT));

setInterval(async()=>{await pegaPreco();await pensa();},30000);

carregaCh();carrega();
anota('Robo '+(estado.ligado?'LIGADO.':'desligado.')+' | par '+estado.par);
pegaPreco();
