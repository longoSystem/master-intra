import { z } from 'zod';
import {
  areaTarefaSchema,
  atividadeAreaSchema,
  comentarioTarefaSchema,
  quadroTarefasSchema,
  registroHorasSchema,
  respostaPaginadaSchema,
  resumoTarefasSchema,
  tarefaDetalheSchema,
  tarefaSchema,
  type AreaTarefaDto,
  type AtividadeAreaDto,
  type ComentarioTarefaDto,
  type CriarTarefaEntrada,
  type EditarTarefaEntrada,
  type ExportarTarefasQuery,
  type ListarAreasTarefaQuery,
  type ListarTarefasQuery,
  type MoverTarefaEntrada,
  type QuadroTarefasDto,
  type RegistrarHorasEntrada,
  type RegistroHorasDto,
  type ResumoTarefasDto,
  type SalvarAreaTarefaEntrada,
  type SalvarChecklistEntrada,
  type SalvarSubtarefaEntrada,
  type TarefaDetalheDto,
  type TarefaDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaAreas = respostaPaginadaSchema(areaTarefaSchema);
const paginaAtividades = respostaPaginadaSchema(atividadeAreaSchema);
const paginaTarefas = respostaPaginadaSchema(tarefaSchema);
const paginaComentarios = respostaPaginadaSchema(comentarioTarefaSchema);

export async function listarAreasTarefa(query: Partial<ListarAreasTarefaQuery> = {}): Promise<Pagina<AreaTarefaDto>> {
  const { data } = await clienteHttp.get<unknown>('/tarefas/areas', { params: query });
  return paginaAreas.parse(data);
}

export async function buscarAreaTarefa(id: number): Promise<AreaTarefaDto> {
  const { data } = await clienteHttp.get<unknown>(`/tarefas/areas/${id}`);
  return areaTarefaSchema.parse(data);
}

export async function salvarAreaTarefa(id: number | null, entrada: SalvarAreaTarefaEntrada): Promise<AreaTarefaDto> {
  if (id === null) {
    const { data } = await clienteHttp.post<unknown>('/tarefas/areas', entrada);
    return areaTarefaSchema.parse(data);
  }
  const { data } = await clienteHttp.put<unknown>(`/tarefas/areas/${id}`, entrada);
  return areaTarefaSchema.parse(data);
}

export async function listarAtividadesArea(id: number, pagina = 1, porPagina = 20): Promise<Pagina<AtividadeAreaDto>> {
  const { data } = await clienteHttp.get<unknown>(`/tarefas/areas/${id}/atividades`, {
    params: { pagina, por_pagina: porPagina },
  });
  return paginaAtividades.parse(data);
}

export async function obterResumoTarefas(): Promise<ResumoTarefasDto> {
  const { data } = await clienteHttp.get<unknown>('/tarefas/resumo');
  return resumoTarefasSchema.parse(data);
}

export async function obterQuadroTarefas(areaId?: number): Promise<QuadroTarefasDto> {
  const { data } = await clienteHttp.get<unknown>('/tarefas/quadro', {
    params: areaId ? { area_id: areaId } : undefined,
  });
  return quadroTarefasSchema.parse(data);
}

export async function listarTarefas(query: Partial<ListarTarefasQuery>): Promise<Pagina<TarefaDto>> {
  const { data } = await clienteHttp.get<unknown>('/tarefas', { params: query });
  return paginaTarefas.parse(data);
}

export async function exportarTarefas(query: Partial<ExportarTarefasQuery>): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>('/tarefas/exportar', {
    params: query,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function buscarTarefa(id: number): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/tarefas/${id}`);
  return tarefaDetalheSchema.parse(data);
}

export async function criarTarefa(entrada: CriarTarefaEntrada): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/tarefas', entrada);
  return tarefaDetalheSchema.parse(data);
}

export async function editarTarefa(id: number, entrada: EditarTarefaEntrada): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/tarefas/${id}`, entrada);
  return tarefaDetalheSchema.parse(data);
}

export async function excluirTarefa(id: number): Promise<void> {
  await clienteHttp.delete(`/tarefas/${id}`);
}

export async function moverTarefa(id: number, entrada: MoverTarefaEntrada): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${id}/situacao`, entrada);
  return tarefaDetalheSchema.parse(data);
}

export async function atribuirTarefa(id: number, responsavelId: number | null): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${id}/atribuir`, { responsavel_id: responsavelId });
  return tarefaDetalheSchema.parse(data);
}

