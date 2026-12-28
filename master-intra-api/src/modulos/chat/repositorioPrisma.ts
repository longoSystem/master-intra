import {
  SituacaoUsuario,
  StatusAntivirus,
  TipoConteudo,
  TipoConversa,
  type Id,
  type PaginacaoEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  ConversaRegistro,
  MensagemRegistro,
  NovaConversa,
  NovaMensagem,
  NovaReuniaoOnline,
  RepositorioChat,
  ReuniaoOnlineRegistro,
} from './ports.js';

function mapearConversa(
  c: {
    id: number;
    tipo: string;
    titulo: string | null;
    criado_por_id: number;
    criado_em: Date;
    participantes: {
      admin: boolean;
      entrou_em: Date;
      saiu_em: Date | null;
      usuario: { id: number; nome: string };
    }[];
    mensagens: { criado_em: Date }[];
  },
  naoLidas: number,
): ConversaRegistro {
  return {
    id: c.id,
    tipo: c.tipo as TipoConversa,
    titulo: c.titulo,
    criadoPorId: c.criado_por_id,
    participantes: c.participantes.map((p) => ({
      usuario: { id: p.usuario.id, nome: p.usuario.nome },
      admin: p.admin,
      entrouEm: p.entrou_em,
      saiuEm: p.saiu_em,
    })),
    ultimaMensagemEm: c.mensagens[0]?.criado_em ?? null,
    naoLidas,
    criadoEm: c.criado_em,
  };
}

function mapearMensagem(m: {
  id: number;
  conversa_id: number;
  conteudo_texto: string | null;
  resposta_a_id: number | null;
  anexo_id: number | null;
  removida_em: Date | null;
  criado_em: Date;
  autor: { id: number; nome: string };
  recibos: { usuario_id: number; entregue_em: Date | null; lida_em: Date | null }[];
}): MensagemRegistro {
  return {
    id: m.id,
    conversaId: m.conversa_id,
    autor: { id: m.autor.id, nome: m.autor.nome },
    conteudoTexto: m.conteudo_texto,
    respostaAId: m.resposta_a_id,
    anexoId: m.anexo_id,
    removidaEm: m.removida_em,
    recibos: m.recibos.map((r) => ({ usuarioId: r.usuario_id, entregueEm: r.entregue_em, lidaEm: r.lida_em })),
    criadoEm: m.criado_em,
  };
}

