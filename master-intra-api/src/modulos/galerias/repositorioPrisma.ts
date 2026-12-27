import { Prisma } from '@prisma/client';
import {
  AlvoRemocaoImagem,
  StatusPedidoRemocao,
  StatusProcessamentoMidia,
  TipoConteudo,
  TipoMidiaGaleria,
  type CategoriaGaleriaDto,
  type Id,
  type ListarPedidosRemocaoQuery,
  type SalvarCategoriaGaleriaEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { condicoesPublicavel, incluirConteudo, naOrdem, paginarIds, resumoDe } from '../comum/sqlPublicavel.js';
import type {
  AlbumRegistro,
  AlvoRemocao,
  DadosMidia,
  DadosVideo,
  FiltroGaleria,
  NovoPedido,
  PedidoRegistro,
  RepositorioGalerias,
  RepositorioRemocao,
  RespostaPedido,
  VideoRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;
const { PROCESSADA } = StatusProcessamentoMidia;
const fotoVisivel = { excluido_em: null, ocultada_em: null, status_processamento: PROCESSADA } as const;
const camposCategoria = { id: true, tipo: true, nome: true, icone: true, ordem: true } as const;

const incluirMidia = {
  conteudo: { include: { ...incluirConteudo.conteudo.include, _count: { select: { visualizacoes: true } } } },
  categoria: referencia,
} as const;
const incluirAlbum = {
  ...incluirMidia,
  album_fotos: { where: fotoVisivel, orderBy: [{ ordem: 'asc' }, { id: 'asc' }], take: 1, select: { id: true } },
  _count: { select: { album_fotos: { where: fotoVisivel } } },
} satisfies Prisma.AlbumInclude;
type LinhaAlbum = Prisma.AlbumGetPayload<{ include: typeof incluirAlbum }>;
type LinhaVideo = Prisma.VideoGetPayload<{ include: typeof incluirMidia }>;

const colunasMidia = (d: DadosMidia) => ({ categoria_id: d.categoriaId, base_legal: d.baseLegal, finalidade_imagem: d.finalidade });
const colunasVideo = (d: DadosVideo) => ({ ...colunasMidia(d), origem: d.origem, anexo_id: d.anexoId, url: d.url, duracao_segundos: d.duracaoSegundos });

function midiaDe(l: LinhaAlbum | LinhaVideo) {
  return {
    ...resumoDe(l.conteudo),
    categoria: l.categoria,
    descricao: l.conteudo.resumo,
    baseLegal: l.base_legal,
    finalidade: l.finalidade_imagem,
    visualizacoes: l.conteudo._count.visualizacoes,
  };
}

export class RepositorioGaleriasPrisma implements RepositorioGalerias {
  listarCategorias(ctx: ContextoTransacao, tipo?: TipoMidiaGaleria): Promise<CategoriaGaleriaDto[]> {
    return tx(ctx).categoriaGaleria.findMany({
      where: { excluido_em: null, ...(tipo ? { tipo } : {}) },
      select: camposCategoria,
      orderBy: [{ tipo: 'asc' }, { ordem: 'asc' }, { nome: 'asc' }],
    });
  }

  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaGaleriaDto | null> {
    return tx(ctx).categoriaGaleria.findFirst({ where: { id, excluido_em: null }, select: camposCategoria });
  }

  async criarCategoria(ctx: ContextoTransacao, d: SalvarCategoriaGaleriaEntrada): Promise<CategoriaGaleriaDto> {
    const excluida = await tx(ctx).categoriaGaleria.findFirst({ where: { tipo: d.tipo, nome: d.nome, excluido_em: { not: null } }, select: { id: true } });
    if (excluida) return tx(ctx).categoriaGaleria.update({ where: { id: excluida.id }, data: { icone: d.icone, ordem: d.ordem, excluido_em: null }, select: camposCategoria });
    return tx(ctx).categoriaGaleria.create({ data: { empresa_id: ctx.empresaId, tipo: d.tipo, nome: d.nome, icone: d.icone, ordem: d.ordem }, select: camposCategoria });
  }

  atualizarCategoria(ctx: ContextoTransacao, id: Id, d: SalvarCategoriaGaleriaEntrada): Promise<CategoriaGaleriaDto> {
    return tx(ctx).categoriaGaleria.update({ where: { id }, data: { tipo: d.tipo, nome: d.nome, icone: d.icone, ordem: d.ordem }, select: camposCategoria });
  }

  async categoriaEmUso(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    const where = { categoria_id: id, conteudo: { excluido_em: null } };
    return (await tx(ctx).album.count({ where })) > 0 || (await tx(ctx).video.count({ where })) > 0;
  }

  async excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).categoriaGaleria.update({ where: { id }, data: { excluido_em: quando } });
  }

  // ---------------------------------------------------------------- álbuns

  async criarAlbum(ctx: ContextoTransacao, conteudoId: Id, dados: DadosMidia): Promise<Id> {
    return (await tx(ctx).album.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...colunasMidia(dados) }, select: { id: true } })).id;
  }

  async atualizarAlbum(ctx: ContextoTransacao, albumId: Id, dados: DadosMidia): Promise<void> {
    await tx(ctx).album.update({ where: { id: albumId }, data: colunasMidia(dados) });
  }

  async buscarAlbum(ctx: ContextoTransacao, conteudoId: Id): Promise<AlbumRegistro | null> {
    return (await this.albuns(ctx, [conteudoId]))[0] ?? null;
  }

  async listarAlbuns(ctx: ContextoTransacao, f: FiltroGaleria): Promise<PaginaRegistros<AlbumRegistro>> {
    const { itens, total } = await this.pagina(ctx, TipoConteudo.ALBUM, Prisma.sql`albuns`, f);
    return { itens: naOrdem(itens, await this.albuns(ctx, itens)), total };
  }

  // ---------------------------------------------------------------- vídeos

  async criarVideo(ctx: ContextoTransacao, conteudoId: Id, dados: DadosVideo): Promise<Id> {
    return (await tx(ctx).video.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...colunasVideo(dados) }, select: { id: true } })).id;
  }

  async atualizarVideo(ctx: ContextoTransacao, videoId: Id, dados: DadosVideo): Promise<void> {
    await tx(ctx).video.update({ where: { id: videoId }, data: colunasVideo(dados) });
  }

  async buscarVideo(ctx: ContextoTransacao, conteudoId: Id): Promise<VideoRegistro | null> {
    return (await this.videos(ctx, [conteudoId]))[0] ?? null;
  }

  async listarVideos(ctx: ContextoTransacao, f: FiltroGaleria): Promise<PaginaRegistros<VideoRegistro>> {
    const { itens, total } = await this.pagina(ctx, TipoConteudo.VIDEO, Prisma.sql`videos`, f, f.leitor ? [Prisma.sql`m.ocultado_em IS NULL`] : []);
    return { itens: naOrdem(itens, await this.videos(ctx, itens)), total };
  }

  // ---------------------------------------------------------------- internos

  private pagina(ctx: ContextoTransacao, tipo: TipoConteudo, tabela: Prisma.Sql, f: FiltroGaleria, extras: readonly Prisma.Sql[] = []): Promise<PaginaRegistros<Id>> {
    const conds = [...condicoesPublicavel(tipo, f.leitor, f.agora, f.busca), ...extras];
    if (f.autorId !== undefined) conds.push(Prisma.sql`c.autor_id = ${f.autorId}`);
    if (f.categoriaId !== undefined) conds.push(Prisma.sql`m.categoria_id = ${f.categoriaId}`);
    return paginarIds(
      ctx,
      Prisma.sql`c.id`,
      Prisma.sql`FROM ${tabela} m JOIN conteudos c ON c.empresa_id = m.empresa_id AND c.id = m.conteudo_id WHERE ${Prisma.join(conds, ' AND ')}`,
      Prisma.sql`c.publicado_em DESC, c.id DESC`,
      f,
    );
  }

  private async albuns(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<AlbumRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const linhas = await tx(ctx).album.findMany({ where: { conteudo_id: { in: [...conteudoIds] }, conteudo: { excluido_em: null } }, include: incluirAlbum });
    return linhas.map((l) => ({ ...midiaDe(l), albumId: l.id, quantidadeFotos: l._count.album_fotos, capaFotoId: l.album_fotos[0]?.id ?? null }));
  }

  private async videos(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<VideoRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const linhas = await tx(ctx).video.findMany({ where: { conteudo_id: { in: [...conteudoIds] }, conteudo: { excluido_em: null } }, include: incluirMidia });
    return linhas.map((l) => ({
      ...midiaDe(l),
      videoId: l.id,
      origem: l.origem,
      anexoId: l.anexo_id,
      url: l.url,
      duracaoSegundos: l.duracao_segundos,
      ocultado: l.ocultado_em !== null,
    }));
  }
}

