import type {
  AtividadeAreaDto,
  ChecklistDto,
  ComentarioTarefaDto,
  Id,
  ListarAreasTarefaQuery,
  PaginacaoEntrada,
  PrioridadeTarefa,
  Recorrencia,
  ReferenciaDto,
  RegistroHorasDto,
  SituacaoTarefa,
  StatusAreaTarefa,
  TipoAreaTarefa,
  TipoAtividadeArea,
  TotaisAreaTarefaDto,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { AnexoInterno } from '../comum/ports.js';

/** Datas de calendário (`entregaEm`, `inicioEm`…) trafegam como AAAA-MM-DD. */
export interface DadosArea {
  tipo: TipoAreaTarefa;
  nome: string;
  descricao: string | null;
  responsavelId: Id;
  status: StatusAreaTarefa;
  inicioEm: string | null;
  terminoEm: string | null;
  horasEstimadas: number | null;
}

export interface AreaRegistro extends Omit<DadosArea, 'responsavelId'> {
  id: Id;
  responsavel: ReferenciaDto;
  participantes: ReferenciaDto[];
}

export interface TotaisArea extends TotaisAreaTarefaDto {
  minutosExecutados: number;
}

export interface NovaAtividade {
  areaId: Id;
  tarefaId: Id | null;
  atorId: Id | null;
  tipo: TipoAtividadeArea;
  detalhe: string | null;
}

export interface DadosTarefa {
  titulo: string;
  descricaoHtml: string | null;
  areaId: Id | null;
  responsavelId: Id | null;
  prioridade: PrioridadeTarefa;
  estimativaMinutos: number | null;
  entregaEm: string | null;
  etiquetas: string[];
  bloquearAnexos: boolean;
  recorrencia: Recorrencia | null;
}

export interface TarefaRegistro {
  id: Id;
  titulo: string;
  area: ReferenciaDto | null;
  criador: ReferenciaDto;
  responsavel: ReferenciaDto | null;
  prioridade: PrioridadeTarefa;
  situacao: SituacaoTarefa;
  estimativaMinutos: number | null;
  minutosExecutados: number;
  entregaEm: string | null;
  etiquetas: string[];
  recorrencia: Recorrencia | null;
  ordem: number;
  concluidaEm: Date | null;
  criadoEm: Date;
}

export interface SubtarefaRegistro {
  id: Id;
  titulo: string;
  responsavel: ReferenciaDto | null;
  concluidaEm: Date | null;
  ordem: number;
}

export interface TarefaCompleta extends TarefaRegistro {
  descricaoHtml: string | null;
  bloquearAnexos: boolean;
  areaCompleta: AreaRegistro | null;
  subtarefas: SubtarefaRegistro[];
  checklists: ChecklistDto[];
}

export interface FiltroTarefas {
  /** `null` = todas da empresa; senão, só as que este usuário pode ver (RN-TAR-02). */
  visivelPara: Id | null;
  /** Criador ou responsável. */
  envolvidoId?: Id | undefined;
  criadorId?: Id | undefined;
  responsavelId?: Id | undefined;
  /** Criadas para outra pessoa ou ainda sem responsável. */
  foraDe?: Id | undefined;
  semResponsavel?: boolean | undefined;
  /** `null` = só tarefas sem área. */
  areaId?: Id | null | undefined;
  situacoes?: readonly SituacaoTarefa[] | undefined;
  prioridade?: PrioridadeTarefa | undefined;
  etiqueta?: string | undefined;
  busca?: string | undefined;
  /** Inclusive. */
  entregaDe?: string | undefined;
  /** Inclusive. */
  entregaAte?: string | undefined;
}

export type ColunaTarefa = 'criado_em' | 'entrega_em' | 'titulo' | 'prioridade' | 'situacao' | 'ordem';
export interface OrdemTarefas {
  coluna: ColunaTarefa;
  direcao: Direcao;
}

export interface DadosSubtarefa {
  titulo: string;
  responsavelId: Id | null;
  concluidaEm: Date | null;
}

export interface DadosChecklist {
  titulo: string;
  itens: { id: Id | null; texto: string; concluidoEm: Date | null }[];
}

export interface RepositorioTarefas {
  /** `participanteId` nulo = todas. */
  listarAreas(ctx: ContextoTransacao, filtro: ListarAreasTarefaQuery & { participanteId: Id | null }): Promise<PaginaRegistros<AreaRegistro>>;
  buscarArea(ctx: ContextoTransacao, id: Id): Promise<AreaRegistro | null>;
  /** Substitui também a lista de participantes. */
  salvarArea(ctx: ContextoTransacao, id: Id | null, dados: DadosArea, participantesIds: readonly Id[]): Promise<Id>;
  totaisAreas(ctx: ContextoTransacao, areasIds: readonly Id[], hoje: string): Promise<Map<Id, TotaisArea>>;
  registrarAtividade(ctx: ContextoTransacao, atividade: NovaAtividade): Promise<void>;
  atividades(ctx: ContextoTransacao, areaId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<AtividadeAreaDto>>;

  criar(ctx: ContextoTransacao, dados: DadosTarefa, criadorId: Id, origemId: Id | null): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosTarefa): Promise<void>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<TarefaCompleta | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroTarefas, ordem: OrdemTarefas, pagina: PaginacaoEntrada): Promise<PaginaRegistros<TarefaRegistro>>;
  contar(ctx: ContextoTransacao, filtro: FiltroTarefas): Promise<number>;
  porSituacao(ctx: ContextoTransacao, filtro: FiltroTarefas): Promise<Map<SituacaoTarefa, number>>;
  porPrioridade(ctx: ContextoTransacao, filtro: FiltroTarefas): Promise<Map<PrioridadeTarefa, number>>;
  /** Só altera se ainda estiver em `de`. */
  mudarSituacao(ctx: ContextoTransacao, id: Id, de: SituacaoTarefa, para: SituacaoTarefa, quando: Date): Promise<boolean>;
  /** Só altera se o responsável ainda for `de`. */
  atribuir(ctx: ContextoTransacao, id: Id, de: Id | null, para: Id | null): Promise<boolean>;
  /** Grava a posição de cada tarefa conforme a ordem recebida. */
  reordenar(ctx: ContextoTransacao, ids: readonly Id[]): Promise<void>;
  /** Já existe a próxima ocorrência gerada a partir desta tarefa? */
  temSeguinte(ctx: ContextoTransacao, id: Id): Promise<boolean>;

  /** `id` nulo cria; inexistente na tarefa devolve `false`. */
  salvarSubtarefa(ctx: ContextoTransacao, tarefaId: Id, id: Id | null, dados: DadosSubtarefa): Promise<boolean>;
  excluirSubtarefa(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean>;
  salvarChecklist(ctx: ContextoTransacao, tarefaId: Id, id: Id | null, dados: DadosChecklist): Promise<boolean>;
  excluirChecklist(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<boolean>;

  comentar(ctx: ContextoTransacao, tarefaId: Id, autorId: Id, texto: string): Promise<ComentarioTarefaDto>;
  comentarios(ctx: ContextoTransacao, tarefaId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ComentarioTarefaDto>>;
  registrarHoras(ctx: ContextoTransacao, tarefaId: Id, usuarioId: Id, dados: { data: string; minutos: number; descricao: string | null }): Promise<RegistroHorasDto>;
  horas(ctx: ContextoTransacao, tarefaId: Id): Promise<RegistroHorasDto[]>;
  excluirHoras(ctx: ContextoTransacao, tarefaId: Id, id: Id): Promise<void>;
  anexos(ctx: ContextoTransacao, tarefaId: Id): Promise<AnexoInterno[]>;
}
