import { Prisma } from '@prisma/client';
import {
  OrigemAgendaEvento,
  recorrenciaSchema,
  SituacaoConvite,
  type AnotacaoDto,
  type FeriadoDto,
  type Id,
  type ListarAnotacoesQuery,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { CompromissoRegistro, DadosAnotacao, DadosCompromisso, DadosFeriado, RepositorioCompromissos, VinculoAgenda } from './ports.js';

const tx = obterClienteTransacao;
const PESSOA = { select: { id: true, nome: true } } as const;
const incluir = {
  organizador: PESSOA,
  agenda_convidados: { include: { usuario: PESSOA }, orderBy: { id: 'asc' } },
} satisfies Prisma.AgendaEventoInclude;
type Linha = Prisma.AgendaEventoGetPayload<{ include: typeof incluir }>;
const incluirFeriado = { unidade: PESSOA } satisfies Prisma.FeriadoInclude;

function colunas(d: DadosCompromisso) {
  return {
    titulo: d.titulo,
    descricao_html: d.descricaoHtml,
    local: d.local,
    inicio_em: d.inicioEm,
    termino_em: d.terminoEm,
    dia_inteiro: d.diaInteiro,
    recorrencia: d.recorrencia === null ? Prisma.DbNull : { ...d.recorrencia },
    lembrete_minutos: d.lembreteMinutos,
  };
}

function registro(l: Linha): CompromissoRegistro {
  return {
    id: l.id,
    titulo: l.titulo,
    descricaoHtml: l.descricao_html,
    local: l.local,
    inicioEm: l.inicio_em,
    terminoEm: l.termino_em,
    diaInteiro: l.dia_inteiro,
    recorrencia: l.recorrencia === null ? null : recorrenciaSchema.parse(l.recorrencia),
    lembreteMinutos: l.lembrete_minutos,
    organizador: l.organizador,
    origem: l.origem,
    convidados: l.agenda_convidados.map((c) => ({ usuario: c.usuario, situacao: c.situacao, respondidoEm: c.respondido_em })),
  };
}

const anotacao = (a: Prisma.AgendaAnotacaoGetPayload<object>): AnotacaoDto => ({
  id: a.id,
  titulo: a.titulo,
  corpo_html: a.corpo_html,
  etiquetas: a.etiquetas,
  criado_em: a.criado_em.toISOString(),
  atualizado_em: a.atualizado_em.toISOString(),
});

const feriado = (f: Prisma.FeriadoGetPayload<{ include: typeof incluirFeriado }>): FeriadoDto => ({
  id: f.id,
  nome: f.nome,
  data: f.data.toISOString().slice(0, 10),
  recorrente_anual: f.recorrente_anual,
  unidade: f.unidade,
});

const onde = (v: VinculoAgenda) => ('eventoId' in v ? { evento_id: v.eventoId } : { reserva_id: v.reservaId });

export class RepositorioCompromissosPrisma implements RepositorioCompromissos {
  async criar(ctx: ContextoTransacao, organizadorId: Id, dados: DadosCompromisso, convidadosIds: readonly Id[]): Promise<Id> {
    const c = await tx(ctx).agendaEvento.create({ data: { empresa_id: ctx.empresaId, organizador_id: organizadorId, ...colunas(dados) }, select: { id: true } });
    await this.convidar(ctx, c.id, convidadosIds);
    return c.id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosCompromisso): Promise<void> {
    await tx(ctx).agendaEvento.updateMany({ where: { id }, data: colunas(dados) });
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<CompromissoRegistro | null> {
    const l = await tx(ctx).agendaEvento.findFirst({ where: { id, excluido_em: null }, include: incluir });
    return l && registro(l);
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).agendaEvento.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async convidar(ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]): Promise<void> {
    if (usuariosIds.length === 0) return;
    await tx(ctx).agendaConvidado.createMany({ data: usuariosIds.map((u) => ({ empresa_id: ctx.empresaId, agenda_evento_id: id, usuario_id: u })), skipDuplicates: true });
  }

  async removerConvidados(ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]): Promise<void> {
    if (usuariosIds.length === 0) return;
    await tx(ctx).agendaConvidado.deleteMany({ where: { agenda_evento_id: id, usuario_id: { in: [...usuariosIds] } } });
  }

  async reiniciarConvites(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).agendaConvidado.updateMany({ where: { agenda_evento_id: id }, data: { situacao: SituacaoConvite.PENDENTE, respondido_em: null } });
  }

  async responder(ctx: ContextoTransacao, id: Id, usuarioId: Id, situacao: SituacaoConvite, quando: Date): Promise<void> {
    await tx(ctx).agendaConvidado.updateMany({ where: { agenda_evento_id: id, usuario_id: usuarioId }, data: { situacao, respondido_em: quando } });
  }

  async doUsuario(ctx: ContextoTransacao, usuarioId: Id, de: Date, ate: Date): Promise<CompromissoRegistro[]> {
    const linhas = await tx(ctx).agendaEvento.findMany({
      where: {
        excluido_em: null,
        inicio_em: { lt: ate },
        AND: [
          { OR: [{ organizador_id: usuarioId }, { agenda_convidados: { some: { usuario_id: usuarioId, situacao: { not: SituacaoConvite.RECUSADO } } } }] },
          { OR: [{ termino_em: { gt: de } }, { inicio_em: { gte: de } }, { recorrencia: { not: Prisma.DbNull } }] },
        ],
      },
      include: incluir,
      orderBy: [{ inicio_em: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(registro);
  }

  async convitesPendentes(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<CompromissoRegistro[]> {
    const linhas = await tx(ctx).agendaEvento.findMany({
      where: {
        excluido_em: null,
        agenda_convidados: { some: { usuario_id: usuarioId, situacao: SituacaoConvite.PENDENTE } },
        OR: [{ termino_em: { gt: agora } }, { recorrencia: { not: Prisma.DbNull } }],
      },
      include: incluir,
      orderBy: [{ inicio_em: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(registro);
  }

  async salvarVinculado(ctx: ContextoTransacao, vinculo: VinculoAgenda, usuarioId: Id, dados: DadosCompromisso): Promise<void> {
    const valores = { ...colunas(dados), excluido_em: null };
    const atualizados = await tx(ctx).agendaEvento.updateMany({ where: { ...onde(vinculo), organizador_id: usuarioId }, data: valores });
    if (atualizados.count > 0) return;
    await tx(ctx).agendaEvento.create({
      data: {
        empresa_id: ctx.empresaId,
        organizador_id: usuarioId,
        origem: 'eventoId' in vinculo ? OrigemAgendaEvento.EVENTO : OrigemAgendaEvento.RESERVA,
        ...onde(vinculo),
        ...valores,
      },
    });
  }

  async atualizarVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, dados: DadosCompromisso): Promise<void> {
    await tx(ctx).agendaEvento.updateMany({ where: { ...onde(vinculo), excluido_em: null }, data: colunas(dados) });
  }

  async excluirVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, quando: Date, filtro: { usuarioId?: Id; exceto?: readonly Id[] } = {}): Promise<void> {
    await tx(ctx).agendaEvento.updateMany({
      where: {
        ...onde(vinculo),
        excluido_em: null,
        ...(filtro.usuarioId === undefined ? {} : { organizador_id: filtro.usuarioId }),
        ...(filtro.exceto === undefined ? {} : { NOT: { organizador_id: { in: [...filtro.exceto] } } }),
      },
      data: { excluido_em: quando },
    });
  }

  // ------------------------------------------------------------------ anotações

  async listarAnotacoes(ctx: ContextoTransacao, autorId: Id, f: ListarAnotacoesQuery): Promise<PaginaRegistros<AnotacaoDto>> {
    const where: Prisma.AgendaAnotacaoWhereInput = {
      autor_id: autorId,
      excluido_em: null,
      ...(f.etiqueta === undefined ? {} : { etiquetas: { has: f.etiqueta } }),
      ...(f.busca === undefined ? {} : { titulo: { contains: f.busca, mode: 'insensitive' } }),
    };
    const total = await tx(ctx).agendaAnotacao.count({ where });
    const linhas = await tx(ctx).agendaAnotacao.findMany({ where, orderBy: [{ atualizado_em: 'desc' }, { id: 'desc' }], skip: deslocamento(f), take: f.por_pagina });
    return { itens: linhas.map(anotacao), total };
  }

  async buscarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id): Promise<AnotacaoDto | null> {
    const a = await tx(ctx).agendaAnotacao.findFirst({ where: { id, autor_id: autorId, excluido_em: null } });
    return a && anotacao(a);
  }

  async criarAnotacao(ctx: ContextoTransacao, autorId: Id, d: DadosAnotacao): Promise<Id> {
    const a = await tx(ctx).agendaAnotacao.create({
      data: { empresa_id: ctx.empresaId, autor_id: autorId, titulo: d.titulo, corpo_html: d.corpoHtml, etiquetas: d.etiquetas },
      select: { id: true },
    });
    return a.id;
  }

  async atualizarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, d: DadosAnotacao): Promise<void> {
    await tx(ctx).agendaAnotacao.updateMany({ where: { id, autor_id: autorId }, data: { titulo: d.titulo, corpo_html: d.corpoHtml, etiquetas: d.etiquetas } });
  }

  async excluirAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, quando: Date): Promise<void> {
    await tx(ctx).agendaAnotacao.updateMany({ where: { id, autor_id: autorId, excluido_em: null }, data: { excluido_em: quando } });
  }

  // ------------------------------------------------------------------ feriados

  async listarFeriados(ctx: ContextoTransacao, unidadeId: Id | null | undefined): Promise<FeriadoDto[]> {
    const linhas = await tx(ctx).feriado.findMany({
      where: unidadeId === undefined ? {} : { OR: [{ unidade_id: null }, ...(unidadeId === null ? [] : [{ unidade_id: unidadeId }])] },
      include: incluirFeriado,
      orderBy: [{ data: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(feriado);
  }

  async buscarFeriado(ctx: ContextoTransacao, id: Id): Promise<FeriadoDto | null> {
    const f = await tx(ctx).feriado.findFirst({ where: { id }, include: incluirFeriado });
    return f && feriado(f);
  }

  async unidadeExiste(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await tx(ctx).unidade.count({ where: { id } })) > 0;
  }

  async criarFeriado(ctx: ContextoTransacao, d: DadosFeriado): Promise<Id> {
    const f = await tx(ctx).feriado.create({
      data: { empresa_id: ctx.empresaId, nome: d.nome, data: d.data, recorrente_anual: d.recorrenteAnual, unidade_id: d.unidadeId },
      select: { id: true },
    });
    return f.id;
  }

  async atualizarFeriado(ctx: ContextoTransacao, id: Id, d: DadosFeriado): Promise<void> {
    await tx(ctx).feriado.updateMany({ where: { id }, data: { nome: d.nome, data: d.data, recorrente_anual: d.recorrenteAnual, unidade_id: d.unidadeId } });
  }

  async excluirFeriado(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).feriado.deleteMany({ where: { id } });
  }
}