// ------------------------------------------------------------------ pedidos de remoção

const conteudoDoPedido = { select: { id: true, titulo: true } } as const;
const incluirPedido = {
  solicitante: referencia,
  album_foto: { select: { id: true, album: { select: { conteudo: conteudoDoPedido } } } },
  evento_foto: { select: { id: true, evento: { select: { conteudo: conteudoDoPedido } } } },
  video: { select: { conteudo: conteudoDoPedido } },
} satisfies Prisma.PedidoRemocaoImagemInclude;
type LinhaPedido = Prisma.PedidoRemocaoImagemGetPayload<{ include: typeof incluirPedido }>;
const semDecisao = { status: { in: [StatusPedidoRemocao.PENDENTE, StatusPedidoRemocao.EM_ANALISE] } };

const chaveDoAlvo = (a: AlvoRemocao) => ({
  album_foto_id: a.alvo === AlvoRemocaoImagem.FOTO_ALBUM ? a.internoId : null,
  evento_foto_id: a.alvo === AlvoRemocaoImagem.FOTO_EVENTO ? a.internoId : null,
  video_id: a.alvo === AlvoRemocaoImagem.VIDEO ? a.internoId : null,
});

export class RepositorioRemocaoPrisma implements RepositorioRemocao {
  async buscarAlvo(ctx: ContextoTransacao, alvo: AlvoRemocaoImagem, alvoId: Id): Promise<AlvoRemocao | null> {
    const cliente = tx(ctx);
    if (alvo === AlvoRemocaoImagem.FOTO_ALBUM) {
      await cliente.$queryRaw`SELECT id FROM album_fotos WHERE id = ${alvoId} FOR NO KEY UPDATE`;
      const l = await cliente.albumFoto.findFirst({ where: { id: alvoId, excluido_em: null, album: { conteudo: { excluido_em: null } } }, include: { album: true } });
      if (!l) return null;
      const disponivel = l.status_processamento === PROCESSADA;
      return { alvo, alvoId, internoId: l.id, tipo: TipoConteudo.ALBUM, conteudoId: l.album.conteudo_id, anexoId: l.anexo_id, baseLegal: l.album.base_legal, disponivel, ocultado: l.ocultada_em !== null };
    }
    if (alvo === AlvoRemocaoImagem.FOTO_EVENTO) {
      await cliente.$queryRaw`SELECT id FROM evento_fotos WHERE id = ${alvoId} FOR NO KEY UPDATE`;
      const l = await cliente.eventoFoto.findFirst({ where: { id: alvoId, excluido_em: null, evento: { conteudo: { excluido_em: null } } }, include: { evento: true } });
      if (!l) return null;
      const disponivel = l.status_processamento === PROCESSADA;
      return { alvo, alvoId, internoId: l.id, tipo: TipoConteudo.EVENTO, conteudoId: l.evento.conteudo_id, anexoId: l.anexo_id, baseLegal: null, disponivel, ocultado: l.ocultada_em !== null };
    }
    await cliente.$queryRaw`SELECT id FROM videos WHERE conteudo_id = ${alvoId} FOR NO KEY UPDATE`;
    const l = await cliente.video.findFirst({ where: { conteudo_id: alvoId, conteudo: { excluido_em: null } } });
    return l && { alvo, alvoId, internoId: l.id, tipo: TipoConteudo.VIDEO, conteudoId: alvoId, anexoId: l.anexo_id, baseLegal: l.base_legal, disponivel: true, ocultado: l.ocultado_em !== null };
  }

