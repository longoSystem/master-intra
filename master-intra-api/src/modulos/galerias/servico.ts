import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  OrigemVideo,
  StatusAntivirus,
  TipoConteudo,
  TipoMidiaGaleria,
  type AlbumDetalheDto,
  type AlbumResumoDto,
  type AtualizarAlbumEntrada,
  type CategoriaGaleriaDto,
  type FotoDto,
  type Id,
  type ListarGaleriaQuery,
  type PaginacaoEntrada,
  type ProgressoFotosDto,
  type SalvarAlbumEntrada,
  type SalvarCategoriaGaleriaEntrada,
  type SalvarVideoEntrada,
  type VideoDetalheDto,
  type VideoResumoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { lerImagem } from '../comum/conteudos.js';
import type { ServicoFotos } from '../comum/fotos.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados, ServicoPublicavel, type AcessoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { AlbumRegistro, DadosMidia, DadosVideo, FiltroGaleria, RepositorioGalerias, VideoRegistro } from './ports.js';

export interface DependenciasGalerias extends DependenciasPublicavel {
  repo: RepositorioGalerias;
  fotos: ServicoFotos;
}

const MIME_VIDEO = 'video/mp4';

/** Álbuns de fotos e vídeos (RF-GAL-01..08). */
export class ServicoGalerias extends ServicoPublicavel<DependenciasGalerias> {
  constructor(d: DependenciasGalerias) {
    super(d, ModuloCodigo.GAL, 'conteudos');
  }

  // ---------------------------------------------------------------- categorias

  listarCategorias(ator: UsuarioAutenticado, tipo?: TipoMidiaGaleria): Promise<CategoriaGaleriaDto[]> {
    return this.executar(ator, (ctx) => this.d.repo.listarCategorias(ctx, tipo));
  }

