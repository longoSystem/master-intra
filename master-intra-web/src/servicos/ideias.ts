import {
  acompanhamentoIdeiaSchema,
  campanhaDetalheSchema,
  campanhaResumoSchema,
  comentarioIdeiaSchema,
  ideiaDetalheSchema,
  ideiaEnviadaSchema,
  ideiaResumoSchema,
  respostaPaginadaSchema,
  type AcompanhamentoIdeiaDto,
  type AvaliarIdeiaEntrada,
  type CampanhaDetalheDto,
  type CampanhaResumoDto,
  type ComentarioIdeiaDto,
  type ConverterIdeiaEntrada,
  type DecidirIdeiaEntrada,
  type EnviarIdeiaEntrada,
  type IdeiaDetalheDto,
  type IdeiaEnviadaDto,
  type IdeiaResumoDto,
  type ListarCampanhasQuery,
  type ListarIdeiasQuery,
  type PremiarIdeiaEntrada,
  type SalvarCampanhaEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaCampanhas = respostaPaginadaSchema(campanhaResumoSchema);
const paginaIdeias = respostaPaginadaSchema(ideiaResumoSchema);
const paginaComentarios = respostaPaginadaSchema(comentarioIdeiaSchema);

// ------------------------------------------------------------------ campanhas

export async function listarCampanhas(query: Partial<ListarCampanhasQuery>): Promise<Pagina<CampanhaResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/ideias/campanhas', { params: query });
  return paginaCampanhas.parse(data);
}

export async function buscarCampanha(id: number): Promise<CampanhaDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/ideias/campanhas/${id}`);
  return campanhaDetalheSchema.parse(data);
}

export async function salvarCampanha(id: number | null, entrada: SalvarCampanhaEntrada): Promise<CampanhaDetalheDto> {
  const { data } =
    id === null ? await clienteHttp.post<unknown>('/ideias/campanhas', entrada) : await clienteHttp.put<unknown>(`/ideias/campanhas/${id}`, entrada);
  return campanhaDetalheSchema.parse(data);
}

export async function excluirCampanha(id: number): Promise<void> {
  await clienteHttp.delete(`/ideias/campanhas/${id}`);
}

export async function encerrarCampanha(id: number): Promise<CampanhaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/campanhas/${id}/encerrar`);
  return campanhaDetalheSchema.parse(data);
}

export async function enviarIdeia(campanhaId: number, entrada: EnviarIdeiaEntrada): Promise<IdeiaEnviadaDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/campanhas/${campanhaId}/ideias`, entrada);
  return ideiaEnviadaSchema.parse(data);
}

// ------------------------------------------------------------------ ideias

export async function listarIdeias(query: Partial<ListarIdeiasQuery>): Promise<Pagina<IdeiaResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/ideias', { params: query });
  return paginaIdeias.parse(data);
}

export async function acompanharIdeia(codigo: string): Promise<AcompanhamentoIdeiaDto> {
  const { data } = await clienteHttp.post<unknown>('/ideias/acompanhamento', { codigo });
  return acompanhamentoIdeiaSchema.parse(data);
}

export async function buscarIdeia(id: number): Promise<IdeiaDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/ideias/${id}`);
  return ideiaDetalheSchema.parse(data);
}

export async function baixarAnexoIdeia(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/ideias/${id}/anexo`, { responseType: 'blob' });
  return data;
}

export async function votarIdeia(id: number, favor: boolean): Promise<IdeiaDetalheDto> {
  const { data } = favor ? await clienteHttp.post<unknown>(`/ideias/${id}/voto`) : await clienteHttp.delete<unknown>(`/ideias/${id}/voto`);
  return ideiaDetalheSchema.parse(data);
}

export async function listarComentariosIdeia(id: number, pagina = 1, porPagina = 50): Promise<Pagina<ComentarioIdeiaDto>> {
  const { data } = await clienteHttp.get<unknown>(`/ideias/${id}/comentarios`, { params: { pagina, por_pagina: porPagina } });
  return paginaComentarios.parse(data);
}

export async function comentarIdeia(id: number, texto: string): Promise<ComentarioIdeiaDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/${id}/comentarios`, { texto });
  return comentarioIdeiaSchema.parse(data);
}

export async function excluirComentarioIdeia(ideiaId: number, comentarioId: number): Promise<void> {
  await clienteHttp.delete(`/ideias/${ideiaId}/comentarios/${comentarioId}`);
}

// ------------------------------------------------------------------ avaliação e implantação

export async function avaliarIdeia(id: number, entrada: AvaliarIdeiaEntrada): Promise<IdeiaDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/ideias/${id}/avaliacao`, entrada);
  return ideiaDetalheSchema.parse(data);
}

export async function decidirIdeia(id: number, entrada: DecidirIdeiaEntrada): Promise<IdeiaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/${id}/situacao`, entrada);
  return ideiaDetalheSchema.parse(data);
}

export async function premiarIdeia(id: number, entrada: PremiarIdeiaEntrada): Promise<IdeiaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/${id}/premio`, entrada);
  return ideiaDetalheSchema.parse(data);
}

export async function converterIdeiaEmTarefa(id: number, entrada: ConverterIdeiaEntrada): Promise<IdeiaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/ideias/${id}/tarefa`, entrada);
  return ideiaDetalheSchema.parse(data);
}
