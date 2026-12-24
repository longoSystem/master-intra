import { z } from 'zod';
import {
  categoriaSchema,
  comentarioSchema,
  noticiaDetalheSchema,
  noticiaResumoSchema,
  respostaPaginadaSchema,
  resultadoEnvioEmailSchema,
  resumoReacoesSchema,
  type CategoriaDto,
  type ComentarioDto,
  type ModuloCodigo,
  type NoticiaDetalheDto,
  type NoticiaResumoDto,
  type ResultadoEnvioEmailDto,
  type ResumoReacoesDto,
  type SalvarCategoriaEntrada,
  type SalvarNoticiaEntrada,
  type TipoReacao,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroNoticias {
  readonly pagina: number;
  readonly porPagina?: number;
  readonly assunto?: string;
  readonly categoriaId?: number | null;
  readonly de?: string | null;
  readonly ate?: string | null;
}

const pagina = respostaPaginadaSchema(noticiaResumoSchema);

/** RF-NTC-01/02: lista publicada (gestao = true inclui rascunhos e pendentes de aprovação). */
export async function listarNoticias(filtro: FiltroNoticias, gestao = false): Promise<Pagina<NoticiaResumoDto>> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: filtro.porPagina ?? 12 };
  if (filtro.assunto?.trim()) params['assunto'] = filtro.assunto.trim();
  if (filtro.categoriaId) params['categoria_id'] = filtro.categoriaId;
  if (filtro.de) params['de'] = filtro.de;
  if (filtro.ate) params['ate'] = filtro.ate;
  const { data } = await clienteHttp.get<unknown>(gestao ? '/noticias/gestao' : '/noticias', { params });
  return pagina.parse(data);
}

export async function buscarNoticia(id: number): Promise<NoticiaDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/noticias/${id}`);
  return noticiaDetalheSchema.parse(data);
}

export async function salvarNoticia(id: number | null, entrada: SalvarNoticiaEntrada): Promise<NoticiaDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/noticias', entrada) : await clienteHttp.put<unknown>(`/noticias/${id}`, entrada);
  return noticiaDetalheSchema.parse(data);
}

export async function excluirNoticia(id: number): Promise<void> {
  await clienteHttp.delete(`/noticias/${id}`);
}

export async function despublicarNoticia(id: number): Promise<NoticiaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/noticias/${id}/despublicar`);
  return noticiaDetalheSchema.parse(data);
}

/** RF-NTC-09: aprovação antes da publicação. */
export async function decidirAprovacaoNoticia(id: number, aprovar: boolean): Promise<NoticiaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/noticias/${id}/${aprovar ? 'aprovar' : 'reprovar'}`);
  return noticiaDetalheSchema.parse(data);
}

/** RF-NTC-07: conteúdo sugerido. */
export async function listarSugestoes(id: number): Promise<NoticiaResumoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/noticias/${id}/sugestoes`);
  return z.array(noticiaResumoSchema).parse(data);
}

const utilSchema = noticiaDetalheSchema.shape.util;
export type UtilNoticia = z.infer<typeof utilSchema>;

export async function avaliarUtil(id: number, util: boolean): Promise<UtilNoticia> {
  const { data } = await clienteHttp.post<unknown>(`/noticias/${id}/util`, { util });
  return utilSchema.parse(data);
}

export async function enviarNoticiaEmail(id: number, usuarioIds: readonly number[]): Promise<ResultadoEnvioEmailDto> {
  const { data } = await clienteHttp.post<unknown>(`/noticias/${id}/enviar-email`, { usuario_ids: usuarioIds });
  return resultadoEnvioEmailSchema.parse(data);
}

export async function baixarImagemNoticia(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/noticias/${id}/imagem`, { responseType: 'blob' });
  return data;
}

export async function definirExigeAprovacao(categoriaId: number, exige: boolean): Promise<void> {
  await clienteHttp.put(`/noticias/categorias/${categoriaId}/aprovacao`, { exige_aprovacao: exige });
}

// --- Serviços transversais usados pela notícia (RF-GER-10/13) ---

export async function listarCategorias(modulo: ModuloCodigo): Promise<CategoriaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/categorias', { params: { modulo } });
  return z.array(categoriaSchema).parse(data);
}

export async function salvarCategoria(id: number | null, entrada: SalvarCategoriaEntrada): Promise<CategoriaDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/categorias', entrada) : await clienteHttp.put<unknown>(`/categorias/${id}`, entrada);
  return categoriaSchema.parse(data);
}

export async function listarComentarios(conteudoId: number, paginaAtual = 1): Promise<Pagina<ComentarioDto>> {
  const { data } = await clienteHttp.get<unknown>(`/conteudos/${conteudoId}/comentarios`, { params: { pagina: paginaAtual, por_pagina: 50 } });
  return respostaPaginadaSchema(comentarioSchema).parse(data);
}

export async function comentar(conteudoId: number, texto: string): Promise<ComentarioDto> {
  const { data } = await clienteHttp.post<unknown>(`/conteudos/${conteudoId}/comentarios`, { texto });
  return comentarioSchema.parse(data);
}

export async function buscarReacoes(conteudoId: number): Promise<ResumoReacoesDto> {
  const { data } = await clienteHttp.get<unknown>(`/conteudos/${conteudoId}/reacoes`);
  return resumoReacoesSchema.parse(data);
}

export async function reagir(conteudoId: number, tipo: TipoReacao | null): Promise<ResumoReacoesDto> {
  const { data } = tipo === null ? await clienteHttp.delete<unknown>(`/conteudos/${conteudoId}/reacao`) : await clienteHttp.put<unknown>(`/conteudos/${conteudoId}/reacao`, { tipo });
  return resumoReacoesSchema.parse(data);
}
