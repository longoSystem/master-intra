import type { FiltroEnquetes, Id, PaginacaoEntrada, TipoEnquete } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';

export interface OpcaoRegistro {
  id: Id;
  texto: string;
  ordem: number;
  correta: boolean;
}

export interface PerguntaRegistro {
  id: Id;
  texto: string;
  ordem: number;
  opcoes: OpcaoRegistro[];
}

export interface PerguntaDados {
  texto: string;
  opcoes: { texto: string; correta: boolean }[];
}

/** Configuração da enquete (o id público é o id do conteúdo ENQUETE). */
export interface ConfiguracaoEnquete {
  tipo: TipoEnquete;
  anonima: boolean;
  multiplaEscolha: boolean;
  inicioEm: Date;
  fimEm: Date | null;
  resultadoVisivel: boolean;
  publicacaoId: Id | null;
}

export interface EnqueteRegistro extends ConfiguracaoEnquete {
  conteudoId: Id;
  perguntas: PerguntaRegistro[];
}

export type ColunaOrdenacaoEnquete = 'inicio_em' | 'fim_em' | 'titulo' | 'criado_em';

export interface FiltroListagemEnquetes extends PaginacaoEntrada {
  /** Leitor comum: só iniciadas e visíveis (RN-GER-02). `null`: visão de gestão. */
  leitor: PerfilVisibilidade | null;
  agora: Date;
  filtro: FiltroEnquetes;
  autorId?: Id | undefined;
  tipo?: TipoEnquete | undefined;
  busca?: string | undefined;
  publicacaoId?: Id | undefined;
  ordenarPor: ColunaOrdenacaoEnquete;
  direcao: Direcao;
}

/** Voto de enquete IDENTIFICADA (em anônima `usuario_id` é NULL e nada é devolvido — LAC-12). */
export interface VotoIdentificado {
  usuarioId: Id;
  nome: string;
  departamento: { id: Id; nome: string } | null;
  opcaoId: Id;
}

export interface ParticipacaoRegistro {
  usuarioId: Id;
  nome: string;
  participouEm: Date;
}

/** Persistência de enquetes/quiz: participação e votos SEM vínculo quando anônima (CA-05). */
export interface RepositorioEnquetes {
  criar(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete, perguntas: readonly PerguntaDados[]): Promise<void>;
  atualizarConfiguracao(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete): Promise<void>;
  /** Só antes do primeiro voto (RN-ENQ-02). */
  substituirPerguntas(ctx: ContextoTransacao, conteudoId: Id, perguntas: readonly PerguntaDados[]): Promise<void>;
  buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<EnqueteRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroListagemEnquetes): Promise<PaginaRegistros<Id>>;
  participouEm(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<Date | null>;
  participadas(ctx: ContextoTransacao, conteudoIds: readonly Id[], usuarioId: Id): Promise<Set<Id>>;
  totaisParticipantes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>>;
  /**
   * Mesma transação: participação (único por usuário → P2002/409) + votos.
   * Anônima: votos com `usuario_id` NULL, uuid aleatório e sem data (LAC-12).
   */
  registrarVoto(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, opcaoIds: readonly Id[], anonima: boolean, quando: Date): Promise<void>;
  contagemPorOpcao(ctx: ContextoTransacao, conteudoId: Id): Promise<Map<Id, number>>;
  votosIdentificados(ctx: ContextoTransacao, conteudoId: Id): Promise<VotoIdentificado[]>;
  participacoes(ctx: ContextoTransacao, conteudoId: Id): Promise<ParticipacaoRegistro[]>;
}
