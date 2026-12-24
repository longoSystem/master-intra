#!/usr/bin/env node
// Gera (ou completa) o `.env` local a partir do `.env.example`, de forma idempotente.
// - Nunca sobrescreve um `.env` existente: apenas acrescenta chaves ausentes.
// - Segredos gerados com crypto.randomBytes(32), distintos entre si e NUNCA impressos.
// - Ao final imprime somente NOMES de chaves que exigem preenchimento manual.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const caminhoExemplo = resolve(raiz, '.env.example');
const caminhoEnv = resolve(raiz, '.env');
const caminhoGitignore = resolve(raiz, '.gitignore');

function garantirEnvIgnorado() {
  const conteudo = existsSync(caminhoGitignore) ? readFileSync(caminhoGitignore, 'utf8') : '';
  const linhas = conteudo.split(/\r?\n/).map((l) => l.trim());
  if (!linhas.includes('.env')) {
    appendFileSync(caminhoGitignore, `${conteudo.endsWith('\n') || conteudo === '' ? '' : '\n'}.env\n`);
  }
}

/** @returns {Array<{ chave: string, valor: string }>} */
function lerPares(texto) {
  const pares = [];
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linha.trim());
    if (m) pares.push({ chave: m[1], valor: m[2] });
  }
  return pares;
}

const segredos = new Set(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'FIELD_ENCRYPTION_KEY', 'HASH_PEPPER']);
const gerados = new Set();
function novoSegredo() {
  let valor;
  do {
    valor = randomBytes(32).toString('hex');
  } while (gerados.has(valor));
  gerados.add(valor);
  return valor;
}

const padroesDev = {
  DATABASE_URL:
    '"postgresql://master_intra_app:SUBSTITUA_PELA_SENHA_RUNTIME@localhost:5432/master-intra-saas?schema=public"',
  DATABASE_MIGRATION_URL:
    '"postgresql://master_intra_migrator:SUBSTITUA_PELA_SENHA_MIGRATION@localhost:5432/master-intra-saas?schema=public"',
  PORT: '3333',
  NODE_ENV: 'development',
  API_PUBLIC_URL: 'http://localhost:3333',
  WEB_PUBLIC_URL: 'http://localhost:5173',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_USE_MAILPIT: 'true',
  EMAIL_FROM: 'no-reply@masterintra.local',
  STORAGE_DRIVER: 'local_private',
  STORAGE_LOCAL_DIR: './.private-storage',
  ANTIVIRUS_DRIVER: 'none',
  OIDC_ENABLED: 'false',
};

function valorPara(chave, valorExemplo) {
  if (segredos.has(chave)) return novoSegredo();
  if (Object.hasOwn(padroesDev, chave)) return padroesDev[chave];
  return valorExemplo;
}

if (!existsSync(caminhoExemplo)) {
  console.error('Arquivo .env.example não encontrado na raiz.');
  process.exit(1);
}

garantirEnvIgnorado();
const exemplo = lerPares(readFileSync(caminhoExemplo, 'utf8'));
const finais = new Map();

if (!existsSync(caminhoEnv)) {
  const linhas = ['# Gerado por scripts/gerar-env-local.mjs — NÃO COMMITAR', ''];
  for (const { chave, valor } of exemplo) {
    const v = valorPara(chave, valor);
    finais.set(chave, v);
    linhas.push(`${chave}=${v}`);
  }
  writeFileSync(caminhoEnv, `${linhas.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
  console.log(`.env criado com ${exemplo.length} chaves (valores não exibidos).`);
} else {
  const atual = readFileSync(caminhoEnv, 'utf8');
  for (const { chave, valor } of lerPares(atual)) finais.set(chave, valor);
  const ausentes = exemplo.filter(({ chave }) => !finais.has(chave));
  if (ausentes.length > 0) {
    const bloco = ausentes.map(({ chave, valor }) => {
      const v = valorPara(chave, valor);
      finais.set(chave, v);
      return `${chave}=${v}`;
    });
    appendFileSync(caminhoEnv, `${atual.endsWith('\n') ? '' : '\n'}${bloco.join('\n')}\n`, 'utf8');
  }
  console.log(`.env já existia: ${ausentes.length} chave(s) ausente(s) acrescentada(s): ${ausentes.map((a) => a.chave).join(', ') || 'nenhuma'}.`);
}

const opcionais = new Set([
  'SMTP_USER', 'SMTP_PASS', 'CLAMAV_HOST', 'CLAMAV_PORT',
  'OIDC_ISSUER_URL', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_REDIRECT_URI',
]);
const manuais = [];
const opcionaisVazias = [];
for (const [chave, valor] of finais) {
  const limpo = valor.replace(/^"|"$/g, '').trim();
  const pendente = limpo === '' || limpo.includes('SUBSTITUA_');
  if (!pendente) continue;
  (opcionais.has(chave) ? opcionaisVazias : manuais).push(chave);
}
console.log(`Chaves que exigem preenchimento manual: ${manuais.join(', ') || 'nenhuma'}`);
if (opcionaisVazias.length > 0) {
  console.log(`Chaves opcionais vazias (preencher só se usar o recurso): ${opcionaisVazias.join(', ')}`);
}
