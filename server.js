// MATRIXGOLD — MULTI-PARES v2 (server.js) — validacao a prova de bala
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const CAB = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': 'application/json' };
const FAVORITOS = ['PAXGUSDT','BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','DOTUSDT','LTCUSDT','TRXUSDT'];

const estado = {
  ligado:false, modo:'reversao', risco:'1to1', saldo:10000,
  pos:null, historico:[], log:[], preco:0, fonte:'', rsi:50,
  mercadoAberto:true, atualizado:0, ultimoFechamento:0,
  stats:{wins:0,losses:0,tempos:0}, erro:'', par:'PAXGUSDT'
};
let velas = []; let rsiAnterior = 50;
const RSI_P = 14, ALVO_PCT = 0.006, STOP_PCT = 0.006, APOSTA_USD = 1000;

function anota(m){ const l=new Date().toISOString()+' | '+m; estado.log.push(l); if(estado.log.length>60) estado.log=estado.log.slice(-60); console.log('LOG: '+m); }
function salva(){ try{ fs.writeFileSync(path.join(__dirname,'estado.json'), JSON.stringify(estado)); }catch(e){} }
function carrega(){ try{ const a=path.join(__dirname,'estado.json'); if(fs.existsSync(a)) Object.assign(estado, JSON.parse(fs.readFileSync(a,'utf8'))); }catch(e){} if(!estado.par) estado.par='PAXGUSDT'; }

function calcRSI(f){ if(f.length<RSI_P+1) return 50; const u=f.slice(-(RSI_P+1)); let g=0,p=0; for(let i=1;i<u.length;i++){ const d=u[i]-u[i-1]; if(d>=0) g+=d; else p-=d; } if(p===0) return 100; return Math.round((100-100/(1+g/p))*100)/100; }

async function buscaPreco(){
  const par = estado.par || 'PAXGUSDT';
  try{
    const r = await fetch('https://api.binance.com/api/v3/klines?symbol='+par+'&interval=5m&limit=100', { headers: CAB });
    const d = await r.json();
    if(!Array.isArray(d) || d.length<20) throw new Error('resposta estranha');
    velas = d.map(v=>Number(v[4]));
    estado.preco = velas[velas.length-1];
    estado.fonte = par.replace('USDT','/USDT');
    estado.rsi = calcRSI(velas);
    estado.mercadoAberto = true;
    estado.atualizado = Date.now();
    if(estado.erro!==''){ estado.erro=''; anota('Preco voltou: '+par); }
  }catch(e){
    if(par==='PAXGUSDT'){
      try{ const r2=await fetch('https://api.coinbase.com/v2/prices/PAXG-USD/spot',{headers:CAB}); const d2=await r2.json(); const p2=Number(d2.data.amount); if(p2>0){ estado.preco=p2; estado.fonte='Coinbase PAXG'; estado.mercadoAberto=true; estado.atualizado=Date.now(); estado.erro=''; } }catch(e2){ estado.erro='Sem resposta: '+e.message; }
    } else estado.erro='Sem resposta: '+e.message;
  }
}

function abrePos(lado){
  if(Date.now()-estado.ultimoFechamento < 5*60*1000) return;
  const en=estado.preco;
  const al = lado==='compra' ? en*(1+ALVO_PCT) : en*(1-ALVO_PCT);
  const st = lado==='compra' ? en*(1-STOP_PCT) : en*(1+STOP_PCT);
  estado.pos = { lado:lado, entrada:en, abertura:Date.now(), alvo:al, stop:st, aposta:APOSTA_USD, par:estado.par };
  anota('ABRIU '+lado.toUpperCase()+' '+estado.par+' a '+en.toFixed(4)+' | alvo '+al.toFixed(4)+' | stop '+st.toFixed(4));
  salva();
}
function fechaPos(saida,motivo){
  const p=estado.pos; if(!p) return;
  const un=p.aposta/p.entrada;
  let r = p.lado==='compra' ? (saida-p.entrada)*un : (p.entrada-saida)*un;
  r = Math.round(r*100)/100;
  estado.saldo = Math.round((estado.saldo+r)*100)/100;
  if(r>=0) estado.stats.wins++; else estado.stats.losses++;
  const durou=(Date.now()-p.abertura)/60000;
  estado.historico.push({ par:p.par, lado:p.lado, entrada:p.entrada, saida:saida, resultado:r, motivo:motivo, durouMin:Math.round(durou) });
  if(estado.historico.length>100) estado.historico=estado.historico.slice(-100);
  estado.pos=null; estado.ultimoFechamento=Date.now();
  anota('FECHOU ('+motivo+'): '+(r>=0?'+':'')+r+' USD | saldo '+estado.saldo);
  salva();
}
function pensa(){
  if(!estado.ligado){ rsiAnterior=estado.rsi; return; }
  if(estado.preco<=0) return;
  if(!estado.pos){
    if(rsiAnterior>=70 && estado.rsi<70) abrePos('venda');
    else if(rsiAnterior<=30 && estado.rsi>30) abrePos('compra');
  } else {
    const p=estado.pos;
    if(p.lado==='compra'){
      if(estado.preco>=p.alvo) fechaPos(p.alvo,'alvo');
      else if(estado.preco<=p.stop) fechaPos(p.stop,'stop');
    } else {
      if(estado.preco<=p.alvo) fechaPos(p.alvo,'alvo');
      else if(estado.preco>=p.stop) fechaPos(p.stop,'stop');
    }
  }
  rsiAnterior=estado.rsi;
}

