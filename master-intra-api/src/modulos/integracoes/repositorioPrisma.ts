import { Prisma } from '@prisma/client';
import { cargaWebhookSchema, type EventoWebhook, type Id, type ListarChamadasQuery, type ListarEntregasQuery, type PaginacaoEntrada } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ValorJson } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  ChamadaRegistro,
  ChaveRegistro,
  CredencialRegistro,
  DadosWebhook,
  EntregaRegistro,
  NovaChamada,
  NovaChave,
  NovaCredencial,
  RepositorioAvatar,
  RepositorioChamadas,
  RepositorioCredenciais,
  RepositorioWebhooks,
  ResultadoEntrega,
  TokenRegistro,
  WebhookRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const pagina = (q: PaginacaoEntrada) => ({ skip: deslocamento(q), take: q.por_pagina });

const credencial = (l: Prisma.CredencialApiGetPayload<object>): CredencialRegistro => ({
  id: l.id,
  nome: l.nome,
  clientId: l.client_id,
  segredoHash: l.segredo_hash,
  escopos: l.escopos,
  limitePorMinuto: l.limite_por_minuto,
  criadaPorId: l.criada_por_id,
  expiraEm: l.expira_em,
  revogadaEm: l.revogada_em,
  ultimoUsoEm: l.ultimo_uso_em,
  criadoEm: l.criado_em,
});

const chave = (l: Prisma.ChaveIdempotenciaGetPayload<object>): ChaveRegistro => ({
  id: l.id,
  credencialId: l.credencial_id,
  chave: l.chave,
  metodo: l.metodo,
  rota: l.rota,
  corpoHash: l.corpo_hash,
  statusHttp: l.status_http,
  resposta: l.resposta as ValorJson,
  expiraEm: l.expira_em,
});

const webhook = (l: Prisma.WebhookGetPayload<object>): WebhookRegistro => ({
  id: l.id,
  nome: l.nome,
  url: l.url,
  eventos: l.eventos,
  ativo: l.ativo,
  segredoCifrado: Buffer.from(l.segredo_cifrado).toString('utf8'),
  excluidoEm: l.excluido_em,
  criadoEm: l.criado_em,
});

const entrega = (l: Prisma.EntregaWebhookGetPayload<object>): EntregaRegistro => ({
  id: l.id,
  webhookId: l.webhook_id,
  evento: l.evento,
  eventoUuid: l.evento_uuid,
  carga: cargaWebhookSchema.parse(l.carga),
  status: l.status,
  tentativas: l.tentativas,
  proximaTentativaEm: l.proxima_tentativa_em,
  ultimoStatusHttp: l.ultimo_status_http,
  ultimoErro: l.ultimo_erro,
  entregueEm: l.entregue_em,
  criadoEm: l.criado_em,
});

const dadosWebhook = (d: DadosWebhook) => ({ nome: d.nome, url: d.url, eventos: [...d.eventos], ativo: d.ativo });

export class RepositorioCredenciaisPrisma implements RepositorioCredenciais {
  async criarCredencial(ctx: ContextoTransacao, d: NovaCredencial): Promise<Id> {
    const l = await tx(ctx).credencialApi.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: d.nome,
        client_id: d.clientId,
        segredo_hash: d.segredoHash,
        escopos: [...d.escopos],
        limite_por_minuto: d.limitePorMinuto,
        criada_por_id: d.criadaPorId,
        expira_em: d.expiraEm,
      },
      select: { id: true },
    });
    return l.id;
  }

  async credencial(ctx: ContextoTransacao, id: Id): Promise<CredencialRegistro | null> {
    const l = await tx(ctx).credencialApi.findFirst({ where: { id, empresa_id: ctx.empresaId } });
    return l && credencial(l);
  }

  async credencialPorClientId(ctx: ContextoTransacao, clientId: string): Promise<CredencialRegistro | null> {
    const l = await tx(ctx).credencialApi.findFirst({ where: { client_id: clientId, empresa_id: ctx.empresaId } });
    return l && credencial(l);
  }

  async listarCredenciais(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<CredencialRegistro>> {
    const where = { empresa_id: ctx.empresaId };
    const total = await tx(ctx).credencialApi.count({ where });
    const linhas = await tx(ctx).credencialApi.findMany({ where, orderBy: { id: 'desc' }, ...pagina(q) });
    return { itens: linhas.map(credencial), total };
  }

  async renovarCredencial(ctx: ContextoTransacao, id: Id, d: { segredoHash: string; expiraEm: Date | null }): Promise<void> {
    await tx(ctx).credencialApi.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { segredo_hash: d.segredoHash, expira_em: d.expiraEm } });
  }

  async revogarCredencial(ctx: ContextoTransacao, id: Id, porId: Id, em: Date): Promise<void> {
    await tx(ctx).credencialApi.updateMany({ where: { id, empresa_id: ctx.empresaId, revogada_em: null }, data: { revogada_em: em, revogada_por_id: porId } });
  }

  async registrarUso(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    await tx(ctx).credencialApi.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { ultimo_uso_em: em } });
  }

  async criarToken(ctx: ContextoTransacao, t: { credencialId: Id; hash: string; escopos: NovaCredencial['escopos']; expiraEm: Date }): Promise<void> {
    await tx(ctx).tokenApi.create({ data: { empresa_id: ctx.empresaId, credencial_id: t.credencialId, token_hash: t.hash, escopos: [...t.escopos], expira_em: t.expiraEm } });
  }

  async tokenPorHash(ctx: ContextoTransacao, hash: string): Promise<TokenRegistro | null> {
    const l = await tx(ctx).tokenApi.findFirst({ where: { empresa_id: ctx.empresaId, token_hash: hash } });
    return l && { credencialId: l.credencial_id, escopos: l.escopos, expiraEm: l.expira_em, revogadoEm: l.revogado_em };
  }

  async revogarTokens(ctx: ContextoTransacao, credencialId: Id, em: Date): Promise<void> {
    await tx(ctx).tokenApi.updateMany({ where: { empresa_id: ctx.empresaId, credencial_id: credencialId, revogado_em: null }, data: { revogado_em: em } });
  }
}

