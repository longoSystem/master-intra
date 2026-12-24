import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { saudeRespostaSchema } from '@master-intra/contratos';
import { construirAplicacao } from '../../aplicacao.js';
import { validarAmbiente } from '../../config/ambiente.js';

describe('GET /api/v1/saude', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const ambiente = validarAmbiente({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas?schema=public',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
      HASH_PEPPER: randomBytes(32).toString('hex'),
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    });
    app = await construirAplicacao({ ambiente, silenciarLogs: true });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200 com contrato válido e x-request-id', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/api/v1/saude' });
    expect(resposta.statusCode).toBe(200);
    expect(saudeRespostaSchema.parse(resposta.json()).status).toBe('ok');
    expect(resposta.headers['x-request-id']).toBeTruthy();
    expect(resposta.headers['strict-transport-security']).toContain('max-age=31536000');
  });

  it('devolve envelope de erro padronizado para rota inexistente', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/api/v1/nao-existe' });
    expect(resposta.statusCode).toBe(404);
    const corpo = resposta.json<{ codigo: string; id_requisicao: string }>();
    expect(corpo.codigo).toBe('NAO_ENCONTRADO');
    expect(corpo.id_requisicao).toBeTruthy();
  });

  it('rejeita JWT_REFRESH_SECRET igual ao JWT_ACCESS_SECRET', () => {
    const segredo = randomBytes(32).toString('hex');
    expect(() =>
      validarAmbiente({
        DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas',
        JWT_ACCESS_SECRET: segredo,
        JWT_REFRESH_SECRET: segredo,
        FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
        HASH_PEPPER: randomBytes(32).toString('hex'),
      }),
    ).toThrow(/JWT_REFRESH_SECRET/);
  });
});
