import type { Id, ModuloCodigo } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

export interface DetalheNoticia {
  idioma: string;
  imagemAlt: string | null;
  aprovacaoPendente: boolean;
  editadoEm: Date | null;
  externa?: boolean;
}

export interface VersaoRegistro {
  id: Id;
  titulo: string;
  resumo: string | null;
  corpoHtml: string;
  autorId: Id;
  autorNome: string;
  versionadoEm: Date;
}

export interface CategoriaNoticia {
  id: Id;
  nome: string;
  modulo: ModuloCodigo;
  exigeAprovacao: boolean;
}

export interface ResumoUtil {
  sim: number;
  nao: number;
  minha: boolean | null;
}

/** Dados exclusivos de notícias (detalhe, versões, "foi útil?", aprovação por categoria). */
export interface RepositorioNoticias {
  salvarDetalhe(ctx: ContextoTransacao, conteudoId: Id, dados: DetalheNoticia): Promise<void>;
  detalhes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, DetalheNoticia>>;
  registrarAprovacao(ctx: ContextoTransacao, conteudoId: Id, aprovadorId: Id, quando: Date): Promise<void>;
  criarVersao(ctx: ContextoTransacao, conteudoId: Id, versao: Omit<VersaoRegistro, 'id' | 'autorNome'>): Promise<void>;
  listarVersoes(ctx: ContextoTransacao, conteudoId: Id): Promise<VersaoRegistro[]>;
  avaliar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, util: boolean, quando: Date): Promise<void>;
  resumoUtil(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<ResumoUtil>;
  totalComentarios(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>>;
  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaNoticia | null>;
  definirExigeAprovacao(ctx: ContextoTransacao, id: Id, exige: boolean): Promise<void>;
  definirExterna?(ctx: ContextoTransacao, conteudoId: Id, externa: boolean): Promise<void>;
}