export class RepositorioChamadasPrisma extends RepositorioCredenciaisPrisma implements RepositorioChamadas {
  async reservarChave(ctx: ContextoTransacao, d: NovaChave, agora: Date): Promise<{ nova: boolean; registro: ChaveRegistro }> {
    const unico = { empresa_id: ctx.empresaId, credencial_id: d.credencialId, chave: d.chave };
    const campos = { metodo: d.metodo, rota: d.rota, corpo_hash: d.corpoHash, expira_em: d.expiraEm };
    // ON CONFLICT DO NOTHING: duas chamadas simultâneas não derrubam a transação e só uma reserva.
    let { count } = await tx(ctx).chaveIdempotencia.createMany({ data: [{ ...unico, ...campos }], skipDuplicates: true });
    if (count === 0) {
      ({ count } = await tx(ctx).chaveIdempotencia.updateMany({
        where: { ...unico, expira_em: { lte: agora } },
        data: { ...campos, status_http: null, resposta: Prisma.DbNull },
      }));
    }
    const l = await tx(ctx).chaveIdempotencia.findFirstOrThrow({ where: unico });
    return { nova: count > 0, registro: chave(l) };
  }

  async chave(ctx: ContextoTransacao, id: Id): Promise<ChaveRegistro | null> {
    const l = await tx(ctx).chaveIdempotencia.findFirst({ where: { id, empresa_id: ctx.empresaId } });
    return l && chave(l);
  }

  async concluirChave(ctx: ContextoTransacao, id: Id, d: { statusHttp: number; resposta: ValorJson; expiraEm: Date }): Promise<void> {
    await tx(ctx).chaveIdempotencia.updateMany({
      where: { id, empresa_id: ctx.empresaId },
      data: { status_http: d.statusHttp, resposta: d.resposta === null ? Prisma.DbNull : d.resposta, expira_em: d.expiraEm },
    });
  }

  async liberarChave(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    await tx(ctx).chaveIdempotencia.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { expira_em: em } });
  }

  async expurgarVencidos(ctx: ContextoTransacao, limite: Date): Promise<void> {
    const where = { empresa_id: ctx.empresaId, expira_em: { lt: limite } };
    await tx(ctx).chaveIdempotencia.deleteMany({ where });
    await tx(ctx).tokenApi.deleteMany({ where });
  }

  async registrarChamada(ctx: ContextoTransacao, d: NovaChamada): Promise<void> {
    await tx(ctx).chamadaApi.create({
      data: {
        empresa_id: ctx.empresaId,
        credencial_id: d.credencialId,
        metodo: d.metodo,
        rota: d.rota.slice(0, 300),
        status_http: d.statusHttp,
        duracao_ms: d.duracaoMs,
        erro_codigo: d.erroCodigo,
        ip_hash: d.ipHash,
        id_requisicao: d.idRequisicao,
      },
    });
  }

  async listarChamadas(ctx: ContextoTransacao, q: ListarChamadasQuery): Promise<PaginaRegistros<ChamadaRegistro>> {
    const where = {
      empresa_id: ctx.empresaId,
      ...(q.credencial_id === undefined ? {} : { credencial_id: q.credencial_id }),
      ...(q.somente_erros ? { status_http: { gte: 400 } } : {}),
    };
    const total = await tx(ctx).chamadaApi.count({ where });
    const linhas = await tx(ctx).chamadaApi.findMany({ where, orderBy: { id: 'desc' }, ...pagina(q) });
    return {
      total,
      itens: linhas.map((l) => ({
        id: l.id,
        credencialId: l.credencial_id,
        metodo: l.metodo,
        rota: l.rota,
        statusHttp: l.status_http,
        duracaoMs: l.duracao_ms,
        erroCodigo: l.erro_codigo,
        idRequisicao: l.id_requisicao,
        criadoEm: l.criado_em,
      })),
    };
  }
}