export async function assumirTarefa(id: number): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${id}/assumir`);
  return tarefaDetalheSchema.parse(data);
}

export async function salvarSubtarefa(tarefaId: number, itemId: number | null, entrada: SalvarSubtarefaEntrada): Promise<TarefaDetalheDto> {
  if (itemId === null) {
    const { data } = await clienteHttp.post<unknown>(`/tarefas/${tarefaId}/subtarefas`, entrada);
    return tarefaDetalheSchema.parse(data);
  }
  const { data } = await clienteHttp.put<unknown>(`/tarefas/${tarefaId}/subtarefas/${itemId}`, entrada);
  return tarefaDetalheSchema.parse(data);
}

export async function excluirSubtarefa(tarefaId: number, itemId: number): Promise<void> {
  await clienteHttp.delete(`/tarefas/${tarefaId}/subtarefas/${itemId}`);
}

export async function salvarChecklist(tarefaId: number, itemId: number | null, entrada: SalvarChecklistEntrada): Promise<TarefaDetalheDto> {
  if (itemId === null) {
    const { data } = await clienteHttp.post<unknown>(`/tarefas/${tarefaId}/checklists`, entrada);
    return tarefaDetalheSchema.parse(data);
  }
  const { data } = await clienteHttp.put<unknown>(`/tarefas/${tarefaId}/checklists/${itemId}`, entrada);
  return tarefaDetalheSchema.parse(data);
}

export async function excluirChecklist(tarefaId: number, itemId: number): Promise<void> {
  await clienteHttp.delete(`/tarefas/${tarefaId}/checklists/${itemId}`);
}

export async function listarComentariosTarefa(tarefaId: number, pagina = 1): Promise<Pagina<ComentarioTarefaDto>> {
  const { data } = await clienteHttp.get<unknown>(`/tarefas/${tarefaId}/comentarios`, {
    params: { pagina, por_pagina: 20 },
  });
  return paginaComentarios.parse(data);
}

export async function comentarTarefa(tarefaId: number, texto: string): Promise<ComentarioTarefaDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${tarefaId}/comentarios`, { texto });
  return comentarioTarefaSchema.parse(data);
}

export async function listarHorasTarefa(tarefaId: number): Promise<RegistroHorasDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/tarefas/${tarefaId}/horas`);
  return z.array(registroHorasSchema).parse(data);
}

export async function registrarHorasTarefa(tarefaId: number, entrada: RegistrarHorasEntrada): Promise<RegistroHorasDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${tarefaId}/horas`, entrada);
  return registroHorasSchema.parse(data);
}

export async function excluirHorasTarefa(tarefaId: number, itemId: number): Promise<void> {
  await clienteHttp.delete(`/tarefas/${tarefaId}/horas/${itemId}`);
}

export async function anexarEmTarefa(tarefaId: number, anexosIds: number[]): Promise<TarefaDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/tarefas/${tarefaId}/anexos`, { anexos_ids: anexosIds });
  return tarefaDetalheSchema.parse(data);
}

export async function baixarAnexoTarefa(tarefaId: number, itemId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/tarefas/${tarefaId}/anexos/${itemId}`, {
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function removerAnexoTarefa(tarefaId: number, itemId: number): Promise<void> {
  await clienteHttp.delete(`/tarefas/${tarefaId}/anexos/${itemId}`);
}