// ---------------- ESPELHO BINANCE ----------------
const ESP_MODO=process.env.BINANCE_MODO||'desligado';
const ESP_KEY=process.env.BINANCE_KEY||'';
const ESP_SECRET=process.env.BINANCE_SECRET||'';
const ESP_USDT=Number(process.env.BINANCE_ORDEM_USDT||'20');
function espPar(){ return estado.par||'PAXGUSDT'; }
function espUrl(){ return ESP_MODO==='demo'?'https://testnet.binance.vision':ESP_MODO==='real'?'https://api.binance.com':''; }
function espAtivo(){ return (ESP_MODO==='demo'||ESP_MODO==='real') && ESP_KEY!=='' && ESP_SECRET!==''; }
async function espChamada(metodo,caminho,params){
  if(!espAtivo()) return null;
  try{
    const p=Object.assign({},params||{}); p.timestamp=Date.now(); p.recvWindow=20000;
    const qs=new URLSearchParams(p).toString();
    const sig=crypto.createHmac('sha256',ESP_SECRET).update(qs).digest('hex');
    const r=await fetch(espUrl()+caminho+'?'+qs+'&signature='+sig,{method:metodo,headers:{'User-Agent':'Mozilla/5.0','X-MBX-APIKEY':ESP_KEY}});
    return await r.json();
  }catch(e){ return null; }
}
async function espSaldo(ativo){
  const c=await espChamada('GET','/api/v3/account',{});
  if(!c||!c.balances) return 0;
  let t=0; for(const b of c.balances){ if(b.asset===ativo) t=Number(b.free)+Number(b.locked); }
  return t;
}
async function espVenderTudo(tem,par){
  try{
    const r=await fetch(espUrl()+'/api/v3/exchangeInfo?symbol='+par,{headers:CAB});
    const d=await r.json();
    let step=0.001;
    (d.symbols||[]).forEach(s=>(s.filters||[]).forEach(f=>{ if(f.filterType==='LOT_SIZE') step=Number(f.stepSize); }));
    const casas=Math.round(1/step);
    const qtd=Math.floor(tem*casas)/casas;
    if(qtd<=0) return;
    const res=await espChamada('POST','/api/v3/order',{symbol:par,side:'SELL',type:'MARKET',quantity:qtd});
    if(res&&res.orderId) anota('ESPELHO '+ESP_MODO.toUpperCase()+' ('+par+'): VENDA ok, ordem '+res.orderId);
    else anota('ESPELHO '+ESP_MODO.toUpperCase()+' ('+par+'): venda falhou: '+JSON.stringify(res));
  }catch(e){}
}
setInterval(async function(){
  if(!espAtivo()) return;
  try{
    const par=espPar(); const ativo=par.replace('USDT','');
    const comprado = estado.pos && estado.pos.lado==='compra';
    const tem = await espSaldo(ativo);
    if(comprado && tem<=0){
      const res=await espChamada('POST','/api/v3/order',{symbol:par,side:'BUY',type:'MARKET',quoteOrderQty:ESP_USDT});
      if(res&&res.orderId) anota('ESPELHO '+ESP_MODO.toUpperCase()+' ('+par+'): COMPRA ok, ordem '+res.orderId);
      else anota('ESPELHO '+ESP_MODO.toUpperCase()+' ('+par+'): compra falhou: '+JSON.stringify(res));
    } else if(!comprado && tem>0){ await espVenderTudo(tem,par); }
  }catch(e){}
},60000);

