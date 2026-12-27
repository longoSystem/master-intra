import type {
  Id,
  ListarExecucoesQuery,
  ListarPrevistasQuery,
  PaginacaoEntrada,
  ReferenciaDto,
  RegraVisibilidade,
  StatusExecucaoAutomacao,
  StatusPublicacaoPrevista,
  TipoAutomacaoPublicacao,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface DadosAutomacao {
  tipo: TipoAutomacaoPublicacao;
  nome: string;
  regra: RegraVisibilidade;
  horarioMinutos: number;
  marcosAnos: readonly number[];
  modeloTitulo: string;
  modeloHtml: string;
}
export interface AutomacaoRegistro extends DadosAutomacao {
  id: Id;
  ativa: boolean;
}

export interface DadosCampanha {
  nome: string;
  descricao: string | null;
  cor: string;
  diaInicio: number;
  mesInicio: number;
  diaFim: number;
  mesFim: number;
  automacaoId: Id | null;
  modeloTitulo: string | null;
  modeloHtml: string | null;
  ativa: boolean;
}
export interface CampanhaRegistro extends DadosCampanha {
  id: Id;
}

export interface CargoMovimentacao extends ReferenciaDto {
  nivel: string | null;
}
/** Início de vigência de uma posição, com o cargo da posição imediatamente anterior. */
export interface MudancaCargo {
  id: Id;
  usuarioId: Id;
  /** AAAA-MM-DD */
  dia: string;
  cargo: CargoMovimentacao | null;
  /** `undefined` quando é a primeira posição da pessoa. */
  anterior: CargoMovimentacao | null | undefined;
}

export interface NovaPrevista {
  automacaoId: Id;
  usuarioId: Id | null;
  campanhaId: Id | null;
  chavePeriodo: string;
  previstaPara: Date;
}
export interface PrevistaRegistro extends NovaPrevista {
  id: Id;
  status: StatusPublicacaoPrevista;
  tipo: TipoAutomacaoPublicacao;
  automacao: ReferenciaDto;
  usuario: ReferenciaDto | null;
  campanha: ReferenciaDto | null;
}

export interface NovaExecucao {
  automacaoId: Id;
  usuarioId: Id | null;
  campanhaId: Id | null;
  chavePeriodo: string;
  status: StatusExecucaoAutomacao;
  conteudoId: Id | null;
  motivo: string | null;
}
export interface ExecucaoRegistro extends NovaExecucao {
  id: Id;
  automacao: ReferenciaDto;
  usuario: ReferenciaDto | null;
  campanha: ReferenciaDto | null;
  criadoEm: Date;
}

export interface RepositorioCampanhas {
  criarAutomacao(ctx: ContextoTransacao, dados: DadosAutomacao): Promise<Id>;
  atualizarAutomacao(ctx: ContextoTransacao, id: Id, dados: DadosAutomacao): Promise<void>;
  ativarAutomacao(ctx: ContextoTransacao, id: Id, ativa: boolean): Promise<void>;
  /** Exclusão lógica: libera o nome, desativa e solta as campanhas do calendário. */
  excluirAutomacao(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  automacao(ctx: ContextoTransacao, id: Id): Promise<AutomacaoRegistro | null>;
  listarAutomacoes(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<AutomacaoRegistro>>;
  automacoesAtivas(ctx: ContextoTransacao): Promise<AutomacaoRegistro[]>;

  criarCampanha(ctx: ContextoTransacao, dados: DadosCampanha): Promise<Id>;
  atualizarCampanha(ctx: ContextoTransacao, id: Id, dados: DadosCampanha): Promise<void>;
  excluirCampanha(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  campanha(ctx: ContextoTransacao, id: Id): Promise<CampanhaRegistro | null>;
  listarCampanhas(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<CampanhaRegistro>>;
  /** Todas as não excluídas (catálogo e geração). */
  campanhas(ctx: ContextoTransacao): Promise<CampanhaRegistro[]>;

  /** Posições com início de vigência a partir de `desde` (AAAA-MM-DD) ou, sem ele, todas as da pessoa. */
  mudancasCargo(ctx: ContextoTransacao, filtro: { desde?: string; usuarioId?: Id }): Promise<MudancaCargo[]>;

  /** Cria as que faltam e remarca as ainda PREVISTA cuja data mudou; nunca mexe nas adiadas, canceladas ou publicadas. */
  sincronizarPrevistas(ctx: ContextoTransacao, previstas: readonly NovaPrevista[]): Promise<void>;
  prevista(ctx: ContextoTransacao, id: Id): Promise<PrevistaRegistro | null>;
  /** PREVISTA/ADIADA até `ate`, só de automações ativas, das mais antigas para as novas. */
  previstasDevidas(ctx: ContextoTransacao, ate: Date, limite: number): Promise<PrevistaRegistro[]>;
  atualizarPrevista(ctx: ContextoTransacao, id: Id, dados: { status?: StatusPublicacaoPrevista; previstaPara?: Date; adiadaPorId?: Id; adiadaEm?: Date }): Promise<void>;
  listarPrevistas(ctx: ContextoTransacao, q: ListarPrevistasQuery): Promise<PaginaRegistros<PrevistaRegistro>>;

  registrarExecucao(ctx: ContextoTransacao, dados: NovaExecucao): Promise<void>;
  listarExecucoes(ctx: ContextoTransacao, q: ListarExecucoesQuery): Promise<PaginaRegistros<ExecucaoRegistro>>;

  /** Quem assina as campanhas do calendário: alguém ativo da Comunicação ou, na falta, da administração. */
  autorInstitucional(ctx: ContextoTransacao): Promise<Id | null>;
}

/** Copia a foto do perfil como anexo próprio da publicação. */
export interface AnexadorFoto {
  anexar(ctx: ContextoTransacao, avatarChave: string, publicacaoId: Id, autorId: Id): Promise<void>;
}
