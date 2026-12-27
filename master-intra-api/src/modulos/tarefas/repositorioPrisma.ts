import { Prisma } from '@prisma/client';
import {
  recorrenciaSchema,
  SituacaoTarefa,
  TipoConteudo,
  type AtividadeAreaDto,
  type ComentarioTarefaDto,
  type Id,
  type ListarAreasTarefaQuery,
  type PaginacaoEntrada,
  type PrioridadeTarefa,
  type RegistroHorasDto,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { dataIso, deslocamento, paraData, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { AnexoInterno } from '../comum/ports.js';
import { anexo } from '../comum/repositorioPrisma.js';
import type {
  AreaRegistro,
  DadosArea,
  DadosChecklist,
  DadosSubtarefa,
  DadosTarefa,
  FiltroTarefas,
  NovaAtividade,
  OrdemTarefas,
  RepositorioTarefas,
  TarefaCompleta,
  TarefaRegistro,
  TotaisArea,
} from './ports.js';
import { EM_ABERTO } from './regras.js';

const tx = obterClienteTransacao;
const PESSOA = { select: { id: true, nome: true } } as const;
const dataOuNulo = (d: string | null): Date | null => (d === null ? null : paraData(d));
const dia = (d: Date): string => d.toISOString().slice(0, 10);

const incluirArea = {
  responsavel: PESSOA,
  area_tarefa_participantes: { include: { usuario: PESSOA }, orderBy: { id: 'asc' } },
} satisfies Prisma.AreaTarefaInclude;
type LinhaArea = Prisma.AreaTarefaGetPayload<{ include: typeof incluirArea }>;

const incluirTarefa = {
  area: PESSOA,
  criador: PESSOA,
  responsavel: PESSOA,
  registros_horas: { select: { minutos: true } },
} satisfies Prisma.TarefaInclude;
type LinhaTarefa = Prisma.TarefaGetPayload<{ include: typeof incluirTarefa }>;

const area = (a: LinhaArea): AreaRegistro => ({
  id: a.id,
  tipo: a.tipo,
  nome: a.nome,
  descricao: a.descricao,
  responsavel: a.responsavel,
  status: a.status,
  inicioEm: dataIso(a.inicio_em),
  terminoEm: dataIso(a.termino_em),
  horasEstimadas: a.horas_estimadas?.toNumber() ?? null,
  participantes: a.area_tarefa_participantes.map((p) => p.usuario),
});

const tarefa = (t: LinhaTarefa): TarefaRegistro => ({
  id: t.id,
  titulo: t.titulo,
  area: t.area,
  criador: t.criador,
  responsavel: t.responsavel,
  prioridade: t.prioridade,
  situacao: t.situacao,
  estimativaMinutos: t.estimativa_minutos,
  minutosExecutados: t.registros_horas.reduce((s, h) => s + h.minutos, 0),
  entregaEm: dataIso(t.entrega_em),
  etiquetas: t.etiquetas,
  recorrencia: t.recorrencia === null ? null : recorrenciaSchema.parse(t.recorrencia),
  ordem: t.ordem,
  concluidaEm: t.concluida_em,
  criadoEm: t.criado_em,
});

const colunas = (d: DadosTarefa) => ({
  titulo: d.titulo,
  descricao_html: d.descricaoHtml,
  area_id: d.areaId,
  responsavel_id: d.responsavelId,
  prioridade: d.prioridade,
  estimativa_minutos: d.estimativaMinutos,
  entrega_em: dataOuNulo(d.entregaEm),
  etiquetas: d.etiquetas,
  bloquear_anexos: d.bloquearAnexos,
  recorrencia: d.recorrencia === null ? Prisma.DbNull : { ...d.recorrencia },
});

function onde(f: FiltroTarefas): Prisma.TarefaWhereInput {
  const e: Prisma.TarefaWhereInput[] = [];
  if (f.visivelPara !== null) {
    const u = f.visivelPara;
    e.push({
      OR: [
        { area: { area_tarefa_participantes: { some: { usuario_id: u } } } },
        { area_id: null, OR: [{ criador_id: u }, { responsavel_id: u }, { subtarefas: { some: { responsavel_id: u } } }] },
      ],
    });
  }
  if (f.envolvidoId !== undefined) e.push({ OR: [{ criador_id: f.envolvidoId }, { responsavel_id: f.envolvidoId }] });
  if (f.foraDe !== undefined) e.push({ OR: [{ responsavel_id: null }, { responsavel_id: { not: f.foraDe } }] });
  if (f.criadorId !== undefined) e.push({ criador_id: f.criadorId });
  if (f.responsavelId !== undefined) e.push({ responsavel_id: f.responsavelId });
  if (f.semResponsavel) e.push({ responsavel_id: null });
  if (f.areaId !== undefined) e.push({ area_id: f.areaId });
  if (f.situacoes !== undefined) e.push({ situacao: { in: [...f.situacoes] } });
  if (f.prioridade !== undefined) e.push({ prioridade: f.prioridade });
  if (f.etiqueta !== undefined) e.push({ etiquetas: { has: f.etiqueta } });
  if (f.busca !== undefined) e.push({ titulo: { contains: f.busca, mode: 'insensitive' } });
  if (f.entregaDe !== undefined) e.push({ entrega_em: { gte: paraData(f.entregaDe) } });
  if (f.entregaAte !== undefined) e.push({ entrega_em: { lte: paraData(f.entregaAte) } });
  return { excluido_em: null, AND: e };
}

export class RepositorioTarefasPrisma implements RepositorioTarefas {
  async listarAreas(ctx: ContextoTransacao, f: ListarAreasTarefaQuery & { participanteId: Id | null }): Promise<PaginaRegistros<AreaRegistro>> {
    const where: Prisma.AreaTarefaWhereInput = {
      excluido_em: null,
      ...(f.participanteId === null ? {} : { area_tarefa_participantes: { some: { usuario_id: f.participanteId } } }),
      ...(f.tipo === undefined ? {} : { tipo: f.tipo }),
      ...(f.status === undefined ? {} : { status: f.status }),
      ...(f.busca === undefined ? {} : { nome: { contains: f.busca, mode: 'insensitive' } }),
    };
    const total = await tx(ctx).areaTarefa.count({ where });
    const linhas = await tx(ctx).areaTarefa.findMany({ where, include: incluirArea, orderBy: [{ nome: 'asc' }, { id: 'asc' }], skip: deslocamento(f), take: f.por_pagina });
    return { itens: linhas.map(area), total };
  }

  async buscarArea(ctx: ContextoTransacao, id: Id): Promise<AreaRegistro | null> {
    const a = await tx(ctx).areaTarefa.findFirst({ where: { id, excluido_em: null }, include: incluirArea });
    return a && area(a);
  }

  async salvarArea(ctx: ContextoTransacao, id: Id | null, d: DadosArea, participantesIds: readonly Id[]): Promise<Id> {
    const data = {
      tipo: d.tipo,
      nome: d.nome,
      descricao: d.descricao,
      responsavel_id: d.responsavelId,
      status: d.status,
      inicio_em: dataOuNulo(d.inicioEm),
      termino_em: dataOuNulo(d.terminoEm),
      horas_estimadas: d.horasEstimadas,
    };
    let salvo = id;
    if (salvo === null) salvo = (await tx(ctx).areaTarefa.create({ data: { empresa_id: ctx.empresaId, ...data }, select: { id: true } })).id;
    else await tx(ctx).areaTarefa.updateMany({ where: { id: salvo }, data });
    const areaId = salvo;
    await tx(ctx).areaTarefaParticipante.deleteMany({ where: { area_id: areaId, usuario_id: { notIn: [...participantesIds] } } });
    await tx(ctx).areaTarefaParticipante.createMany({ data: participantesIds.map((u) => ({ empresa_id: ctx.empresaId, area_id: areaId, usuario_id: u })), skipDuplicates: true });
    return areaId;
  }

  async totaisAreas(ctx: ContextoTransacao, areasIds: readonly Id[], hoje: string): Promise<Map<Id, TotaisArea>> {
    if (areasIds.length === 0) return new Map();
    const linhas = await tx(ctx).$queryRaw<(TotaisArea & { area_id: Id })[]>`
      SELECT t.area_id,
             (COUNT(*) FILTER (WHERE t.situacao = 'A_FAZER'))::int AS a_fazer,
             (COUNT(*) FILTER (WHERE t.situacao = 'EM_ANDAMENTO'))::int AS em_andamento,
             (COUNT(*) FILTER (WHERE t.situacao = 'CONCLUIDA'))::int AS concluidas,
             (COUNT(*) FILTER (WHERE t.situacao = 'ARQUIVADA'))::int AS arquivadas,
             (COUNT(*) FILTER (WHERE t.situacao IN ('A_FAZER', 'EM_ANDAMENTO') AND t.entrega_em < ${hoje}::date))::int AS vencidas,
             (COUNT(*) FILTER (WHERE t.situacao IN ('A_FAZER', 'EM_ANDAMENTO') AND t.responsavel_id IS NULL))::int AS nao_atribuidas,
             COALESCE(SUM(h.minutos), 0)::int AS "minutosExecutados"
        FROM tarefas t
        LEFT JOIN LATERAL (
          SELECT SUM(r.minutos) AS minutos FROM registros_horas r WHERE r.empresa_id = t.empresa_id AND r.tarefa_id = t.id
        ) h ON TRUE
       WHERE t.empresa_id = ${ctx.empresaId} AND t.excluido_em IS NULL AND t.area_id IN (${Prisma.join([...areasIds])})
       GROUP BY t.area_id`;
    return new Map(linhas.map(({ area_id, ...totais }) => [area_id, totais]));
  }

  async registrarAtividade(ctx: ContextoTransacao, a: NovaAtividade): Promise<void> {
    await tx(ctx).atividadeArea.create({
      data: { empresa_id: ctx.empresaId, area_id: a.areaId, tarefa_id: a.tarefaId, ator_id: a.atorId, tipo: a.tipo, dados: a.detalhe === null ? Prisma.DbNull : { detalhe: a.detalhe } },
    });
  }

  async atividades(ctx: ContextoTransacao, areaId: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<AtividadeAreaDto>> {
    // Tarefa excluída some também do histórico da área.
    const where: Prisma.AtividadeAreaWhereInput = { area_id: areaId, OR: [{ tarefa_id: null }, { tarefa: { excluido_em: null } }] };
    const total = await tx(ctx).atividadeArea.count({ where });
    const linhas = await tx(ctx).atividadeArea.findMany({
      where,
      include: { ator: PESSOA, tarefa: { select: { id: true, titulo: true } } },
      orderBy: { id: 'desc' },
      skip: deslocamento(p),
      take: p.por_pagina,
    });
    const itens = linhas.map((l) => {
      const d = l.dados;
      const detalhe = d !== null && typeof d === 'object' && !Array.isArray(d) && typeof d['detalhe'] === 'string' ? d['detalhe'] : null;
      return { id: l.id, tipo: l.tipo, ator: l.ator, tarefa: l.tarefa, detalhe, criado_em: l.criado_em.toISOString() };
    });
    return { itens, total };
  }

  async criar(ctx: ContextoTransacao, d: DadosTarefa, criadorId: Id, origemId: Id | null): Promise<Id> {
    return (await tx(ctx).tarefa.create({ data: { empresa_id: ctx.empresaId, criador_id: criadorId, tarefa_origem_id: origemId, ...colunas(d) }, select: { id: true } })).id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, d: DadosTarefa): Promise<void> {
    await tx(ctx).tarefa.updateMany({ where: { id }, data: colunas(d) });
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).tarefa.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<TarefaCompleta | null> {
    const t = await tx(ctx).tarefa.findFirst({
      where: { id, excluido_em: null },
      include: {
        ...incluirTarefa,
        area: { include: incluirArea },
        subtarefas: { include: { responsavel: PESSOA }, orderBy: [{ ordem: 'asc' }, { id: 'asc' }] },
        checklists: { include: { checklist_itens: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }] } }, orderBy: [{ ordem: 'asc' }, { id: 'asc' }] },
      },
    });
    if (!t) return null;
    return {
      ...tarefa({ ...t, area: t.area && { id: t.area.id, nome: t.area.nome } }),
      descricaoHtml: t.descricao_html,
      bloquearAnexos: t.bloquear_anexos,
      areaCompleta: t.area && area(t.area),
      subtarefas: t.subtarefas.map((s) => ({ id: s.id, titulo: s.titulo, responsavel: s.responsavel, concluidaEm: s.concluida_em, ordem: s.ordem })),
      checklists: t.checklists.map((c) => ({
        id: c.id,
        titulo: c.titulo,
        ordem: c.ordem,
        itens: c.checklist_itens.map((i) => ({ id: i.id, texto: i.texto, concluido_em: i.concluido_em?.toISOString() ?? null, ordem: i.ordem })),
      })),
    };
  }

  async listar(ctx: ContextoTransacao, f: FiltroTarefas, o: OrdemTarefas, p: PaginacaoEntrada): Promise<PaginaRegistros<TarefaRegistro>> {
    const where = onde(f);
    const total = await tx(ctx).tarefa.count({ where });
    const principal: Prisma.TarefaOrderByWithRelationInput = o.coluna === 'entrega_em' ? { entrega_em: { sort: o.direcao, nulls: 'last' } } : { [o.coluna]: o.direcao };
    // No quadro, tarefas novas (ordem 0) entram no topo da coluna.
    const linhas = await tx(ctx).tarefa.findMany({ where, include: incluirTarefa, orderBy: [principal, { id: 'desc' }], skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map(tarefa), total };
  }

  contar(ctx: ContextoTransacao, f: FiltroTarefas): Promise<number> {
    return tx(ctx).tarefa.count({ where: onde(f) });
  }

  async porSituacao(ctx: ContextoTransacao, f: FiltroTarefas): Promise<Map<SituacaoTarefa, number>> {
    const grupos = await tx(ctx).tarefa.groupBy({ by: ['situacao'], where: onde(f), _count: { _all: true } });
    return new Map(grupos.map((g) => [g.situacao, g._count._all]));
  }

  async porPrioridade(ctx: ContextoTransacao, f: FiltroTarefas): Promise<Map<PrioridadeTarefa, number>> {
    const grupos = await tx(ctx).tarefa.groupBy({ by: ['prioridade'], where: onde(f), _count: { _all: true } });
    return new Map(grupos.map((g) => [g.prioridade, g._count._all]));
  }

  async mudarSituacao(ctx: ContextoTransacao, id: Id, de: SituacaoTarefa, para: SituacaoTarefa, quando: Date): Promise<boolean> {
    const { count } = await tx(ctx).tarefa.updateMany({
      where: { id, situacao: de, excluido_em: null },
      data: {
        situacao: para,
        ...(para === SituacaoTarefa.CONCLUIDA ? { concluida_em: quando } : {}),
        ...(EM_ABERTO.includes(para) ? { concluida_em: null } : {}),
        ...(para === SituacaoTarefa.ARQUIVADA ? { arquivada_em: quando } : {}),
      },
    });
    return count > 0;
  }

  async atribuir(ctx: ContextoTransacao, id: Id, de: Id | null, para: Id | null): Promise<boolean> {
    return (await tx(ctx).tarefa.updateMany({ where: { id, responsavel_id: de, excluido_em: null }, data: { responsavel_id: para } })).count > 0;
  }

  async reordenar(ctx: ContextoTransacao, ids: readonly Id[]): Promise<void> {
    if (ids.length === 0) return;
    await tx(ctx).$executeRaw`
      UPDATE tarefas t SET ordem = n.posicao - 1
        FROM unnest(${[...ids]}::int[]) WITH ORDINALITY AS n(id, posicao)
       WHERE t.empresa_id = ${ctx.empresaId} AND t.id = n.id AND t.ordem <> n.posicao - 1`;
  }

  async temSeguinte(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await tx(ctx).tarefa.count({ where: { tarefa_origem_id: id } })) > 0;
  }

  async salvarSubtarefa(ctx: ContextoTransacao, tarefaId: Id, id: Id | null, d: DadosSubtarefa): Promise<boolean> {
    const data = { titulo: d.titulo, responsavel_id: d.responsavelId, concluida_em: d.concluidaEm };
    if (id !== null) return (await tx(ctx).subtarefa.updateMany({ where: { id, tarefa_id: tarefaId }, data })).count > 0;
    const ordem = await tx(ctx).subtarefa.count({ where: { tarefa_id: tarefaId } });
    await tx(ctx).subtarefa.create({ data: { empresa_id: ctx.empresaId, tarefa_id: tarefaId, ordem, ...data } });
    return true;
  }

  async excluirSubtarefa(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean> {
    return (await tx(ctx).subtarefa.deleteMany({ where: { id, tarefa_id: tarefaId } })).count > 0;
  }

  async salvarChecklist(ctx: ContextoTransacao, tarefaId: Id, id: Id | null, d: DadosChecklist): Promise<boolean> {
    let checklistId = id;
    if (checklistId === null) {
      const ordem = await tx(ctx).checklist.count({ where: { tarefa_id: tarefaId } });
      checklistId = (await tx(ctx).checklist.create({ data: { empresa_id: ctx.empresaId, tarefa_id: tarefaId, titulo: d.titulo, ordem }, select: { id: true } })).id;
    } else if ((await tx(ctx).checklist.updateMany({ where: { id: checklistId, tarefa_id: tarefaId }, data: { titulo: d.titulo } })).count === 0) return false;
    const mantidos = d.itens.flatMap((i) => (i.id === null ? [] : [i.id]));
    await tx(ctx).checklistItem.deleteMany({ where: { checklist_id: checklistId, id: { notIn: mantidos } } });
    for (const [ordem, i] of d.itens.entries()) {
      const data = { texto: i.texto, concluido_em: i.concluidoEm, ordem };
      if (i.id === null) await tx(ctx).checklistItem.create({ data: { empresa_id: ctx.empresaId, checklist_id: checklistId, ...data } });
      else await tx(ctx).checklistItem.updateMany({ where: { id: i.id, checklist_id: checklistId }, data });
    }
    return true;
  }

  async excluirChecklist(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean> {
    return (await tx(ctx).checklist.deleteMany({ where: { id, tarefa_id: tarefaId } })).count > 0;
  }

  async comentar(ctx: ContextoTransacao, tarefaId: Id, autorId: Id, texto: string): Promise<ComentarioTarefaDto> {
    const c = await tx(ctx).tarefaComentario.create({ data: { empresa_id: ctx.empresaId, tarefa_id: tarefaId, autor_id: autorId, texto }, include: { autor: PESSOA } });
    return { id: c.id, autor: c.autor, texto: c.texto, criado_em: c.criado_em.toISOString() };
  }

  async comentarios(ctx: ContextoTransacao, tarefaId: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<ComentarioTarefaDto>> {
    const where = { tarefa_id: tarefaId, excluido_em: null };
    const total = await tx(ctx).tarefaComentario.count({ where });
    const linhas = await tx(ctx).tarefaComentario.findMany({ where, include: { autor: PESSOA }, orderBy: { id: 'desc' }, skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map((c) => ({ id: c.id, autor: c.autor, texto: c.texto, criado_em: c.criado_em.toISOString() })), total };
  }

  async registrarHoras(ctx: ContextoTransacao, tarefaId: Id, usuarioId: Id, d: { data: string; minutos: number; descricao: string | null }): Promise<RegistroHorasDto> {
    const h = await tx(ctx).registroHoras.create({
      data: { empresa_id: ctx.empresaId, tarefa_id: tarefaId, usuario_id: usuarioId, data: paraData(d.data), minutos: d.minutos, descricao: d.descricao },
      include: { usuario: PESSOA },
    });
    return { id: h.id, usuario: h.usuario, data: dia(h.data), minutos: h.minutos, descricao: h.descricao };
  }

  async horas(ctx: ContextoTransacao, tarefaId: Id): Promise<RegistroHorasDto[]> {
    const linhas = await tx(ctx).registroHoras.findMany({ where: { tarefa_id: tarefaId }, include: { usuario: PESSOA }, orderBy: [{ data: 'desc' }, { id: 'desc' }] });
    return linhas.map((h) => ({ id: h.id, usuario: h.usuario, data: dia(h.data), minutos: h.minutos, descricao: h.descricao }));
  }

  async excluirHoras(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<void> {
    await tx(ctx).registroHoras.deleteMany({ where: { id, tarefa_id: tarefaId } });
  }

  async anexos(ctx: ContextoTransacao, tarefaId: Id): Promise<AnexoInterno[]> {
    return (await tx(ctx).anexo.findMany({ where: { recurso_tipo: TipoConteudo.TAREFA, recurso_id: tarefaId, excluido_em: null }, orderBy: { id: 'asc' } })).map(anexo);
  }
}
