import {
  calcularPaginacaoMeta,
  StatusCandidatura,
  StatusVaga,
  TipoDivulgacaoVaga,
  type Id,
  type PaginacaoEntrada,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao as tx } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { deslocamento as salto } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AvaliacaoCandidatoRegistro,
  CandidatoRegistro,
  CandidaturaRegistro,
  EtapaVagaRegistro,
  FonteCurriculoPerfil,
  IndicacaoRegistro,
  RepositorioRecrutamento,
  VagaRegistro,
} from './ports.js';

function mapVaga(r: {
  id: number;
  titulo: string;
  descricao_html: string;
  requisitos_html: string | null;
  tipo_divulgacao: string;
  departamento_id: number | null;
  cargo_id: number | null;
  unidade_id: number | null;
  gestor_id: number;
  status: string;
  etapa_visivel_gestor_ordem: number | null;
  publicada_em: Date | null;
  encerrada_em: Date | null;
  criado_em: Date;
  etapas: Array<{ id: number; vaga_id: number; nome: string; ordem: number; sigilosa_gestor_atual: boolean }>;
}): VagaRegistro {
  return {
    id: r.id,
    titulo: r.titulo,
    descricaoHtml: r.descricao_html,
    requisitosHtml: r.requisitos_html,
    tipoDivulgacao: r.tipo_divulgacao as TipoDivulgacaoVaga,
    departamentoId: r.departamento_id,
    cargoId: r.cargo_id,
    unidadeId: r.unidade_id,
    gestorId: r.gestor_id,
    status: r.status as StatusVaga,
    etapaVisivelGestorOrdem: r.etapa_visivel_gestor_ordem,
    publicadaEm: r.publicada_em,
    encerradaEm: r.encerrada_em,
    criadoEm: r.criado_em,
    etapas: r.etapas.map((e) => ({
      id: e.id,
      vagaId: e.vaga_id,
      nome: e.nome,
      ordem: e.ordem,
      sigilosaGestorAtual: e.sigilosa_gestor_atual,
    })),
  };
}

function mapCandidato(r: {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  curriculo_resumo: string | null;
  anexo_curriculo_id: number | null;
  aceite_privacidade_em: Date;
  eliminar_em: Date;
  usuario_id: number | null;
  criado_em: Date;
}): CandidatoRegistro {
  return {
    id: r.id,
    nome: r.nome,
    email: r.email,
    telefone: r.telefone,
    curriculoResumo: r.curriculo_resumo,
    anexoCurriculoId: r.anexo_curriculo_id,
    aceitePrivacidadeEm: r.aceite_privacidade_em,
    eliminarEm: r.eliminar_em,
    usuarioId: r.usuario_id,
    criadoEm: r.criado_em,
  };
}

function mapCandidatura(r: {
  id: number;
  vaga_id: number;
  etapa_id: number;
  etapa: { nome: string; ordem: number };
  candidato_id: number | null;
  usuario_id: number | null;
  candidato: { nome: string; email: string; curriculo_resumo: string | null } | null;
  usuario: { nome: string; email: string } | null;
  interna: boolean;
  sigilosa: boolean;
  status: string;
  criado_em: Date;
  atualizado_em: Date;
}): CandidaturaRegistro {
  return {
    id: r.id,
    vagaId: r.vaga_id,
    etapaId: r.etapa_id,
    etapaNome: r.etapa.nome,
    etapaOrdem: r.etapa.ordem,
    candidatoId: r.candidato_id,
    usuarioId: r.usuario_id,
    nomeCandidato: r.candidato?.nome ?? r.usuario?.nome ?? 'Candidato',
    emailCandidato: r.candidato?.email ?? r.usuario?.email ?? null,
    interna: r.interna,
    sigilosa: r.sigilosa,
    status: r.status as StatusCandidatura,
    curriculoResumo: r.candidato?.curriculo_resumo ?? null,
    criadoEm: r.criado_em,
    atualizadoEm: r.atualizado_em,
  };
}

