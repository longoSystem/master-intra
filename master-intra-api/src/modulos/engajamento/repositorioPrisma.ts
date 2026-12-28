import {
  ModeracaoPublicacao,
  PapelComunidade,
  SituacaoUsuario,
  StatusAntivirus,
  StatusMembroComunidade,
  TipoComunidade,
  TipoConteudo,
  type Id,
  type PaginacaoEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  ClassificadoRegistro,
  ComunidadeMembroRegistro,
  ComunidadeRegistro,
  PendenciaComunidade,
  ReconhecimentoRegistro,
  RepositorioEngajamento,
  SeloPerfilRegistro,
  StoryRegistro,
  TipoRecursoEngajamento,
} from './ports.js';

export class RepositorioEngajamentoPrisma implements RepositorioEngajamento {
  async criarStory(ctx: ContextoTransacao, dados: { autorId: Id; anexoId: Id; legenda: string | null; expiraEm: Date }): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const s = await tx.story.create({
      data: {
        empresa_id: ctx.empresaId,
        autor_id: dados.autorId,
        anexo_id: dados.anexoId,
        legenda: dados.legenda,
        expira_em: dados.expiraEm,
      },
      select: { id: true },
    });
    return s.id;
  }

  async buscarStory(ctx: ContextoTransacao, id: Id): Promise<StoryRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const s = await tx.story.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { autor: { select: { id: true, nome: true } } },
    });
    if (!s) return null;
    return {
      id: s.id,
      autor: { id: s.autor.id, nome: s.autor.nome },
      anexoId: s.anexo_id,
      legenda: s.legenda,
      expiraEm: s.expira_em,
      moderacao: s.moderacao as ModeracaoPublicacao,
      criadoEm: s.criado_em,
    };
  }

  async listarStoriesAtivos(ctx: ContextoTransacao, agora: Date, moderador: boolean, usuarioId: Id): Promise<StoryRegistro[]> {
    const tx = obterClienteTransacao(ctx);
    const linhas = await tx.story.findMany({
      where: {
        empresa_id: ctx.empresaId,
        excluido_em: null,
        expira_em: { gt: agora },
        moderacao: { not: ModeracaoPublicacao.REMOVIDA },
        ...(moderador ? {} : { OR: [{ moderacao: ModeracaoPublicacao.VISIVEL }, { autor_id: usuarioId }] }),
      },
      orderBy: { criado_em: 'desc' },
      include: { autor: { select: { id: true, nome: true } } },
    });
    return linhas.map((s) => ({
      id: s.id,
      autor: { id: s.autor.id, nome: s.autor.nome },
      anexoId: s.anexo_id,
      legenda: s.legenda,
      expiraEm: s.expira_em,
      moderacao: s.moderacao as ModeracaoPublicacao,
      criadoEm: s.criado_em,
    }));
  }

  async excluirStory(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.story.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { excluido_em: quando } });
  }

  async vincularAnexoMidiaStory(ctx: ContextoTransacao, anexoId: Id, storyId: Id, autorId: Id): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.anexo.updateMany({
      where: {
        id: anexoId,
        empresa_id: ctx.empresaId,
        enviado_por_id: autorId,
        recurso_id: null,
        excluido_em: null,
        status_antivirus: { notIn: [StatusAntivirus.INFECTADO, StatusAntivirus.ERRO] },
        OR: [{ mime_real: { startsWith: 'image/' } }, { mime_real: { startsWith: 'video/' } }],
      },
      data: { recurso_tipo: TipoConteudo.STORY, recurso_id: storyId },
    });
    return r.count > 0;
  }

  async contarReconhecimentosMes(ctx: ContextoTransacao, remetenteId: Id, competenciaInicio: Date): Promise<number> {
    const tx = obterClienteTransacao(ctx);
    return tx.reconhecimento.count({
      where: {
        empresa_id: ctx.empresaId,
        remetente_id: remetenteId,
        competencia_referencia: competenciaInicio,
        excluido_em: null,
        moderacao: { not: ModeracaoPublicacao.REMOVIDA },
      },
    });
  }

  async usuarioAtivo(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const u = await tx.usuario.findFirst({
      where: { id: usuarioId, empresa_id: ctx.empresaId, situacao: SituacaoUsuario.ATIVO, desligado_em: null },
      select: { id: true },
    });
    return u !== null;
  }

  async criarReconhecimento(
    ctx: ContextoTransacao,
    dados: {
      remetenteId: Id;
      destinatarioId: Id;
      valorEmpresa: string;
      mensagem: string;
      compartilharFeed: boolean;
      conteudoId: Id | null;
      competenciaReferencia: Date;
      agora: Date;
    },
  ): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const rec = await tx.reconhecimento.create({
      data: {
        empresa_id: ctx.empresaId,
        remetente_id: dados.remetenteId,
        destinatario_id: dados.destinatarioId,
        valor_empresa: dados.valorEmpresa,
        mensagem: dados.mensagem,
        compartilhar_feed: dados.compartilharFeed,
        conteudo_id: dados.conteudoId,
        competencia_referencia: dados.competenciaReferencia,
      },
      select: { id: true },
    });
    await tx.seloPerfil.create({
      data: {
        empresa_id: ctx.empresaId,
        usuario_id: dados.destinatarioId,
        reconhecimento_id: rec.id,
        valor_empresa: dados.valorEmpresa,
        concedido_em: dados.agora,
      },
    });
    return rec.id;
  }

  async buscarReconhecimento(ctx: ContextoTransacao, id: Id): Promise<ReconhecimentoRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.reconhecimento.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: {
        remetente: { select: { id: true, nome: true } },
        destinatario: { select: { id: true, nome: true } },
      },
    });
    if (!r) return null;
    return {
      id: r.id,
      remetente: { id: r.remetente.id, nome: r.remetente.nome },
      destinatario: { id: r.destinatario.id, nome: r.destinatario.nome },
      valorEmpresa: r.valor_empresa,
      mensagem: r.mensagem,
      compartilharFeed: r.compartilhar_feed,
      conteudoId: r.conteudo_id,
      competenciaReferencia: r.competencia_referencia,
      moderacao: r.moderacao as ModeracaoPublicacao,
      criadoEm: r.criado_em,
    };
  }

  async listarReconhecimentos(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ReconhecimentoRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      moderacao: { not: ModeracaoPublicacao.REMOVIDA },
      ...(moderador ? {} : { OR: [{ moderacao: ModeracaoPublicacao.VISIVEL }, { remetente_id: usuarioId }, { destinatario_id: usuarioId }] }),
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.reconhecimento.findMany({
        where,
        skip,
        take,
        orderBy: { criado_em: 'desc' },
        include: {
          remetente: { select: { id: true, nome: true } },
          destinatario: { select: { id: true, nome: true } },
        },
      }),
      tx.reconhecimento.count({ where }),
    ]);
    return {
      itens: linhas.map((r) => ({
        id: r.id,
        remetente: { id: r.remetente.id, nome: r.remetente.nome },
        destinatario: { id: r.destinatario.id, nome: r.destinatario.nome },
        valorEmpresa: r.valor_empresa,
        mensagem: r.mensagem,
        compartilharFeed: r.compartilhar_feed,
        conteudoId: r.conteudo_id,
        competenciaReferencia: r.competencia_referencia,
        moderacao: r.moderacao as ModeracaoPublicacao,
        criadoEm: r.criado_em,
      })),
      total,
    };
  }

  async listarSelosUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<SeloPerfilRegistro[]> {
    const tx = obterClienteTransacao(ctx);
    const linhas = await tx.seloPerfil.findMany({
      where: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        reconhecimento: { excluido_em: null, moderacao: ModeracaoPublicacao.VISIVEL },
      },
      orderBy: { concedido_em: 'desc' },
    });
    return linhas.map((s) => ({
      id: s.id,
      usuarioId: s.usuario_id,
      reconhecimentoId: s.reconhecimento_id,
      valorEmpresa: s.valor_empresa,
      concedidoEm: s.concedido_em,
    }));
  }

  async criarClassificado(
    ctx: ContextoTransacao,
    dados: {
      autorId: Id;
      titulo: string;
      categoria: string;
      descricao: string;
      precoCentavos: number | null;
      contato: string;
      anexoId: Id | null;
      expiraEm: Date;
    },
  ): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.classificado.create({
      data: {
        empresa_id: ctx.empresaId,
        autor_id: dados.autorId,
        titulo: dados.titulo,
        categoria: dados.categoria,
        descricao: dados.descricao,
        preco_centavos: dados.precoCentavos,
        contato: dados.contato,
        anexo_id: dados.anexoId,
        expira_em: dados.expiraEm,
      },
      select: { id: true },
    });
    return c.id;
  }

  async atualizarClassificado(
    ctx: ContextoTransacao,
    id: Id,
    dados: { titulo: string; categoria: string; descricao: string; precoCentavos: number | null; contato: string },
  ): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.classificado.updateMany({
      where: { id, empresa_id: ctx.empresaId },
      data: {
        titulo: dados.titulo,
        categoria: dados.categoria,
        descricao: dados.descricao,
        preco_centavos: dados.precoCentavos,
        contato: dados.contato,
      },
    });
  }

  async buscarClassificado(ctx: ContextoTransacao, id: Id): Promise<ClassificadoRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.classificado.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { autor: { select: { id: true, nome: true } } },
    });
    if (!c) return null;
    return {
      id: c.id,
      autor: { id: c.autor.id, nome: c.autor.nome },
      titulo: c.titulo,
      categoria: c.categoria,
      descricao: c.descricao,
      precoCentavos: c.preco_centavos,
      contato: c.contato,
      anexoId: c.anexo_id,
      expiraEm: c.expira_em,
      moderacao: c.moderacao as ModeracaoPublicacao,
      criadoEm: c.criado_em,
    };
  }

  async listarClassificados(
    ctx: ContextoTransacao,
    agora: Date,
    moderador: boolean,
    usuarioId: Id,
    filtro: PaginacaoEntrada & { categoria?: string | undefined; termo?: string | undefined },
  ): Promise<PaginaRegistros<ClassificadoRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      expira_em: { gt: agora },
      moderacao: { not: ModeracaoPublicacao.REMOVIDA },
      ...(moderador ? {} : { OR: [{ moderacao: ModeracaoPublicacao.VISIVEL }, { autor_id: usuarioId }] }),
      ...(filtro.categoria ? { categoria: filtro.categoria } : {}),
      ...(filtro.termo ? { titulo: { contains: filtro.termo, mode: 'insensitive' as const } } : {}),
    };
    const skip = deslocamento(filtro);
    const take = filtro.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.classificado.findMany({
        where,
        skip,
        take,
        orderBy: { criado_em: 'desc' },
        include: { autor: { select: { id: true, nome: true } } },
      }),
      tx.classificado.count({ where }),
    ]);
    return {
      itens: linhas.map((c) => ({
        id: c.id,
        autor: { id: c.autor.id, nome: c.autor.nome },
        titulo: c.titulo,
        categoria: c.categoria,
        descricao: c.descricao,
        precoCentavos: c.preco_centavos,
        contato: c.contato,
        anexoId: c.anexo_id,
        expiraEm: c.expira_em,
        moderacao: c.moderacao as ModeracaoPublicacao,
        criadoEm: c.criado_em,
      })),
      total,
    };
  }

  async excluirClassificado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.classificado.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { excluido_em: quando } });
  }

  async criarComunidade(
    ctx: ContextoTransacao,
    dados: { nome: string; slug: string; descricao: string | null; tipo: TipoComunidade; criadoPorId: Id },
  ): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.comunidade.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        slug: dados.slug,
        descricao: dados.descricao,
        tipo: dados.tipo,
        criado_por_id: dados.criadoPorId,
      },
      select: { id: true },
    });
    return c.id;
  }

  async buscarComunidade(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ComunidadeRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.comunidade.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { membros: { select: { usuario_id: true, papel: true, status: true } } },
    });
    if (!c) return null;
    const meu = c.membros.find((m) => m.usuario_id === usuarioId);
    return {
      id: c.id,
      nome: c.nome,
      slug: c.slug,
      descricao: c.descricao,
      tipo: c.tipo as TipoComunidade,
      criadoPorId: c.criado_por_id,
      moderacao: c.moderacao as ModeracaoPublicacao,
      totalMembrosAtivos: c.membros.filter((m) => m.status === StatusMembroComunidade.ATIVO).length,
      meuStatus: (meu?.status as StatusMembroComunidade) ?? null,
      meuPapel: (meu?.papel as PapelComunidade) ?? null,
      criadoEm: c.criado_em,
    };
  }

  async listarComunidades(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ComunidadeRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      moderacao: { not: ModeracaoPublicacao.REMOVIDA },
      ...(moderador ? {} : { OR: [{ moderacao: ModeracaoPublicacao.VISIVEL }, { criado_por_id: usuarioId }] }),
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.comunidade.findMany({
        where,
        skip,
        take,
        orderBy: { nome: 'asc' },
        include: { membros: { select: { usuario_id: true, papel: true, status: true } } },
      }),
      tx.comunidade.count({ where }),
    ]);
    return {
      itens: linhas.map((c) => {
        const meu = c.membros.find((m) => m.usuario_id === usuarioId);
        return {
          id: c.id,
          nome: c.nome,
          slug: c.slug,
          descricao: c.descricao,
          tipo: c.tipo as TipoComunidade,
          criadoPorId: c.criado_por_id,
          moderacao: c.moderacao as ModeracaoPublicacao,
          totalMembrosAtivos: c.membros.filter((m) => m.status === StatusMembroComunidade.ATIVO).length,
          meuStatus: (meu?.status as StatusMembroComunidade) ?? null,
          meuPapel: (meu?.papel as PapelComunidade) ?? null,
          criadoEm: c.criado_em,
        };
      }),
      total,
    };
  }

  async upsertMembroComunidade(
    ctx: ContextoTransacao,
    comunidadeId: Id,
    usuarioId: Id,
    papel: PapelComunidade,
    status: StatusMembroComunidade,
  ): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    const ex = await tx.comunidadeMembro.findFirst({
      where: { empresa_id: ctx.empresaId, comunidade_id: comunidadeId, usuario_id: usuarioId },
      select: { id: true },
    });
    if (ex) {
      await tx.comunidadeMembro.update({ where: { id: ex.id }, data: { papel, status } });
      return;
    }
    await tx.comunidadeMembro.create({
      data: { empresa_id: ctx.empresaId, comunidade_id: comunidadeId, usuario_id: usuarioId, papel, status },
    });
  }

  async listarMembrosComunidade(ctx: ContextoTransacao, comunidadeId: Id): Promise<ComunidadeMembroRegistro[]> {
    const tx = obterClienteTransacao(ctx);
    const linhas = await tx.comunidadeMembro.findMany({
      where: { empresa_id: ctx.empresaId, comunidade_id: comunidadeId },
      include: { usuario: { select: { id: true, nome: true } } },
    });
    return linhas.map((m) => ({
      usuario: { id: m.usuario.id, nome: m.usuario.nome },
      papel: m.papel as PapelComunidade,
      status: m.status as StatusMembroComunidade,
      criadoEm: m.criado_em,
    }));
  }

  async buscarMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<ComunidadeMembroRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const m = await tx.comunidadeMembro.findFirst({
      where: { empresa_id: ctx.empresaId, comunidade_id: comunidadeId, usuario_id: usuarioId },
      include: { usuario: { select: { id: true, nome: true } } },
    });
    if (!m) return null;
    return {
      usuario: { id: m.usuario.id, nome: m.usuario.nome },
      papel: m.papel as PapelComunidade,
      status: m.status as StatusMembroComunidade,
      criadoEm: m.criado_em,
    };
  }

  async removerMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.comunidadeMembro.deleteMany({
      where: { empresa_id: ctx.empresaId, comunidade_id: comunidadeId, usuario_id: usuarioId },
    });
  }

  async listarConvitesPendentes(ctx: ContextoTransacao, usuarioId: Id): Promise<PendenciaComunidade[]> {
    const tx = obterClienteTransacao(ctx);
    const linhas = await tx.comunidadeMembro.findMany({
      where: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        status: StatusMembroComunidade.PENDENTE,
        comunidade: { excluido_em: null, moderacao: ModeracaoPublicacao.VISIVEL },
      },
      include: { comunidade: { select: { id: true, nome: true } } },
      orderBy: { criado_em: 'desc' },
      take: 10,
    });
    return linhas.map((l) => ({ comunidadeId: l.comunidade.id, nome: l.comunidade.nome, criadoEm: l.criado_em }));
  }

  async atualizarModeracao(
    ctx: ContextoTransacao,
    tipo: TipoRecursoEngajamento,
    id: Id,
    moderacao: ModeracaoPublicacao,
  ): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const where = { id, empresa_id: ctx.empresaId, excluido_em: null };
    if (tipo === 'STORY') {
      return (await tx.story.updateMany({ where, data: { moderacao } })).count > 0;
    }
    if (tipo === 'RECONHECIMENTO') {
      return (await tx.reconhecimento.updateMany({ where, data: { moderacao } })).count > 0;
    }
    if (tipo === 'CLASSIFICADO') {
      return (await tx.classificado.updateMany({ where, data: { moderacao } })).count > 0;
    }
    return (await tx.comunidade.updateMany({ where, data: { moderacao } })).count > 0;
  }
}
