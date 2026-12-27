import type {
  AcaoTramite,
  CaixaRequisicao,
  CampoFluxoEntrada,
  CampoFormularioDto,
  DelegacaoDto,
  EtapaFluxoDto,
  EtapaFluxoEntrada,
  EtiquetaRequisicaoDto,
  FeriadoDto,
  Id,
  PaginacaoEntrada,
  RegraVisibilidade,
  SalvarAreaFluxoEntrada,
  SalvarEtiquetaRequisicaoEntrada,
  SensibilidadeFluxo,
  SituacaoListaRequisicao,
  StatusRequisicao,
  StatusVersaoFluxo,
  TipoResponsavelEtapa,
  ValorResposta,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { AnexoInterno } from '../comum/ports.js';

export interface Referencia {
  id: Id;
  nome: string;
}

// ------------------------------------------------------------------ fluxos
export interface AreaRegistro extends Referencia {
  descricao: string | null;
  icone: string;
  ordem: number;
}

export interface FluxoRegistro extends Referencia {
  area: Referencia;
  gestor: Referencia;
  descricao: string | null;
  sensibilidade: SensibilidadeFluxo;
  permiteAnexos: boolean;
  ativo: boolean;
  regra: RegraVisibilidade;
  publicada: { id: Id; numero: number } | null;
  rascunho: { id: Id; numero: number } | null;
}

export interface DadosFluxo {
  areaId: Id;
  gestorId: Id;
  nome: string;
  descricao: string | null;
  sensibilidade: SensibilidadeFluxo;
  permiteAnexos: boolean;
  ativo: boolean;
  regra: RegraVisibilidade;
}

export interface VersaoResumo {
  id: Id;
  fluxoId: Id;
  numero: number;
  status: StatusVersaoFluxo;
  criadoEm: Date;
  publicadaEm: Date | null;
  publicadaPor: Referencia | null;
}

/** Etapas e campos em ordem crescente. */
export interface VersaoRegistro extends VersaoResumo {
  etapas: EtapaFluxoDto[];
  campos: CampoFormularioDto[];
}

export interface DefinicaoFluxo {
  etapas: readonly EtapaFluxoEntrada[];
  campos: readonly CampoFluxoEntrada[];
}

export interface RepositorioFluxos {
  listarAreas(ctx: ContextoTransacao): Promise<AreaRegistro[]>;
  /** `id` nulo cria. */
  salvarArea(ctx: ContextoTransacao, id: Id | null, dados: SalvarAreaFluxoEntrada): Promise<Id>;
  excluirArea(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void>;
  /** Fluxos não excluídos, por nome. */
  listarFluxos(ctx: ContextoTransacao): Promise<FluxoRegistro[]>;
  buscarFluxo(ctx: ContextoTransacao, id: Id): Promise<FluxoRegistro | null>;
  salvarFluxo(ctx: ContextoTransacao, id: Id | null, dados: DadosFluxo): Promise<Id>;
  excluirFluxo(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void>;
  /** `abertas`: só rascunhos, em andamento e devolvidas. */
  temRequisicoes(ctx: ContextoTransacao, fluxoId: Id, abertas: boolean): Promise<boolean>;
  listarVersoes(ctx: ContextoTransacao, fluxoId: Id): Promise<VersaoResumo[]>;
  buscarVersao(ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro | null>;
  /** Cria o rascunho com o próximo número ou substitui a definição do existente. Nunca altera versão publicada. */
  salvarRascunho(ctx: ContextoTransacao, fluxoId: Id, autorId: Id, definicao: DefinicaoFluxo): Promise<Id>;
  /** Torna o rascunho a versão vigente e marca a anterior como SUBSTITUIDA. */
  publicar(ctx: ContextoTransacao, fluxoId: Id, versaoId: Id, autorId: Id, agora: Date): Promise<void>;
}

// ------------------------------------------------------------------ requisições
export interface EtapaAtual extends Referencia {
  ordem: number;
  tipo: TipoResponsavelEtapa;
  segmentoId: Id | null;
  cargoId: Id | null;
  /** Nome do grupo ou cargo. */
  nomeResponsavel: string | null;
}

export interface RequisicaoRegistro {
  id: Id;
  numero: number;
  titulo: string;
  fluxo: Referencia & { gestorId: Id; sensibilidade: SensibilidadeFluxo; permiteAnexos: boolean };
  versao: { id: Id; numero: number };
  solicitante: Referencia;
  status: StatusRequisicao;
  observacoesHtml: string | null;
  observacoesCifradas: string | null;
  etapaAtual: EtapaAtual | null;
  responsavelAtual: Referencia | null;
  prazoEm: Date | null;
  pausadoEm: Date | null;
  enviadaEm: Date | null;
  ultimaMovimentacaoEm: Date;
  concluidaEm: Date | null;
  arquivadaEm: Date | null;
  criadoEm: Date;
}

export interface NovaRequisicao {
  fluxoId: Id;
  versaoId: Id;
  solicitanteId: Id;
  titulo: string;
  agora: Date;
}

export interface AlteracaoRequisicao {
  titulo?: string;
  observacoesHtml?: string | null;
  observacoesCifradas?: string | null;
  status?: StatusRequisicao;
  etapaAtualId?: Id | null;
  responsavelAtualId?: Id | null;
  prazoEm?: Date | null;
  pausadoEm?: Date | null;
  enviadaEm?: Date;
  ultimaMovimentacaoEm?: Date;
  concluidaEm?: Date;
  arquivadaEm?: Date;
}

/** Exatamente um de `valor` e `cifrado`. */
export interface RespostaGravada {
  campoId: Id;
  valor: ValorResposta | null;
  cifrado: string | null;
}

export interface NovoTramite {
  requisicaoId: Id;
  etapaId: Id | null;
  acao: AcaoTramite;
  /** Nulo = sistema. */
  atorId: Id | null;
  delegadoDeId?: Id | null;
  encaminhadoParaId?: Id | null;
  justificativa?: string | null;
  justificativaCifrada?: string | null;
  criadoEm: Date;
}

export interface TramiteRegistro {
  id: Id;
  requisicaoId: Id;
  etapa: Referencia | null;
  acao: AcaoTramite;
  ator: Referencia | null;
  delegadoDe: Referencia | null;
  encaminhadoPara: Referencia | null;
  justificativa: string | null;
  justificativaCifrada: string | null;
  criadoEm: Date;
}

/** Em nome de quem o ator decide: ele mesmo ou quem lhe delegou (RF-REQ-22). */
export interface Identidade {
  usuarioId: Id;
  cargoId: Id | null;
  segmentoIds: readonly Id[];
  /** Restringe a delegação a um fluxo; nulo = todos. */
  fluxoId: Id | null;
}

export interface AcessoRequisicoes {
  usuarioId: Id;
  /** A primeira é o próprio ator. */
  identidades: readonly Identidade[];
  /** GERENCIAR em REQ: vê os fluxos não sensíveis (RN-REQ-04). */
  administra: boolean;
  agora: Date;
}

export type ColunaRequisicao = 'numero' | 'titulo' | 'criado_em' | 'ultima_movimentacao_em' | 'prazo_em';

export interface FiltroRequisicoes extends PaginacaoEntrada {
  caixa: CaixaRequisicao;
  situacao: SituacaoListaRequisicao;
  status?: StatusRequisicao | undefined;
  fluxoId?: Id | undefined;
  etiquetaId?: Id | undefined;
  /** Em aberto e sem movimentação desde este instante. */
  paradaDesde?: Date | undefined;
  busca?: string | undefined;
  ordenarPor: ColunaRequisicao;
  direcao: Direcao;
}

export interface ContagemFluxo {
  fluxo: Referencia;
  total: number;
  emAndamento: number;
}

export interface PeriodoFluxo {
  fluxoId: Id;
  de: Date;
  /** Exclusivo. */
  ate: Date;
}

export interface DelegacaoRegistro extends Omit<DelegacaoDto, 'inicio_em' | 'fim_em' | 'revogada_em'> {
  inicioEm: Date;
  fimEm: Date;
  revogadaEm: Date | null;
}

export interface NovaDelegacao {
  deleganteId: Id;
  delegadoId: Id;
  fluxoId: Id | null;
  inicioEm: Date;
  fimEm: Date;
  motivo: string | null;
}

export interface DadosSolicitante extends Referencia {
  superiorId: Id | null;
  unidadeId: Id | null;
  fuso: string | null;
}

export interface RepositorioRequisicoes {
  criar(ctx: ContextoTransacao, dados: NovaRequisicao): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: AlteracaoRequisicao): Promise<void>;
  /** `travar` serializa decisões simultâneas sobre a mesma requisição. */
  buscar(ctx: ContextoTransacao, id: Id, travar?: boolean): Promise<RequisicaoRegistro | null>;
  listar(ctx: ContextoTransacao, acesso: AcessoRequisicoes, filtro: FiltroRequisicoes): Promise<PaginaRegistros<RequisicaoRegistro>>;
  contarPorFluxo(ctx: ContextoTransacao, acesso: AcessoRequisicoes, caixa: CaixaRequisicao): Promise<ContagemFluxo[]>;
  substituirRespostas(ctx: ContextoTransacao, id: Id, respostas: readonly RespostaGravada[]): Promise<void>;
  respostas(ctx: ContextoTransacao, ids: readonly Id[]): Promise<(RespostaGravada & { requisicaoId: Id; chave: string })[]>;
  registrarTramite(ctx: ContextoTransacao, dados: NovoTramite): Promise<void>;
  /** Em ordem cronológica. */
  tramites(ctx: ContextoTransacao, ids: readonly Id[]): Promise<TramiteRegistro[]>;
  etapasDasVersoes(ctx: ContextoTransacao, versaoIds: readonly Id[]): Promise<(Referencia & { versaoId: Id; ordem: number })[]>;
  anexos(ctx: ContextoTransacao, id: Id): Promise<AnexoInterno[]>;
  solicitante(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosSolicitante | null>;

  // Prazos (RF-REQ-20)
  /** Em andamento, com prazo vencido e ainda não escalonadas para este prazo. */
  vencidasSemEscalonar(ctx: ContextoTransacao, agora: Date, limite: number): Promise<RequisicaoRegistro[]>;
  /** Em andamento com prazo em (agora, limite], ou em aberto sem movimentação desde `paradaDesde`. */
  aLembrar(ctx: ContextoTransacao, agora: Date, limite: Date, paradaDesde: Date): Promise<RequisicaoRegistro[]>;

  // Relatórios: enviadas no período
  enviadasNoPeriodo(ctx: ContextoTransacao, periodo: PeriodoFluxo, paginacao?: PaginacaoEntrada): Promise<PaginaRegistros<RequisicaoRegistro>>;

  // Etiquetas pessoais
  listarEtiquetas(ctx: ContextoTransacao, usuarioId: Id): Promise<EtiquetaRequisicaoDto[]>;
  salvarEtiqueta(ctx: ContextoTransacao, usuarioId: Id, id: Id | null, dados: SalvarEtiquetaRequisicaoEntrada): Promise<Id>;
  excluirEtiqueta(ctx: ContextoTransacao, id: Id): Promise<void>;
  /** Substitui só as etiquetas do próprio usuário. */
  etiquetar(ctx: ContextoTransacao, usuarioId: Id, requisicaoId: Id, etiquetaIds: readonly Id[]): Promise<void>;
  etiquetasDe(ctx: ContextoTransacao, usuarioId: Id, ids: readonly Id[]): Promise<(EtiquetaRequisicaoDto & { requisicaoId: Id })[]>;

  // Delegações
  criarDelegacao(ctx: ContextoTransacao, dados: NovaDelegacao): Promise<Id>;
  /** Dadas e recebidas pelo usuário, mais recentes primeiro. */
  listarDelegacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<DelegacaoRegistro[]>;
  revogarDelegacao(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void>;
  /** Vigentes em `agora` em que o usuário é delegante ou delegado. */
  delegacoesVigentes(ctx: ContextoTransacao, de: { delegadoId: Id } | { deleganteIds: readonly Id[] }, agora: Date): Promise<DelegacaoRegistro[]>;
}

// ------------------------------------------------------------------ integrações
/** Feriados da empresa e da unidade (implementado pela agenda). */
export interface FonteFeriados {
  listarFeriados(ctx: ContextoTransacao, unidadeId: Id | null): Promise<FeriadoDto[]>;
}

/** Evento de domínio sem título nem respostas; o consumidor busca o que puder ver. */
export interface RequisicaoConcluida {
  requisicaoId: Id;
  numero: number;
  fluxoId: Id;
  solicitanteId: Id;
  concluidaEm: Date;
}

/** RF-API-06: chamado na mesma transação da conclusão. */
export interface PublicadorEventosRequisicao {
  concluida(ctx: ContextoTransacao, evento: RequisicaoConcluida): Promise<void>;
}

/** Até a Wave 06 implementar os webhooks, o evento não tem consumidor. */
export class PublicadorEventosNulo implements PublicadorEventosRequisicao {
  concluida(): Promise<void> {
    return Promise.resolve();
  }
}
