import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, SituacaoUsuario, type Id } from '@master-intra/contratos';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SENHA_VALIDA, criarAmbienteTeste, unidadeMatriz, type AmbienteTeste } from '../__testes__/memoria.js';
import { construirAplicacao } from '../aplicacao.js';
import { validarAmbiente } from '../config/ambiente.js';

const ambiente = validarAmbiente({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas?schema=public',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  HASH_PEPPER: randomBytes(32).toString('hex'),
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
});

describe('Rotas HTTP — Wave 03 (app.inject + fakes em memória)', () => {
  let app: FastifyInstance;
  let amb: AmbienteTeste;
  let empresaA: Id;
  let empresaB: Id;
  let usuarioB: Id;

  beforeEach(async () => {
    amb = criarAmbienteTeste();
    empresaA = amb.banco.criarEmpresa('alfa', 1);
    empresaB = amb.banco.criarEmpresa('beta');
    amb.banco.criarUsuario(empresaA, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL]);
    amb.banco.criarUsuario(empresaA, 'colab@alfa.test', [PerfilAcessoCodigo.COLABORADOR]);
    usuarioB = amb.banco.criarUsuario(empresaB, 'bia@beta.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
    app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos: amb.servicos });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(email: string, empresa = 'alfa') {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa, email, senha: SENHA_VALIDA } });
    expect(r.statusCode).toBe(200);
    const corpo = r.json<{ access_token: string }>();
    const cookie = r.cookies.find((c) => c.name === 'mi_refresh');
    return { token: corpo.access_token, cookie, auth: { authorization: `Bearer ${corpo.access_token}` } };
  }

  it('login grava refresh em cookie HttpOnly/Secure/SameSite=Strict e não expõe o refresh no corpo', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email: 'colab@alfa.test', senha: SENHA_VALIDA } });
    expect(r.statusCode).toBe(200);
    const cookie = r.cookies.find((c) => c.name === 'mi_refresh');
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/api/v1/auth' });
    expect(r.body).not.toContain(cookie?.value ?? '---');
  });

  it('login inválido → 401 genérico; corpo inválido → 400', async () => {
    const r401 = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email: 'colab@alfa.test', senha: 'x' } });
    expect(r401.statusCode).toBe(401);
    expect(r401.json<{ mensagem: string }>().mensagem).toBe('E-mail, senha ou empresa inválidos.');
    const r400 = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email: 'nao-e-email' } });
    expect(r400.statusCode).toBe(400);
  });

  it('refresh rotaciona o cookie; logout revoga a sessão', async () => {
    const s = await login('colab@alfa.test');
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', cookies: { mi_refresh: s.cookie?.value ?? '' } });
    expect(r.statusCode).toBe(200);
    expect(r.cookies.find((c) => c.name === 'mi_refresh')?.value).not.toBe(s.cookie?.value);
    // o access token anterior está vinculado à sessão rotacionada
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/eu', headers: s.auth })).statusCode).toBe(401);
    const novo = { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
    const sair = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: novo });
    expect(sair.statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/eu', headers: novo })).statusCode).toBe(401);
  });

  it('GET /auth/eu devolve perfis e permissões do token', async () => {
    const s = await login('admin@alfa.test');
    const r = await app.inject({ method: 'GET', url: '/api/v1/auth/eu', headers: s.auth });
    expect(r.statusCode).toBe(200);
    expect(r.json<{ perfis: { codigo: string }[] }>().perfis.map((p) => p.codigo)).toContain(PerfilAcessoCodigo.ADMIN_GERAL);
  });

  it('login-config: 404 para slug desconhecido ou empresa inativa', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/publico/empresas/alfa/login-config' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/publico/empresas/gama/login-config' })).statusCode).toBe(404);
    const beta = amb.banco.empresas.find((e) => e.id === empresaB);
    if (beta) beta.ativa = false;
    expect((await app.inject({ method: 'GET', url: '/api/v1/publico/empresas/beta/login-config' })).statusCode).toBe(404);
  });

  it('usuários: sem token 401, sem permissão 403, outra empresa 404, entrada inválida 400', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/usuarios' })).statusCode).toBe(401);
    const colab = await login('colab@alfa.test');
    expect((await app.inject({ method: 'GET', url: '/api/v1/usuarios', headers: colab.auth })).statusCode).toBe(403);

    const admin = await login('admin@alfa.test');
    const lista = await app.inject({ method: 'GET', url: '/api/v1/usuarios', headers: admin.auth });
    expect(lista.statusCode).toBe(200);
    expect(lista.json<{ itens: { email: string }[] }>().itens.map((u) => u.email)).not.toContain('bia@beta.test');
    // token da empresa A tentando ler recurso da empresa B → 404 (contexto vem só do token)
    expect((await app.inject({ method: 'GET', url: `/api/v1/usuarios/${usuarioB}`, headers: admin.auth })).statusCode).toBe(404);
    const invalido = await app.inject({ method: 'POST', url: '/api/v1/usuarios', headers: admin.auth, payload: { nome: 'X', email: 'ruim', cpf: '11111111111' } });
    expect(invalido.statusCode).toBe(400);

    const criado = await app.inject({ method: 'POST', url: '/api/v1/usuarios', headers: admin.auth, payload: { nome: 'Davi Lima', email: 'davi@alfa.test' } });
    expect(criado.statusCode).toBe(201);
    const id = criado.json<{ id: Id }>().id;
    expect((await app.inject({ method: 'POST', url: `/api/v1/usuarios/${id}/inativar`, headers: admin.auth })).statusCode).toBe(204);
    expect(amb.banco.usuario(id).situacao).toBe(SituacaoUsuario.INATIVO);
  });

  it('estrutura: limite de unidades ativas → 409; meu-cargo para colaborador', async () => {
    unidadeMatriz(amb.banco, empresaA);
    const admin = await login('admin@alfa.test');
    const r = await app.inject({ method: 'POST', url: '/api/v1/estrutura/unidades', headers: admin.auth, payload: { tipo: 'MATRIZ', nome: 'Outra sede' } });
    expect(r.statusCode).toBe(409);
    expect(r.json<{ codigo: string }>().codigo).toBe('CONFLITO');

    const colab = await login('colab@alfa.test');
    expect((await app.inject({ method: 'GET', url: '/api/v1/estrutura/meu-cargo', headers: colab.auth })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: 'POST', url: '/api/v1/estrutura/unidades', headers: colab.auth, payload: { tipo: 'MATRIZ', nome: 'Sede' } })).statusCode,
    ).toBe(403);
  });

  it('troca de senha obrigatória bloqueia rotas protegidas por permissão (403)', async () => {
    const admin = amb.banco.usuarios.find((u) => u.email === 'admin@alfa.test');
    if (admin) admin.situacao = SituacaoUsuario.PRIMEIRO_ACESSO;
    const s = await login('admin@alfa.test');
    expect((await app.inject({ method: 'GET', url: '/api/v1/usuarios', headers: s.auth })).statusCode).toBe(403);
  });
});
