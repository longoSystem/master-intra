import {
  BeneficiarioArquivo,
  SituacaoTarefa,
  StatusReserva,
  TipoConteudo,
  TipoItemLixeira,
  type AtividadeAreaDto,
  type ComentarioTarefaDto,
  type Id,
  type ListarAreasTarefaQuery,
  type PaginacaoEntrada,
  type PermissaoArquivoDto,
  type SalvarTipoRecursoEntrada,
} from '@master-intra/contratos';
import { ErroConflito } from '../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import type { ArquivoRegistro, ColunaArquivo, FiltroArquivos, ItemLixeiraRegistro, NovaVersao, PastaRegistro, RepositorioArquivos, VersaoRegistro } from '../modulos/arquivos/ports.js';
import { categoriaDe, maiorNivel } from '../modulos/arquivos/regras.js';
import type { AnexoInterno } from '../modulos/comum/ports.js';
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
} from '../modulos/reservas/ports.js';
import { FUSO_PADRAO } from '../modulos/reservas/regras.js';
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
} from '../modulos/tarefas/ports.js';
import type { DadosFase2 } from './memoriaFase2.js';

type DoTenant<T> = T & { empresaId: Id };
type Excluivel<T> = DoTenant<T> & { excluidoEm: Date | null };
type RetiradaMemoria = { retiradoPorId: Id; retiradoEm: Date; estado: string | null; km: number | null; recebidoPorId: Id | null; devolvidoEm: Date | null; estadoFim: string | null; kmFim: number | null };
type ReservaMemoria = DoTenant<NovaReserva & { id: Id; decididoPorId: Id | null; decididoEm: Date | null; motivoDecisao: string | null; canceladaEm: Date | null; criadoEm: Date; retirada: RetiradaMemoria | null }>;
type TarefaMemoria = Excluivel<
  DadosTarefa & {
    id: Id;
    criadorId: Id;
    origemId: Id | null;
    situacao: SituacaoTarefa;
    ordem: number;
    concluidaEm: Date | null;
    criadoEm: Date;
    subtarefas: (DadosSubtarefa & { id: Id; ordem: number })[];
    checklists: { id: Id; titulo: string; ordem: number; itens: { id: Id; texto: string; concluidoEm: Date | null; ordem: number }[] }[];
  }
>;
type PastaMemoria = Excluivel<Omit<PastaRegistro, 'criadoPor'> & { criadoPorId: Id }>;
type VersaoMemoria = NovaVersao & { id: Id; criadoEm: Date };
type ArquivoMemoria = Excluivel<{
  id: Id;
  nome: string;
  pastaId: Id;
  criadoPorId: Id;
  herda: boolean;
  permissoes: PermissaoArquivoDto[];
  versoes: VersaoMemoria[];
  texto: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}>;
type LixeiraMemoria = DoTenant<{ id: Id; tipo: TipoItemLixeira; itemId: Id; excluidoPorId: Id; expurgarEm: Date; restauradoEm: Date | null }>;

const BLOQUEIAM: readonly StatusReserva[] = [StatusReserva.AGUARDANDO, StatusReserva.APROVADA, StatusReserva.UTILIZADA];
const EM_ABERTO: readonly SituacaoTarefa[] = [SituacaoTarefa.A_FAZER, SituacaoTarefa.EM_ANDAMENTO];
const paginar = <T>(itens: readonly T[], f: PaginacaoEntrada): PaginaRegistros<T> => ({
  itens: itens.slice((f.pagina - 1) * f.por_pagina, f.pagina * f.por_pagina),
  total: itens.length,
});
const exigir = <T>(valor: T | undefined): T => {
  if (valor === undefined) throw new Error('registro inexistente no fake');
  return valor;
};
const contem = (texto: string, busca: string | undefined): boolean => busca === undefined || texto.toLowerCase().includes(busca.toLowerCase());
const remover = <T>(lista: T[], teste: (item: T) => boolean): boolean => {
  const i = lista.findIndex(teste);
  if (i >= 0) lista.splice(i, 1);
  return i >= 0;
};
const agrupar = <T, K>(itens: readonly T[], chave: (item: T) => K): Map<K, number> => {
  const totais = new Map<K, number>();
  for (const i of itens) totais.set(chave(i), (totais.get(chave(i)) ?? 0) + 1);
  return totais;
};
const comparar = (a: string | number | Date | null, b: string | number | Date | null): number => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);

/** Estado compartilhado dos fakes de Reservas, Tarefas e Arquivos (exposto para asserções). */
export class DadosOperacional {
  readonly tipos: Excluivel<TipoRecursoRegistro>[] = [];
  readonly recursos: Excluivel<DadosRecurso & { id: Id }>[] = [];
  readonly reservas: ReservaMemoria[] = [];
  readonly areas: DoTenant<DadosArea & { id: Id; participantesIds: Id[] }>[] = [];
  readonly atividades: DoTenant<NovaAtividade & { id: Id; criadoEm: Date }>[] = [];
  readonly tarefas: TarefaMemoria[] = [];
  readonly comentarios: (ComentarioTarefaDto & { tarefaId: Id })[] = [];
  readonly horas: { id: Id; tarefaId: Id; usuarioId: Id; data: string; minutos: number; descricao: string | null }[] = [];
  readonly pastas: PastaMemoria[] = [];
  readonly arquivos: ArquivoMemoria[] = [];
  readonly downloads: { arquivoId: Id; versaoId: Id; usuarioId: Id; criadoEm: Date }[] = [];
  readonly links: DoTenant<{ id: Id; arquivoId: Id; versaoId: Id; usuarioId: Id; tokenHash: string; expiraEm: Date; usadoEm: Date | null }>[] = [];
  readonly lixeira: LixeiraMemoria[] = [];

