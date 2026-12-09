// ================================================================
//  MATRIXGOLD — CÉREBRO COMPLETO (server.js)
//  Robô de papel (RSI 14 · reversão · risco 1:1) + Espelho Binance
//  Zero dependências: só módulos nativos do Node 18+
// ================================================================

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
  'Accept': 'application/json'
};

// ==================== 1. ESTADO ====================
const estado = {
  ligado: false,
  modo: 'reversao',
  risco: '1to1',
  saldo: 10000,
  pos: null,
  historico: [],
  log: [],
  preco: 0,
  fonte: '',
  rsi: 50,
  mercadoAberto: true,
  atualizado: 0,
  ultimoFechamento: 0,
  stats: { wins: 0, losses: 0, tempos: 0 },
  erro: ''
};

let velas = [];
let rsiAnterior = 50;

const PAR = 'PAXGUSDT';
const RSI_PERIODO = 14;
const ALVO_PCT = 0.006;   // alvo de 0,6%
const STOP_PCT = 0.006;   // stop de 0,6%  → risco 1:1
const APOSTA_USD = 1000;  // por operação, da banca fictícia de 10k

function anota(mensagem) {
  const linha = '[' + new Date().toISOString().
