import type {
  ConfiguracaoBlocoHotsite,
  Id,
  MetricasNewsletterDto,
  PaginacaoEntrada,
  ReferenciaDto,
  RegraVisibilidade,
  StatusNewsletter,
  TipoBlocoHotsite,
  TipoEventoNewsletter,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface BlogRegistro {
  id: Id;
  nome: string;
  slug: string;
  descricao: string | null;
  ativo: boolean;
  autores: ReferenciaDto[];
  criadoEm: Date;
}

export interface PostBlogRegistro {
  id: Id;
  blogId: Id;
  titulo: string;
  resumo: string | null;
  corpoHtml: string | null;
  autor: ReferenciaDto;
  regra: RegraVisibilidade;
  publicadoEm: Date | null;
  criadoEm: Date;
}

export interface HotsiteBlocoRegistro {
  id: Id;
  tipo: TipoBlocoHotsite;
  ordem: number;
  configuracao: ConfiguracaoBlocoHotsite;
}

export interface HotsiteRegistro {
  id: Id;
  titulo: string;
  slug: string;
  conteudoId: Id | null;
  publicado: boolean;
  publicadoEm: Date | null;
  expiraEm: Date | null;
  criadoPorId: Id;
  blocos: HotsiteBlocoRegistro[];
  criadoEm: Date;
}

export interface NewsletterRegistro {
  id: Id;
  titulo: string;
  assunto: string;
  corpoHtml: string;
  status: StatusNewsletter;
  agendadaEm: Date | null;
  enviadaEm: Date | null;
  criadoPorId: Id;
  metricas: MetricasNewsletterDto;
  criadoEm: Date;
}

export interface NewsletterDestinatario {
  envioId: Id;
  usuarioId: Id;
  email: string;
  nome: string;
}

export interface TvLocalRegistro {
  id: Id;
  nome: string;
  unidadeId: Id | null;
  descricao: string | null;
  ativo: boolean;
  criadoEm: Date;
}

export interface TvItemRegistro {
  id: Id;
  programacaoId: Id;
  conteudoId: Id | null;
  anexoId: Id | null;
  titulo: string;
  ordem: number;
  duracaoSegundos: number;
  inicioEm: Date | null;
  terminoEm: Date | null;
  ativo: boolean;
}

export interface TvProgramacaoRegistro {
  id: Id;
  tvLocalId: Id;
  titulo: string;
  ativa: boolean;
  itens: TvItemRegistro[];
  criadoEm: Date;
}

export interface ConteudoCandidatoTv {
  id: Id;
  titulo: string;
  resumo: string | null;
  corpoHtml: string | null;
  visibilidade: string;
}

export interface DadosBlog {
  nome: string;
  slug: string;
  descricao: string | null;
  ativo: boolean;
  autoresIds: readonly Id[];
}

export interface DadosPostBlog {
  blogId: Id;
  autorId: Id;
  titulo: string;
  resumo: string | null;
  corpoHtml: string;
  categoriaId: Id | null;
  regra: RegraVisibilidade;
  agora: Date;
}

export interface DadosHotsite {
  titulo: string;
  slug: string;
  publicado: boolean;
  publicadoEm: Date | null;
  expiraEm: Date | null;
  criadoPorId: Id;
  blocos: { tipo: TipoBlocoHotsite; ordem: number; configuracao: ConfiguracaoBlocoHotsite }[];
}

export interface DadosNewsletter {
  titulo: string;
  assunto: string;
  corpoHtml: string;
  status: StatusNewsletter;
  agendadaEm: Date | null;
  criadoPorId: Id;
}

export interface DadosTvItem {
  programacaoId: Id;
  conteudoId: Id | null;
  anexoId: Id | null;
  titulo: string;
  ordem: number;
  duracaoSegundos: number;
  inicioEm: Date | null;
  terminoEm: Date | null;
  ativo: boolean;
}

export interface RepositorioCanais {
  // Blogs
  criarBlog(ctx: ContextoTransacao, dados: DadosBlog): Promise<Id>;
  atualizarBlog(ctx: ContextoTransacao, id: Id, dados: DadosBlog): Promise<boolean>;
  buscarBlog(ctx: ContextoTransacao, id: Id): Promise<BlogRegistro | null>;
  listarBlogs(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<BlogRegistro>>;
  criarPostBlog(ctx: ContextoTransacao, dados: DadosPostBlog): Promise<Id>;
  buscarPostBlog(ctx: ContextoTransacao, postId: Id): Promise<PostBlogRegistro | null>;
  listarPostsBlog(ctx: ContextoTransacao, blogId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<PostBlogRegistro>>;

  // Hotsites
  criarHotsite(ctx: ContextoTransacao, dados: DadosHotsite): Promise<Id>;
  atualizarHotsite(ctx: ContextoTransacao, id: Id, dados: Omit<DadosHotsite, 'criadoPorId'>): Promise<boolean>;
  buscarHotsite(ctx: ContextoTransacao, id: Id): Promise<HotsiteRegistro | null>;
  buscarHotsitePorSlug(ctx: ContextoTransacao, slug: string): Promise<HotsiteRegistro | null>;
  listarHotsites(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<HotsiteRegistro>>;

  // Newsletters
  criarNewsletter(ctx: ContextoTransacao, dados: DadosNewsletter): Promise<Id>;
  atualizarNewsletter(ctx: ContextoTransacao, id: Id, dados: Omit<DadosNewsletter, 'criadoPorId'>): Promise<boolean>;
  buscarNewsletter(ctx: ContextoTransacao, id: Id): Promise<NewsletterRegistro | null>;
  listarNewsletters(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<NewsletterRegistro>>;
  atualizarStatusNewsletter(ctx: ContextoTransacao, id: Id, status: StatusNewsletter, enviadaEm?: Date): Promise<void>;
  prepararEnviosNewsletter(ctx: ContextoTransacao, newsletterId: Id, usuariosIds?: readonly Id[]): Promise<NewsletterDestinatario[]>;
  marcarEnvioNewsletter(ctx: ContextoTransacao, envioId: Id, enviadoEm: Date | null, falha: string | null): Promise<void>;
  registrarEventoNewsletter(
    ctx: ContextoTransacao,
    newsletterId: Id,
    envioId: Id,
    tipo: TipoEventoNewsletter,
    urlDestino: string | null,
    agora: Date,
  ): Promise<boolean>;

  // TV Corporativa
  criarTvLocal(ctx: ContextoTransacao, dados: { nome: string; unidadeId: Id | null; descricao: string | null; ativo: boolean }): Promise<Id>;
  buscarTvLocal(ctx: ContextoTransacao, id: Id): Promise<TvLocalRegistro | null>;
  listarTvLocais(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvLocalRegistro>>;
  criarTvProgramacao(ctx: ContextoTransacao, dados: { tvLocalId: Id; titulo: string; ativa: boolean }): Promise<Id>;
  buscarTvProgramacao(ctx: ContextoTransacao, id: Id): Promise<TvProgramacaoRegistro | null>;
  listarTvProgramacoes(ctx: ContextoTransacao, tvLocalId: Id | undefined, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvProgramacaoRegistro>>;
  criarTvItem(ctx: ContextoTransacao, dados: DadosTvItem): Promise<Id>;
  buscarConteudoParaTv(ctx: ContextoTransacao, conteudoId: Id): Promise<ConteudoCandidatoTv | null>;
  listarItensAtivosPlaylist(ctx: ContextoTransacao, tvLocalId: Id, agora: Date): Promise<TvItemRegistro[]>;
}
