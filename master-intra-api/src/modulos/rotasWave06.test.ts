import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, SituacaoUsuario, type Id } from '@master-intra/contratos';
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

type ComId = { id: Id };
type Cabecalho = { authorization: string };

const FICHA = { peso_kg: 72.5, altura_cm: 178, grupo_sanguineo: 'O+', contatos: [{ nome: 'Contato Um', telefone: '11999990000' }] };

describe('Rotas HTTP — Wave 06 (perfil, ficha médica, social, aniversariantes, início)', () => {
  let app: FastifyInstance;
  let amb: AmbienteTeste;
  let empresa: Id;
  let gestor: Id;
  let ana: Id;
  let bia: Id;
  let caio: Id;
  const DEP_A = 801;
  const DEP_B = 802;

  beforeEach(async () => {
    amb = criarAmbienteTeste();
    empresa = amb.banco.criarEmpresa('alfa');
    const beta = amb.banco.criarEmpresa('beta');
    amb.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL]);
    amb.banco.criarUsuario(empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH]);
    gestor = amb.banco.criarUsuario(empresa, 'gestor@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_A });
    ana = amb.banco.criarUsuario(empresa, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], {
      departamento_id: DEP_A,
      superior_id: gestor,
      nascimento: '1990-12-23',
      admissao: '2020-12-23',
      email: 'ana@alfa.test',
    });
    bia = amb.banco.criarUsuario(empresa, 'bia@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_A });
    caio = amb.banco.criarUsuario(empresa, 'caio@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_B });
    amb.banco.criarUsuario(beta, 'bia@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL]);
    app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos: amb.servicos });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(email: string, slug = 'alfa'): Promise<Cabecalho> {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: slug, email, senha: SENHA_VALIDA } });
    expect(r.statusCode).toBe(200);
    return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
  }

  async function concederParaBia(hAna: Cabecalho, expira: string | null = null): Promise<Id> {
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/perfil/ficha-medica/concessoes',
      headers: hAna,
      payload: { autorizado_id: bia, escopo: 'AMBOS', expira_em: expira },
    });
    expect(r.statusCode).toBe(201);
    return r.json<ComId>().id;
  }

  it('ficha médica: titular lê e grava; autorizado com concessão vigente lê; auditoria sem valores médicos', async () => {
    const hAna = await login('ana@alfa.test');
    const salvar = await app.inject({ method: 'PUT', url: '/api/v1/perfil/ficha-medica', headers: hAna, payload: FICHA });
    expect(salvar.statusCode).toBe(200);
    const minha = await app.inject({ method: 'GET', url: '/api/v1/perfil/ficha-medica', headers: hAna });
    expect(minha.statusCode).toBe(200);
    expect(minha.json<{ grupo_sanguineo: string }>().grupo_sanguineo).toBe('O+');

    // Persistência cifrada por campo.
    expect(JSON.stringify([...amb.w06.fichas.values()])).not.toContain('"O+"');

    // Sem concessão → 404; concessão sobre si mesmo → 400.
    const hBia = await login('bia@alfa.test');
    expect((await app.inject({ method: 'GET', url: `/api/v1/perfil/${ana}/ficha-medica`, headers: hBia })).statusCode).toBe(404);
    const propria = await app.inject({
      method: 'POST',
      url: '/api/v1/perfil/ficha-medica/concessoes',
      headers: hAna,
      payload: { autorizado_id: ana, escopo: 'AMBOS', expira_em: null },
    });
    expect(propria.statusCode).toBe(400);

    await concederParaBia(hAna);
    const lida = await app.inject({ method: 'GET', url: `/api/v1/perfil/${ana}/ficha-medica`, headers: hBia });
    expect(lida.statusCode).toBe(200);
    expect(lida.json<{ contatos: unknown[] }>().contatos).toHaveLength(1);

    const acoes = amb.auditoria.acoes();
    expect(acoes).toEqual(expect.arrayContaining(['ficha_medica.atualizar', 'ficha_medica.ler', 'ficha_medica.conceder', 'ficha_medica.ler_autorizado']));
    const auditoriaFicha = JSON.stringify(amb.auditoria.registros.filter((r) => r.acao.startsWith('ficha_medica')));
    for (const valor of ['O+', '72.5', '178', 'Contato Um', '11999990000']) expect(auditoriaFicha).not.toContain(valor);
  });

  it('ficha médica: ADMIN, RH, gestor, outra empresa, concessão revogada/expirada e titular inativo → 404', async () => {
    const hAna = await login('ana@alfa.test');
    await app.inject({ method: 'PUT', url: '/api/v1/perfil/ficha-medica', headers: hAna, payload: FICHA });
    const url = `/api/v1/perfil/${ana}/ficha-medica`;

    for (const email of ['admin@alfa.test', 'rh@alfa.test', 'gestor@alfa.test']) {
      const h = await login(email);
      expect((await app.inject({ method: 'GET', url, headers: h })).statusCode).toBe(404);
    }
    const hBeta = await login('bia@alfa.test', 'beta');
    expect((await app.inject({ method: 'GET', url, headers: hBeta })).statusCode).toBe(404);

    const hBia = await login('bia@alfa.test');
    const concessao = await concederParaBia(hAna);
    expect((await app.inject({ method: 'GET', url, headers: hBia })).statusCode).toBe(200);

    const revogar = await app.inject({ method: 'POST', url: `/api/v1/perfil/ficha-medica/concessoes/${concessao}/revogar`, headers: hAna });
    expect(revogar.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url, headers: hBia })).statusCode).toBe(404);

    await concederParaBia(hAna, '2026-12-30T00:00:00.000Z');
    expect((await app.inject({ method: 'GET', url, headers: hBia })).statusCode).toBe(200);
    for (const c of amb.w06.concessoes) c.expiraEm = new Date('2026-12-22T00:00:00.000Z');
    expect((await app.inject({ method: 'GET', url, headers: hBia })).statusCode).toBe(404);

    await concederParaBia(hAna);
    expect(amb.w06.concessoes.filter((c) => c.revogadoEm === null)).toHaveLength(1);
    amb.banco.usuario(ana).situacao = SituacaoUsuario.INATIVO;
    expect((await app.inject({ method: 'GET', url, headers: hBia })).statusCode).toBe(404);

    // 400: mais de 2 contatos de emergência.
    const tres = { ...FICHA, contatos: [FICHA.contatos[0], FICHA.contatos[0], FICHA.contatos[0]] };
    const hCaio = await login('caio@alfa.test');
    expect((await app.inject({ method: 'PUT', url: '/api/v1/perfil/ficha-medica', headers: hCaio, payload: tres })).statusCode).toBe(400);
  });

  it('perfil: privacidade oculta e-mail e aniversário, campos de RH bloqueados (400), completude e RH 403', async () => {
    const hAna = await login('ana@alfa.test');
    const eu = await app.inject({ method: 'GET', url: '/api/v1/perfil/eu', headers: hAna });
    expect(eu.statusCode).toBe(200);
    expect(eu.json<{ completude: { percentual: number } }>().completude.percentual).toBeGreaterThanOrEqual(0);

    const hBia = await login('bia@alfa.test');
    const visto = await app.inject({ method: 'GET', url: `/api/v1/perfil/${ana}`, headers: hBia });
    expect(visto.statusCode).toBe(200);
    expect(visto.body).not.toContain('1990');

    const privacidade = { exibir_aniversario: false, exibir_tempo_casa: true, exibir_telefone: false, exibir_email: false, exibir_curriculo: true };
    expect((await app.inject({ method: 'PUT', url: '/api/v1/perfil/eu/privacidade', headers: hAna, payload: privacidade })).statusCode).toBe(200);
    const oculto = await app.inject({ method: 'GET', url: `/api/v1/perfil/${ana}`, headers: hBia });
    expect(oculto.json<{ email: string | null; aniversario: unknown }>()).toMatchObject({ email: null, aniversario: null });

    const rhCampo = await app.inject({ method: 'PATCH', url: '/api/v1/perfil/eu', headers: hAna, payload: { cargo: 'Diretora' } });
    expect(rhCampo.statusCode).toBe(400);
    const editar = await app.inject({ method: 'PATCH', url: '/api/v1/perfil/eu', headers: hAna, payload: { dados_pessoais: { apelido: 'Aninha' } } });
    expect(editar.statusCode).toBe(200);
    expect(editar.json<{ apelido: string | null }>().apelido).toBe('Aninha');

    expect((await app.inject({ method: 'GET', url: '/api/v1/perfil/rh/talentos?habilidade=typescript', headers: hBia })).statusCode).toBe(403);
    const hRh = await login('rh@alfa.test');
    expect((await app.inject({ method: 'GET', url: '/api/v1/perfil/rh/talentos?habilidade=typescript', headers: hRh })).statusCode).toBe(200);

    const org = await app.inject({ method: 'GET', url: `/api/v1/perfil/organograma/${ana}`, headers: hBia });
    expect(org.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/perfil/999999', headers: hBia })).statusCode).toBe(404);
  });

  it('social: feed, visibilidade (404), edição só do autor (403), denúncias ocultam, moderação notifica, fixar exige GERENCIAR', async () => {
    const hAna = await login('ana@alfa.test');
    const hBia = await login('bia@alfa.test');
    const hCaio = await login('caio@alfa.test');

    const pub = await app.inject({ method: 'POST', url: '/api/v1/social/publicacoes', headers: hAna, payload: { texto: 'Olá, time!' } });
    expect(pub.statusCode).toBe(201);
    const pubId = pub.json<ComId>().id;
    const privada = await app.inject({
      method: 'POST',
      url: '/api/v1/social/publicacoes',
      headers: hAna,
      payload: { texto: 'Só para o departamento', regra: regraDepartamento(DEP_A) },
    });
    const privadaId = privada.json<ComId>().id;

    const feed = await app.inject({ method: 'GET', url: '/api/v1/social/feed', headers: hCaio });
    expect(feed.statusCode).toBe(200);
    const ids = feed.json<{ itens: ComId[] }>().itens.map((i) => i.id);
    expect(ids).toContain(pubId);
    expect(ids).not.toContain(privadaId);
    expect((await app.inject({ method: 'GET', url: `/api/v1/social/publicacoes/${privadaId}`, headers: hCaio })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/v1/social/publicacoes/${privadaId}`, headers: hBia })).statusCode).toBe(200);

    expect((await app.inject({ method: 'POST', url: '/api/v1/social/publicacoes', headers: hAna, payload: { texto: '' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/v1/social/publicacoes/${pubId}`, headers: hBia, payload: { texto: 'Invasão' } })).statusCode).toBe(403);
    const editada = await app.inject({ method: 'PUT', url: `/api/v1/social/publicacoes/${pubId}`, headers: hAna, payload: { texto: 'Olá, time! (editado)' } });
    expect(editada.statusCode).toBe(200);
    expect(editada.json<{ editado_em: string | null }>().editado_em).not.toBeNull();

    const fixar = { ate: '2026-12-30T00:00:00.000Z' };
    expect((await app.inject({ method: 'POST', url: `/api/v1/social/publicacoes/${pubId}/fixar`, headers: hBia, payload: fixar })).statusCode).toBe(403);
    const hAdmin = await login('admin@alfa.test');
    expect((await app.inject({ method: 'POST', url: `/api/v1/social/publicacoes/${pubId}/fixar`, headers: hAdmin, payload: fixar })).statusCode).toBe(200);
    const feedFixado = await app.inject({ method: 'GET', url: '/api/v1/social/feed', headers: hBia });
    expect(feedFixado.json<{ fixadas: ComId[] }>().fixadas.map((i) => i.id)).toContain(pubId);

    // Limite padrão de 5 denúncias distintas oculta a publicação.
    const alvo = (await app.inject({ method: 'POST', url: '/api/v1/social/publicacoes', headers: hAna, payload: { texto: 'Conteúdo polêmico' } })).json<ComId>().id;
    let oculta = false;
    for (let i = 0; i < 5; i++) {
      amb.banco.criarUsuario(empresa, `denunciante${i}@alfa.test`, [PerfilAcessoCodigo.COLABORADOR]);
      const h = await login(`denunciante${i}@alfa.test`);
      const r = await app.inject({ method: 'POST', url: `/api/v1/social/publicacoes/${alvo}/denunciar`, headers: h, payload: { motivo: 'Ofensivo' } });
      expect(r.statusCode).toBe(200);
      oculta = r.json<{ oculta: boolean }>().oculta;
    }
    expect(oculta).toBe(true);
    expect((await app.inject({ method: 'GET', url: `/api/v1/social/publicacoes/${alvo}`, headers: hCaio })).statusCode).toBe(404);

    const fila = await app.inject({ method: 'GET', url: '/api/v1/social/moderacao', headers: hAdmin });
    expect(fila.statusCode).toBe(200);
    const moderar = await app.inject({
      method: 'POST',
      url: `/api/v1/social/publicacoes/${alvo}/moderar`,
      headers: hAdmin,
      payload: { decisao: 'REMOVER', motivo: 'Viola as regras de convivência' },
    });
    expect(moderar.statusCode).toBe(200);
    const aviso = amb.w04.dados.notificacoes.find((n) => n.usuarioId === ana && (n.texto ?? '').includes('Viola as regras de convivência'));
    expect(aviso).toBeDefined();
  });

  it('aniversariantes: sem ano de nascimento, privacidade exclui, mensagem vira publicação (201) e rotina diária idempotente', async () => {
    const hBia = await login('bia@alfa.test');
    const hoje = await app.inject({ method: 'GET', url: '/api/v1/aniversariantes?filtro=HOJE', headers: hBia });
    expect(hoje.statusCode).toBe(200);
    const lista = hoje.json<{ usuario: ComId; dia: number; mes: number; hoje: boolean }[]>();
    expect(lista.map((a) => a.usuario.id)).toEqual([ana]);
    expect(lista[0]).toMatchObject({ dia: 23, mes: 12, hoje: true });
    expect(hoje.body).not.toContain('1990');
    expect(hoje.body).not.toMatch(/"(ano|nascimento)"/);

    const casa = await app.inject({ method: 'GET', url: '/api/v1/aniversariantes/tempo-de-casa?filtro=HOJE', headers: hBia });
    expect(casa.json<{ anos: number }[]>()[0]?.anos).toBe(6);
    expect((await app.inject({ method: 'GET', url: '/api/v1/aniversariantes?filtro=POR_MES', headers: hBia })).statusCode).toBe(400);

    const msg = await app.inject({ method: 'POST', url: `/api/v1/aniversariantes/${ana}/mensagens`, headers: hBia, payload: { texto: 'Parabéns!' } });
    expect(msg.statusCode).toBe(201);
    const { publicacao_id } = msg.json<{ publicacao_id: Id }>();
    expect((await app.inject({ method: 'GET', url: `/api/v1/social/publicacoes/${publicacao_id}`, headers: hBia })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/v1/aniversariantes/${bia}/mensagens`, headers: hBia, payload: { texto: 'Eu mesma' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/v1/aniversariantes/${caio}/mensagens`, headers: hBia, payload: { texto: 'Fora da data' } })).statusCode).toBe(400);

    const ctx = { empresaId: empresa, usuarioId: null };
    const agora = new Date('2026-12-23T12:00:00.000Z');
    await amb.servicos.wave06.aniversariantes.rotinaDiaria(ctx, agora);
    const cartoes = amb.w06.publicacoes.filter((p) => p.chave !== null).length;
    expect(cartoes).toBeGreaterThanOrEqual(2);
    await amb.servicos.wave06.aniversariantes.rotinaDiaria(ctx, agora);
    expect(amb.w06.publicacoes.filter((p) => p.chave !== null).length).toBe(cartoes);
    expect(amb.w04.dados.notificacoes.filter((n) => n.usuarioId === gestor && n.tipo === 'aniversariantes.equipe')).toHaveLength(1);

    const hAna = await login('ana@alfa.test');
    const privacidade = { exibir_aniversario: false, exibir_tempo_casa: false, exibir_telefone: true, exibir_email: true, exibir_curriculo: true };
    await app.inject({ method: 'PUT', url: '/api/v1/perfil/eu/privacidade', headers: hAna, payload: privacidade });
    const semAna = await app.inject({ method: 'GET', url: '/api/v1/aniversariantes?filtro=HOJE', headers: hBia });
    expect(semAna.json<unknown[]>()).toHaveLength(0);
    expect((await app.inject({ method: 'POST', url: `/api/v1/aniversariantes/${ana}/mensagens`, headers: hBia, payload: { texto: 'Parabéns!' } })).statusCode).toBe(404);
  });

  it('início: menu, painéis (403 colaborador / 200 admin), atividades sem as próprias, pendências e aplicativos', async () => {
    const hBia = await login('bia@alfa.test');
    const hAdmin = await login('admin@alfa.test');

    const menu = await app.inject({ method: 'GET', url: '/api/v1/inicio/menu', headers: hBia });
    expect(menu.statusCode).toBe(200);
    const paineis = await app.inject({ method: 'GET', url: '/api/v1/inicio/paineis', headers: hBia });
    expect(paineis.statusCode).toBe(200);
    const corpo = paineis.json<Record<string, unknown>>();
    expect((await app.inject({ method: 'PUT', url: '/api/v1/inicio/paineis', headers: hBia, payload: corpo })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/inicio/paineis', headers: hAdmin, payload: corpo })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/inicio/paineis', headers: hAdmin, payload: { invalido: true } })).statusCode).toBe(400);

    const hAna = await login('ana@alfa.test');
    const pub = (await app.inject({ method: 'POST', url: '/api/v1/social/publicacoes', headers: hAna, payload: { texto: 'Novidade no projeto' } })).json<ComId>().id;
    const daBia = await app.inject({ method: 'GET', url: '/api/v1/inicio/atividades', headers: hBia });
    expect(daBia.statusCode).toBe(200);
    expect(daBia.body).toContain(String(pub));
    const daAna = await app.inject({ method: 'GET', url: '/api/v1/inicio/atividades', headers: hAna });
    expect(daAna.json<unknown[]>()).toHaveLength(0);

    expect((await app.inject({ method: 'GET', url: '/api/v1/inicio/pendencias', headers: hBia })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/inicio/aplicativos', headers: hBia })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/inicio/menu' })).statusCode).toBe(401);
  });
});