  async definirOcultacao(ctx: ContextoTransacao, a: AlvoRemocao, quando: Date | null): Promise<void> {
    const where = { id: a.internoId };
    if (a.alvo === AlvoRemocaoImagem.FOTO_ALBUM) await tx(ctx).albumFoto.update({ where, data: { ocultada_em: quando } });
    else if (a.alvo === AlvoRemocaoImagem.FOTO_EVENTO) await tx(ctx).eventoFoto.update({ where, data: { ocultada_em: quando } });
    else await tx(ctx).video.update({ where, data: { ocultado_em: quando } });
  }

  async criar(ctx: ContextoTransacao, a: AlvoRemocao, p: NovoPedido): Promise<Id> {
    const pedido = await tx(ctx).pedidoRemocaoImagem.create({
      data: { empresa_id: ctx.empresaId, ...chaveDoAlvo(a), solicitante_id: p.solicitanteId, solicitacao_lgpd_id: p.solicitacaoLgpdId, motivo: p.motivo, base_legal: a.baseLegal },
      select: { id: true },
    });
    return pedido.id;
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<PedidoRegistro | null> {
    const l = await tx(ctx).pedidoRemocaoImagem.findFirst({ where: { id }, include: incluirPedido });
    return l && this.registro(l);
  }

  async listar(ctx: ContextoTransacao, f: ListarPedidosRemocaoQuery): Promise<PaginaRegistros<PedidoRegistro>> {
    const where = f.status ? { status: f.status } : {};
    const total = await tx(ctx).pedidoRemocaoImagem.count({ where });
    const linhas = await tx(ctx).pedidoRemocaoImagem.findMany({
      where,
      include: incluirPedido,
      orderBy: [{ criado_em: 'desc' }, { id: 'desc' }],
      skip: deslocamento(f),
      take: f.por_pagina,
    });
    return { itens: linhas.map((l) => this.registro(l)), total };
  }

  async pendentes(ctx: ContextoTransacao, a: AlvoRemocao) {
    const linhas = await tx(ctx).pedidoRemocaoImagem.findMany({ where: { ...chaveDoAlvo(a), ...semDecisao }, select: { id: true, solicitante_id: true, solicitacao_lgpd_id: true } });
    return linhas.map((l) => ({ id: l.id, solicitanteId: l.solicitante_id, solicitacaoLgpdId: l.solicitacao_lgpd_id }));
  }

  async responder(ctx: ContextoTransacao, id: Id, r: RespostaPedido): Promise<void> {
    await tx(ctx).pedidoRemocaoImagem.update({ where: { id }, data: { status: r.status, analisado_por_id: r.analisadoPorId, resposta: r.resposta, analisado_em: r.quando } });
  }

  private registro(l: LinhaPedido): PedidoRegistro {
    const conteudo = l.album_foto?.album.conteudo ?? l.evento_foto?.evento.conteudo ?? l.video?.conteudo;
    if (!conteudo) throw new Error(`pedido de remoção ${l.id} sem alvo`);
    return {
      id: l.id,
      alvo: l.album_foto ? AlvoRemocaoImagem.FOTO_ALBUM : l.evento_foto ? AlvoRemocaoImagem.FOTO_EVENTO : AlvoRemocaoImagem.VIDEO,
      alvoId: l.album_foto?.id ?? l.evento_foto?.id ?? conteudo.id,
      conteudoId: conteudo.id,
      conteudoTitulo: conteudo.titulo,
      solicitante: l.solicitante,
      motivo: l.motivo,
      baseLegal: l.base_legal,
      status: l.status,
      solicitacaoLgpdId: l.solicitacao_lgpd_id,
      resposta: l.resposta,
      analisadoEm: l.analisado_em,
      criadoEm: l.criado_em,
    };
  }
}