// ---------------- VALIDACAO DE PAR (3 CAMADAS) ----------------
let listaPares = null;
async function carregaListaPares(){
  try{
    const r=await fetch('https://api.binance.com/api/v3/exchangeInfo',{headers:CAB});
    const d=await r.json();
    if(Array.isArray(d.symbols) && d.symbols.length>10){
      listaPares=new Set(d.symbols.filter(s=>s.status==='TRADING'&&s.quoteAsset==='USDT').map(s=>s.symbol));
      anota('Lista de pares carregada: '+listaPares.size+' moedas liberadas.');
    } else { listaPares=null; }
  }catch(e){ listaPares=null; }
}
async function parValido(p){
  if(!/^[A-Z0-9]{2,16}USDT$/.test(p)) return false;
  if(FAVORITOS.indexOf(p)>=0) return true;               // camada 1: populares sempre liberados
  if(!listaPares){                                        // camada 2: tenta a lista cheia
    await carregaListaPares();
    if(!listaPares){                                     // lista falhou? camada 3: pergunta o preco do par
      try{
        const r=await fetch('https://api.binance.com/api/v3/ticker/price?symbol='+p,{headers:CAB});
        const d=await r.json();
        return !!d.price;
      }catch(e){ return false; }
    }
  }
  if(listaPares.has(p)) return true;
  try{                                                    // nao esta na lista? confere direto tambem
    const r=await fetch('https://api.binance.com/api/v3/ticker/price?symbol='+p,{headers:CAB});
    const d=await r.json();
    return !!d.price;
  }catch(e){ return false; }
}

// ---------------- SERVIDOR WEB ----------------
function corpo(req){ return new Promise(function(res){ let d=''; req.on('data',function(p){d+=p;}); req.on('end',function(){ try{res(JSON.parse(d||'{}'));}catch(e){res({});} }); }); }
function responde(res,cod,dados){ res.writeHead(cod,{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}); res.end(JSON.stringify(dados)); }
function arq(res,nome,tipo){ fs.readFile(path.join(__dirname,nome),function(err,c){ if(err){res.writeHead(404);res.end('Nao encontrado');return;} res.writeHead(200,{'Content-Type':tipo}); res.end(c); }); }
const TIPOS={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};

const servidor=http.createServer(async function(req,res){
  const u=new URL(req.url,'http://x'); const rota=u.pathname;
  if(req.method==='OPTIONS'){ responde(res,200,{ok:true}); return; }
  if(rota==='/api/estado'){ responde(res,200,estado); return; }
  if(rota==='/api/pulse'){ responde(res,200,{ok:true}); return; }
  if(rota==='/api/ligar'){ estado.ligado=true; anota('Robo LIGADO.'); salva(); responde(res,200,estado); return; }
  if(rota==='/api/desligar'){ estado.ligado=false; anota('Robo PAUSADO.'); salva(); responde(res,200,estado); return; }

  if(rota==='/api/par'){
    const b=await corpo(req);
    const novo=String(b.valor||u.searchParams.get('valor')||'').toUpperCase().trim();
    if(novo && novo!==estado.par){
      const ok=await parValido(novo);
      if(ok){
        if(estado.pos){ anota('Troca negada: feche a posicao antes de mudar de par.'); }
        else{
          const antigo=estado.par;
          estado.par=novo; velas=[]; rsiAnterior=50;
          if(espAtivo() && antigo && antigo!==novo){ const t=await espSaldo(antigo.replace('USDT','')); if(t>0) await espVenderTudo(t,antigo); }
          anota('PAR TROCADO: '+novo);
          await buscaPreco();
        }
      } else {
        anota('PAR INVALIDO ou Binance nao confirmou: '+novo+' — tenta de novo em 1 min');
      }
    }
    salva(); responde(res,200,estado); return;
  }

  if(rota==='/api/painel' || rota==='/api/acao'){
    const b=await corpo(req);
    const acao=String(b.acao||u.searchParams.get('acao')||'');
    if(acao==='fechar'){ if(estado.pos) fechaPos(estado.preco,'manual'); }
    else if(acao==='resetar'){ estado.saldo=10000; estado.pos=null; estado.historico=[]; estado.stats={wins:0,losses:0,tempos:0}; anota('Conta ZERADA.'); }
    salva(); responde(res,200,estado); return;
  }

  if(rota==='/'||rota==='/index.html'){ arq(res,'index.html','text/html; charset=utf-8'); return; }
  const e=path.extname(rota);
  if(e&&TIPOS[e]){ arq(res,rota.replace(/^\//,''),TIPOS[e]); return; }
  responde(res,404,{erro:'rota desconhecida'});
});

carrega();
buscaPreco();
setInterval(buscaPreco,60000);
setInterval(pensa,30000);
carregaListaPares();
if(espAtivo()) anota('ESPELHO BINANCE ativo: modo '+ESP_MODO+' | par segue o painel');
servidor.listen(PORT,function(){ console.log('MATRIXGOLD v2 online | porta '+PORT+' | par: '+estado.par); });
