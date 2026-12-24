import type { Id, ModeracaoPublicacao, OrigemPublicacaoAutomatica, ReferenciaDto, RegraVisibilidade } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';

/**
 * Publicação da linha do tempo. O `id` é o id do conteúdo (`conteudos`, tipo PUBLICACAO_SOCIAL),
 * o que permite reaproveitar comentários/reações de `/comum` (RF-SOC-05).
 */
export interface PublicacaoRegistro {
  id: Id;
  autor: ReferenciaDto;
  alvo: ReferenciaDto | null;
  texto: string;
  midias: Id[];
  mencoes: ReferenciaDto[];
  regra: RegraVisibilidade;
  publicadoEm: Date;
  editadoEm: Date | null;
  fixadoAte: Date | null;
  origemAutomatica: OrigemPublicacaoAutomatica | null;
  moderacao: ModeracaoPublicacao;
  motivoModeracao: string | null;
}

export interface NovaPublicacao {
  autorId: Id;
  alvoId: Id | null;
  texto: string;
  mencoes: readonly Id[];
  regra: RegraVisibilidade;
  publicadoEm: Date;
  origemAutomatica?: OrigemPublicacaoAutomatica;
  /** Idempotência de cards automáticos (único por empresa). */
  chaveAutomatica?: string;
}

export interface CursorFeed {
  publicadoEm: Date;
  id: Id;
}

/**
 * Filtro do feed. Sempre aplica: não excluída, não REMOVIDA, visível ao `perfil` (RN-GER-02);
 * agendadas só para o autor; OCULTA só para o autor ou moderador (RN-SOC-01).
 */
export interface FiltroFeed {
  perfil: PerfilVisibilidade;
  agora: Date;
  moderador: boolean;
  /** Linha do tempo de uma pessoa: publicações dela ou para ela (RF-SOC-08). */
  usuarioId?: Id | undefined;
  /** `true`: somente fixadas vigentes; `false`: cronológico por cursor (exclui fixadas vigentes). */
  fixadas: boolean;
  cursor?: CursorFeed | undefined;
  limite: number;
}

export interface PublicacaoDenunciadaRegistro {
  publicacao: PublicacaoRegistro;
  total: number;
  motivos: string[];
}

/** Port de persistência da Linha do Tempo. */
export interface RepositorioSocial {
  criar(ctx: ContextoTransacao, dados: NovaPublicacao): Promise<Id>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<PublicacaoRegistro | null>;
  editar(ctx: ContextoTransacao, id: Id, texto: string, mencoes: readonly Id[], quando: Date): Promise<void>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  feed(ctx: ContextoTransacao, filtro: FiltroFeed): Promise<PublicacaoRegistro[]>;
  existeChaveAutomatica(ctx: ContextoTransacao, chave: string): Promise<boolean>;
  /** Vincula mídia livre do autor à publicação; `false` se indisponível. */
  vincularMidia(ctx: ContextoTransacao, anexoId: Id, publicacaoId: Id, autorId: Id): Promise<boolean>;
  /** Usuários ativos da empresa entre os informados. */
  ativos(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]>;
  /** Registra a denúncia; `false` se o usuário já denunciou a publicação. */
  denunciar(ctx: ContextoTransacao, publicacaoId: Id, denuncianteId: Id, motivo: string, quando: Date): Promise<boolean>;
  /** Denúncias pendentes de análise. */
  contarDenuncias(ctx: ContextoTransacao, publicacaoId: Id): Promise<number>;
  definirModeracao(ctx: ContextoTransacao, publicacaoId: Id, moderacao: ModeracaoPublicacao, motivo: string | null): Promise<void>;
  marcarDenunciasAnalisadas(ctx: ContextoTransacao, publicacaoId: Id, quando: Date): Promise<void>;
  denunciadas(ctx: ContextoTransacao, pagina: number, porPagina: number): Promise<PaginaRegistros<PublicacaoDenunciadaRegistro>>;
  fixar(ctx: ContextoTransacao, publicacaoId: Id, ate: Date | null): Promise<void>;
}

/** Port de enquetes anexadas (RF-SOC-03 / RF-ENQ-08) — implementação real na Wave 07. */
export interface CriadorEnquetes {
  criarParaPublicacao(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    publicacaoId: Id,
    entrada: { pergunta: string; opcoes: string[]; regra: RegraVisibilidade; publicadoEm: Date },
  ): Promise<Id>;
}
