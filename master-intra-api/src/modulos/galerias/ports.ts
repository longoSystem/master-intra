import type {
  AlvoRemocaoImagem,
  BaseLegalLgpd,
  CategoriaGaleriaDto,
  Id,
  ListarPedidosRemocaoQuery,
  OrigemVideo,
  PaginacaoEntrada,
  ReferenciaDto,
  SalvarCategoriaGaleriaEntrada,
  StatusPedidoRemocao,
  TipoConteudo,
  TipoMidiaGaleria,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResumoPublicavel } from '../comum/servicoPublicavel.js';

export interface DadosMidia {
  categoriaId: Id;
  baseLegal: BaseLegalLgpd;
  finalidade: string | null;
}

export interface DadosVideo extends DadosMidia {
  origem: OrigemVideo;
  anexoId: Id | null;
  url: string | null;
  duracaoSegundos: number | null;
}

/** `categoria` é a da galeria (tabela própria), não a de `conteudos`. */
interface MidiaRegistro extends ResumoPublicavel {
  categoria: ReferenciaDto;
  descricao: string | null;
  baseLegal: BaseLegalLgpd;
  finalidade: string | null;
  visualizacoes: number;
}

export interface AlbumRegistro extends MidiaRegistro {
  /** Id interno (`albuns.id`); o público é o do conteúdo. */
  albumId: Id;
  /** Fotos processadas e não ocultadas. */
  quantidadeFotos: number;
  capaFotoId: Id | null;
}

export interface VideoRegistro extends MidiaRegistro {
  videoId: Id;
  origem: OrigemVideo;
  anexoId: Id | null;
  url: string | null;
  duracaoSegundos: number | null;
  ocultado: boolean;
}

export interface FiltroGaleria extends PaginacaoEntrada {
  /** `null` = sem filtro de publicação/visibilidade (gestão ou "Meus"). */
  leitor: PerfilVisibilidade | null;
  agora: Date;
  autorId?: Id | undefined;
  categoriaId?: Id | undefined;
  busca?: string | undefined;
}

export interface RepositorioGalerias {
  listarCategorias(ctx: ContextoTransacao, tipo?: TipoMidiaGaleria): Promise<CategoriaGaleriaDto[]>;
  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaGaleriaDto | null>;
  /** Recriar o nome de uma categoria excluída a reativa; nome ativo repetido é conflito. */
  criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaGaleriaEntrada): Promise<CategoriaGaleriaDto>;
  atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaGaleriaEntrada): Promise<CategoriaGaleriaDto>;
  categoriaEmUso(ctx: ContextoTransacao, id: Id): Promise<boolean>;
  excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  criarAlbum(ctx: ContextoTransacao, conteudoId: Id, dados: DadosMidia): Promise<Id>;
  atualizarAlbum(ctx: ContextoTransacao, albumId: Id, dados: DadosMidia): Promise<void>;
  buscarAlbum(ctx: ContextoTransacao, conteudoId: Id): Promise<AlbumRegistro | null>;
  listarAlbuns(ctx: ContextoTransacao, filtro: FiltroGaleria): Promise<PaginaRegistros<AlbumRegistro>>;

  criarVideo(ctx: ContextoTransacao, conteudoId: Id, dados: DadosVideo): Promise<Id>;
  atualizarVideo(ctx: ContextoTransacao, videoId: Id, dados: DadosVideo): Promise<void>;
  buscarVideo(ctx: ContextoTransacao, conteudoId: Id): Promise<VideoRegistro | null>;
  /** Com `leitor`, vídeos ocultados ficam de fora. */
  listarVideos(ctx: ContextoTransacao, filtro: FiltroGaleria): Promise<PaginaRegistros<VideoRegistro>>;
}

// ------------------------------------------------------------------ pedidos de remoção

export interface AlvoRemocao {
  alvo: AlvoRemocaoImagem;
  /** Id público: o da foto ou o do conteúdo do vídeo. */
  alvoId: Id;
  /** Id da linha referenciada pelo pedido. */
  internoId: Id;
  tipo: TipoConteudo;
  conteudoId: Id;
  anexoId: Id | null;
  /** `evento_fotos` não registra base legal. */
  baseLegal: BaseLegalLgpd | null;
  /** Foto já processada; vídeo está sempre disponível. */
  disponivel: boolean;
  ocultado: boolean;
}

export interface PedidoRegistro {
  id: Id;
  alvo: AlvoRemocaoImagem;
  alvoId: Id;
  conteudoId: Id;
  conteudoTitulo: string;
  solicitante: ReferenciaDto;
  motivo: string;
  baseLegal: BaseLegalLgpd | null;
  status: StatusPedidoRemocao;
  solicitacaoLgpdId: Id | null;
  resposta: string | null;
  analisadoEm: Date | null;
  criadoEm: Date;
}

export interface NovoPedido {
  solicitanteId: Id;
  solicitacaoLgpdId: Id;
  motivo: string;
}

export interface RespostaPedido {
  status: StatusPedidoRemocao;
  analisadoPorId: Id;
  resposta: string;
  quando: Date;
}

export interface RepositorioRemocao {
  /** Trava a linha do alvo: pedido e análise concorrentes se serializam. */
  buscarAlvo(ctx: ContextoTransacao, alvo: AlvoRemocaoImagem, alvoId: Id): Promise<AlvoRemocao | null>;
  definirOcultacao(ctx: ContextoTransacao, alvo: AlvoRemocao, quando: Date | null): Promise<void>;
  criar(ctx: ContextoTransacao, alvo: AlvoRemocao, pedido: NovoPedido): Promise<Id>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<PedidoRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: ListarPedidosRemocaoQuery): Promise<PaginaRegistros<PedidoRegistro>>;
  /** Pedidos ainda sem decisão para o alvo. */
  pendentes(ctx: ContextoTransacao, alvo: AlvoRemocao): Promise<{ id: Id; solicitanteId: Id; solicitacaoLgpdId: Id | null }[]>;
  responder(ctx: ContextoTransacao, id: Id, resposta: RespostaPedido): Promise<void>;
}
