import type { Id, PaginacaoEntrada, Recorrencia, ReferenciaDto, SalvarTipoRecursoEntrada, StatusReserva } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface TipoRecursoRegistro extends SalvarTipoRecursoEntrada {
  id: Id;
}

export interface DadosRecurso {
  tipoId: Id;
  unidadeId: Id | null;
  nome: string;
  descricao: string | null;
  regrasUso: string | null;
  fotoChave: string | null;
  aberturaMinutos: number;
  fechamentoMinutos: number;
  intervaloMinutos: number;
  diasSemana: number[];
  antecedenciaMinimaMinutos: number;
  antecedenciaMaximaDias: number | null;
  ativo: boolean;
  responsaveisIds: Id[];
}

export interface RecursoRegistro extends Omit<DadosRecurso, 'tipoId' | 'unidadeId' | 'responsaveisIds'> {
  id: Id;
  tipo: TipoRecursoRegistro;
  unidade: ReferenciaDto | null;
  /** Fuso da unidade do recurso; sem unidade, o padrão do sistema. */
  fuso: string;
  responsaveis: ReferenciaDto[];
}

export interface PeriodoReserva {
  inicioEm: Date;
  fimEm: Date;
}

/** Horário que bloqueia o recurso (AGUARDANDO, APROVADA ou UTILIZADA). */
export interface OcupacaoRecurso extends PeriodoReserva {
  recursoId: Id;
  reservaId: Id;
  solicitante: ReferenciaDto;
  status: StatusReserva;
  finalidade: string;
  observacoes: string | null;
}

export interface NovaReserva {
  recursoId: Id;
  solicitanteId: Id;
  finalidade: string;
  observacoes: string | null;
  anexoId: Id | null;
  status: StatusReserva;
  expiraEm: Date | null;
  serieId: string | null;
  recorrencia: Recorrencia | null;
  /** Em ordem crescente: reduz impasses entre confirmações simultâneas. */
  horarios: PeriodoReserva[];
}

export interface RetiradaRegistro {
  retiradoPor: ReferenciaDto;
  retiradoEm: Date;
  estadoRetirada: string | null;
  quilometragemRetirada: number | null;
  recebidoPor: ReferenciaDto | null;
  devolvidoEm: Date | null;
  estadoDevolucao: string | null;
  quilometragemDevolucao: number | null;
}

export interface ReservaRegistro extends Omit<NovaReserva, 'recursoId' | 'solicitanteId' | 'recorrencia'> {
  id: Id;
  recurso: ReferenciaDto;
  tipo: ReferenciaDto;
  local: string | null;
  controlaRetirada: boolean;
  responsaveisIds: Id[];
  solicitante: ReferenciaDto;
  decididoPor: ReferenciaDto | null;
  decididoEm: Date | null;
  motivoDecisao: string | null;
  canceladaEm: Date | null;
  retirada: RetiradaRegistro | null;
  criadoEm: Date;
}

export interface FiltroRecursos {
  tipoId?: Id | undefined;
  unidadeId?: Id | undefined;
  busca?: string | undefined;
  incluirInativos: boolean;
}

export interface FiltroReservas extends PaginacaoEntrada {
  solicitanteId?: Id | undefined;
  /** Só recursos sob responsabilidade deste usuário. */
  responsavelId?: Id | undefined;
  recursoId?: Id | undefined;
  tipoId?: Id | undefined;
  status?: StatusReserva | undefined;
  /** Reservas com algum horário iniciado em [de, ate). */
  de?: Date | undefined;
  ate?: Date | undefined;
  direcao: Direcao;
}

export interface MudancaReserva {
  status: StatusReserva;
  decididoPorId?: Id;
  decididoEm?: Date;
  motivoDecisao?: string | null;
  canceladaEm?: Date;
}

export interface MovimentoRecurso {
  usuarioId: Id;
  quando: Date;
  estado: string | null;
  quilometragem: number | null;
}

export interface RepositorioReservas {
  listarTipos(ctx: ContextoTransacao): Promise<TipoRecursoRegistro[]>;
  /** `id` nulo cria; id inexistente devolve `null`. */
  salvarTipo(ctx: ContextoTransacao, id: Id | null, dados: SalvarTipoRecursoEntrada): Promise<Id | null>;
  excluirTipo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean>;

  listarRecursos(ctx: ContextoTransacao, filtro: FiltroRecursos): Promise<RecursoRegistro[]>;
  buscarRecurso(ctx: ContextoTransacao, id: Id): Promise<RecursoRegistro | null>;
  salvarRecurso(ctx: ContextoTransacao, id: Id | null, dados: DadosRecurso): Promise<Id>;
  excluirRecurso(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  /** Horários ocupados que tocam [de, ate). */
  ocupacoes(ctx: ContextoTransacao, recursosIds: readonly Id[], de: Date, ate: Date): Promise<OcupacaoRecurso[]>;
  /** RN-RES-01: horário já ocupado viola a constraint de exclusão e desfaz a transação. */
  criarReserva(ctx: ContextoTransacao, nova: NovaReserva): Promise<Id>;
  buscarReserva(ctx: ContextoTransacao, id: Id): Promise<ReservaRegistro | null>;
  listarReservas(ctx: ContextoTransacao, filtro: FiltroReservas): Promise<PaginaRegistros<ReservaRegistro>>;
  daSerie(ctx: ContextoTransacao, serieId: string): Promise<ReservaRegistro[]>;
  totaisPorStatus(ctx: ContextoTransacao, solicitanteId: Id): Promise<{ status: StatusReserva; total: number }[]>;
  /** AGUARDANDO ou APROVADA ainda não terminadas. */
  contarVigentes(ctx: ContextoTransacao, solicitanteId: Id, agora: Date): Promise<number>;
  /** Só altera se a reserva ainda estiver em `de`; `false` = outra pessoa chegou antes. */
  mudarStatus(ctx: ContextoTransacao, id: Id, de: StatusReserva, mudanca: MudancaReserva): Promise<boolean>;
  registrarRetirada(ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void>;
  registrarDevolucao(ctx: ContextoTransacao, reservaId: Id, m: MovimentoRecurso): Promise<void>;
  /** AGUARDANDO com `expira_em` até o instante. */
  aExpirar(ctx: ContextoTransacao, ate: Date, limite: number): Promise<ReservaRegistro[]>;
  /** APROVADA já terminada, de recurso sem controle de retirada. */
  aConcluir(ctx: ContextoTransacao, agora: Date, limite: number): Promise<Id[]>;
}