const INCLUDE_CANDIDATURA = {
  etapa: { select: { nome: true, ordem: true } },
  candidato: { select: { nome: true, email: true, curriculo_resumo: true } },
  usuario: { select: { nome: true, email: true } },
} as const;

export class FonteCurriculoPerfilPrisma implements FonteCurriculoPerfil {
  async obterCurriculoColaborador(
    ctx: ContextoTransacao,
    usuarioId: Id,
  ): Promise<{ nome: string; email: string; resumo: string } | null> {
    const u = await tx(ctx).usuario.findFirst({
      where: { id: usuarioId, anonimizado_em: null },
      select: { nome: true, email: true },
    });
    if (!u) return null;
    const itens = await tx(ctx).itemCurriculo.findMany({
      where: { usuario_id: usuarioId },
      orderBy: [{ tipo: 'asc' }, { ordem: 'asc' }],
      select: { tipo: true, dados: true },
    });
    const resumo = itens
      .map((i: { tipo: string; dados: unknown }) => `${i.tipo}: ${JSON.stringify(i.dados)}`)
      .join('\n');
    return { nome: u.nome, email: u.email, resumo };
  }
}

export class RepositorioRecrutamentoPrisma implements RepositorioRecrutamento {
  async criarVaga(
    ctx: ContextoTransacao,
    dados: {
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      etapaVisivelGestorOrdem: number | null;
      etapas: Array<{ nome: string; ordem: number; sigilosaGestorAtual: boolean }>;
    },
  ): Promise<VagaRegistro> {
    const v = await tx(ctx).vaga.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        descricao_html: dados.descricaoHtml,
        requisitos_html: dados.requisitosHtml,
        tipo_divulgacao: dados.tipoDivulgacao,
        departamento_id: dados.departamentoId,
        cargo_id: dados.cargoId,
        unidade_id: dados.unidadeId,
        gestor_id: dados.gestorId,
        etapa_visivel_gestor_ordem: dados.etapaVisivelGestorOrdem,
        etapas: {
          create: dados.etapas.map((e) => ({
            empresa_id: ctx.empresaId,
            nome: e.nome,
            ordem: e.ordem,
            sigilosa_gestor_atual: e.sigilosaGestorAtual,
          })),
        },
      },
      include: { etapas: { orderBy: { ordem: 'asc' } } },
    });
    return mapVaga(v);
  }

  async atualizarVaga(
    ctx: ContextoTransacao,
    id: Id,
    dados: Partial<{
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      status: StatusVaga;
      etapaVisivelGestorOrdem: number | null;
      publicadaEm: Date | null;
      encerradaEm: Date | null;
    }>,
  ): Promise<VagaRegistro | null> {
    const res = await tx(ctx).vaga.updateMany({
      where: { id, excluido_em: null },
      data: {
        ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
        ...(dados.descricaoHtml !== undefined ? { descricao_html: dados.descricaoHtml } : {}),
        ...(dados.requisitosHtml !== undefined ? { requisitos_html: dados.requisitosHtml } : {}),
        ...(dados.tipoDivulgacao !== undefined ? { tipo_divulgacao: dados.tipoDivulgacao } : {}),
        ...(dados.departamentoId !== undefined ? { departamento_id: dados.departamentoId } : {}),
        ...(dados.cargoId !== undefined ? { cargo_id: dados.cargoId } : {}),
        ...(dados.unidadeId !== undefined ? { unidade_id: dados.unidadeId } : {}),
        ...(dados.gestorId !== undefined ? { gestor_id: dados.gestorId } : {}),
        ...(dados.status !== undefined ? { status: dados.status } : {}),
        ...(dados.etapaVisivelGestorOrdem !== undefined
          ? { etapa_visivel_gestor_ordem: dados.etapaVisivelGestorOrdem }
          : {}),
        ...(dados.publicadaEm !== undefined ? { publicada_em: dados.publicadaEm } : {}),
        ...(dados.encerradaEm !== undefined ? { encerrada_em: dados.encerradaEm } : {}),
      },
    });
    if (res.count === 0) return null;
    return this.buscarVagaPorId(ctx, id);
  }

  async buscarVagaPorId(ctx: ContextoTransacao, id: Id): Promise<VagaRegistro | null> {
    const v = await tx(ctx).vaga.findFirst({
      where: { id, excluido_em: null },
      include: { etapas: { orderBy: { ordem: 'asc' } } },
    });
    return v ? mapVaga(v) : null;
  }

  async listarVagas(
    ctx: ContextoTransacao,
    filtro: { status?: StatusVaga; tipoDivulgacao?: TipoDivulgacaoVaga; termo?: string },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<VagaRegistro>> {
    const where: Prisma.VagaWhereInput = {
      excluido_em: null,
      ...(filtro.status ? { status: filtro.status } : {}),
      ...(filtro.tipoDivulgacao ? { tipo_divulgacao: filtro.tipoDivulgacao } : {}),
      ...(filtro.termo ? { titulo: { contains: filtro.termo, mode: 'insensitive' } } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).vaga.count({ where }),
      tx(ctx).vaga.findMany({
        where,
        include: { etapas: { orderBy: { ordem: 'asc' } } },
        orderBy: { criado_em: 'desc' },
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapVaga), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async buscarEtapaPorId(ctx: ContextoTransacao, vagaId: Id, etapaId: Id): Promise<EtapaVagaRegistro | null> {
    const e = await tx(ctx).etapaVaga.findFirst({ where: { id: etapaId, vaga_id: vagaId } });
    return e
      ? { id: e.id, vagaId: e.vaga_id, nome: e.nome, ordem: e.ordem, sigilosaGestorAtual: e.sigilosa_gestor_atual }
      : null;
  }

  async criarCandidato(
    ctx: ContextoTransacao,
    dados: {
      nome: string;
      email: string;
      telefone: string | null;
      curriculoResumo: string | null;
      anexoCurriculoId: Id | null;
      aceitePrivacidadeEm: Date;
      eliminarEm: Date;
      usuarioId: Id | null;
    },
  ): Promise<CandidatoRegistro> {
    const c = await tx(ctx).candidato.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        email: dados.email,
        telefone: dados.telefone,
        curriculo_resumo: dados.curriculoResumo,
        anexo_curriculo_id: dados.anexoCurriculoId,
        aceite_privacidade_em: dados.aceitePrivacidadeEm,
        eliminar_em: dados.eliminarEm,
        usuario_id: dados.usuarioId,
      },
    });
    return mapCandidato(c);
  }

  async buscarCandidatoPorId(ctx: ContextoTransacao, id: Id): Promise<CandidatoRegistro | null> {
    const c = await tx(ctx).candidato.findFirst({ where: { id, excluido_em: null } });
    return c ? mapCandidato(c) : null;
  }

  async buscarCandidatoPorUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidatoRegistro | null> {
    const c = await tx(ctx).candidato.findFirst({ where: { usuario_id: usuarioId, excluido_em: null } });
    return c ? mapCandidato(c) : null;
  }

  async buscarCandidatoPorEmail(ctx: ContextoTransacao, email: string): Promise<CandidatoRegistro | null> {
    const c = await tx(ctx).candidato.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, excluido_em: null },
    });
    return c ? mapCandidato(c) : null;
  }

  async listarCandidatos(
    ctx: ContextoTransacao,
    filtro: { termo?: string; apenasInternos?: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidatoRegistro>> {
    const where: Prisma.CandidatoWhereInput = {
      excluido_em: null,
      ...(filtro.apenasInternos === true ? { usuario_id: { not: null } } : {}),
      ...(filtro.apenasInternos === false ? { usuario_id: null } : {}),
      ...(filtro.termo
        ? {
            OR: [
              { nome: { contains: filtro.termo, mode: 'insensitive' } },
              { email: { contains: filtro.termo, mode: 'insensitive' } },
              { curriculo_resumo: { contains: filtro.termo, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).candidato.count({ where }),
      tx(ctx).candidato.findMany({
        where,
        orderBy: { criado_em: 'desc' },
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapCandidato), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async renovarPrivacidadeCandidato(
    ctx: ContextoTransacao,
    id: Id,
    aceiteEm: Date,
    eliminarEm: Date,
  ): Promise<CandidatoRegistro | null> {
    const res = await tx(ctx).candidato.updateMany({
      where: { id, excluido_em: null },
      data: { aceite_privacidade_em: aceiteEm, eliminar_em: eliminarEm },
    });
    if (res.count === 0) return null;
    return this.buscarCandidatoPorId(ctx, id);
  }

  async eliminarCandidatosExpirados(ctx: ContextoTransacao, antesDe: Date): Promise<number> {
    const res = await tx(ctx).candidato.updateMany({
      where: { usuario_id: null, excluido_em: null, eliminar_em: { lte: antesDe } },
      data: {
        excluido_em: antesDe,
        curriculo_resumo: null,
        telefone: null,
      },
    });
    return res.count;
  }

  async criarCandidatura(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      etapaId: Id;
      candidatoId: Id | null;
      usuarioId: Id | null;
      interna: boolean;
      sigilosa: boolean;
      status: StatusCandidatura;
    },
  ): Promise<CandidaturaRegistro> {
    const c = await tx(ctx).candidatura.create({
      data: {
        empresa_id: ctx.empresaId,
        vaga_id: dados.vagaId,
        etapa_id: dados.etapaId,
        candidato_id: dados.candidatoId,
        usuario_id: dados.usuarioId,
        interna: dados.interna,
        sigilosa: dados.sigilosa,
        status: dados.status,
      },
      include: INCLUDE_CANDIDATURA,
    });
    return mapCandidatura(c);
  }

  async buscarCandidaturaPorId(ctx: ContextoTransacao, id: Id): Promise<CandidaturaRegistro | null> {
    const c = await tx(ctx).candidatura.findFirst({ where: { id }, include: INCLUDE_CANDIDATURA });
    return c ? mapCandidatura(c) : null;
  }

  async buscarCandidaturaAtivaNaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    ident: { usuarioId?: Id; candidatoId?: Id },
  ): Promise<CandidaturaRegistro | null> {
    const c = await tx(ctx).candidatura.findFirst({
      where: {
        vaga_id: vagaId,
        status: StatusCandidatura.ATIVA,
        ...(ident.usuarioId !== undefined ? { usuario_id: ident.usuarioId } : {}),
        ...(ident.candidatoId !== undefined ? { candidato_id: ident.candidatoId } : {}),
      },
      include: INCLUDE_CANDIDATURA,
    });
    return c ? mapCandidatura(c) : null;
  }

  async listarCandidaturasDaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    filtro: { etapaId?: Id; status?: StatusCandidatura },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidaturaRegistro>> {
    const where: Prisma.CandidaturaWhereInput = {
      vaga_id: vagaId,
      ...(filtro.etapaId ? { etapa_id: filtro.etapaId } : {}),
      ...(filtro.status ? { status: filtro.status } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).candidatura.count({ where }),
      tx(ctx).candidatura.findMany({
        where,
        include: INCLUDE_CANDIDATURA,
        orderBy: { criado_em: 'asc' },
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapCandidatura), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async listarTodasCandidaturasDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<CandidaturaRegistro[]> {
    const linhas = await tx(ctx).candidatura.findMany({
      where: { vaga_id: vagaId },
      include: INCLUDE_CANDIDATURA,
      orderBy: { criado_em: 'asc' },
    });
    return linhas.map(mapCandidatura);
  }

  async listarMinhasCandidaturas(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidaturaRegistro[]> {
    const linhas = await tx(ctx).candidatura.findMany({
      where: { usuario_id: usuarioId },
      include: INCLUDE_CANDIDATURA,
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map(mapCandidatura);
  }

  async moverEtapaCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    etapaId: Id,
    sigilosa: boolean,
  ): Promise<CandidaturaRegistro | null> {
    const res = await tx(ctx).candidatura.updateMany({
      where: { id },
      data: { etapa_id: etapaId, sigilosa },
    });
    if (res.count === 0) return null;
    return this.buscarCandidaturaPorId(ctx, id);
  }

  async atualizarStatusCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    status: StatusCandidatura,
  ): Promise<CandidaturaRegistro | null> {
    const res = await tx(ctx).candidatura.updateMany({ where: { id }, data: { status } });
    if (res.count === 0) return null;
    return this.buscarCandidaturaPorId(ctx, id);
  }

  async criarIndicacao(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      indicadoPorId: Id;
      candidatoId: Id | null;
      nomeIndicado: string;
      emailIndicado: string;
      observacoes: string | null;
    },
  ): Promise<IndicacaoRegistro> {
    const i = await tx(ctx).indicacao.create({
      data: {
        empresa_id: ctx.empresaId,
        vaga_id: dados.vagaId,
        indicado_por_id: dados.indicadoPorId,
        candidato_id: dados.candidatoId,
        nome_indicado: dados.nomeIndicado,
        email_indicado: dados.emailIndicado,
        observacoes: dados.observacoes,
      },
    });
    return {
      id: i.id,
      vagaId: i.vaga_id,
      indicadoPorId: i.indicado_por_id,
      candidatoId: i.candidato_id,
      nomeIndicado: i.nome_indicado,
      emailIndicado: i.email_indicado,
      observacoes: i.observacoes,
      criadoEm: i.criado_em,
    };
  }

  async listarIndicacoesDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<IndicacaoRegistro[]> {
    const linhas = await tx(ctx).indicacao.findMany({ where: { vaga_id: vagaId }, orderBy: { criado_em: 'desc' } });
    return linhas.map((i: {
      id: number;
      vaga_id: number;
      indicado_por_id: number;
      candidato_id: number | null;
      nome_indicado: string;
      email_indicado: string;
      observacoes: string | null;
      criado_em: Date;
    }) => ({
      id: i.id,
      vagaId: i.vaga_id,
      indicadoPorId: i.indicado_por_id,
      candidatoId: i.candidato_id,
      nomeIndicado: i.nome_indicado,
      emailIndicado: i.email_indicado,
      observacoes: i.observacoes,
      criadoEm: i.criado_em,
    }));
  }

  async criarAvaliacao(
    ctx: ContextoTransacao,
    dados: {
      candidaturaId: Id;
      avaliadorId: Id;
      nota: number | null;
      comentario: string | null;
      recomendacao: string | null;
    },
  ): Promise<AvaliacaoCandidatoRegistro> {
    const a = await tx(ctx).avaliacaoCandidato.create({
      data: {
        empresa_id: ctx.empresaId,
        candidatura_id: dados.candidaturaId,
        avaliador_id: dados.avaliadorId,
        nota: dados.nota,
        comentario: dados.comentario,
        recomendacao: dados.recomendacao,
      },
    });
    return {
      id: a.id,
      candidaturaId: a.candidatura_id,
      avaliadorId: a.avaliador_id,
      nota: a.nota,
      comentario: a.comentario,
      recomendacao: a.recomendacao,
      criadoEm: a.criado_em,
    };
  }

  async listarAvaliacoesDaCandidatura(ctx: ContextoTransacao, candidaturaId: Id): Promise<AvaliacaoCandidatoRegistro[]> {
    const linhas = await tx(ctx).avaliacaoCandidato.findMany({
      where: { candidatura_id: candidaturaId },
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map((a: {
      id: number;
      candidatura_id: number;
      avaliador_id: number;
      nota: number | null;
      comentario: string | null;
      recomendacao: string | null;
      criado_em: Date;
    }) => ({
      id: a.id,
      candidaturaId: a.candidatura_id,
      avaliadorId: a.avaliador_id,
      nota: a.nota,
      comentario: a.comentario,
      recomendacao: a.recomendacao,
      criadoEm: a.criado_em,
    }));
  }

  async ehGestorAtualDoColaborador(ctx: ContextoTransacao, gestorId: Id, colaboradorId: Id): Promise<boolean> {
    const u = await tx(ctx).usuario.findFirst({
      where: { id: colaboradorId, anonimizado_em: null },
      select: { superior_id: true },
    });
    return u?.superior_id === gestorId;
  }
}
