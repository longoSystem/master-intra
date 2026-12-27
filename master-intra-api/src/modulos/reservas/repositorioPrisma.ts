import { Prisma } from '@prisma/client';
import { StatusReserva, type Id, type SalvarTipoRecursoEntrada } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  DadosRecurso,
  FiltroRecursos,
  FiltroReservas,
  MovimentoRecurso,
  MudancaReserva,
  NovaReserva,
  OcupacaoRecurso,
  RecursoRegistro,
  RepositorioReservas,
  ReservaRegistro,
  TipoRecursoRegistro,
} from './ports.js';
import { FUSO_PADRAO } from './regras.js';

const tx = obterClienteTransacao;
const PESSOA = { select: { id: true, nome: true } } as const;
/** Mesmos status da constraint de exclusão. */
const BLOQUEIAM = [StatusReserva.AGUARDANDO, StatusReserva.APROVADA, StatusReserva.UTILIZADA];

const incluirRecurso = {
  tipo: true,
  unidade: { select: { id: true, nome: true, fuso_horario: true } },
  recurso_responsaveis: { include: { usuario: PESSOA }, orderBy: { id: 'asc' } },
} satisfies Prisma.RecursoInclude;
type LinhaRecurso = Prisma.RecursoGetPayload<{ include: typeof incluirRecurso }>;

const incluirReserva = {
  recurso: { include: { tipo: true, unidade: PESSOA, recurso_responsaveis: { select: { usuario_id: true } } } },
  solicitante: PESSOA,
  decidido_por: PESSOA,
  reserva_slots: { select: { inicio_em: true, fim_em: true }, orderBy: { inicio_em: 'asc' } },
  retiradas_devolucoes: { include: { retirado_por: PESSOA, recebido_por: PESSOA } },
} satisfies Prisma.ReservaInclude;
type LinhaReserva = Prisma.ReservaGetPayload<{ include: typeof incluirReserva }>;

const tipo = (t: Prisma.TipoRecursoGetPayload<object>): TipoRecursoRegistro => ({ id: t.id, nome: t.nome, icone: t.icone, ordem: t.ordem, controla_retirada: t.controla_retirada });

const recurso = (r: LinhaRecurso): RecursoRegistro => ({
  id: r.id,
  tipo: tipo(r.tipo),
  unidade: r.unidade && { id: r.unidade.id, nome: r.unidade.nome },
  fuso: r.unidade?.fuso_horario ?? FUSO_PADRAO,
  nome: r.nome,
  descricao: r.descricao,
  regrasUso: r.regras_uso,
  fotoChave: r.foto_chave,
  aberturaMinutos: r.abertura_minutos,
  fechamentoMinutos: r.fechamento_minutos,
  intervaloMinutos: r.intervalo_minutos,
  diasSemana: r.dias_semana,
  antecedenciaMinimaMinutos: r.antecedencia_minima_minutos,
  antecedenciaMaximaDias: r.antecedencia_maxima_dias,
  ativo: r.ativo,
  responsaveis: r.recurso_responsaveis.map((x) => x.usuario),
});

function reserva(r: LinhaReserva): ReservaRegistro {
  const t = r.retiradas_devolucoes;
  return {
    id: r.id,
    recurso: { id: r.recurso.id, nome: r.recurso.nome },
    tipo: { id: r.recurso.tipo.id, nome: r.recurso.tipo.nome },
    local: r.recurso.unidade?.nome ?? null,
    controlaRetirada: r.recurso.tipo.controla_retirada,
    responsaveisIds: r.recurso.recurso_responsaveis.map((x) => x.usuario_id),
    solicitante: r.solicitante,
    finalidade: r.finalidade,
    observacoes: r.observacoes,
    anexoId: r.anexo_id,
    status: r.status,
    expiraEm: r.expira_em,
    serieId: r.serie_id,
    horarios: r.reserva_slots.map((s) => ({ inicioEm: s.inicio_em, fimEm: s.fim_em })),
    decididoPor: r.decidido_por,
    decididoEm: r.decidido_em,
    motivoDecisao: r.motivo_decisao,
    canceladaEm: r.cancelada_em,
    retirada: t && {
      retiradoPor: t.retirado_por,
      retiradoEm: t.retirado_em,
      estadoRetirada: t.estado_retirada,
      quilometragemRetirada: t.quilometragem_retirada,
      recebidoPor: t.recebido_por,
      devolvidoEm: t.devolvido_em,
      estadoDevolucao: t.estado_devolucao,
      quilometragemDevolucao: t.quilometragem_devolucao,
    },
    criadoEm: r.criado_em,
  };
}

