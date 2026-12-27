import type { Id, PaginacaoEntrada, ReferenciaDto, RegistroSorteio, RegraVisibilidade, SituacaoEvento, SituacaoParticipacaoEvento, StatusSorteio } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResumoPublicavel } from '../comum/servicoPublicavel.js';

export interface DadosEvento {
  inicioEm: Date;
  terminoEm: Date;
  local: string;
  online: boolean;
  vagas: number | null;
  permiteFotos: boolean;
}

export interface EventoRegistro extends ResumoPublicavel, DadosEvento {
  /** Id interno (`eventos.id`); o público é o do conteúdo. */
  eventoId: Id;
  confirmados: number;
  emEspera: number;
  minhaSituacao: SituacaoParticipacaoEvento | null;
  minhaPosicaoEspera: number | null;
}

interface FiltroPublicavel extends PaginacaoEntrada {
  leitor: PerfilVisibilidade | null;
  usuarioId: Id;
  agora: Date;
  busca?: string | undefined;
}

export interface FiltroEventos extends FiltroPublicavel {
  situacao?: SituacaoEvento | undefined;
  /** Eventos que tocam o intervalo [de, ate). */
  intervalo?: { de: Date; ate: Date } | undefined;
  categoriaId?: Id | undefined;
  /** RESPONDIDOS = confirmados ou em espera pelo usuário. */
  participacao?: 'RESPONDIDOS' | 'SEM_RESPOSTA' | undefined;
}

export interface ParticipanteRegistro {
  usuario: ReferenciaDto;
  situacao: SituacaoParticipacaoEvento;
  posicaoEspera: number | null;
  respondidoEm: Date;
}

export interface RepositorioEventos {
  categoriaValida(ctx: ContextoTransacao, categoriaId: Id): Promise<boolean>;
  criar(ctx: ContextoTransacao, conteudoId: Id, dados: DadosEvento): Promise<Id>;
  atualizar(ctx: ContextoTransacao, eventoId: Id, dados: DadosEvento): Promise<void>;
  buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<EventoRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroEventos): Promise<PaginaRegistros<EventoRegistro>>;
  /** Serializa respostas concorrentes: vagas e fila são decididas com a linha travada. */
  travar(ctx: ContextoTransacao, conteudoId: Id): Promise<void>;
  /** Grava a resposta; LISTA_ESPERA entra no fim da fila. */
  responder(ctx: ContextoTransacao, eventoId: Id, usuarioId: Id, situacao: SituacaoParticipacaoEvento, quando: Date): Promise<void>;
  /** Lista de espera na ordem de promoção. */
  fila(ctx: ContextoTransacao, eventoId: Id): Promise<Id[]>;
  confirmados(ctx: ContextoTransacao, eventoId: Id): Promise<Id[]>;
  participantes(ctx: ContextoTransacao, eventoId: Id, situacao: SituacaoParticipacaoEvento, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ParticipanteRegistro>>;
  iniciandoEntre(ctx: ContextoTransacao, de: Date, ate: Date): Promise<{ id: Id; titulo: string; inicioEm: Date; confirmados: Id[] }[]>;
}

export interface DadosSorteio {
  /** Id interno do evento vinculado. */
  eventoId: Id | null;
  inscricoesAte: Date;
  sorteioEm: Date;
}

export interface DadosPremio {
  nome: string;
  descricao: string | null;
  quantidade: number;
}

export interface PremioRegistro extends DadosPremio {
  id: Id;
  ordem: number;
}

export interface SorteioRegistro extends ResumoPublicavel {
  sorteioId: Id;
  /** Id público do evento vinculado. */
  eventoId: Id | null;
  inscricoesAte: Date;
  sorteioEm: Date;
  status: StatusSorteio;
  premios: PremioRegistro[];
  totalInscritos: number;
  inscrito: boolean;
  premioGanho: string | null;
}

export interface FiltroSorteios extends FiltroPublicavel {
  /** ENCERRADO = aberto com prazo vencido (não há job de virada). */
  status?: StatusSorteio | undefined;
  eventoId?: Id | undefined;
  inscrito?: boolean | undefined;
}

export interface ApuracaoSorteio {
  executadoEm: Date;
  algoritmo: string;
  inscritosHash: string;
  inscritosCongelados: Id[];
  registro: RegistroSorteio;
}

export interface ResultadoRegistro extends ApuracaoSorteio {
  executadoPor: ReferenciaDto;
  ganhadores: { premioId: Id; premioNome: string; unidadePremio: number; usuario: ReferenciaDto | null }[];
}

export interface RepositorioSorteios {
  criar(ctx: ContextoTransacao, conteudoId: Id, dados: DadosSorteio, premios: readonly DadosPremio[]): Promise<void>;
  /** `premios` nulo mantém os atuais. */
  atualizar(ctx: ContextoTransacao, sorteioId: Id, dados: DadosSorteio, premios: readonly DadosPremio[] | null): Promise<void>;
  buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<SorteioRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroSorteios): Promise<PaginaRegistros<SorteioRegistro>>;
  travar(ctx: ContextoTransacao, conteudoId: Id): Promise<void>;
  /** `false` se o usuário já estava inscrito (RN-EVE-02). */
  inscrever(ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id): Promise<boolean>;
  cancelarInscricao(ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id): Promise<boolean>;
  inscritos(ctx: ContextoTransacao, sorteioId: Id): Promise<Id[]>;
  definirStatus(ctx: ContextoTransacao, sorteioId: Id, status: StatusSorteio): Promise<void>;
  /** Append-only: resultado e ganhadores derivados do registro de auditoria. */
  gravarResultado(ctx: ContextoTransacao, sorteioId: Id, executadoPorId: Id, apuracao: ApuracaoSorteio): Promise<void>;
  resultado(ctx: ContextoTransacao, sorteioId: Id): Promise<ResultadoRegistro | null>;
  /** Abertos cuja data de sorteio já passou. */
  aExecutar(ctx: ContextoTransacao, agora: Date): Promise<{ id: Id; titulo: string; autorId: Id }[]>;
}

/** Linha do tempo (RF-EVE-12): idempotente por `chave`. */
export interface DivulgadorFeed {
  divulgar(ctx: ContextoTransacao, p: { chave: string; autorId: Id; texto: string; imagemChave: string | null; regra: RegraVisibilidade }): Promise<void>;
}
