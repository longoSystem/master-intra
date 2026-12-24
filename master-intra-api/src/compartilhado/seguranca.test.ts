import { randomBytes } from 'node:crypto';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirAplicacao } from '../aplicacao.js';
import { validarAmbiente } from '../config/ambiente.js';
import { opcoesLogger } from './utilitarios/logger.js';

const ORIGEM = 'http://localhost:5173';

describe('Segurança HTTP (RNF-SEG-01/08, RNF-OBS-03)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const segredo = () => randomBytes(32).toString('hex');
    app = await construirAplicacao({
      silenciarLogs: true,
      ambiente: validarAmbiente({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://teste:teste@localhost:1/inexistente',
        JWT_ACCESS_SECRET: segredo(),
        JWT_REFRESH_SECRET: segredo(),
        FIELD_ENCRYPTION_KEY: segredo(),
        HASH_PEPPER: segredo(),
        CORS_ALLOWED_ORIGINS: ORIGEM,
        WORKER_ENABLED: 'false',
      }),
    });
    await app.ready();
  });

  afterAll(() => app.close());

  it('envia HSTS, CSP, nosniff e bloqueio de iframe', async () => {
    const { headers } = await app.inject('/api/v1/saude');
    expect(headers['strict-transport-security']).toContain('includeSubDomains');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('só libera CORS para origens da allowlist', async () => {
    const pedir = (origin: string) => app.inject({ url: '/api/v1/saude', headers: { origin } });
    expect((await pedir(ORIGEM)).headers['access-control-allow-origin']).toBe(ORIGEM);
    expect((await pedir('https://malicioso.invalid')).headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each(['login', 'login/mfa', 'esqueci-senha', 'redefinir-senha'])('limita /auth/%s a 10 tentativas por minuto', async (rota) => {
    const tentar = () => app.inject({ method: 'POST', url: `/api/v1/auth/${rota}`, remoteAddress: `10.1.0.${rota.length}`, payload: {} });
    for (let i = 0; i < 10; i += 1) expect((await tentar()).statusCode).not.toBe(429);
    const bloqueada = await tentar();
    expect(bloqueada.statusCode).toBe(429);
    expect(bloqueada.json()).toMatchObject({ codigo: expect.any(String), id_requisicao: expect.any(String) });
  });

  it('recarregar a página muitas vezes não esbarra no limite do login', async () => {
    for (let i = 0; i < 20; i += 1) {
      const r = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', remoteAddress: '10.2.0.1' });
      expect(r.statusCode).toBe(401);
    }
  });

  it('propaga o id da requisição recebido e descarta valores inseguros', async () => {
    const pedir = (id: string) => app.inject({ url: '/api/v1/nao-existe', headers: { 'x-request-id': id } });
    const aceito = await pedir('rastreio-12345678');
    expect(aceito.headers['x-request-id']).toBe('rastreio-12345678');
    expect(aceito.json()).toMatchObject({ id_requisicao: 'rastreio-12345678' });
    expect((await pedir('<script>alert(1)</script>')).headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('Logs sem dados pessoais (RNF-OBS-01)', () => {
  function registrar(objeto: object): string {
    let saida = '';
    const destino = new Writable({
      write(pedaco: Buffer, _codificacao, pronto) {
        saida += pedaco.toString();
        pronto();
      },
    });
    pino(opcoesLogger('test'), destino).info(objeto, 'teste');
    return saida;
  }

  it('redige campos sensíveis em qualquer nível usado', () => {
    const saida = registrar({ senha: 'segredo-1', corpo: { cpf: 'segredo-2' }, req2: { body: { email: 'segredo-3' } } });
    expect(saida).not.toMatch(/segredo-/);
  });

  it('omite query string e IP da requisição', () => {
    const saida = registrar({ req: { method: 'GET', url: '/api/v1/busca?q=termo-privado', ip: '10.0.0.9' } });
    expect(saida).toContain('/api/v1/busca');
    expect(saida).not.toMatch(/termo-privado|10\.0\.0\.9/);
  });

  it('omite a mensagem do Prisma e mascara e-mail e CPF nas demais', () => {
    const doPrisma = Object.assign(new Error('Key (nome)=(Pessoa Fulana) already exists'), { name: 'PrismaClientKnownRequestError', code: 'P2002' });
    const saidaPrisma = registrar({ err: doPrisma });
    expect(saidaPrisma).toContain('P2002');
    expect(saidaPrisma).not.toContain('Pessoa Fulana');
    const saida = registrar({ err: new Error('Falha ao enviar para pessoa@teste.invalid, CPF 123.456.789-09') });
    expect(saida).toContain('Falha ao enviar');
    expect(saida).not.toMatch(/pessoa@|123\.456/);
  });
});