export class RepositorioReservasPrisma implements RepositorioReservas {
  async listarTipos(ctx: ContextoTransacao): Promise<TipoRecursoRegistro[]> {
    return (await tx(ctx).tipoRecurso.findMany({ where: { excluido_em: null }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }] })).map(tipo);
  }

  async salvarTipo(ctx: ContextoTransacao, id: Id | null, dados: SalvarTipoRecursoEntrada): Promise<Id | null> {
    if (id === null) return (await tx(ctx).tipoRecurso.create({ data: { empresa_id: ctx.empresaId, ...dados }, select: { id: true } })).id;
    const { count } = await tx(ctx).tipoRecurso.updateMany({ where: { id, excluido_em: null }, data: dados });
    return count === 0 ? null : id;
  }

  async excluirTipo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    return (await tx(ctx).tipoRecurso.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } })).count > 0;
  }

  async listarRecursos(ctx: ContextoTransacao, f: FiltroRecursos): Promise<RecursoRegistro[]> {
    const linhas = await tx(ctx).recurso.findMany({
      where: {
        excluido_em: null,
        ...(f.incluirInativos ? {} : { ativo: true }),
        ...(f.tipoId === undefined ? {} : { tipo_id: f.tipoId }),
        ...(f.unidadeId === undefined ? {} : { unidade_id: f.unidadeId }),
        ...(f.busca ? { nome: { contains: f.busca, mode: 'insensitive' } } : {}),
      },
      include: incluirRecurso,
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(recurso);
  }

  async buscarRecurso(ctx: ContextoTransacao, id: Id): Promise<RecursoRegistro | null> {
    const r = await tx(ctx).recurso.findFirst({ where: { id, excluido_em: null }, include: incluirRecurso });
    return r && recurso(r);
  }

  async salvarRecurso(ctx: ContextoTransacao, id: Id | null, d: DadosRecurso): Promise<Id> {
    const data = {
      tipo_id: d.tipoId,
      unidade_id: d.unidadeId,
      nome: d.nome,
      descricao: d.descricao,
      regras_uso: d.regrasUso,
      foto_chave: d.fotoChave,
      abertura_minutos: d.aberturaMinutos,
      fechamento_minutos: d.fechamentoMinutos,
      intervalo_minutos: d.intervaloMinutos,
      dias_semana: d.diasSemana,
      antecedencia_minima_minutos: d.antecedenciaMinimaMinutos,
      antecedencia_maxima_dias: d.antecedenciaMaximaDias,
      ativo: d.ativo,
    };
    let salvo = id;
    if (salvo === null) salvo = (await tx(ctx).recurso.create({ data: { empresa_id: ctx.empresaId, ...data }, select: { id: true } })).id;
    else await tx(ctx).recurso.updateMany({ where: { id: salvo }, data });
    const recursoId = salvo;
    await tx(ctx).recursoResponsavel.deleteMany({ where: { recurso_id: recursoId, usuario_id: { notIn: d.responsaveisIds } } });
    await tx(ctx).recursoResponsavel.createMany({ data: d.responsaveisIds.map((u) => ({ empresa_id: ctx.empresaId, recurso_id: recursoId, usuario_id: u })), skipDuplicates: true });
    return recursoId;
  }

  async excluirRecurso(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).recurso.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async ocupacoes(ctx: ContextoTransacao, recursosIds: readonly Id[], de: Date, ate: Date): Promise<OcupacaoRecurso[]> {
    if (recursosIds.length === 0) return [];
    const linhas = await tx(ctx).reservaSlot.findMany({
      where: { recurso_id: { in: [...recursosIds] }, status: { in: BLOQUEIAM }, inicio_em: { lt: ate }, fim_em: { gt: de } },
      include: { reserva: { select: { finalidade: true, observacoes: true, solicitante: PESSOA } } },
      orderBy: { inicio_em: 'asc' },
    });
    return linhas.map((s) => ({
      recursoId: s.recurso_id,
      reservaId: s.reserva_id,
      solicitante: s.reserva.solicitante,
      status: s.status,
      finalidade: s.reserva.finalidade,
      observacoes: s.reserva.observacoes,
      inicioEm: s.inicio_em,
      fimEm: s.fim_em,
    }));
  }

  async criarReserva(ctx: ContextoTransacao, n: NovaReserva): Promise<Id> {
    const { id } = await tx(ctx).reserva.create({
      data: {
        empresa_id: ctx.empresaId,
        recurso_id: n.recursoId,
        solicitante_id: n.solicitanteId,
        finalidade: n.finalidade,
        observacoes: n.observacoes,
        anexo_id: n.anexoId,
        status: n.status,
        expira_em: n.expiraEm,
        serie_id: n.serieId,
        recorrencia: n.recorrencia === null ? Prisma.DbNull : { ...n.recorrencia },
      },
      select: { id: true },
    });
    await tx(ctx).reservaSlot.createMany({
      data: n.horarios.map((h) => ({ empresa_id: ctx.empresaId, reserva_id: id, recurso_id: n.recursoId, inicio_em: h.inicioEm, fim_em: h.fimEm, status: n.status })),
    });
    return id;
  }

  async buscarReserva(ctx: ContextoTransacao, id: Id): Promise<ReservaRegistro | null> {
    const r = await tx(ctx).reserva.findFirst({ where: { id }, include: incluirReserva });
    return r && reserva(r);
  }

  async listarReservas(ctx: ContextoTransacao, f: FiltroReservas): Promise<PaginaRegistros<ReservaRegistro>> {
    const where: Prisma.ReservaWhereInput = {
      ...(f.solicitanteId === undefined ? {} : { solicitante_id: f.solicitanteId }),
      ...(f.recursoId === undefined ? {} : { recurso_id: f.recursoId }),
      ...(f.status === undefined ? {} : { status: f.status }),
      recurso: {
        ...(f.tipoId === undefined ? {} : { tipo_id: f.tipoId }),
        ...(f.responsavelId === undefined ? {} : { recurso_responsaveis: { some: { usuario_id: f.responsavelId } } }),
      },
      ...(f.de === undefined && f.ate === undefined
        ? {}
        : { reserva_slots: { some: { inicio_em: { ...(f.de === undefined ? {} : { gte: f.de }), ...(f.ate === undefined ? {} : { lt: f.ate }) } } } }),
    };
    const total = await tx(ctx).reserva.count({ where });
    const itens = await tx(ctx).reserva.findMany({ where, include: incluirReserva, orderBy: { id: f.direcao }, skip: deslocamento(f), take: f.por_pagina });
    return { itens: itens.map(reserva), total };
  }

  async daSerie(ctx: ContextoTransacao, serieId: string): Promise<ReservaRegistro[]> {
    return (await tx(ctx).reserva.findMany({ where: { serie_id: serieId }, include: incluirReserva, orderBy: { id: 'asc' } })).map(reserva);
  }

  async totaisPorStatus(ctx: ContextoTransacao, solicitanteId: Id): Promise<{ status: StatusReserva; total: number }[]> {
    const grupos = await tx(ctx).reserva.groupBy({ by: ['status'], where: { solicitante_id: solicitanteId }, _count: { _all: true }, orderBy: { status: 'asc' } });
    return grupos.map((g) => ({ status: g.status, total: g._count._all }));
  }

  contarVigentes(ctx: ContextoTransacao, solicitanteId: Id, agora: Date): Promise<number> {
    return tx(ctx).reserva.count({
      where: { solicitante_id: solicitanteId, status: { in: [StatusReserva.AGUARDANDO, StatusReserva.APROVADA] }, reserva_slots: { some: { fim_em: { gt: agora } } } },
    });
  }

  async mudarStatus(ctx: ContextoTransacao, id: Id, de: StatusReserva, m: MudancaReserva): Promise<boolean> {
    const { count } = await tx(ctx).reserva.updateMany({
      where: { id, status: de },
      data: {
        status: m.status,
        ...(m.decididoPorId === undefined ? {} : { decidido_por_id: m.decididoPorId }),
        ...(m.decididoEm === undefined ? {} : { decidido_em: m.decididoEm }),
        ...(m.motivoDecisao === undefined ? {} : { motivo_decisao: m.motivoDecisao }),
        ...(m.canceladaEm === undefined ? {} : { cancelada_em: m.canceladaEm }),
      },
    });
    return count > 0;
  }

  async registrarRetirada(ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void> {
    await tx(ctx).retiradaDevolucao.create({
      data: { empresa_id: ctx.empresaId, reserva_id: reservaId, retirado_por_id: m.usuarioId, retirado_em: m.quando, estado_retirada: m.estado, quilometragem_retirada: m.quilometragem },
    });
  }

  async registrarDevolucao(ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void> {
    await tx(ctx).retiradaDevolucao.updateMany({
      where: { reserva_id: reservaId, devolvido_em: null },
      data: { recebido_por_id: m.usuarioId, devolvido_em: m.quando, estado_devolucao: m.estado, quilometragem_devolucao: m.quilometragem },
    });
  }

  async aExpirar(ctx: ContextoTransacao, ate: Date, limite: number): Promise<ReservaRegistro[]> {
    const linhas = await tx(ctx).reserva.findMany({ where: { status: StatusReserva.AGUARDANDO, expira_em: { lte: ate } }, include: incluirReserva, orderBy: { expira_em: 'asc' }, take: limite });
    return linhas.map(reserva);
  }

  async aConcluir(ctx: ContextoTransacao, agora: Date, limite: number): Promise<Id[]> {
    const linhas = await tx(ctx).reserva.findMany({
      where: { status: StatusReserva.APROVADA, recurso: { tipo: { controla_retirada: false } }, reserva_slots: { none: { fim_em: { gt: agora } } } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: limite,
    });
    return linhas.map((l) => l.id);
  }
}