export class RepositorioWebhooksPrisma implements RepositorioWebhooks {
  async criarWebhook(ctx: ContextoTransacao, d: DadosWebhook & { segredoCifrado: string; criadoPorId: Id }): Promise<Id> {
    const l = await tx(ctx).webhook.create({
      data: { empresa_id: ctx.empresaId, ...dadosWebhook(d), segredo_cifrado: Buffer.from(d.segredoCifrado, 'utf8'), criado_por_id: d.criadoPorId },
      select: { id: true },
    });
    return l.id;
  }

  async atualizarWebhook(ctx: ContextoTransacao, id: Id, d: DadosWebhook): Promise<void> {
    await tx(ctx).webhook.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: dadosWebhook(d) });
  }

  async excluirWebhook(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    await tx(ctx).webhook.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { excluido_em: em, ativo: false } });
  }

  async webhook(ctx: ContextoTransacao, id: Id): Promise<WebhookRegistro | null> {
    const l = await tx(ctx).webhook.findFirst({ where: { id, empresa_id: ctx.empresaId } });
    return l && webhook(l);
  }

  async listarWebhooks(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<WebhookRegistro>> {
    const where = { empresa_id: ctx.empresaId, excluido_em: null };
    const total = await tx(ctx).webhook.count({ where });
    const linhas = await tx(ctx).webhook.findMany({ where, orderBy: { id: 'desc' }, ...pagina(q) });
    return { itens: linhas.map(webhook), total };
  }

  async ativosPorEvento(ctx: ContextoTransacao, evento: EventoWebhook): Promise<WebhookRegistro[]> {
    const linhas = await tx(ctx).webhook.findMany({ where: { empresa_id: ctx.empresaId, excluido_em: null, ativo: true, eventos: { has: evento } }, orderBy: { id: 'asc' } });
    return linhas.map(webhook);
  }

  async criarEntrega(ctx: ContextoTransacao, d: Pick<EntregaRegistro, 'webhookId' | 'evento' | 'eventoUuid' | 'carga' | 'proximaTentativaEm'>): Promise<Id> {
    const l = await tx(ctx).entregaWebhook.create({
      data: {
        empresa_id: ctx.empresaId,
        webhook_id: d.webhookId,
        evento: d.evento,
        evento_uuid: d.eventoUuid,
        carga: d.carga as Prisma.InputJsonObject,
        proxima_tentativa_em: d.proximaTentativaEm,
      },
      select: { id: true },
    });
    return l.id;
  }

  async entrega(ctx: ContextoTransacao, id: Id): Promise<EntregaRegistro | null> {
    const l = await tx(ctx).entregaWebhook.findFirst({ where: { id, empresa_id: ctx.empresaId } });
    return l && entrega(l);
  }

  async registrarResultado(ctx: ContextoTransacao, id: Id, r: ResultadoEntrega): Promise<void> {
    await tx(ctx).entregaWebhook.updateMany({
      where: { id, empresa_id: ctx.empresaId },
      data: {
        status: r.status,
        tentativas: r.tentativas,
        proxima_tentativa_em: r.proximaTentativaEm,
        ultimo_status_http: r.ultimoStatusHttp,
        ultimo_erro: r.ultimoErro,
        entregue_em: r.entregueEm,
      },
    });
  }

  async listarEntregas(ctx: ContextoTransacao, q: ListarEntregasQuery): Promise<PaginaRegistros<EntregaRegistro>> {
    const where = {
      empresa_id: ctx.empresaId,
      ...(q.webhook_id === undefined ? {} : { webhook_id: q.webhook_id }),
      ...(q.status === undefined ? {} : { status: q.status }),
    };
    const total = await tx(ctx).entregaWebhook.count({ where });
    const linhas = await tx(ctx).entregaWebhook.findMany({ where, orderBy: { id: 'desc' }, ...pagina(q) });
    return { itens: linhas.map(entrega), total };
  }
}

export class RepositorioAvatarPrisma implements RepositorioAvatar {
  async definir(ctx: ContextoTransacao, usuarioId: Id, chaveArquivo: string): Promise<{ anterior: string | null } | null> {
    const where = { id: usuarioId, empresa_id: ctx.empresaId, anonimizado_em: null };
    const atual = await tx(ctx).usuario.findFirst({ where, select: { avatar_chave: true } });
    if (!atual) return null;
    await tx(ctx).usuario.updateMany({ where, data: { avatar_chave: chaveArquivo } });
    return { anterior: atual.avatar_chave };
  }
}
