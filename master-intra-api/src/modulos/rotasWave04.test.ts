import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, PRAZO_RESPOSTA_LGPD_DIAS, type Id } from '@master-intra/contratos';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SENHA_VALIDA, criarAmbienteTeste, type AmbienteTeste } from '../__testes__/memoria.js';
import { REGRA_PUBLICA, regraDepartamento } from '../__testes__/memoriaWave04.js';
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

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const PDF_MINIMO = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');

function multipart(nome: string, conteudo: Buffer, tipo = 'application/octet-stream') {
  const fronteira = `----mi${randomBytes(8).toString('hex')}`;
  const corpo = Buffer.concat([
    Buffer.from(`--${fronteira}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: ${tipo}\r\n\r\n`),
    conteudo,
    Buffer.from(`\r\n--${fronteira}--\r\n`),
  ]);
  return { payload: corpo, headers: { 'content-type': `multipart/form-data; boundary=${fronteira}` } };
}

interface Pagina<T> {
  itens: T[];
  paginacao: { total: number };
}

describe('Rotas HTTP — Wave 04 (serviços comuns, notificações, início, LGPD, admin)', () => {
  let app: FastifyInstance;
  let amb: AmbienteTeste;
  let empresa: Id;
  let autor: Id;
  let ana: Id;
  let bruno: Id;
  let avisoPrivado: Id;
  let avisoPublico: Id;
  const DEP_RH = 501;
  const DEP_TI = 502;

  beforeEach(async () => {
    amb = criarAmbienteTeste();
    empresa = amb.banco.criarEmpresa('alfa');
    autor = amb.banco.criarUsuario(empresa, 'autor@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_RH });
    ana = amb.banco.criarUsuario(empresa, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_RH });
    bruno = amb.banco.criarUsuario(empresa, 'bruno@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_TI });
    amb.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL]);
    amb.banco.criarUsuario(empresa, 'dpo@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.DPO]);
    avisoPrivado = amb.w04.dados.criarConteudo(empresa, autor, 'Escala de férias do RH', regraDepartamento(DEP_RH));
    avisoPublico = amb.w04.dados.criarConteudo(empresa, autor, 'Férias coletivas de fim de ano', REGRA_PUBLICA);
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

  it('CA-04: conteúdo privado oculto na busca, no contador e em acesso direto (404)', async () => {
    const hAna = await login('ana@alfa.test');
    const hBruno = await login('bruno@alfa.test');

    const buscaAna = await app.inject({ method: 'GET', url: '/api/v1/busca?q=ferias', headers: hAna });
    expect(buscaAna.statusCode).toBe(200);
    expect(buscaAna.json<Pagina<{ id: Id }>>().itens.map((i) => i.id).sort()).toEqual([avisoPrivado, avisoPublico].sort());

    const buscaBruno = await app.inject({ method: 'GET', url: '/api/v1/busca?q=ferias', headers: hBruno });
    expect(buscaBruno.json<Pagina<{ id: Id }>>().itens.map((i) => i.id)).toEqual([avisoPublico]);
    expect(buscaBruno.json<Pagina<{ id: Id }>>().paginacao.total).toBe(1);

    const contAna = await app.inject({ method: 'GET', url: '/api/v1/inicio/contadores', headers: hAna });
    expect(contAna.statusCode).toBe(200);
    expect(contAna.json()).toEqual({ avisos: 2, agenda: 0, notificacoes: 0 });
    const contBruno = await app.inject({ method: 'GET', url: '/api/v1/inicio/contadores', headers: hBruno });
    expect(contBruno.json<{ avisos: number }>().avisos).toBe(1);

    for (const url of [`/api/v1/conteudos/${avisoPrivado}/comentarios`, `/api/v1/conteudos/${avisoPrivado}/reacoes`, '/api/v1/conteudos/999999/comentarios']) {
      expect((await app.inject({ method: 'GET', url, headers: hBruno })).statusCode).toBe(404);
    }
    const comentar = await app.inject({ method: 'POST', url: `/api/v1/conteudos/${avisoPrivado}/comentarios`, headers: hBruno, payload: { texto: 'oi' } });
    expect(comentar.statusCode).toBe(404);
  });

  it('CA-04: notificação só chega a quem vê o conteúdo; o autor da ação nunca é notificado', async () => {
    // comentário antigo de Bruno (ex.: antes de a regra ficar restrita ao RH)
    const antigo = amb.w04.dados.banco.proximoId();
    amb.w04.dados.comentarios.push({
      id: antigo,
      empresaId: empresa,
      conteudo_id: avisoPrivado,
      comentario_pai_id: null,
      autor_id: bruno,
      autor_nome: 'Bruno',
      texto: 'pergunta',
      criado_em: '2026-12-01T00:00:00.000Z',
      atualizado_em: '2026-12-01T00:00:00.000Z',
      excluidoEm: null,
    });
    const hAna = await login('ana@alfa.test');
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/conteudos/${avisoPrivado}/comentarios`,
      headers: hAna,
      payload: { texto: 'resposta', comentario_pai_id: antigo },
    });
    expect(r.statusCode).toBe(201);
    const destinatarios = amb.w04.dados.notificacoes.map((n) => n.usuarioId);
    expect(destinatarios).toEqual([autor]);
    expect(amb.auditoria.acoes()).toContain('comentario.criar');

    const hAutor = await login('autor@alfa.test');
    const lista = await app.inject({ method: 'GET', url: '/api/v1/notificacoes', headers: hAutor });
    expect(lista.statusCode).toBe(200);
    const corpo = lista.json<Pagina<{ id: Id; lida: boolean }> & { nao_lidas: number }>();
    expect(corpo.nao_lidas).toBe(1);
    const id = corpo.itens[0]?.id ?? 0;
    expect((await app.inject({ method: 'POST', url: `/api/v1/notificacoes/${id}/lida`, headers: hAutor })).statusCode).toBe(204);
    // notificação de outro usuário → 404
    expect((await app.inject({ method: 'POST', url: `/api/v1/notificacoes/${id}/lida`, headers: hAna })).statusCode).toBe(404);
    const todas = await app.inject({ method: 'POST', url: '/api/v1/notificacoes/marcar-todas', headers: hAutor, payload: {} });
    expect(todas.json()).toEqual({ atualizadas: 0 });
  });

  it('comentários: exclusão exige confirmação (400) e autoria ou gestão (403)', async () => {
    const hAna = await login('ana@alfa.test');
    const hBruno = await login('bruno@alfa.test');
    const c = await app.inject({ method: 'POST', url: `/api/v1/conteudos/${avisoPublico}/comentarios`, headers: hAna, payload: { texto: 'Ótimo!' } });
    const id = c.json<{ id: Id }>().id;
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/comentarios/${id}`, headers: hAna })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/comentarios/${id}?confirmar=true`, headers: hBruno })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/comentarios/${id}?confirmar=true`, headers: hAna })).statusCode).toBe(204);
    expect(amb.auditoria.acoes()).toContain('comentario.excluir');
  });

  it('entrada inválida → 400; sem token → 401', async () => {
    const hAna = await login('ana@alfa.test');
    expect((await app.inject({ method: 'GET', url: '/api/v1/busca?q=a', headers: hAna })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/v1/busca?q=ferias' })).statusCode).toBe(401);
    const sol = await app.inject({ method: 'POST', url: '/api/v1/lgpd/solicitacoes', headers: hAna, payload: { tipo: 'INVALIDO' } });
    expect(sol.statusCode).toBe(400);
  });

  it('anexos: rejeita MIME real divergente, aceita PNG e protege o download pela visibilidade do pai', async () => {
    const hAutor = await login('autor@alfa.test');
    const hBruno = await login('bruno@alfa.test');
    const urlEnvio = `/api/v1/anexos?recurso_tipo=AVISO&recurso_id=${avisoPrivado}`;

    const falso = await app.inject({ method: 'POST', url: urlEnvio, ...mesclar(multipart('foto.png', PDF_MINIMO, 'image/png'), hAutor) });
    expect(falso.statusCode).toBe(400);

    const ok = await app.inject({ method: 'POST', url: urlEnvio, ...mesclar(multipart('foto.png', PNG_1X1, 'image/png'), hAutor) });
    expect(ok.statusCode).toBe(201);
    const anexo = ok.json<{ id: Id; mime_real: string; status_antivirus: string; sha256: string }>();
    expect(anexo).toMatchObject({ mime_real: 'image/png', status_antivirus: 'NAO_VERIFICADO' });
    expect(anexo.sha256).toMatch(/^[0-9a-f]{64}$/);

    const baixar = await app.inject({ method: 'GET', url: `/api/v1/anexos/${anexo.id}/download`, headers: hAutor });
    expect(baixar.statusCode).toBe(200);
    expect(baixar.headers['content-disposition']).toMatch(/^attachment;/);
    expect(baixar.headers['x-content-type-options']).toBe('nosniff');
    expect(baixar.rawPayload.equals(PNG_1X1)).toBe(true);

    expect((await app.inject({ method: 'GET', url: `/api/v1/anexos/${anexo.id}`, headers: hBruno })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/v1/anexos/${anexo.id}/download`, headers: hBruno })).statusCode).toBe(404);
    // Bruno não é autor do conteúdo → não pode anexar a ele (não o enxerga: 404)
    const alheio = await app.inject({ method: 'POST', url: urlEnvio, ...mesclar(multipart('foto.png', PNG_1X1, 'image/png'), hBruno) });
    expect(alheio.statusCode).toBe(404);

    function mesclar(m: ReturnType<typeof multipart>, h: { authorization: string }) {
      return { payload: m.payload, headers: { ...h, ...m.headers } };
    }
  });

  it('CA-08: solicitações LGPD com protocolo único e prazo de 15 dias; DPO gerencia, colaborador não', async () => {
    const hAna = await login('ana@alfa.test');
    const hBruno = await login('bruno@alfa.test');
    const hDpo = await login('dpo@alfa.test');

    const s1 = await app.inject({ method: 'POST', url: '/api/v1/lgpd/solicitacoes', headers: hAna, payload: { tipo: 'ACESSO' } });
    const s2 = await app.inject({ method: 'POST', url: '/api/v1/lgpd/solicitacoes', headers: hBruno, payload: { tipo: 'ELIMINACAO', descricao: 'Quero excluir meus dados' } });
    expect(s1.statusCode).toBe(201);
    expect(s2.statusCode).toBe(201);
    const a = s1.json<{ id: Id; protocolo: string; prazo_em: string; criado_em: string; status: string }>();
    const b = s2.json<{ protocolo: string }>();
    expect(a.protocolo).toMatch(new RegExp(`^LGPD-2026-${empresa}-\\d{6}$`));
    expect(a.protocolo).not.toBe(b.protocolo);
    expect(a.status).toBe('ABERTA');
    const diasPrazo = (new Date(a.prazo_em).getTime() - new Date(a.criado_em).getTime()) / 86_400_000;
    expect(diasPrazo).toBe(PRAZO_RESPOSTA_LGPD_DIAS);

    const minhas = await app.inject({ method: 'GET', url: '/api/v1/lgpd/minhas-solicitacoes', headers: hAna });
    expect(minhas.statusCode).toBe(200);
    expect(minhas.json<Pagina<{ protocolo: string }>>().itens.map((i) => i.protocolo)).toEqual([a.protocolo]);

    expect((await app.inject({ method: 'GET', url: '/api/v1/lgpd/solicitacoes', headers: hAna })).statusCode).toBe(403);
    const dpo = await app.inject({ method: 'GET', url: '/api/v1/lgpd/solicitacoes', headers: hDpo });
    expect(dpo.statusCode).toBe(200);
    expect(dpo.json<Pagina<unknown>>().paginacao.total).toBe(2);
    expect(amb.uow.chamadas.some((c) => c.opcoes?.escopoAmpliado?.includes('solicitacoes_lgpd'))).toBe(true);

    const responder = await app.inject({
      method: 'PATCH',
      url: `/api/v1/lgpd/solicitacoes/${a.id}`,
      headers: hDpo,
      payload: { status: 'ATENDIDA', resposta: 'Dados enviados ao titular.' },
    });
    expect(responder.statusCode).toBe(200);
    const denovo = await app.inject({ method: 'PATCH', url: `/api/v1/lgpd/solicitacoes/${a.id}`, headers: hDpo, payload: { status: 'EM_ANALISE' } });
    expect(denovo.statusCode).toBe(409);
    expect((await app.inject({ method: 'GET', url: '/api/v1/lgpd/solicitacoes/999999', headers: hDpo })).statusCode).toBe(404);
    // auditoria guarda só metadados (sem a descrição pessoal)
    expect(JSON.stringify(amb.auditoria.registros)).not.toContain('Quero excluir meus dados');
  });

  it('LGPD titular: exportação dos próprios dados auditada', async () => {
    const hAna = await login('ana@alfa.test');
    const r = await app.inject({ method: 'GET', url: '/api/v1/lgpd/meus-dados/exportar', headers: hAna });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toMatch(/^attachment;/);
    expect(r.json<{ titular: { id: Id; email: string } }>().titular).toMatchObject({ id: ana, email: 'ana@alfa.test' });
    expect(amb.auditoria.acoes()).toContain('lgpd.dados.exportar');
  });

  it('admin: auditoria filtrável só para administrador geral; menu e servidor de e-mail', async () => {
    const hAna = await login('ana@alfa.test');
    const hAdmin = await login('admin@alfa.test');
    await app.inject({ method: 'POST', url: `/api/v1/conteudos/${avisoPublico}/comentarios`, headers: hAna, payload: { texto: 'Show' } });

    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/auditoria', headers: hAna })).statusCode).toBe(403);
    const aud = await app.inject({ method: 'GET', url: '/api/v1/admin/auditoria?acao=comentario', headers: hAdmin });
    expect(aud.statusCode).toBe(200);
    expect(aud.json<Pagina<{ acao: string }>>().itens.map((i) => i.acao)).toEqual(['comentario.criar']);
    const csv = await app.inject({ method: 'GET', url: '/api/v1/admin/auditoria/exportar?formato=csv', headers: hAdmin });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-disposition']).toMatch(/^attachment;/);

    const menu = await app.inject({ method: 'GET', url: '/api/v1/admin/menu', headers: hAdmin });
    expect(menu.statusCode).toBe(200);

    const email = await app.inject({
      method: 'PUT',
      url: '/api/v1/admin/servidor-email',
      headers: hAdmin,
      payload: { host: 'smtp.exemplo.test', porta: 587, seguro: false, usuario: 'mailer', remetente: 'nao-responda@exemplo.test', senha: 'segredo-de-teste' },
    });
    expect(email.statusCode).toBe(200);
    expect(email.body).not.toContain('segredo-de-teste');
    expect(JSON.stringify(amb.auditoria.registros)).not.toContain('segredo-de-teste');
  });
});
