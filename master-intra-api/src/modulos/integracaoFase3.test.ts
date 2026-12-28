import { randomBytes } from 'node:crypto';
import {
  FormatoImportacaoHolerite,
  PerfilAcessoCodigo as P,
  TipoConversa,
  type Id,
} from '@master-intra/contratos';
import { argon2id, hash } from 'argon2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { definirContextoRls } from '../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import {
  abrirBancoIntegracao,
  avisarSemBanco,
  semBancoDeTeste,
  type BancoIntegracao,
  type Cabecalhos,
  type EmpresaIntegracao,
  type UsuarioIntegracao,
} from '../__testes__/integracao.js';

avisarSemBanco();

describe.skipIf(semBancoDeTeste)('Integração com PostgreSQL (Fase 3: CA-07, RLS holerite/chat, extranet, denúncia e expiração)', () => {
  let b: BancoIntegracao;
  let a: EmpresaIntegracao;
  let rh: UsuarioIntegracao;
  let adminGeral: UsuarioIntegracao;
  let ana: UsuarioIntegracao;
  let bruno: UsuarioIntegracao;
  let caio: UsuarioIntegracao;
  let h: Record<'rh' | 'adminGeral' | 'ana' | 'bruno' | 'caio', Cabecalhos>;
  const senhaReauth = `Reauth-${randomBytes(8).toString('hex')}`;

  beforeAll(async () => {
    b = await abrirBancoIntegracao();
    a = await b.criarEmpresa('f3');
    const dep = await b.criarDepartamento(a, 'Operações');
    rh = await b.criarUsuario(a, 'rh', [P.COLABORADOR, P.RH], dep);
    adminGeral = await b.criarUsuario(a, 'admingeral', [P.COLABORADOR, P.ADMIN_GERAL], dep);
    ana = await b.criarUsuario(a, 'ana', [P.COLABORADOR], dep);
    bruno = await b.criarUsuario(a, 'bruno', [P.COLABORADOR], dep);
    caio = await b.criarUsuario(a, 'caio', [P.COLABORADOR], dep);

    const hashReauth = await hash(senhaReauth, { type: argon2id });
    for (const u of [ana, bruno, adminGeral]) {
      await b.uow.executarNoContextoEmpresa(a.id, async (tx) => {
        await definirContextoRls(tx, a.id, { usuarioId: u.id });
        await tx.credencialUsuario.update({
          where: { empresa_id_usuario_id: { empresa_id: a.id, usuario_id: u.id } },
          data: { senha_hash: hashReauth },
        });
      });
    }

    const loginCom = async (email: string): Promise<Cabecalhos> => {
      const r = await b.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        remoteAddress: `10.10.0.${Math.floor(Math.random() * 200) + 10}`,
        payload: { empresa: a.slug, email, senha: senhaReauth },
      });
      expect(r.statusCode, r.body).toBe(200);
      return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
    };

    h = {
      rh: await b.login(a, rh),
      adminGeral: await loginCom(adminGeral.email),
      ana: await loginCom(ana.email),
      bruno: await loginCom(bruno.email),
      caio: await b.login(a, caio),
    };
  });

  afterAll(async () => {
    await b?.encerrar();
  });

  it('CA-07 e RLS de holerites: nega IDOR para colaborador e ADMIN_GERAL com auditoria, e isola via RLS', async () => {
    const rTipo = await b.app.inject({
      method: 'POST',
      url: '/api/v1/holerites/tipos',
      headers: h.rh,
      payload: { codigo: 'MENSAL_INT', nome: 'Mensal Integração' },
    });
    expect(rTipo.statusCode, rTipo.body).toBe(201);
    const tipoId = rTipo.json<{ id: Id }>().id;

    const csv = `identificador;nome_titular;salario_base\n${ana.email};${ana.nome};4500`;
    const rImp = await b.app.inject({
      method: 'POST',
      url: '/api/v1/holerites/importacoes',
      headers: h.rh,
      payload: {
        tipo_holerite_id: tipoId,
        competencia: '2026-12',
        formato: FormatoImportacaoHolerite.CSV,
        conteudo: csv,
      },
    });
    expect(rImp.statusCode, rImp.body).toBe(201);
    const impId = rImp.json<{ id: Id }>().id;

    const rPub = await b.app.inject({
      method: 'POST',
      url: `/api/v1/holerites/importacoes/${impId}/publicar`,
      headers: h.rh,
    });
    expect(rPub.statusCode, rPub.body).toBe(200);

    const rListaAna = await b.app.inject({ method: 'GET', url: '/api/v1/holerites', headers: h.ana });
    expect(rListaAna.statusCode, rListaAna.body).toBe(200);
    const holeriteId = rListaAna.json<{ itens: { id: Id }[] }>().itens[0]?.id;
    expect(holeriteId).toBeDefined();

    const reauth = async (cab: Cabecalhos) => {
      const res = await b.app.inject({
        method: 'POST',
        url: '/api/v1/holerites/reautenticar',
        headers: cab,
        payload: { senha: senhaReauth },
      });
      expect(res.statusCode, res.body).toBe(200);
      return res.json<{ token: string }>().token;
    };

    const tokenAna = await reauth(h.ana);
    const rOk = await b.app.inject({
      method: 'GET',
      url: `/api/v1/holerites/${holeriteId}`,
      headers: { ...h.ana, 'x-reautenticacao-holerite': tokenAna },
    });
    expect(rOk.statusCode, rOk.body).toBe(200);

    // IDOR por outro colaborador (bruno) -> 404
    const tokenBruno = await reauth(h.bruno);
    const rIdorBruno = await b.app.inject({
      method: 'GET',
      url: `/api/v1/holerites/${holeriteId}`,
      headers: { ...h.bruno, 'x-reautenticacao-holerite': tokenBruno },
    });
    expect(rIdorBruno.statusCode).toBe(404);

    // IDOR por ADMIN_GERAL -> 404 (RN-HOL-01)
    const tokenAdmin = await reauth(h.adminGeral);
    const rIdorAdmin = await b.app.inject({
      method: 'GET',
      url: `/api/v1/holerites/${holeriteId}`,
      headers: { ...h.adminGeral, 'x-reautenticacao-holerite': tokenAdmin },
    });
    expect(rIdorAdmin.statusCode).toBe(404);

    // RLS com o papel de runtime (master_intra_app): bruno e adminGeral não enxergam linha alguma em holerites
    const visiveisBruno = await b.uow.executar(
      a.id,
      (ctx) => ctx.prisma.holerite.findMany({ where: { id: holeriteId } }),
      { usuarioId: bruno.id },
    );
    expect(visiveisBruno).toHaveLength(0);

    const visiveisAdmin = await b.uow.executar(
      a.id,
      (ctx) => ctx.prisma.holerite.findMany({ where: { id: holeriteId } }),
      { usuarioId: adminGeral.id },
    );
    expect(visiveisAdmin).toHaveLength(0);

    const visiveisAna = await b.uow.executar(
      a.id,
      (ctx) => ctx.prisma.holerite.findMany({ where: { id: holeriteId } }),
      { usuarioId: ana.id },
    );
    expect(visiveisAna).toHaveLength(1);

    // Auditoria de tentativa negada registrada
    const logsNegados = await b.uow.executar(
      a.id,
      (ctx) =>
        ctx.prisma.logAuditoria.findMany({
          where: { entidade: 'holerites', acao: { contains: 'negado' } },
        }),
      { usuarioId: adminGeral.id, escopoAmpliado: true },
    );
    expect(logsNegados.length).toBeGreaterThanOrEqual(2);
  });

  it('RLS do chat com papel de runtime: terceiro não vê conversa nem mensagens', async () => {
    const rConv = await b.app.inject({
      method: 'POST',
      url: '/api/v1/chat/conversas',
      headers: h.ana,
      payload: { tipo: TipoConversa.INDIVIDUAL, participantes_ids: [bruno.id] },
    });
    expect(rConv.statusCode, rConv.body).toBe(201);
    const conversaId = rConv.json<{ id: Id }>().id;

    const rMsg = await b.app.inject({
      method: 'POST',
      url: `/api/v1/chat/conversas/${conversaId}/mensagens`,
      headers: h.ana,
      payload: { texto: 'Mensagem sigilosa entre Ana e Bruno' },
    });
    expect(rMsg.statusCode, rMsg.body).toBe(201);

    const rTerceiro = await b.app.inject({
      method: 'GET',
      url: `/api/v1/chat/conversas/${conversaId}/mensagens`,
      headers: h.caio,
    });
    expect(rTerceiro.statusCode).toBe(404);

    const msgsCaio = await b.uow.executar(
      a.id,
      (ctx) => ctx.prisma.chatMensagem.findMany({ where: { conversa_id: conversaId } }),
      { usuarioId: caio.id },
    );
    expect(msgsCaio).toHaveLength(0);

    const msgsBruno = await b.uow.executar(
      a.id,
      (ctx) => ctx.prisma.chatMensagem.findMany({ where: { conversa_id: conversaId } }),
      { usuarioId: bruno.id },
    );
    expect(msgsBruno).toHaveLength(1);
  });

  it('RN-EXT-01/04: extranet isolada, denúncia anônima sem vínculo e expiração de acesso externo', async () => {
    const perfilExterno = await b.uow.executarNoContextoEmpresa(a.id, (tx) =>
      tx.perfilAcesso.findFirstOrThrow({ where: { codigo: P.EXTERNO }, select: { id: true } }),
    );

    const emailExt = `parceiro-${randomBytes(3).toString('hex')}@${a.slug}.teste.invalid`;
    const rConvite = await b.app.inject({
      method: 'POST',
      url: '/api/v1/extranet/convites',
      headers: h.adminGeral,
      payload: {
        email: emailExt,
        nome: 'Parceiro Externo',
        perfil_id: perfilExterno.id,
        validade_dias: 5,
      },
    });
    expect(rConvite.statusCode, rConvite.body).toBe(201);
    const tokenConvite = rConvite.json<{ token?: string }>().token;
    expect(tokenConvite).toBeDefined();

    const senhaExt = `Ext-${randomBytes(8).toString('hex')}`;
    const rAceite = await b.app.inject({
      method: 'POST',
      url: `/api/v1/publico/${a.slug}/extranet/convites/aceitar`,
      payload: { token: tokenConvite, senha: senhaExt },
    });
    expect(rAceite.statusCode, rAceite.body).toBe(201);

    const rLoginExt = await b.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.10.0.250',
      payload: { empresa: a.slug, email: emailExt, senha: senhaExt },
    });
    expect(rLoginExt.statusCode, rLoginExt.body).toBe(200);
    const hExt: Cabecalhos = {
      authorization: `Bearer ${rLoginExt.json<{ access_token: string }>().access_token}`,
    };

    // Acesso permitido apenas à extranet; módulos internos respondem 404 (RN-EXT-01)
    expect((await b.app.inject({ method: 'GET', url: '/api/v1/extranet/noticias', headers: hExt })).statusCode).toBe(200);
    expect((await b.app.inject({ method: 'GET', url: '/api/v1/noticias', headers: hExt })).statusCode).toBe(404);
    expect((await b.app.inject({ method: 'GET', url: '/api/v1/holerites', headers: hExt })).statusCode).toBe(404);

    // Denúncia anônima sem sessão e sem vínculo/IP (RN-EXT-04)
    const rDenuncia = await b.app.inject({
      method: 'POST',
      url: `/api/v1/publico/${a.slug}/denuncias`,
      payload: {
        categoria: 'CONDUTA',
        descricao: 'Relato anônimo de teste sem identificação do denunciante.',
      },
    });
    expect(rDenuncia.statusCode, rDenuncia.body).toBe(201);
    const protocolo = rDenuncia.json<{ protocolo: string }>().protocolo;
    expect(protocolo).toBeTruthy();

    const rConsulta = await b.app.inject({
      method: 'GET',
      url: `/api/v1/publico/${a.slug}/denuncias/${protocolo}`,
    });
    expect(rConsulta.statusCode, rConsulta.body).toBe(200);

    // Expiração de acesso externo: rotina de expiração revoga usuário externo vencido
    const usuarioExtId = rAceite.json<{ usuario_id: Id }>().usuario_id;
    await b.uow.executarNoContextoEmpresa(a.id, async (tx) => {
      await tx.conviteExterno.updateMany({
        where: { usuario_id: usuarioExtId },
        data: { expira_em: new Date(Date.now() - 86_400_000) },
      });
    });
    await b.uow.executar(
      a.id,
      (ctx) => b.servicos.fase3Operacional.extranet.expirarAcessos(ctx, new Date()),
      { escopoAmpliado: true },
    );
    const extAtualizado = await b.uow.executarNoContextoEmpresa(a.id, (tx) =>
      tx.usuario.findUnique({ where: { id: usuarioExtId }, select: { situacao: true } }),
    );
    expect(extAtualizado?.situacao).toBe('INATIVO');
  });
});
