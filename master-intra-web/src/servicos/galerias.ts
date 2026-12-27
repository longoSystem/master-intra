import { z } from 'zod';
import {
  albumDetalheSchema,
  albumResumoSchema,
  categoriaGaleriaSchema,
  fotoSchema,
  pedidoRemocaoSchema,
  progressoFotosSchema,
  respostaPaginadaSchema,
  videoDetalheSchema,
  videoResumoSchema,
  type AlbumDetalheDto,
  type AlbumResumoDto,
  type AnalisarRemocaoEntrada,
  type AtualizarAlbumEntrada,
  type CategoriaGaleriaDto,
  type FotoDto,
  type ListarGaleriaQuery,
  type ListarPedidosRemocaoQuery,
  type PedidoRemocaoDto,
  type PedirRemocaoEntrada,
  type ProgressoFotosDto,
  type SalvarAlbumEntrada,
  type SalvarCategoriaGaleriaEntrada,
  type SalvarVideoEntrada,
  type TipoMidiaGaleria,
  type VideoDetalheDto,
  type VideoResumoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaAlbuns = respostaPaginadaSchema(albumResumoSchema);
const paginaVideos = respostaPaginadaSchema(videoResumoSchema);
const paginaFotos = respostaPaginadaSchema(fotoSchema);
const paginaPedidos = respostaPaginadaSchema(pedidoRemocaoSchema);

// ------------------------------------------------------------------ categorias

export async function listarCategoriasGaleria(tipo?: TipoMidiaGaleria): Promise<CategoriaGaleriaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/galerias/categorias', { params: tipo ? { tipo } : undefined });
  return z.array(categoriaGaleriaSchema).parse(data);
}

export async function salvarCategoriaGaleria(id: number | null, entrada: SalvarCategoriaGaleriaEntrada): Promise<CategoriaGaleriaDto> {
  const { data } =
    id === null ? await clienteHttp.post<unknown>('/galerias/categorias', entrada) : await clienteHttp.put<unknown>(`/galerias/categorias/${id}`, entrada);
  return categoriaGaleriaSchema.parse(data);
}

export async function excluirCategoriaGaleria(id: number): Promise<void> {
  await clienteHttp.delete(`/galerias/categorias/${id}`);
}

// ------------------------------------------------------------------ álbuns

export async function listarAlbuns(query: Partial<ListarGaleriaQuery>): Promise<Pagina<AlbumResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/galerias/albuns', { params: query });
  return paginaAlbuns.parse(data);
}

export async function buscarAlbum(id: number): Promise<AlbumDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/galerias/albuns/${id}`);
  return albumDetalheSchema.parse(data);
}

export async function criarAlbum(entrada: SalvarAlbumEntrada): Promise<AlbumDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/galerias/albuns', entrada);
  return albumDetalheSchema.parse(data);
}

export async function atualizarAlbum(id: number, entrada: AtualizarAlbumEntrada): Promise<AlbumDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/galerias/albuns/${id}`, entrada);
  return albumDetalheSchema.parse(data);
}

export async function excluirAlbum(id: number): Promise<void> {
  await clienteHttp.delete(`/galerias/albuns/${id}`);
}

export async function listarFotosAlbum(id: number, pagina = 1, porPagina = 40): Promise<Pagina<FotoDto>> {
  const { data } = await clienteHttp.get<unknown>(`/galerias/albuns/${id}/fotos`, { params: { pagina, por_pagina: porPagina } });
  return paginaFotos.parse(data);
}

export async function adicionarFotosAlbum(id: number, anexoIds: readonly number[]): Promise<ProgressoFotosDto> {
  const { data } = await clienteHttp.post<unknown>(`/galerias/albuns/${id}/fotos`, { anexo_ids: anexoIds });
  return progressoFotosSchema.parse(data);
}

export async function progressoFotosAlbum(id: number): Promise<ProgressoFotosDto> {
  const { data } = await clienteHttp.get<unknown>(`/galerias/albuns/${id}/fotos/progresso`);
  return progressoFotosSchema.parse(data);
}

export async function reprocessarFotosAlbum(id: number): Promise<ProgressoFotosDto> {
  const { data } = await clienteHttp.post<unknown>(`/galerias/albuns/${id}/fotos/reprocessar`);
  return progressoFotosSchema.parse(data);
}

export async function legendarFotoAlbum(albumId: number, fotoId: number, legenda: string | null): Promise<FotoDto> {
  const { data } = await clienteHttp.patch<unknown>(`/galerias/albuns/${albumId}/fotos/${fotoId}`, { legenda });
  return fotoSchema.parse(data);
}

export async function excluirFotoAlbum(albumId: number, fotoId: number): Promise<void> {
  await clienteHttp.delete(`/galerias/albuns/${albumId}/fotos/${fotoId}`);
}

export async function baixarFotoAlbum(albumId: number, fotoId: number, miniatura = false): Promise<Blob> {
  const sufixo = miniatura ? 'miniatura' : 'arquivo';
  const { data } = await clienteHttp.get<Blob>(`/galerias/albuns/${albumId}/fotos/${fotoId}/${sufixo}`, { responseType: 'blob' });
  return data;
}

// ------------------------------------------------------------------ vídeos

export async function listarVideos(query: Partial<ListarGaleriaQuery>): Promise<Pagina<VideoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/galerias/videos', { params: query });
  return paginaVideos.parse(data);
}

export async function buscarVideo(id: number): Promise<VideoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/galerias/videos/${id}`);
  return videoDetalheSchema.parse(data);
}

export async function salvarVideo(id: number | null, entrada: SalvarVideoEntrada): Promise<VideoDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/galerias/videos', entrada) : await clienteHttp.put<unknown>(`/galerias/videos/${id}`, entrada);
  return videoDetalheSchema.parse(data);
}

export async function excluirVideo(id: number): Promise<void> {
  await clienteHttp.delete(`/galerias/videos/${id}`);
}

export async function baixarVideo(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/galerias/videos/${id}/arquivo`, { responseType: 'blob' });
  return data;
}

// ------------------------------------------------------------------ pedidos de remoção (RF-GAL-09)

export async function pedirRemocaoImagem(entrada: PedirRemocaoEntrada): Promise<PedidoRemocaoDto> {
  const { data } = await clienteHttp.post<unknown>('/galerias/pedidos-remocao', entrada);
  return pedidoRemocaoSchema.parse(data);
}

export async function listarPedidosRemocao(query: Partial<ListarPedidosRemocaoQuery>): Promise<Pagina<PedidoRemocaoDto>> {
  const { data } = await clienteHttp.get<unknown>('/galerias/pedidos-remocao', { params: query });
  return paginaPedidos.parse(data);
}

export async function analisarPedidoRemocao(id: number, entrada: AnalisarRemocaoEntrada): Promise<PedidoRemocaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/galerias/pedidos-remocao/${id}/analise`, entrada);
  return pedidoRemocaoSchema.parse(data);
}
