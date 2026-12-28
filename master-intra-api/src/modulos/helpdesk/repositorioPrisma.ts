import {
  calcularPaginacaoMeta,
  ModuloCodigo,
  StatusChamado,
  type CategoriaChamadoDto,
  type ChamadoAvaliacaoDto,
  type ChamadoInteracaoDto,
  type GrupoAtendimentoDto,
  type Id,
  type ListarChamadosQuery,
  type PainelHelpDeskDto,
  type SalvarCategoriaChamadoEntrada,
  type SalvarGrupoAtendimentoEntrada,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { ErroNaoEncontrado } from '../../compartilhado/erros/index.js';
import type {
  AtualizacaoChamado,
  ChamadoRegistro,
  DadosNovoChamado,
  FiltroChamados,
  FonteFlagModulo,
  RepositorioHelpDesk,
} from './ports.js';

const tx = obterClienteTransacao;

export class FonteFlagModuloPrisma implements FonteFlagModulo {
  async moduloAtivo(ctx: ContextoTransacao, codigo: string, unidadeId: Id | null): Promise<boolean> {
    const mod = codigo as ModuloCodigo;
    if (unidadeId !== null) {
      const daUnidade = await tx(ctx).moduloConfiguracao.findFirst({
        where: { codigo: mod, unidade_id: unidadeId },
        select: { ativo: true },
      });
      if (daUnidade !== null) return daUnidade.ativo;
    }
    const daEmpresa = await tx(ctx).moduloConfiguracao.findFirst({
      where: { codigo: mod, unidade_id: null },
      select: { ativo: true },
    });
    return daEmpresa?.ativo ?? false;
  }

  async unidadeDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<{ unidadeId: Id | null; fuso: string } | null> {
    const u = await tx(ctx).usuario.findFirst({
      where: { id: usuarioId },
      select: { unidade_id: true, unidade: { select: { fuso_horario: true } } },
    });
    if (!u) return null;
    return { unidadeId: u.unidade_id, fuso: u.unidade?.fuso_horario ?? 'America/Sao_Paulo' };
  }
}

export class RepositorioHelpDeskPrisma implements RepositorioHelpDesk {
  private mapearGrupo(g: {
    id: Id;
    nome: string;
    descricao: string | null;
    ativo: boolean;
    membros: { usuario_id: Id; coordenador: boolean }[];
  }): GrupoAtendimentoDto {
    return {
      id: g.id,
      nome: g.nome,
      descricao: g.descricao,
      ativo: g.ativo,
      membros_ids: g.membros.filter((m) => !m.coordenador).map((m) => m.usuario_id),
      coordenadores_ids: g.membros.filter((m) => m.coordenador).map((m) => m.usuario_id),
    };
  }

  private mapearChamado(c: {
    id: Id;
    numero: number;
    solicitante_id: Id;
    solicitante: { nome: string };
    grupo_id: Id;
    grupo: { nome: string };
    categoria_id: Id;
    categoria: { nome: string };
    atendente_id: Id | null;
    atendente: { nome: string } | null;
    titulo: string;
    descricao_html: string;
    impacto: ChamadoRegistro['impacto'];
    urgencia: ChamadoRegistro['urgencia'];
    prioridade: ChamadoRegistro['prioridade'];
    status: ChamadoRegistro['status'];
    sla_resposta_ate: Date;
    sla_solucao_ate: Date;
    primeira_resposta_em: Date | null;
    pausado_em: Date | null;
    tempo_pausado_segundos: number;
    resolvido_em: Date | null;
    encerrado_em: Date | null;
    criado_em: Date;
  }): ChamadoRegistro {
    return {
      id: c.id,
      numero: c.numero,
      solicitanteId: c.solicitante_id,
      solicitanteNome: c.solicitante.nome,
      grupoId: c.grupo_id,
      grupoNome: c.grupo.nome,
      categoriaId: c.categoria_id,
      categoriaNome: c.categoria.nome,
      atendenteId: c.atendente_id,
      atendenteNome: c.atendente?.nome ?? null,
      titulo: c.titulo,
      descricaoHtml: c.descricao_html,
      impacto: c.impacto,
      urgencia: c.urgencia,
      prioridade: c.prioridade,
      status: c.status,
      slaRespostaAte: c.sla_resposta_ate,
      slaSolucaoAte: c.sla_solucao_ate,
      primeiraRespostaEm: c.primeira_resposta_em,
      pausadoEm: c.pausado_em,
      tempoPausadoSegundos: c.tempo_pausado_segundos,
      resolvidoEm: c.resolvido_em,
      encerradoEm: c.encerrado_em,
      criadoEm: c.criado_em,
    };
  }

  private readonly includeChamado = {
    solicitante: { select: { nome: true } },
    grupo: { select: { nome: true } },
    categoria: { select: { nome: true } },
    atendente: { select: { nome: true } },
  } as const;

  async listarGrupos(ctx: ContextoTransacao): Promise<GrupoAtendimentoDto[]> {
    const linhas = await tx(ctx).grupoAtendimento.findMany({
      where: { excluido_em: null },
      include: { membros: { select: { usuario_id: true, coordenador: true } } },
      orderBy: { nome: 'asc' },
    });
    return linhas.map((g) => this.mapearGrupo(g));
  }

  async buscarGrupo(ctx: ContextoTransacao, id: Id): Promise<GrupoAtendimentoDto | null> {
    const g = await tx(ctx).grupoAtendimento.findFirst({
      where: { id, excluido_em: null },
      include: { membros: { select: { usuario_id: true, coordenador: true } } },
    });
    return g ? this.mapearGrupo(g) : null;
  }

  private async sincronizarMembros(ctx: ContextoTransacao, grupoId: Id, dados: SalvarGrupoAtendimentoEntrada): Promise<void> {
    await tx(ctx).grupoAtendimentoMembro.deleteMany({ where: { grupo_id: grupoId } });
    const mapa = new Map<Id, boolean>();
    for (const uId of dados.membros_ids) mapa.set(uId, false);
    for (const uId of dados.coordenadores_ids) mapa.set(uId, true);
    if (mapa.size > 0) {
      await tx(ctx).grupoAtendimentoMembro.createMany({
        data: [...mapa.entries()].map(([usuario_id, coordenador]) => ({
          empresa_id: ctx.empresaId,
          grupo_id: grupoId,
          usuario_id,
          coordenador,
        })),
      });
    }
  }

  async criarGrupo(ctx: ContextoTransacao, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto> {
    const criado = await tx(ctx).grupoAtendimento.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        descricao: dados.descricao ?? null,
        ativo: dados.ativo,
      },
    });
    await this.sincronizarMembros(ctx, criado.id, dados);
    const completo = await this.buscarGrupo(ctx, criado.id);
    if (!completo) throw new ErroNaoEncontrado();
    return completo;
  }

  async atualizarGrupo(ctx: ContextoTransacao, id: Id, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto> {
    await tx(ctx).grupoAtendimento.update({
      where: { id },
      data: { nome: dados.nome, descricao: dados.descricao ?? null, ativo: dados.ativo },
    });
    await this.sincronizarMembros(ctx, id, dados);
    const completo = await this.buscarGrupo(ctx, id);
    if (!completo) throw new ErroNaoEncontrado();
    return completo;
  }

  async listarCategorias(ctx: ContextoTransacao, grupoId?: Id): Promise<CategoriaChamadoDto[]> {
    const linhas = await tx(ctx).categoriaChamado.findMany({
      where: { excluido_em: null, ...(grupoId !== undefined ? { grupo_id: grupoId } : {}) },
      orderBy: { nome: 'asc' },
    });
    return linhas.map((c) => ({
      id: c.id,
      grupo_id: c.grupo_id,
      nome: c.nome,
      sla_resposta_minutos: c.sla_resposta_minutos,
      sla_solucao_minutos: c.sla_solucao_minutos,
      ativo: c.ativo,
    }));
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaChamadoDto | null> {
    const c = await tx(ctx).categoriaChamado.findFirst({ where: { id, excluido_em: null } });
    return c
      ? {
          id: c.id,
          grupo_id: c.grupo_id,
          nome: c.nome,
          sla_resposta_minutos: c.sla_resposta_minutos,
          sla_solucao_minutos: c.sla_solucao_minutos,
          ativo: c.ativo,
        }
      : null;
  }

  async criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto> {
    const c = await tx(ctx).categoriaChamado.create({
      data: {
        empresa_id: ctx.empresaId,
        grupo_id: dados.grupo_id,
        nome: dados.nome,
        sla_resposta_minutos: dados.sla_resposta_minutos,
        sla_solucao_minutos: dados.sla_solucao_minutos,
        ativo: dados.ativo,
      },
    });
    return {
      id: c.id,
      grupo_id: c.grupo_id,
      nome: c.nome,
      sla_resposta_minutos: c.sla_resposta_minutos,
      sla_solucao_minutos: c.sla_solucao_minutos,
      ativo: c.ativo,
    };
  }

  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto> {
    const c = await tx(ctx).categoriaChamado.update({
      where: { id },
      data: {
        grupo_id: dados.grupo_id,
        nome: dados.nome,
        sla_resposta_minutos: dados.sla_resposta_minutos,
        sla_solucao_minutos: dados.sla_solucao_minutos,
        ativo: dados.ativo,
      },
    });
    return {
      id: c.id,
      grupo_id: c.grupo_id,
      nome: c.nome,
      sla_resposta_minutos: c.sla_resposta_minutos,
      sla_solucao_minutos: c.sla_solucao_minutos,
      ativo: c.ativo,
    };
  }

  async listarChamados(
    ctx: ContextoTransacao,
    filtro: FiltroChamados,
    paginacao: Pick<ListarChamadosQuery, 'pagina' | 'por_pagina'>,
  ): Promise<ResultadoPaginado<ChamadoRegistro>> {
    const where: Prisma.ChamadoWhereInput = {
      excluido_em: null,
      ...(filtro.status ? { status: filtro.status } : {}),
      ...(filtro.grupoId ? { grupo_id: filtro.grupoId } : {}),
      ...(filtro.prioridade ? { prioridade: filtro.prioridade } : {}),
      ...(filtro.busca ? { titulo: { contains: filtro.busca, mode: 'insensitive' } } : {}),
      ...(filtro.solicitanteOuAtendenteId
        ? { OR: [{ solicitante_id: filtro.solicitanteOuAtendenteId }, { atendente_id: filtro.solicitanteOuAtendenteId }] }
        : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).chamado.count({ where }),
      tx(ctx).chamado.findMany({
        where,
        include: this.includeChamado,
        orderBy: { criado_em: 'desc' },
        skip: (paginacao.pagina - 1) * paginacao.por_pagina,
        take: paginacao.por_pagina,
      }),
    ]);
    return {
      itens: linhas.map((l) => this.mapearChamado(l)),
      paginacao: calcularPaginacaoMeta(paginacao, total),
    };
  }

  async buscarChamado(ctx: ContextoTransacao, id: Id): Promise<ChamadoRegistro | null> {
    const c = await tx(ctx).chamado.findFirst({ where: { id, excluido_em: null }, include: this.includeChamado });
    return c ? this.mapearChamado(c) : null;
  }

  async criarChamado(ctx: ContextoTransacao, dados: DadosNovoChamado): Promise<ChamadoRegistro> {
    const ultimo = await tx(ctx).chamado.aggregate({ _max: { numero: true } });
    const numero = (ultimo._max.numero ?? 0) + 1;
    const criado = await tx(ctx).chamado.create({
      data: {
        empresa_id: ctx.empresaId,
        numero,
        solicitante_id: dados.solicitanteId,
        grupo_id: dados.grupoId,
        categoria_id: dados.categoriaId,
        titulo: dados.titulo,
        descricao_html: dados.descricaoHtml,
        impacto: dados.impacto,
        urgencia: dados.urgencia,
        prioridade: dados.prioridade,
        sla_resposta_ate: dados.slaRespostaAte,
        sla_solucao_ate: dados.slaSolucaoAte,
      },
      include: this.includeChamado,
    });
    return this.mapearChamado(criado);
  }

  async atualizarChamado(ctx: ContextoTransacao, id: Id, dados: AtualizacaoChamado): Promise<ChamadoRegistro> {
    const atualizado = await tx(ctx).chamado.update({
      where: { id },
      data: {
        ...(dados.grupoId !== undefined ? { grupo_id: dados.grupoId } : {}),
        ...(dados.atendenteId !== undefined ? { atendente_id: dados.atendenteId } : {}),
        ...(dados.status !== undefined ? { status: dados.status } : {}),
        ...(dados.slaRespostaAte !== undefined ? { sla_resposta_ate: dados.slaRespostaAte } : {}),
        ...(dados.slaSolucaoAte !== undefined ? { sla_solucao_ate: dados.slaSolucaoAte } : {}),
        ...(dados.primeiraRespostaEm !== undefined ? { primeira_resposta_em: dados.primeiraRespostaEm } : {}),
        ...(dados.pausadoEm !== undefined ? { pausado_em: dados.pausadoEm } : {}),
        ...(dados.tempoPausadoSegundos !== undefined ? { tempo_pausado_segundos: dados.tempoPausadoSegundos } : {}),
        ...(dados.resolvidoEm !== undefined ? { resolvido_em: dados.resolvidoEm } : {}),
        ...(dados.encerradoEm !== undefined ? { encerrado_em: dados.encerradoEm } : {}),
      },
      include: this.includeChamado,
    });
    return this.mapearChamado(atualizado);
  }

  async listarInteracoes(ctx: ContextoTransacao, chamadoId: Id, incluirInternas: boolean): Promise<ChamadoInteracaoDto[]> {
    const linhas = await tx(ctx).chamadoInteracao.findMany({
      where: { chamado_id: chamadoId, ...(incluirInternas ? {} : { interna: false }) },
      include: { autor: { select: { nome: true } } },
      orderBy: { criado_em: 'asc' },
    });
    return linhas.map((i) => ({
      id: i.id,
      chamado_id: i.chamado_id,
      autor_id: i.autor_id,
      autor_nome: i.autor.nome,
      interna: i.interna,
      mensagem: i.mensagem,
      anexo_id: i.anexo_id,
      criado_em: i.criado_em.toISOString(),
    }));
  }

  async criarInteracao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    autorId: Id,
    interna: boolean,
    mensagem: string,
    anexoId: Id | null,
  ): Promise<ChamadoInteracaoDto> {
    const i = await tx(ctx).chamadoInteracao.create({
      data: {
        empresa_id: ctx.empresaId,
        chamado_id: chamadoId,
        autor_id: autorId,
        interna,
        mensagem,
        anexo_id: anexoId,
      },
      include: { autor: { select: { nome: true } } },
    });
    return {
      id: i.id,
      chamado_id: i.chamado_id,
      autor_id: i.autor_id,
      autor_nome: i.autor.nome,
      interna: i.interna,
      mensagem: i.mensagem,
      anexo_id: i.anexo_id,
      criado_em: i.criado_em.toISOString(),
    };
  }

  async salvarAvaliacao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    usuarioId: Id,
    nota: number,
    comentario: string | null,
  ): Promise<ChamadoAvaliacaoDto> {
    const a = await tx(ctx).chamadoAvaliacao.upsert({
      where: { empresa_id_chamado_id: { empresa_id: ctx.empresaId, chamado_id: chamadoId } },
      create: { empresa_id: ctx.empresaId, chamado_id: chamadoId, usuario_id: usuarioId, nota, comentario },
      update: { nota, comentario },
    });
    return {
      id: a.id,
      chamado_id: a.chamado_id,
      usuario_id: a.usuario_id,
      nota: a.nota,
      comentario: a.comentario,
      criado_em: a.criado_em.toISOString(),
    };
  }

  async painel(ctx: ContextoTransacao): Promise<PainelHelpDeskDto> {
    const [chamados, mediaNota] = await Promise.all([
      tx(ctx).chamado.findMany({
        where: { excluido_em: null },
        select: {
          status: true,
          criado_em: true,
          primeira_resposta_em: true,
          sla_resposta_ate: true,
          resolvido_em: true,
          sla_solucao_ate: true,
        },
      }),
      tx(ctx).chamadoAvaliacao.aggregate({ _avg: { nota: true } }),
    ]);

    const total = chamados.length;
    const abertos = chamados.filter((c) => c.status === StatusChamado.ABERTO || c.status === StatusChamado.EM_ATENDIMENTO || c.status === StatusChamado.REABERTO).length;
    const aguardando = chamados.filter((c) => c.status === StatusChamado.AGUARDANDO_SOLICITANTE).length;
    const resolvidosList = chamados.filter((c) => c.resolvido_em !== null);
    const encerrados = chamados.filter((c) => c.status === StatusChamado.ENCERRADO).length;

    const comResp = chamados.filter((c) => c.primeira_resposta_em !== null);
    const respNoPrazo = comResp.filter((c) => c.primeira_resposta_em! <= c.sla_resposta_ate).length;
    const solNoPrazo = resolvidosList.filter((c) => c.resolvido_em! <= c.sla_solucao_ate).length;

    const somaSolMin = resolvidosList.reduce(
      (acc, c) => acc + Math.max(0, (c.resolvido_em!.getTime() - c.criado_em.getTime()) / 60_000),
      0,
    );

    return {
      total,
      abertos,
      aguardando_solicitante: aguardando,
      resolvidos: resolvidosList.length,
      encerrados,
      cumprimento_sla_resposta_percentual: comResp.length ? Math.round((respNoPrazo / comResp.length) * 10000) / 100 : 100,
      cumprimento_sla_solucao_percentual: resolvidosList.length ? Math.round((solNoPrazo / resolvidosList.length) * 10000) / 100 : 100,
      tempo_medio_solucao_minutos: resolvidosList.length ? Math.round((somaSolMin / resolvidosList.length) * 100) / 100 : 0,
      nota_media_satisfacao: mediaNota._avg.nota !== null ? Math.round(mediaNota._avg.nota * 100) / 100 : null,
    };
  }

  async listarResolvidosParaEncerramento(ctx: ContextoTransacao): Promise<ChamadoRegistro[]> {
    const linhas = await tx(ctx).chamado.findMany({
      where: { excluido_em: null, status: StatusChamado.RESOLVIDO, resolvido_em: { not: null } },
      include: this.includeChamado,
    });
    return linhas.map((l) => this.mapearChamado(l));
  }
}