  criarCategoria(ator: UsuarioAutenticado, e: SalvarCategoriaGaleriaEntrada, meta: MetadadosRequisicao): Promise<CategoriaGaleriaDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const categoria = await this.d.repo.criarCategoria(ctx, e);
      await this.auditar(ctx, meta, 'galeria.categoria.criar', categoria.id, 'categorias_galeria');
      return categoria;
    });
  }

  atualizarCategoria(ator: UsuarioAutenticado, id: Id, e: SalvarCategoriaGaleriaEntrada, meta: MetadadosRequisicao): Promise<CategoriaGaleriaDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarCategoria(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      if (atual.tipo !== e.tipo && (await this.d.repo.categoriaEmUso(ctx, id))) throw new ErroConflito('A categoria já está em uso e não pode mudar de tipo.');
      const categoria = await this.d.repo.atualizarCategoria(ctx, id, e);
      await this.auditar(ctx, meta, 'galeria.categoria.atualizar', id, 'categorias_galeria');
      return categoria;
    });
  }

  excluirCategoria(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscarCategoria(ctx, id))) throw new ErroNaoEncontrado();
      if (await this.d.repo.categoriaEmUso(ctx, id)) throw new ErroConflito('A categoria está em uso.');
      await this.d.repo.excluirCategoria(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'galeria.categoria.excluir', id, 'categorias_galeria');
    });
  }

  // ---------------------------------------------------------------- álbuns

  listarAlbuns(ator: UsuarioAutenticado, q: ListarGaleriaQuery): Promise<ResultadoPaginado<AlbumResumoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarAlbuns(ctx, await this.filtro(ctx, ator, q));
      return { itens: itens.map(albumResumo), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalharAlbum(ator: UsuarioAutenticado, id: Id): Promise<AlbumDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.acessar(ctx, ator, TipoConteudo.ALBUM, id);
      await this.d.anexos.registrarVisualizacao(ctx, id, ator.usuarioId, this.d.relogio.agora());
      return this.detalheAlbum(ctx, ator, id);
    });
  }

  criarAlbum(ator: UsuarioAutenticado, e: SalvarAlbumEntrada, meta: MetadadosRequisicao): Promise<AlbumDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const dados = await this.dadosMidia(ctx, e, TipoMidiaGaleria.FOTO);
      const id = await this.d.conteudos.criar(ctx, TipoConteudo.ALBUM, ator.usuarioId, this.conteudo(e, this.d.relogio.agora()));
      const albumId = await this.d.repo.criarAlbum(ctx, id, dados);
      await this.d.fotos.anexar(ctx, ator, id, albumId, e.fotos_anexo_ids);
      await this.auditar(ctx, meta, 'galeria.album.criar', id);
      return this.detalheAlbum(ctx, ator, id);
    });
  }

  atualizarAlbum(ator: UsuarioAutenticado, id: Id, e: AtualizarAlbumEntrada, meta: MetadadosRequisicao): Promise<AlbumDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo } = await this.acessarEdicao(ctx, ator, TipoConteudo.ALBUM, id);
      const { album } = await this.acessoAlbum(ctx, ator, id);
      await this.d.repo.atualizarAlbum(ctx, album.albumId, await this.dadosMidia(ctx, e, TipoMidiaGaleria.FOTO));
      await this.d.conteudos.atualizar(ctx, id, this.conteudo(e, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.auditar(ctx, meta, 'galeria.album.atualizar', id);
      return this.detalheAlbum(ctx, ator, id);
    });
  }

  /** As fotos saem junto: imagem de pessoas não fica guardada sem finalidade. */
  excluirAlbum(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicao(ctx, ator, TipoConteudo.ALBUM, id);
      const { album } = await this.acessoAlbum(ctx, ator, id);
      await this.d.fotos.excluirTodas(ctx, album.albumId);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'galeria.album.excluir', id);
    });
  }

  listarFotos(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<ResultadoPaginado<FotoDto>> {
    return this.executar(ator, async (ctx) => {
      const { album, edita } = await this.acessoAlbum(ctx, ator, id);
      return this.d.fotos.listar(ctx, album.albumId, edita ? null : ator.usuarioId, q);
    });
  }

  adicionarFotos(ator: UsuarioAutenticado, id: Id, anexoIds: readonly Id[], meta: MetadadosRequisicao): Promise<ProgressoFotosDto> {
    return this.comoEditor(ator, id, async (ctx, albumId) => {
      await this.d.fotos.anexar(ctx, ator, id, albumId, anexoIds);
      await this.auditar(ctx, meta, 'galeria.fotos.enviar', id);
      return this.d.fotos.progresso(ctx, albumId);
    });
  }

  progressoFotos(ator: UsuarioAutenticado, id: Id): Promise<ProgressoFotosDto> {
    return this.comoEditor(ator, id, (ctx, albumId) => this.d.fotos.progresso(ctx, albumId));
  }

  reprocessarFotos(ator: UsuarioAutenticado, id: Id): Promise<ProgressoFotosDto> {
    return this.comoEditor(ator, id, (ctx, albumId) => this.d.fotos.reprocessar(ctx, albumId));
  }

  legendarFoto(ator: UsuarioAutenticado, id: Id, fotoId: Id, legenda: string | null, meta: MetadadosRequisicao): Promise<FotoDto> {
    return this.comoEditor(ator, id, async (ctx, albumId) => {
      const foto = await this.d.fotos.legendar(ctx, albumId, fotoId, legenda);
      await this.auditar(ctx, meta, 'galeria.foto.legendar', fotoId, 'album_fotos');
      return foto;
    });
  }

  excluirFoto(ator: UsuarioAutenticado, id: Id, fotoId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.comoEditor(ator, id, async (ctx, albumId) => {
      await this.d.fotos.excluir(ctx, (await this.d.fotos.exigir(ctx, albumId, fotoId)).id);
      await this.auditar(ctx, meta, 'galeria.foto.excluir', fotoId, 'album_fotos');
    });
  }

  lerFoto(ator: UsuarioAutenticado, id: Id, fotoId: Id, miniatura: boolean): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { album, edita } = await this.acessoAlbum(ctx, ator, id);
      return this.d.fotos.ler(ctx, album.albumId, fotoId, edita, miniatura);
    });
  }

  // ---------------------------------------------------------------- vídeos

  listarVideos(ator: UsuarioAutenticado, q: ListarGaleriaQuery): Promise<ResultadoPaginado<VideoResumoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarVideos(ctx, await this.filtro(ctx, ator, q));
      return { itens: itens.map(videoResumo), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalharVideo(ator: UsuarioAutenticado, id: Id): Promise<VideoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.acessoVideo(ctx, ator, id);
      await this.d.anexos.registrarVisualizacao(ctx, id, ator.usuarioId, this.d.relogio.agora());
      return this.detalheVideo(ctx, ator, id);
    });
  }

  criarVideo(ator: UsuarioAutenticado, e: SalvarVideoEntrada, meta: MetadadosRequisicao): Promise<VideoDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const dados = await this.dadosVideo(ctx, e, null);
      const id = await this.d.conteudos.criar(ctx, TipoConteudo.VIDEO, ator.usuarioId, this.conteudo(e, this.d.relogio.agora()));
      if (dados.anexoId !== null) await this.vincularVideo(ctx, ator, dados.anexoId, id);
      await this.d.repo.criarVideo(ctx, id, dados);
      await this.auditar(ctx, meta, 'galeria.video.criar', id);
      return this.detalheVideo(ctx, ator, id);
    });
  }

  atualizarVideo(ator: UsuarioAutenticado, id: Id, e: SalvarVideoEntrada, meta: MetadadosRequisicao): Promise<VideoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo } = await this.acessarEdicao(ctx, ator, TipoConteudo.VIDEO, id);
      const { video } = await this.acessoVideo(ctx, ator, id);
      const dados = await this.dadosVideo(ctx, e, video);
      if (dados.anexoId !== null && dados.anexoId !== video.anexoId) await this.vincularVideo(ctx, ator, dados.anexoId, id);
      await this.d.repo.atualizarVideo(ctx, video.videoId, dados);
      if (video.anexoId !== null && dados.anexoId !== video.anexoId) await this.d.fotos.eliminarAnexo(ctx, video.anexoId);
      await this.d.conteudos.atualizar(ctx, id, this.conteudo(e, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.auditar(ctx, meta, 'galeria.video.atualizar', id);
      return this.detalheVideo(ctx, ator, id);
    });
  }

  excluirVideo(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicao(ctx, ator, TipoConteudo.VIDEO, id);
      const { video } = await this.acessoVideo(ctx, ator, id);
      if (video.anexoId !== null) await this.d.fotos.eliminarAnexo(ctx, video.anexoId);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'galeria.video.excluir', id);
    });
  }

  lerVideo(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { video } = await this.acessoVideo(ctx, ator, id);
      return lerImagem(video.anexoId === null ? null : await this.d.anexos.buscarAnexo(ctx, video.anexoId), this.d.armazenamento);
    });
  }

  // ---------------------------------------------------------------- internos

  /** "Meus" traz também o que o autor agendou ou teve ocultado (RF-GAL-03). */
  private async filtro(ctx: ContextoTransacao, ator: UsuarioAutenticado, q: ListarGaleriaQuery): Promise<FiltroGaleria> {
    return {
      pagina: q.pagina,
      por_pagina: q.por_pagina,
      leitor: q.meus ? null : await this.leitor(ctx, ator),
      agora: this.d.relogio.agora(),
      autorId: q.meus ? ator.usuarioId : undefined,
      categoriaId: q.categoria_id,
      busca: q.busca,
    };
  }

  private conteudo(e: AtualizarAlbumEntrada, padrao: Date) {
    return dadosPublicados({ titulo: e.titulo, resumo: e.descricao ?? null, corpoHtml: null, publicadoEm: e.publicado_em ? new Date(e.publicado_em) : padrao, regra: e.regra });
  }

  private async dadosMidia(ctx: ContextoTransacao, e: AtualizarAlbumEntrada, tipo: TipoMidiaGaleria): Promise<DadosMidia> {
    if ((await this.d.repo.buscarCategoria(ctx, e.categoria_id))?.tipo !== tipo) throw new ErroValidacao(undefined, { categoria_id: ['Categoria inválida'] });
    return { categoriaId: e.categoria_id, baseLegal: e.base_legal, finalidade: e.finalidade_imagem ?? null };
  }

  private async dadosVideo(ctx: ContextoTransacao, e: SalvarVideoEntrada, atual: VideoRegistro | null): Promise<DadosVideo> {
    const anexoId = e.origem === OrigemVideo.ARQUIVO ? (e.anexo_id ?? atual?.anexoId ?? null) : null;
    if (e.origem === OrigemVideo.ARQUIVO && anexoId === null) throw new ErroValidacao(undefined, { anexo_id: ['Envie o arquivo do vídeo'] });
    return {
      ...(await this.dadosMidia(ctx, e, TipoMidiaGaleria.VIDEO)),
      origem: e.origem,
      anexoId,
      url: e.origem === OrigemVideo.LINK ? (e.url ?? null) : null,
      duracaoSegundos: e.duracao_segundos ?? null,
    };
  }

  private async vincularVideo(ctx: ContextoTransacao, ator: UsuarioAutenticado, anexoId: Id, conteudoId: Id): Promise<void> {
    const anexo = await this.d.anexos.buscarAnexo(ctx, anexoId);
    const reprovado = anexo?.status_antivirus === StatusAntivirus.INFECTADO || anexo?.status_antivirus === StatusAntivirus.ERRO;
    const aceito = anexo?.mime_real === MIME_VIDEO && !reprovado && (await this.d.conteudos.vincularAnexo(ctx, anexoId, TipoConteudo.VIDEO, conteudoId, ator.usuarioId));
    if (!aceito) throw new ErroValidacao(undefined, { anexo_id: ['Use um vídeo MP4 ainda não utilizado'] });
  }

  private comoEditor<T>(ator: UsuarioAutenticado, id: Id, op: (ctx: ContextoTransacao, albumId: Id) => Promise<T>): Promise<T> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicao(ctx, ator, TipoConteudo.ALBUM, id);
      return op(ctx, (await this.acessoAlbum(ctx, ator, id)).album.albumId);
    });
  }

  private async acessoAlbum(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoPublicavel & { album: AlbumRegistro }> {
    const acesso = await this.acessar(ctx, ator, TipoConteudo.ALBUM, id);
    const album = await this.d.repo.buscarAlbum(ctx, id);
    if (!album) throw new ErroNaoEncontrado();
    return { ...acesso, album };
  }

  /** Vídeo ocultado por pedido de remoção só aparece para quem o edita. */
  private async acessoVideo(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoPublicavel & { video: VideoRegistro }> {
    const acesso = await this.acessar(ctx, ator, TipoConteudo.VIDEO, id);
    const video = await this.d.repo.buscarVideo(ctx, id);
    if (!video || (video.ocultado && !acesso.edita)) throw new ErroNaoEncontrado();
    return { ...acesso, video };
  }

  private async detalheAlbum(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AlbumDetalheDto> {
    const { album, conteudo, edita } = await this.acessoAlbum(ctx, ator, id);
    return { ...albumResumo(album), regra: conteudo.regra, base_legal: album.baseLegal, finalidade_imagem: album.finalidade, pode_gerenciar: edita };
  }

  private async detalheVideo(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<VideoDetalheDto> {
    const { video, conteudo, edita } = await this.acessoVideo(ctx, ator, id);
    return { ...videoResumo(video), regra: conteudo.regra, base_legal: video.baseLegal, finalidade_imagem: video.finalidade, pode_gerenciar: edita };
  }
}

function resumo(m: AlbumRegistro | VideoRegistro) {
  return {
    id: m.id,
    titulo: m.titulo,
    descricao: m.descricao,
    categoria: m.categoria,
    autor: m.autor,
    publicado_em: m.publicadoEm?.toISOString() ?? null,
    visualizacoes: m.visualizacoes,
  };
}

const albumResumo = (a: AlbumRegistro): AlbumResumoDto => ({ ...resumo(a), quantidade_fotos: a.quantidadeFotos, capa_foto_id: a.capaFotoId });
const videoResumo = (v: VideoRegistro): VideoResumoDto => ({ ...resumo(v), origem: v.origem, url: v.url, duracao_segundos: v.duracaoSegundos, ocultado: v.ocultado });