export class RepositorioChatPrisma implements RepositorioChat {
  async criarConversa(ctx: ContextoTransacao, dados: NovaConversa): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const criada = await tx.conversa.create({
      data: {
        empresa_id: ctx.empresaId,
        tipo: dados.tipo,
        titulo: dados.titulo,
        criado_por_id: dados.criadoPorId,
        participantes: {
          create: dados.participantes.map((p) => ({
            empresa_id: ctx.empresaId,
            usuario_id: p.usuarioId,
            admin: p.admin,
          })),
        },
      },
      select: { id: true },
    });
    return criada.id;
  }

  async buscarConversa(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ConversaRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.conversa.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: {
        participantes: { include: { usuario: { select: { id: true, nome: true } } } },
        mensagens: { orderBy: { criado_em: 'desc' }, take: 1, select: { criado_em: true } },
      },
    });
    if (!c) return null;
    const naoLidas = await tx.mensagemRecibo.count({
      where: { empresa_id: ctx.empresaId, usuario_id: usuarioId, lida_em: null, mensagem: { conversa_id: id } },
    });
    return mapearConversa(c, naoLidas);
  }

  async buscarConversaIndividual(ctx: ContextoTransacao, usuarioA: Id, usuarioB: Id): Promise<ConversaRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.conversa.findFirst({
      where: {
        empresa_id: ctx.empresaId,
        excluido_em: null,
        tipo: TipoConversa.INDIVIDUAL,
        AND: [
          { participantes: { some: { usuario_id: usuarioA, saiu_em: null } } },
          { participantes: { some: { usuario_id: usuarioB, saiu_em: null } } },
        ],
      },
      include: {
        participantes: { include: { usuario: { select: { id: true, nome: true } } } },
        mensagens: { orderBy: { criado_em: 'desc' }, take: 1, select: { criado_em: true } },
      },
    });
    if (!c) return null;
    const naoLidas = await tx.mensagemRecibo.count({
      where: { empresa_id: ctx.empresaId, usuario_id: usuarioA, lida_em: null, mensagem: { conversa_id: c.id } },
    });
    return mapearConversa(c, naoLidas);
  }

  async listarConversas(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ConversaRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      participantes: { some: { usuario_id: usuarioId, saiu_em: null } },
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.conversa.findMany({
        where,
        skip,
        take,
        orderBy: { atualizado_em: 'desc' },
        include: {
          participantes: { include: { usuario: { select: { id: true, nome: true } } } },
          mensagens: { orderBy: { criado_em: 'desc' }, take: 1, select: { criado_em: true } },
        },
      }),
      tx.conversa.count({ where }),
    ]);

    const itens = await Promise.all(
      linhas.map(async (c) => {
        const naoLidas = await tx.mensagemRecibo.count({
          where: { empresa_id: ctx.empresaId, usuario_id: usuarioId, lida_em: null, mensagem: { conversa_id: c.id } },
        });
        return mapearConversa(c, naoLidas);
      }),
    );

    return { itens, total };
  }

  async atualizarTituloGrupo(ctx: ContextoTransacao, conversaId: Id, titulo: string): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.conversa.updateMany({ where: { id: conversaId, empresa_id: ctx.empresaId }, data: { titulo } });
  }

  async adicionarParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean, agora: Date): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    const existente = await tx.conversaParticipante.findFirst({
      where: { empresa_id: ctx.empresaId, conversa_id: conversaId, usuario_id: usuarioId },
      select: { id: true },
    });
    if (existente) {
      await tx.conversaParticipante.update({
        where: { id: existente.id },
        data: { admin, entrou_em: agora, saiu_em: null },
      });
      return;
    }
    await tx.conversaParticipante.create({
      data: { empresa_id: ctx.empresaId, conversa_id: conversaId, usuario_id: usuarioId, admin, entrou_em: agora },
    });
  }

  async atualizarAdminParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.conversaParticipante.updateMany({
      where: { empresa_id: ctx.empresaId, conversa_id: conversaId, usuario_id: usuarioId, saiu_em: null },
      data: { admin },
    });
    return r.count > 0;
  }

  async sairConversa(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, agora: Date): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.conversaParticipante.updateMany({
      where: { empresa_id: ctx.empresaId, conversa_id: conversaId, usuario_id: usuarioId, saiu_em: null },
      data: { saiu_em: agora },
    });
    return r.count > 0;
  }

  async ativosNaEmpresa(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]> {
    if (ids.length === 0) return [];
    const tx = obterClienteTransacao(ctx);
    const linhas = await tx.usuario.findMany({
      where: { empresa_id: ctx.empresaId, id: { in: [...ids] }, situacao: SituacaoUsuario.ATIVO, desligado_em: null },
      select: { id: true },
    });
    return linhas.map((l) => l.id);
  }

  async criarMensagem(ctx: ContextoTransacao, dados: NovaMensagem): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const m = await tx.mensagem.create({
      data: {
        empresa_id: ctx.empresaId,
        conversa_id: dados.conversaId,
        autor_id: dados.autorId,
        conteudo_texto: dados.conteudoTexto,
        resposta_a_id: dados.respostaAId,
        anexo_id: dados.anexoId,
        recibos: {
          create: dados.destinatariosIds.map((usuarioId) => ({
            empresa_id: ctx.empresaId,
            usuario_id: usuarioId,
          })),
        },
      },
      select: { id: true },
    });
    await tx.conversa.updateMany({ where: { id: dados.conversaId, empresa_id: ctx.empresaId }, data: { atualizado_em: new Date() } });
    return m.id;
  }

  async buscarMensagem(ctx: ContextoTransacao, mensagemId: Id): Promise<MensagemRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const m = await tx.mensagem.findFirst({
      where: { id: mensagemId, empresa_id: ctx.empresaId },
      include: {
        autor: { select: { id: true, nome: true } },
        recibos: { select: { usuario_id: true, entregue_em: true, lida_em: true } },
      },
    });
    return m ? mapearMensagem(m) : null;
  }

  async listarMensagens(
    ctx: ContextoTransacao,
    conversaId: Id,
    paginacao: PaginacaoEntrada,
    aposId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      conversa_id: conversaId,
      ...(aposId !== undefined ? { id: { gt: aposId } } : {}),
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.mensagem.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'asc' },
        include: {
          autor: { select: { id: true, nome: true } },
          recibos: { select: { usuario_id: true, entregue_em: true, lida_em: true } },
        },
      }),
      tx.mensagem.count({ where }),
    ]);
    return { itens: linhas.map(mapearMensagem), total };
  }

  async buscarNoHistorico(
    ctx: ContextoTransacao,
    usuarioId: Id,
    termo: string,
    paginacao: PaginacaoEntrada,
    conversaId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      removida_em: null,
      conteudo_texto: { contains: termo, mode: 'insensitive' as const },
      ...(conversaId !== undefined ? { conversa_id: conversaId } : {}),
      conversa: {
        excluido_em: null,
        participantes: { some: { usuario_id: usuarioId, saiu_em: null } },
      },
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.mensagem.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'desc' },
        include: {
          autor: { select: { id: true, nome: true } },
          recibos: { select: { usuario_id: true, entregue_em: true, lida_em: true } },
        },
      }),
      tx.mensagem.count({ where }),
    ]);
    return { itens: linhas.map(mapearMensagem), total };
  }

  async marcarMensagemRemovida(ctx: ContextoTransacao, mensagemId: Id, quando: Date): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.mensagem.updateMany({
      where: { id: mensagemId, empresa_id: ctx.empresaId },
      data: { removida_em: quando, conteudo_texto: null, anexo_id: null },
    });
  }

  async marcarEntregue(ctx: ContextoTransacao, mensagemId: Id, usuarioId: Id, quando: Date): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.mensagemRecibo.updateMany({
      where: { empresa_id: ctx.empresaId, mensagem_id: mensagemId, usuario_id: usuarioId, entregue_em: null },
      data: { entregue_em: quando },
    });
    return r.count > 0;
  }

  async marcarLidaAte(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, ateMensagemId: Id, quando: Date): Promise<number> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.mensagemRecibo.updateMany({
      where: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        lida_em: null,
        mensagem_id: { lte: ateMensagemId },
        mensagem: { conversa_id: conversaId },
      },
      data: { lida_em: quando },
    });
    await tx.mensagemRecibo.updateMany({
      where: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        entregue_em: null,
        mensagem_id: { lte: ateMensagemId },
        mensagem: { conversa_id: conversaId },
      },
      data: { entregue_em: quando },
    });
    return r.count;
  }

  async vincularAnexoMensagem(ctx: ContextoTransacao, anexoId: Id, mensagemId: Id, autorId: Id): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.anexo.updateMany({
      where: {
        id: anexoId,
        empresa_id: ctx.empresaId,
        enviado_por_id: autorId,
        recurso_id: null,
        excluido_em: null,
        status_antivirus: { notIn: [StatusAntivirus.INFECTADO, StatusAntivirus.ERRO] },
      },
      data: { recurso_tipo: TipoConteudo.CONVERSA, recurso_id: mensagemId },
    });
    return r.count > 0;
  }

  async usuarioPodeAuditar(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const vinculo = await tx.usuarioPerfil.findFirst({
      where: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        usuario: { situacao: SituacaoUsuario.ATIVO, desligado_em: null },
        perfil: { codigo: { in: ['ADMIN_GERAL', 'AUDITOR'] } },
      },
      select: { id: true },
    });
    return vinculo !== null;
  }

  async criarReuniao(ctx: ContextoTransacao, dados: NovaReuniaoOnline): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.reuniaoOnline.create({
      data: {
        empresa_id: ctx.empresaId,
        conversa_id: dados.conversaId,
        agenda_evento_id: dados.agendaEventoId,
        criado_por_id: dados.criadoPorId,
        titulo: dados.titulo,
        provedor: dados.provedor,
        url_externa: dados.urlExterna,
        inicio_em: dados.inicioEm,
        termino_em: dados.terminoEm,
      },
      select: { id: true },
    });
    return r.id;
  }

  async buscarReuniao(ctx: ContextoTransacao, id: Id): Promise<ReuniaoOnlineRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.reuniaoOnline.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null } });
    if (!r) return null;
    return {
      id: r.id,
      conversaId: r.conversa_id,
      agendaEventoId: r.agenda_evento_id,
      criadoPorId: r.criado_por_id,
      titulo: r.titulo,
      provedor: r.provedor,
      urlExterna: r.url_externa,
      inicioEm: r.inicio_em,
      terminoEm: r.termino_em,
      criadoEm: r.criado_em,
    };
  }

  async listarReunioes(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ReuniaoOnlineRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      OR: [
        { criado_por_id: usuarioId },
        { conversa: { participantes: { some: { usuario_id: usuarioId, saiu_em: null } } } },
        { agenda_evento: { agenda_convidados: { some: { usuario_id: usuarioId } } } },
      ],
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.reuniaoOnline.findMany({ where, skip, take, orderBy: { inicio_em: 'desc' } }),
      tx.reuniaoOnline.count({ where }),
    ]);
    return {
      itens: linhas.map((r) => ({
        id: r.id,
        conversaId: r.conversa_id,
        agendaEventoId: r.agenda_evento_id,
        criadoPorId: r.criado_por_id,
        titulo: r.titulo,
        provedor: r.provedor,
        urlExterna: r.url_externa,
        inicioEm: r.inicio_em,
        terminoEm: r.termino_em,
        criadoEm: r.criado_em,
      })),
      total,
    };
  }

  async agendaEventoAcessivel(ctx: ContextoTransacao, agendaEventoId: Id, usuarioId: Id): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const ev = await tx.agendaEvento.findFirst({
      where: {
        id: agendaEventoId,
        empresa_id: ctx.empresaId,
        excluido_em: null,
        OR: [{ organizador_id: usuarioId }, { agenda_convidados: { some: { usuario_id: usuarioId } } }],
      },
      select: { id: true },
    });
    return ev !== null;
  }
}