  constructor(readonly f2: DadosFase2) {}

  anexo(id: Id): AnexoInterno {
    const { empresaId: _e, excluidoEm: _x, ...anexo } = exigir(this.f2.w05.w04.anexos.find((a) => a.id === id));
    return anexo;
  }
}

export class RepositorioReservasMemoria implements RepositorioReservas {
  constructor(private readonly d: DadosOperacional) {}

  async listarTipos(ctx: ContextoTransacao): Promise<TipoRecursoRegistro[]> {
    return this.d.tipos
      .filter((t) => t.empresaId === ctx.empresaId && t.excluidoEm === null)
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome))
      .map(({ empresaId: _e, excluidoEm: _x, ...t }) => t);
  }
  async salvarTipo(ctx: ContextoTransacao, id: Id | null, dados: SalvarTipoRecursoEntrada): Promise<Id | null> {
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.tipos.push({ empresaId: ctx.empresaId, id: novo, excluidoEm: null, ...dados });
      return novo;
    }
    const t = this.d.tipos.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    if (!t) return null;
    Object.assign(t, dados);
    return id;
  }
  async excluirTipo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    const t = this.d.tipos.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    if (t) t.excluidoEm = quando;
    return t !== undefined;
  }

  private recurso(r: DadosRecurso & { id: Id }): RecursoRegistro {
    const { tipoId, unidadeId, responsaveisIds, ...dados } = r;
    const { empresaId: _e, excluidoEm: _x, ...tipo } = exigir(this.d.tipos.find((t) => t.id === tipoId));
    const unidade = this.d.f2.w05.w04.banco.unidades.find((u) => u.id === unidadeId);
    return { ...dados, tipo, unidade: unidade ? { id: unidade.id, nome: unidade.nome } : null, fuso: FUSO_PADRAO, responsaveis: responsaveisIds.map((u) => this.d.f2.pessoa(u)) };
  }
  async listarRecursos(ctx: ContextoTransacao, f: FiltroRecursos): Promise<RecursoRegistro[]> {
    return this.d.recursos
      .filter((r) => r.empresaId === ctx.empresaId && r.excluidoEm === null && (f.incluirInativos || r.ativo))
      .filter((r) => (f.tipoId === undefined || r.tipoId === f.tipoId) && (f.unidadeId === undefined || r.unidadeId === f.unidadeId) && contem(r.nome, f.busca))
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map((r) => this.recurso(r));
  }
  async buscarRecurso(ctx: ContextoTransacao, id: Id): Promise<RecursoRegistro | null> {
    const r = this.d.recursos.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    return r ? this.recurso(r) : null;
  }
  async salvarRecurso(ctx: ContextoTransacao, id: Id | null, dados: DadosRecurso): Promise<Id> {
    if (id !== null) {
      Object.assign(exigir(this.d.recursos.find((r) => r.id === id)), dados);
      return id;
    }
    const novo = this.d.f2.id();
    this.d.recursos.push({ empresaId: ctx.empresaId, id: novo, excluidoEm: null, ...dados });
    return novo;
  }
  async excluirRecurso(_ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    exigir(this.d.recursos.find((r) => r.id === id)).excluidoEm = quando;
  }

  async ocupacoes(ctx: ContextoTransacao, recursosIds: readonly Id[], de: Date, ate: Date): Promise<OcupacaoRecurso[]> {
    return this.d.reservas
      .filter((r) => r.empresaId === ctx.empresaId && recursosIds.includes(r.recursoId) && BLOQUEIAM.includes(r.status))
      .flatMap((r) =>
        r.horarios
          .filter((h) => h.inicioEm < ate && h.fimEm > de)
          .map((h) => ({ ...h, recursoId: r.recursoId, reservaId: r.id, solicitante: this.d.f2.pessoa(r.solicitanteId), status: r.status, finalidade: r.finalidade, observacoes: r.observacoes })),
      )
      .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime());
  }
  async criarReserva(ctx: ContextoTransacao, nova: NovaReserva): Promise<Id> {
    // Equivale à constraint `ex_reserva_slots_recurso_id_periodo` já traduzida.
    for (const h of nova.horarios) if ((await this.ocupacoes(ctx, [nova.recursoId], h.inicioEm, h.fimEm)).length > 0) throw new ErroConflito('Horário ocupado');
    const id = this.d.f2.id();
    this.d.reservas.push({ empresaId: ctx.empresaId, id, ...nova, decididoPorId: null, decididoEm: null, motivoDecisao: null, canceladaEm: null, criadoEm: this.d.f2.agora(), retirada: null });
    return id;
  }
  private reserva(r: ReservaMemoria): ReservaRegistro {
    const recurso = this.recurso(exigir(this.d.recursos.find((x) => x.id === r.recursoId)));
    const { empresaId: _e, recursoId: _r, solicitanteId, recorrencia: _c, decididoPorId, retirada: t, ...dados } = r;
    return {
      ...dados,
      recurso: { id: recurso.id, nome: recurso.nome },
      tipo: { id: recurso.tipo.id, nome: recurso.tipo.nome },
      local: recurso.unidade?.nome ?? null,
      controlaRetirada: recurso.tipo.controla_retirada,
      responsaveisIds: recurso.responsaveis.map((p) => p.id),
      solicitante: this.d.f2.pessoa(solicitanteId),
      decididoPor: decididoPorId === null ? null : this.d.f2.pessoa(decididoPorId),
      retirada: t && {
        retiradoPor: this.d.f2.pessoa(t.retiradoPorId),
        retiradoEm: t.retiradoEm,
        estadoRetirada: t.estado,
        quilometragemRetirada: t.km,
        recebidoPor: t.recebidoPorId === null ? null : this.d.f2.pessoa(t.recebidoPorId),
        devolvidoEm: t.devolvidoEm,
        estadoDevolucao: t.estadoFim,
        quilometragemDevolucao: t.kmFim,
      },
    };
  }
  async buscarReserva(ctx: ContextoTransacao, id: Id): Promise<ReservaRegistro | null> {
    const r = this.d.reservas.find((x) => x.id === id && x.empresaId === ctx.empresaId);
    return r ? this.reserva(r) : null;
  }
  async listarReservas(ctx: ContextoTransacao, f: FiltroReservas): Promise<PaginaRegistros<ReservaRegistro>> {
    const itens = this.d.reservas
      .filter((r) => r.empresaId === ctx.empresaId)
      .map((r) => this.reserva(r))
      .filter((r) => f.solicitanteId === undefined || r.solicitante.id === f.solicitanteId)
      .filter((r) => f.responsavelId === undefined || r.responsaveisIds.includes(f.responsavelId))
      .filter((r) => (f.recursoId === undefined || r.recurso.id === f.recursoId) && (f.tipoId === undefined || r.tipo.id === f.tipoId) && (f.status === undefined || r.status === f.status))
      .filter((r) => (f.de === undefined && f.ate === undefined) || r.horarios.some((h) => (f.de === undefined || h.inicioEm >= f.de) && (f.ate === undefined || h.inicioEm < f.ate)))
      .sort((a, b) => (f.direcao === 'asc' ? a.id - b.id : b.id - a.id));
    return paginar(itens, f);
  }
  async daSerie(ctx: ContextoTransacao, serieId: string): Promise<ReservaRegistro[]> {
    return this.d.reservas.filter((r) => r.empresaId === ctx.empresaId && r.serieId === serieId).map((r) => this.reserva(r));
  }
  async totaisPorStatus(ctx: ContextoTransacao, solicitanteId: Id): Promise<{ status: StatusReserva; total: number }[]> {
    return [...agrupar(this.d.reservas.filter((r) => r.empresaId === ctx.empresaId && r.solicitanteId === solicitanteId), (r) => r.status)].map(([status, total]) => ({ status, total }));
  }
  async contarVigentes(ctx: ContextoTransacao, solicitanteId: Id, agora: Date): Promise<number> {
    const vigentes: readonly StatusReserva[] = [StatusReserva.AGUARDANDO, StatusReserva.APROVADA];
    return this.d.reservas.filter((r) => r.empresaId === ctx.empresaId && r.solicitanteId === solicitanteId && vigentes.includes(r.status) && r.horarios.some((h) => h.fimEm > agora)).length;
  }
  async mudarStatus(ctx: ContextoTransacao, id: Id, de: StatusReserva, m: MudancaReserva): Promise<boolean> {
    const r = this.d.reservas.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.status === de);
    if (r) Object.assign(r, m);
    return r !== undefined;
  }
  async registrarRetirada(_ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void> {
    exigir(this.d.reservas.find((r) => r.id === reservaId)).retirada = { retiradoPorId: m.usuarioId, retiradoEm: m.quando, estado: m.estado, km: m.quilometragem, recebidoPorId: null, devolvidoEm: null, estadoFim: null, kmFim: null };
  }
  async registrarDevolucao(_ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void> {
    const t = exigir(this.d.reservas.find((r) => r.id === reservaId)).retirada;
    if (t) Object.assign(t, { recebidoPorId: m.usuarioId, devolvidoEm: m.quando, estadoFim: m.estado, kmFim: m.quilometragem });
  }
  async aExpirar(ctx: ContextoTransacao, ate: Date, limite: number): Promise<ReservaRegistro[]> {
    return this.d.reservas
      .filter((r) => r.empresaId === ctx.empresaId && r.status === StatusReserva.AGUARDANDO && r.expiraEm !== null && r.expiraEm <= ate)
      .slice(0, limite)
      .map((r) => this.reserva(r));
  }
  async aConcluir(ctx: ContextoTransacao, agora: Date, limite: number): Promise<Id[]> {
    return this.d.reservas
      .filter((r) => r.empresaId === ctx.empresaId && r.status === StatusReserva.APROVADA && r.horarios.every((h) => h.fimEm <= agora) && !this.reserva(r).controlaRetirada)
      .slice(0, limite)
      .map((r) => r.id);
  }
}

export class RepositorioTarefasMemoria implements RepositorioTarefas {
  constructor(private readonly d: DadosOperacional) {}

  private area(a: DadosArea & { id: Id; participantesIds: Id[] }): AreaRegistro {
    const { id, tipo, nome, descricao, status, inicioEm, terminoEm, horasEstimadas } = a;
    return { id, tipo, nome, descricao, status, inicioEm, terminoEm, horasEstimadas, responsavel: this.d.f2.pessoa(a.responsavelId), participantes: a.participantesIds.map((u) => this.d.f2.pessoa(u)) };
  }
  private tarefa(t: TarefaMemoria): TarefaRegistro {
    const area = this.d.areas.find((a) => a.id === t.areaId);
    return {
      id: t.id,
      titulo: t.titulo,
      area: area ? { id: area.id, nome: area.nome } : null,
      criador: this.d.f2.pessoa(t.criadorId),
      responsavel: t.responsavelId === null ? null : this.d.f2.pessoa(t.responsavelId),
      prioridade: t.prioridade,
      situacao: t.situacao,
      estimativaMinutos: t.estimativaMinutos,
      minutosExecutados: this.minutos(t.id),
      entregaEm: t.entregaEm,
      etiquetas: t.etiquetas,
      recorrencia: t.recorrencia,
      ordem: t.ordem,
      concluidaEm: t.concluidaEm,
      criadoEm: t.criadoEm,
    };
  }
  private minutos(tarefaId: Id): number {
    return this.d.horas.filter((h) => h.tarefaId === tarefaId).reduce((s, h) => s + h.minutos, 0);
  }
  private viva(id: Id): TarefaMemoria {
    return exigir(this.d.tarefas.find((t) => t.id === id && t.excluidoEm === null));
  }
  private filtrar(ctx: ContextoTransacao, f: FiltroTarefas): TarefaMemoria[] {
    const visivel = (t: TarefaMemoria): boolean => {
      const u = f.visivelPara;
      if (u === null) return true;
      if (t.areaId !== null) return this.d.areas.some((a) => a.id === t.areaId && a.participantesIds.includes(u));
      return t.criadorId === u || t.responsavelId === u || t.subtarefas.some((s) => s.responsavelId === u);
    };
    return this.d.tarefas
      .filter((t) => t.empresaId === ctx.empresaId && t.excluidoEm === null && visivel(t))
      .filter((t) => f.envolvidoId === undefined || t.criadorId === f.envolvidoId || t.responsavelId === f.envolvidoId)
      .filter((t) => f.foraDe === undefined || t.responsavelId !== f.foraDe)
      .filter((t) => f.criadorId === undefined || t.criadorId === f.criadorId)
      .filter((t) => f.responsavelId === undefined || t.responsavelId === f.responsavelId)
      .filter((t) => !f.semResponsavel || t.responsavelId === null)
      .filter((t) => f.areaId === undefined || t.areaId === f.areaId)
      .filter((t) => f.situacoes === undefined || f.situacoes.includes(t.situacao))
      .filter((t) => f.prioridade === undefined || t.prioridade === f.prioridade)
      .filter((t) => f.etiqueta === undefined || t.etiquetas.includes(f.etiqueta))
      .filter((t) => contem(t.titulo, f.busca))
      .filter((t) => f.entregaDe === undefined || (t.entregaEm !== null && t.entregaEm >= f.entregaDe))
      .filter((t) => f.entregaAte === undefined || (t.entregaEm !== null && t.entregaEm <= f.entregaAte));
  }

  async listarAreas(ctx: ContextoTransacao, f: ListarAreasTarefaQuery & { participanteId: Id | null }): Promise<PaginaRegistros<AreaRegistro>> {
    const itens = this.d.areas
      .filter((a) => a.empresaId === ctx.empresaId && (f.participanteId === null || a.participantesIds.includes(f.participanteId)))
      .filter((a) => (f.tipo === undefined || a.tipo === f.tipo) && (f.status === undefined || a.status === f.status) && contem(a.nome, f.busca))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    return paginar(itens.map((a) => this.area(a)), f);
  }
  async buscarArea(ctx: ContextoTransacao, id: Id): Promise<AreaRegistro | null> {
    const a = this.d.areas.find((x) => x.id === id && x.empresaId === ctx.empresaId);
    return a ? this.area(a) : null;
  }
  async salvarArea(ctx: ContextoTransacao, id: Id | null, dados: DadosArea, participantesIds: readonly Id[]): Promise<Id> {
    if (id !== null) {
      Object.assign(exigir(this.d.areas.find((a) => a.id === id)), dados, { participantesIds: [...participantesIds] });
      return id;
    }
    const novo = this.d.f2.id();
    this.d.areas.push({ empresaId: ctx.empresaId, id: novo, ...dados, participantesIds: [...participantesIds] });
    return novo;
  }
  async totaisAreas(ctx: ContextoTransacao, areasIds: readonly Id[], hoje: string): Promise<Map<Id, TotaisArea>> {
    const totais = new Map<Id, TotaisArea>();
    for (const areaId of areasIds) {
      const ts = this.filtrar(ctx, { visivelPara: null, areaId });
      if (ts.length === 0) continue;
      const em = (s: SituacaoTarefa): number => ts.filter((t) => t.situacao === s).length;
      const abertas = ts.filter((t) => EM_ABERTO.includes(t.situacao));
      totais.set(areaId, {
        a_fazer: em(SituacaoTarefa.A_FAZER),
        em_andamento: em(SituacaoTarefa.EM_ANDAMENTO),
        concluidas: em(SituacaoTarefa.CONCLUIDA),
        arquivadas: em(SituacaoTarefa.ARQUIVADA),
        vencidas: abertas.filter((t) => t.entregaEm !== null && t.entregaEm < hoje).length,
        nao_atribuidas: abertas.filter((t) => t.responsavelId === null).length,
        minutosExecutados: ts.reduce((s, t) => s + this.minutos(t.id), 0),
      });
    }
    return totais;
  }
  async registrarAtividade(ctx: ContextoTransacao, a: NovaAtividade): Promise<void> {
    this.d.atividades.push({ empresaId: ctx.empresaId, id: this.d.f2.id(), criadoEm: this.d.f2.agora(), ...a });
  }
  async atividades(_ctx: ContextoTransacao, areaId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<AtividadeAreaDto>> {
    const itens = this.d.atividades
      .filter((a) => a.areaId === areaId && !this.d.tarefas.some((t) => t.id === a.tarefaId && t.excluidoEm !== null))
      .reverse()
      .map((a) => {
        const t = this.d.tarefas.find((x) => x.id === a.tarefaId);
        return { id: a.id, tipo: a.tipo, ator: a.atorId === null ? null : this.d.f2.pessoa(a.atorId), tarefa: t ? { id: t.id, titulo: t.titulo } : null, detalhe: a.detalhe, criado_em: a.criadoEm.toISOString() };
      });
    return paginar(itens, pagina);
  }

  async criar(ctx: ContextoTransacao, dados: DadosTarefa, criadorId: Id, origemId: Id | null): Promise<Id> {
    const id = this.d.f2.id();
    this.d.tarefas.push({
      empresaId: ctx.empresaId,
      id,
      ...dados,
      criadorId,
      origemId,
      situacao: SituacaoTarefa.A_FAZER,
      ordem: 0,
      concluidaEm: null,
      criadoEm: this.d.f2.agora(),
      excluidoEm: null,
      subtarefas: [],
      checklists: [],
    });
    return id;
  }
  async atualizar(_ctx: ContextoTransacao, id: Id, dados: DadosTarefa): Promise<void> {
    Object.assign(this.viva(id), dados);
  }
  async excluir(_ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    this.viva(id).excluidoEm = quando;
  }
  async buscar(ctx: ContextoTransacao, id: Id): Promise<TarefaCompleta | null> {
    const t = this.d.tarefas.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    if (!t) return null;
    const area = this.d.areas.find((a) => a.id === t.areaId);
    return {
      ...this.tarefa(t),
      descricaoHtml: t.descricaoHtml,
      bloquearAnexos: t.bloquearAnexos,
      areaCompleta: area ? this.area(area) : null,
      subtarefas: t.subtarefas.map(({ responsavelId, ...s }) => ({ ...s, responsavel: responsavelId === null ? null : this.d.f2.pessoa(responsavelId) })),
      checklists: t.checklists.map((c) => ({ ...c, itens: c.itens.map(({ concluidoEm, ...i }) => ({ ...i, concluido_em: concluidoEm?.toISOString() ?? null })) })),
    };
  }
  async listar(ctx: ContextoTransacao, f: FiltroTarefas, o: OrdemTarefas, pagina: PaginacaoEntrada): Promise<PaginaRegistros<TarefaRegistro>> {
    const valor = (t: TarefaMemoria): string | number | Date | null =>
      ({ criado_em: t.criadoEm.getTime(), entrega_em: t.entregaEm, titulo: t.titulo, prioridade: t.prioridade, situacao: t.situacao, ordem: t.ordem })[o.coluna];
    const sinal = o.direcao === 'asc' ? 1 : -1;
    const itens = this.filtrar(ctx, f).sort((a, b) => {
      const [x, y] = [valor(a), valor(b)];
      return (x === null || y === null ? comparar(x, y) : sinal * comparar(x, y)) || b.id - a.id;
    });
    return paginar(itens.map((t) => this.tarefa(t)), pagina);
  }
  async contar(ctx: ContextoTransacao, f: FiltroTarefas): Promise<number> {
    return this.filtrar(ctx, f).length;
  }
  async porSituacao(ctx: ContextoTransacao, f: FiltroTarefas) {
    return agrupar(this.filtrar(ctx, f), (t) => t.situacao);
  }
  async porPrioridade(ctx: ContextoTransacao, f: FiltroTarefas) {
    return agrupar(this.filtrar(ctx, f), (t) => t.prioridade);
  }
  async mudarSituacao(_ctx: ContextoTransacao, id: Id, de: SituacaoTarefa, para: SituacaoTarefa, quando: Date): Promise<boolean> {
    const t = this.viva(id);
    if (t.situacao !== de) return false;
    t.situacao = para;
    if (para === SituacaoTarefa.CONCLUIDA) t.concluidaEm = quando;
    if (EM_ABERTO.includes(para)) t.concluidaEm = null;
    return true;
  }
  async atribuir(_ctx: ContextoTransacao, id: Id, de: Id | null, para: Id | null): Promise<boolean> {
    const t = this.viva(id);
    if (t.responsavelId !== de) return false;
    t.responsavelId = para;
    return true;
  }
  async reordenar(_ctx: ContextoTransacao, ids: readonly Id[]): Promise<void> {
    ids.forEach((id, ordem) => (this.viva(id).ordem = ordem));
  }
  async temSeguinte(_ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return this.d.tarefas.some((t) => t.origemId === id);
  }

  async salvarSubtarefa(_ctx: ContextoTransacao, tarefaId: Id, id: Id | null, dados: DadosSubtarefa): Promise<boolean> {
    const lista = this.viva(tarefaId).subtarefas;
    if (id === null) return lista.push({ id: this.d.f2.id(), ordem: lista.length, ...dados }) > 0;
    const s = lista.find((x) => x.id === id);
    if (s) Object.assign(s, dados);
    return s !== undefined;
  }
  async excluirSubtarefa(_ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean> {
    return remover(this.viva(tarefaId).subtarefas, (s) => s.id === id);
  }
  async salvarChecklist(_ctx: ContextoTransacao, tarefaId: Id, id: Id | null, dados: DadosChecklist): Promise<boolean> {
    const lista = this.viva(tarefaId).checklists;
    const itens = dados.itens.map((i, ordem) => ({ id: i.id ?? this.d.f2.id(), texto: i.texto, concluidoEm: i.concluidoEm, ordem }));
    if (id === null) return lista.push({ id: this.d.f2.id(), titulo: dados.titulo, ordem: lista.length, itens }) > 0;
    const c = lista.find((x) => x.id === id);
    if (c) Object.assign(c, { titulo: dados.titulo, itens });
    return c !== undefined;
  }
  async excluirChecklist(_ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean> {
    return remover(this.viva(tarefaId).checklists, (c) => c.id === id);
  }

  async comentar(_ctx: ContextoTransacao, tarefaId: Id, autorId: Id, texto: string): Promise<ComentarioTarefaDto> {
    const dto = { id: this.d.f2.id(), autor: this.d.f2.pessoa(autorId), texto, criado_em: this.d.f2.agora().toISOString() };
    this.d.comentarios.push({ tarefaId, ...dto });
    return dto;
  }
  async comentarios(_ctx: ContextoTransacao, tarefaId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ComentarioTarefaDto>> {
    return paginar(this.d.comentarios.filter((c) => c.tarefaId === tarefaId).reverse().map(({ tarefaId: _t, ...c }) => c), pagina);
  }
  async registrarHoras(_ctx: ContextoTransacao, tarefaId: Id, usuarioId: Id, dados: { data: string; minutos: number; descricao: string | null }) {
    const id = this.d.f2.id();
    this.d.horas.push({ id, tarefaId, usuarioId, ...dados });
    return { id, usuario: this.d.f2.pessoa(usuarioId), ...dados };
  }
  async horas(_ctx: ContextoTransacao, tarefaId: Id) {
    return this.d.horas.filter((h) => h.tarefaId === tarefaId).map(({ tarefaId: _t, usuarioId, ...h }) => ({ ...h, usuario: this.d.f2.pessoa(usuarioId) }));
  }
  async excluirHoras(_ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<void> {
    remover(this.d.horas, (h) => h.id === id && h.tarefaId === tarefaId);
  }
  async anexos(ctx: ContextoTransacao, tarefaId: Id): Promise<AnexoInterno[]> {
    return this.d.f2.w05.w04.anexos
      .filter((a) => a.empresaId === ctx.empresaId && a.recurso_tipo === TipoConteudo.TAREFA && a.recurso_id === tarefaId && a.excluidoEm === null)
      .map((a) => this.d.anexo(a.id));
  }
}

export class RepositorioArquivosMemoria implements RepositorioArquivos {
  constructor(private readonly d: DadosOperacional) {}

  private versao(v: VersaoMemoria): VersaoRegistro {
    return { id: v.id, numero: v.numero, enviadoPor: this.d.f2.pessoa(v.enviadoPorId), restauradaDe: v.restauradaDe, criadoEm: v.criadoEm, anexo: this.d.anexo(v.anexoId) };
  }
  private arquivo(a: ArquivoMemoria): ArquivoRegistro {
    const { id, nome, pastaId, herda, permissoes, criadoEm, atualizadoEm } = a;
    return { id, nome, pastaId, herda, permissoes, criadoEm, atualizadoEm, criadoPor: this.d.f2.pessoa(a.criadoPorId), versao: this.versao(exigir(a.versoes.at(-1))) };
  }
  private obter(id: Id): ArquivoMemoria {
    return exigir(this.d.arquivos.find((a) => a.id === id));
  }
  private vivos(ctx: ContextoTransacao): ArquivoMemoria[] {
    return this.d.arquivos.filter((a) => a.empresaId === ctx.empresaId && a.excluidoEm === null);
  }

  async pastas(ctx: ContextoTransacao): Promise<PastaRegistro[]> {
    return this.d.pastas
      .filter((p) => p.empresaId === ctx.empresaId && p.excluidoEm === null)
      .map(({ empresaId: _e, excluidoEm: _x, criadoPorId, ...p }) => ({ ...p, criadoPor: this.d.f2.pessoa(criadoPorId) }));
  }
  async criarPasta(ctx: ContextoTransacao, d: { nome: string; pastaPaiId: Id | null; criadoPorId: Id }): Promise<Id> {
    const id = this.d.f2.id();
    this.d.pastas.push({ empresaId: ctx.empresaId, id, ...d, herda: true, permissoes: [], criadoEm: this.d.f2.agora(), excluidoEm: null });
    return id;
  }
  async atualizarPasta(_ctx: ContextoTransacao, id: Id, d: { nome: string; pastaPaiId: Id | null }): Promise<void> {
    Object.assign(exigir(this.d.pastas.find((p) => p.id === id)), d);
  }
  async permissoesPasta(_ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void> {
    Object.assign(exigir(this.d.pastas.find((p) => p.id === id)), { herda, permissoes: [...permissoes] });
  }

  async listar(ctx: ContextoTransacao, f: FiltroArquivos, o: { coluna: ColunaArquivo; direcao: 'asc' | 'desc' }, pagina: PaginacaoEntrada | null): Promise<PaginaRegistros<ArquivoRegistro>> {
    const { leitor } = f;
    const alcanca = (a: ArquivoMemoria): boolean =>
      leitor === null || a.criadoPorId === leitor.perfil.usuarioId || (a.herda ? leitor.pastasVisiveis.includes(a.pastaId) : maiorNivel(a.permissoes, leitor.perfil) !== null);
    const itens = this.vivos(ctx)
      .filter(alcanca)
      .filter((a) => (f.pastaId === undefined || a.pastaId === f.pastaId) && !f.foraDasPastas?.includes(a.pastaId))
      .filter((a) => f.busca === undefined || contem(`${a.nome} ${a.texto ?? ''}`, f.busca))
      .filter((a) => (f.autorId === undefined || a.criadoPorId === f.autorId) && (f.criadoDe === undefined || a.criadoEm >= f.criadoDe) && (f.criadoAntesDe === undefined || a.criadoEm < f.criadoAntesDe))
      .map((a) => this.arquivo(a))
      .filter((a) => f.tipo === undefined || categoriaDe(a.versao.anexo.mime_real) === f.tipo);
    const valor = (a: ArquivoRegistro): string | number =>
      ({ nome: a.nome.toLowerCase(), criado_em: a.criadoEm.getTime(), atualizado_em: a.atualizadoEm.getTime(), tamanho_bytes: a.versao.anexo.tamanho_bytes })[o.coluna];
    itens.sort((a, b) => (o.direcao === 'asc' ? 1 : -1) * comparar(valor(a), valor(b)) || a.id - b.id);
    return pagina === null ? { itens, total: itens.length } : paginar(itens, pagina);
  }
  async buscar(ctx: ContextoTransacao, id: Id): Promise<ArquivoRegistro | null> {
    const a = this.vivos(ctx).find((x) => x.id === id);
    return a ? this.arquivo(a) : null;
  }
  async buscarPorNome(ctx: ContextoTransacao, pastaId: Id, nome: string): Promise<ArquivoRegistro | null> {
    const a = this.vivos(ctx).find((x) => x.pastaId === pastaId && x.nome.toLowerCase() === nome.toLowerCase());
    return a ? this.arquivo(a) : null;
  }
  async criar(ctx: ContextoTransacao, d: { nome: string; pastaId: Id; criadoPorId: Id; anexoId: Id; texto: string | null }): Promise<Id> {
    const id = this.d.f2.id();
    const agora = this.d.f2.agora();
    const { anexoId, ...dados } = d;
    const versao = { id: this.d.f2.id(), numero: 1, anexoId, enviadoPorId: d.criadoPorId, restauradaDe: null, texto: d.texto, criadoEm: agora };
    this.d.arquivos.push({ empresaId: ctx.empresaId, id, ...dados, herda: true, permissoes: [], versoes: [versao], criadoEm: agora, atualizadoEm: agora, excluidoEm: null });
    return id;
  }
  async atualizar(_ctx: ContextoTransacao, id: Id, d: { nome: string; pastaId: Id }): Promise<void> {
    Object.assign(this.obter(id), d);
  }
  async permissoesArquivo(_ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void> {
    Object.assign(this.obter(id), { herda, permissoes: [...permissoes] });
  }
  async novaVersao(_ctx: ContextoTransacao, id: Id, v: NovaVersao): Promise<boolean> {
    const a = this.obter(id);
    if (a.versoes.length !== v.numero - 1) return false;
    a.versoes.push({ id: this.d.f2.id(), ...v, criadoEm: this.d.f2.agora() });
    a.texto = v.texto;
    return true;
  }
  async versoes(_ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro[]> {
    return this.obter(id).versoes.map((v) => this.versao(v)).reverse();
  }
  async beneficiariosExistem(ctx: ContextoTransacao, permissoes: readonly PermissaoArquivoDto[]): Promise<boolean> {
    const { usuarios } = this.d.f2.w05.w04.banco;
    return permissoes.every((p) => p.beneficiario !== BeneficiarioArquivo.USUARIO || usuarios.some((u) => u.id === p.beneficiario_id && u.empresaId === ctx.empresaId));
  }

  async registrarDownload(_ctx: ContextoTransacao, arquivoId: Id, versaoId: Id, usuarioId: Id): Promise<void> {
    this.d.downloads.push({ arquivoId, versaoId, usuarioId, criadoEm: this.d.f2.agora() });
  }
  async downloads(_ctx: ContextoTransacao, arquivoId: Id, pagina: PaginacaoEntrada) {
    const numero = (versaoId: Id): number => exigir(this.obter(arquivoId).versoes.find((v) => v.id === versaoId)).numero;
    const itens = this.d.downloads.filter((x) => x.arquivoId === arquivoId).reverse();
    return paginar(itens.map((x) => ({ usuario: this.d.f2.pessoa(x.usuarioId), versao: numero(x.versaoId), criado_em: x.criadoEm.toISOString() })), pagina);
  }
  async criarLink(ctx: ContextoTransacao, d: { arquivoId: Id; versaoId: Id; usuarioId: Id; tokenHash: string; expiraEm: Date }): Promise<void> {
    this.d.links.push({ empresaId: ctx.empresaId, id: this.d.f2.id(), ...d, usadoEm: null });
  }
  async buscarLink(ctx: ContextoTransacao, tokenHash: string) {
    const l = this.d.links.find((x) => x.empresaId === ctx.empresaId && x.tokenHash === tokenHash);
    if (!l) return null;
    const versaoNumero = exigir(this.obter(l.arquivoId).versoes.find((v) => v.id === l.versaoId)).numero;
    return { id: l.id, arquivoId: l.arquivoId, versaoNumero, usuarioId: l.usuarioId, expiraEm: l.expiraEm, revogadoEm: null };
  }
  async marcarLinkUsado(_ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    exigir(this.d.links.find((l) => l.id === id)).usadoEm = quando;
  }

  async excluirPastas(ctx: ContextoTransacao, ids: readonly Id[], quando: Date): Promise<void> {
    for (const a of this.vivos(ctx)) if (ids.includes(a.pastaId)) a.excluidoEm = quando;
    for (const p of this.d.pastas) if (ids.includes(p.id) && p.excluidoEm === null) p.excluidoEm = quando;
  }
  async excluirArquivo(_ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    this.obter(id).excluidoEm = quando;
  }
  async criarItemLixeira(ctx: ContextoTransacao, d: { tipo: TipoItemLixeira; itemId: Id; excluidoPorId: Id; expurgarEm: Date }): Promise<void> {
    this.d.lixeira.push({ empresaId: ctx.empresaId, id: this.d.f2.id(), ...d, restauradoEm: null });
  }
  private item(l: LixeiraMemoria): ItemLixeiraRegistro {
    const base = { id: l.id, tipo: l.tipo, itemId: l.itemId, excluidoPor: this.d.f2.pessoa(l.excluidoPorId), expurgarEm: l.expurgarEm };
    if (l.tipo === TipoItemLixeira.ARQUIVO) {
      const a = this.obter(l.itemId);
      return { ...base, nome: a.nome, pastaId: a.pastaId, excluidoEm: a.excluidoEm ?? this.d.f2.agora() };
    }
    const p = exigir(this.d.pastas.find((x) => x.id === l.itemId));
    return { ...base, nome: p.nome, pastaId: p.pastaPaiId, excluidoEm: p.excluidoEm ?? this.d.f2.agora() };
  }
  private naLixeira(ctx: ContextoTransacao): LixeiraMemoria[] {
    return this.d.lixeira.filter((l) => l.empresaId === ctx.empresaId && l.restauradoEm === null);
  }
  async lixeira(ctx: ContextoTransacao, excluidoPorId: Id | null, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ItemLixeiraRegistro>> {
    return paginar(this.naLixeira(ctx).filter((l) => excluidoPorId === null || l.excluidoPorId === excluidoPorId).reverse().map((l) => this.item(l)), pagina);
  }
  async buscarItemLixeira(ctx: ContextoTransacao, id: Id): Promise<ItemLixeiraRegistro | null> {
    const l = this.naLixeira(ctx).find((x) => x.id === id);
    return l ? this.item(l) : null;
  }
  /** Pastas e arquivos excluídos no mesmo instante do item. */
  private conjunto(item: ItemLixeiraRegistro): { pastas: PastaMemoria[]; arquivos: ArquivoMemoria[] } {
    if (item.tipo === TipoItemLixeira.ARQUIVO) return { pastas: [], arquivos: [this.obter(item.itemId)] };
    const junto = (x: { excluidoEm: Date | null }): boolean => x.excluidoEm?.getTime() === item.excluidoEm.getTime();
    const ids = [item.itemId];
    for (const id of ids) ids.push(...this.d.pastas.filter((p) => p.pastaPaiId === id && junto(p)).map((p) => p.id));
    return { pastas: this.d.pastas.filter((p) => ids.includes(p.id)), arquivos: this.d.arquivos.filter((a) => ids.includes(a.pastaId) && junto(a)) };
  }
  async restaurar(_ctx: ContextoTransacao, item: ItemLixeiraRegistro, quando: Date): Promise<void> {
    const { pastas, arquivos } = this.conjunto(item);
    for (const x of [...pastas, ...arquivos]) x.excluidoEm = null;
    exigir(this.d.lixeira.find((l) => l.id === item.id)).restauradoEm = quando;
  }
  async aExpurgar(ctx: ContextoTransacao, agora: Date, limite: number): Promise<ItemLixeiraRegistro[]> {
    return this.naLixeira(ctx).filter((l) => l.expurgarEm <= agora).slice(0, limite).map((l) => this.item(l));
  }
  async expurgar(_ctx: ContextoTransacao, item: ItemLixeiraRegistro): Promise<{ id: Id; chave: string }[]> {
    const { arquivos } = this.conjunto(item);
    for (const a of arquivos) a.texto = null;
    remover(this.d.lixeira, (l) => l.id === item.id);
    const ids = new Set(arquivos.flatMap((a) => a.versoes.map((v) => v.anexoId)));
    return this.d.f2.w05.w04.anexos.filter((a) => ids.has(a.id) && a.excluidoEm === null).map((a) => ({ id: a.id, chave: a.chave }));
  }
}
