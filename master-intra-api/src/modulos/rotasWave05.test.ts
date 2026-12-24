import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, type Id } from '@master-intra/contratos';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SENHA_VALIDA, criarAmbienteTeste, type AmbienteTeste } from '../__testes__/memoria.js';
import { regraDepartamento } from '../__testes__/memoriaWave04.js';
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
  WORKER_ENABLED: 'false',
});

interface Pagina<T> {
  itens: T[];
  paginacao: { total: number };
}
type ComId = { id: Id };

describe('Rotas HTTP — Wave 05 (comunicados, avisos, notícias, institucional, banners)', () => {
  let app: FastifyInstance;
  let amb: AmbienteTeste;
  let empresa: Id;
  let rh: Id;
  let gestor: Id;
  let ana: Id;
  let bruno: Id;
  const DEP_RH = 701;
  const DEP_TI = 702;

  beforeEach(async () => {
    amb = criarAmbienteTeste();
    empresa = amb.banco.criarEmpresa('alfa');
    rh = amb.banco.criarUsuario(empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH], { departamento_id: DEP_RH });
    gestor = amb.banco.criarUsuario(empresa, 'comunicacao@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.COMUNICACAO]);
    ana = amb.banco.criarUsuario(empresa, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_RH });
    bruno = amb.banco.criarUsuario(empresa, 'bruno@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_TI });
    app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos: amb.servicos });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(email: string) {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email, senha: SENHA_VALIDA } });
    expect(r.statusCode).toBe(200);
    return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
  }

  it('comunicados: envio, caixa de entrada, posicionamento, 404 sem acesso, 400 de validação e 401 sem sessão', async () => {
    const hRh = await login('rh@alfa.test');
    const hAna = await login('ana@alfa.test');
    const hBruno = await login('bruno@alfa.test');
    const finalidade = amb.w05.criarFinalidade(empresa, 'Comunicado geral');

    const criado = await app.inject({
      method: 'POST',
      url: '/api/v1/comunicados',
      headers: hRh,
      payload: { assunto: 'Nova escala', corpo_html: '<p>Confirme</p>', finalidade_id: finalidade, destinatarios: { responsaveis: [ana] } },
    });
    expect(criado.statusCode).toBe(201);
    const id = criado.json<ComId>().id;
    await amb.servicos.comunicacao.comunicados.publicar({ empresaId: empresa, usuarioId: null }, id);

    const caixa = await app.inject({ method: 'GET', url: '/api/v1/comunicados/caixa-entrada?filtro=NAO_RESPONDIDOS', headers: hAna });
    expect(caixa.statusCode).toBe(200);
    expect(caixa.json<Pagina<ComId>>().itens.map((c) => c.id)).toEqual([id]);
    const pendentes = await app.inject({ method: 'GET', url: '/api/v1/comunicados/pendentes-login', headers: hAna });
    expect(pendentes.json<{ exibir_janela: boolean }>().exibir_janela).toBe(true);

    const pos = await app.inject({ method: 'POST', url: `/api/v1/comunicados/${id}/posicionamentos`, headers: hAna, payload: { tipo: 'LIDO' } });
    expect(pos.statusCode).toBe(200);
    const detalhe = await app.inject({ method: 'GET', url: `/api/v1/comunicados/${id}`, headers: hRh });
    expect(detalhe.json<{ status: string; motivo_conclusao: string }>()).toMatchObject({ status: 'CONCLUIDO', motivo_conclusao: 'TODOS_RESPONDERAM' });

    const pdf = await app.inject({ method: 'GET', url: `/api/v1/comunicados/${id}/pdf`, headers: hRh });
    expect((await app.inject({ method: 'GET', url: `/api/v1/comunicados/${id}/pdf`, headers: hAna })).statusCode).toBe(403);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    expect((await app.inject({ method: 'GET', url: `/api/v1/comunicados/${id}`, headers: hBruno })).statusCode).toBe(404);
    const invalido = await app.inject({ method: 'POST', url: '/api/v1/comunicados', headers: hRh, payload: { assunto: 'x', corpo_html: '' } });
    expect(invalido.statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/v1/comunicados/caixa-entrada' })).statusCode).toBe(401);
  });

  it('avisos: abrir não marca visto; vistar marca; alcance só para gestor; 403 para colaborador criar', async () => {
    const hRh = await login('rh@alfa.test');
    const hAna = await login('ana@alfa.test');
    const hBruno = await login('bruno@alfa.test');

    const criado = await app.inject({
      method: 'POST',
      url: '/api/v1/avisos',
      headers: hRh,
      payload: { titulo: 'Manutenção elétrica', corpo_html: '<p>Sábado</p>', regra: regraDepartamento(DEP_RH) },
    });
    expect(criado.statusCode).toBe(201);
    const id = criado.json<ComId>().id;

    const detalhe = await app.inject({ method: 'GET', url: `/api/v1/avisos/${id}`, headers: hAna });
    expect(detalhe.statusCode).toBe(200);
    const naoVistos = await app.inject({ method: 'GET', url: '/api/v1/avisos?aba=NAO_VISTOS', headers: hAna });
    expect(naoVistos.json<Pagina<ComId>>().itens.map((a) => a.id)).toEqual([id]);

    expect((await app.inject({ method: 'POST', url: `/api/v1/avisos/${id}/vistar`, headers: hAna })).statusCode).toBe(200);
    const vistos = await app.inject({ method: 'GET', url: '/api/v1/avisos?aba=VISTOS', headers: hAna });
    expect(vistos.json<Pagina<ComId>>().itens.map((a) => a.id)).toEqual([id]);

    const alcance = await app.inject({ method: 'GET', url: `/api/v1/avisos/${id}/alcance`, headers: hRh });
    expect(alcance.statusCode).toBe(200);
    expect(alcance.json<{ vistos: number }>().vistos).toBe(1);

    expect((await app.inject({ method: 'GET', url: `/api/v1/avisos/${id}`, headers: hBruno })).statusCode).toBe(404);
    const proibido = await app.inject({ method: 'POST', url: '/api/v1/avisos', headers: hAna, payload: { titulo: 'Aviso', corpo_html: '<p>x</p>' } });
    expect(proibido.statusCode).toBe(403);
    const invalido = await app.inject({ method: 'POST', url: '/api/v1/avisos', headers: hRh, payload: { titulo: 'ab', corpo_html: '<p>x</p>', extra: 1 } });
    expect(invalido.statusCode).toBe(400);
  });

  it('notícias: publica, edição guarda versão anterior, "foi útil?" e 404/403/400', async () => {
    const hGestor = await login('comunicacao@alfa.test');
    const hAna = await login('ana@alfa.test');
    const categoria = amb.w05.criarCategoriaNoticia(empresa, 'Institucional');
    const base = { titulo: 'Nova sede inaugurada', corpo_html: '<p>Bem-vindos</p>', categoria_id: categoria };

    const criada = await app.inject({ method: 'POST', url: '/api/v1/noticias', headers: hGestor, payload: base });
    expect(criada.statusCode).toBe(201);
    const id = criada.json<ComId>().id;

    const lista = await app.inject({ method: 'GET', url: '/api/v1/noticias', headers: hAna });
    expect(lista.json<Pagina<ComId>>().itens.map((n) => n.id)).toEqual([id]);

    const editada = await app.inject({ method: 'PUT', url: `/api/v1/noticias/${id}`, headers: hGestor, payload: { ...base, titulo: 'Nova sede inaugurada em março' } });
    expect(editada.statusCode).toBe(200);
    const versoes = await app.inject({ method: 'GET', url: `/api/v1/noticias/${id}/versoes`, headers: hGestor });
    expect(versoes.json<{ titulo: string }[]>().map((v) => v.titulo)).toContain('Nova sede inaugurada');

    expect((await app.inject({ method: 'POST', url: `/api/v1/noticias/${id}/util`, headers: hAna, payload: { util: true } })).statusCode).toBe(200);

    expect((await app.inject({ method: 'GET', url: '/api/v1/noticias/999999', headers: hAna })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/v1/noticias', headers: hAna, payload: base })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/v1/noticias', headers: hGestor, payload: { ...base, categoria_id: 0 } })).statusCode).toBe(400);
  });

  it('institucional: admin edita dados e páginas; colaborador só lê; 404/403/400', async () => {
    const hGestor = await login('comunicacao@alfa.test');
    const hAna = await login('ana@alfa.test');

    const dados = await app.inject({ method: 'PUT', url: '/api/v1/institucional/dados', headers: hGestor, payload: { razao_social: 'Alfa Serviços Ltda' } });
    expect(dados.statusCode).toBe(200);
    const pagina = await app.inject({
      method: 'POST',
      url: '/api/v1/institucional/paginas',
      headers: hGestor,
      payload: { secao: 'MISSAO', titulo: 'Nossa missão', corpo_html: '<p>Servir bem</p>' },
    });
    expect(pagina.statusCode).toBe(201);
    const id = pagina.json<ComId>().id;

    const visao = await app.inject({ method: 'GET', url: '/api/v1/institucional', headers: hAna });
    expect(visao.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/v1/institucional/paginas/${id}`, headers: hAna })).statusCode).toBe(200);

    expect((await app.inject({ method: 'GET', url: '/api/v1/institucional/paginas/999999', headers: hAna })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/institucional/dados', headers: hAna, payload: { razao_social: 'Outra' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/institucional/dados', headers: hGestor, payload: { razao_social: 'A', cnpj: '123' } })).statusCode).toBe(400);
  });

  it('banners: gestão, vigência, página de login pública e 404/403/400', async () => {
    const hGestor = await login('comunicacao@alfa.test');
    const hAna = await login('ana@alfa.test');
    const imagem = amb.w05.criarImagem(empresa, gestor);
    const agora = amb.relogio.agora().getTime();

    const vigente = await app.inject({
      method: 'POST',
      url: '/api/v1/banners',
      headers: hGestor,
      payload: { titulo: 'Campanha do agasalho', imagem_anexo_id: imagem, exibir_no_login: true },
    });
    expect(vigente.statusCode).toBe(201);
    const futuro = await app.inject({
      method: 'POST',
      url: '/api/v1/banners',
      headers: hGestor,
      payload: { titulo: 'Festa de fim de ano', imagem_anexo_id: amb.w05.criarImagem(empresa, gestor), inicio_em: new Date(agora + 86_400_000).toISOString() },
    });
    expect(futuro.statusCode).toBe(201);
    const idVigente = vigente.json<ComId>().id;
    const idFuturo = futuro.json<ComId>().id;

    const lista = await app.inject({ method: 'GET', url: '/api/v1/banners', headers: hAna });
    expect(lista.json<Pagina<ComId>>().itens.map((b) => b.id)).toEqual([idVigente]);
    const gestao = await app.inject({ method: 'GET', url: '/api/v1/banners/gestao', headers: hGestor });
    expect(gestao.json<Pagina<ComId>>().paginacao.total).toBe(2);

    const publico = await app.inject({ method: 'GET', url: '/api/v1/publico/banners?empresa=alfa' });
    expect(publico.statusCode).toBe(200);
    expect(publico.json<ComId[]>().map((b) => b.id)).toEqual([idVigente]);
    expect((await app.inject({ method: 'GET', url: '/api/v1/publico/banners?empresa=inexistente' })).statusCode).toBe(404);

    expect((await app.inject({ method: 'GET', url: `/api/v1/banners/${idFuturo}`, headers: hAna })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/v1/banners', headers: hAna, payload: { titulo: 'Campanha', imagem_anexo_id: imagem } })).statusCode).toBe(403);
    const invalido = await app.inject({
      method: 'POST',
      url: '/api/v1/banners',
      headers: hGestor,
      payload: { titulo: 'Período inválido', imagem_anexo_id: imagem, inicio_em: new Date(agora).toISOString(), fim_em: new Date(agora - 1000).toISOString() },
    });
    expect(invalido.statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/banners/${idFuturo}`, headers: hGestor })).statusCode).toBe(204);
    expect(rh).toBeGreaterThan(0);
    expect(bruno).toBeGreaterThan(0);
  });
});
