import { z } from 'zod';
import {
  arquivoSchema,
  conteudoPastaSchema,
  downloadArquivoSchema,
  envioArquivoSchema,
  itemLixeiraSchema,
  linkDownloadSchema,
  pastaSchema,
  permissoesItemSchema,
  respostaPaginadaSchema,
  versaoArquivoSchema,
  type ArquivoDto,
  type BuscarArquivosQuery,
  type ConteudoPastaDto,
  type CriarLinkDownloadEntrada,
  type CriarPastaEntrada,
  type DefinirPermissoesEntrada,
  type DownloadArquivoDto,
  type EditarArquivoEntrada,
  type EditarPastaEntrada,
  type EnvioArquivoDto,
  type ItemLixeiraDto,
  type LinkDownloadDto,
  type PastaDto,
  type PermissoesItemDto,
  type VersaoArquivoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaArquivos = respostaPaginadaSchema(arquivoSchema);
const paginaLixeira = respostaPaginadaSchema(itemLixeiraSchema);
const paginaDownloads = respostaPaginadaSchema(downloadArquivoSchema);

export async function obterConteudoPasta(pastaId?: number): Promise<ConteudoPastaDto> {
  const { data } = await clienteHttp.get<unknown>('/arquivos/conteudo', {
    params: pastaId !== undefined ? { pasta_id: pastaId } : undefined,
  });
  return conteudoPastaSchema.parse(data);
}

export async function buscarArquivos(query: Partial<BuscarArquivosQuery>): Promise<Pagina<ArquivoDto>> {
  const { data } = await clienteHttp.get<unknown>('/arquivos', { params: query });
  return paginaArquivos.parse(data);
}

export async function criarPasta(entrada: CriarPastaEntrada): Promise<PastaDto> {
  const { data } = await clienteHttp.post<unknown>('/arquivos/pastas', entrada);
  return pastaSchema.parse(data);
}

export async function editarPasta(id: number, entrada: EditarPastaEntrada): Promise<PastaDto> {
  const { data } = await clienteHttp.put<unknown>(`/arquivos/pastas/${id}`, entrada);
  return pastaSchema.parse(data);
}

export async function excluirPasta(id: number): Promise<void> {
  await clienteHttp.delete(`/arquivos/pastas/${id}`);
}

export async function obterPermissoesPasta(id: number): Promise<PermissoesItemDto> {
  const { data } = await clienteHttp.get<unknown>(`/arquivos/pastas/${id}/permissoes`);
  return permissoesItemSchema.parse(data);
}

export async function definirPermissoesPasta(id: number, entrada: DefinirPermissoesEntrada): Promise<PermissoesItemDto> {
  const { data } = await clienteHttp.put<unknown>(`/arquivos/pastas/${id}/permissoes`, entrada);
  return permissoesItemSchema.parse(data);
}

export async function enviarArquivosPasta(pastaId: number, arquivos: File[]): Promise<EnvioArquivoDto[]> {
  const corpo = new FormData();
  for (const arq of arquivos) {
    corpo.append('file', arq, arq.name);
  }
  const { data } = await clienteHttp.post<unknown>(`/arquivos/pastas/${pastaId}/arquivos`, corpo, {
    timeout: 120_000,
  });
  return z.array(envioArquivoSchema).parse(data);
}

export async function detalharArquivo(id: number): Promise<ArquivoDto> {
  const { data } = await clienteHttp.get<unknown>(`/arquivos/${id}`);
  return arquivoSchema.parse(data);
}

export async function editarArquivo(id: number, entrada: EditarArquivoEntrada): Promise<ArquivoDto> {
  const { data } = await clienteHttp.put<unknown>(`/arquivos/${id}`, entrada);
  return arquivoSchema.parse(data);
}

export async function excluirArquivo(id: number): Promise<void> {
  await clienteHttp.delete(`/arquivos/${id}`);
}

export async function obterPermissoesArquivo(id: number): Promise<PermissoesItemDto> {
  const { data } = await clienteHttp.get<unknown>(`/arquivos/${id}/permissoes`);
  return permissoesItemSchema.parse(data);
}

export async function definirPermissoesArquivo(id: number, entrada: DefinirPermissoesEntrada): Promise<PermissoesItemDto> {
  const { data } = await clienteHttp.put<unknown>(`/arquivos/${id}/permissoes`, entrada);
  return permissoesItemSchema.parse(data);
}

export async function listarVersoesArquivo(id: number): Promise<VersaoArquivoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/arquivos/${id}/versoes`);
  return z.array(versaoArquivoSchema).parse(data);
}

export async function restaurarVersaoArquivo(id: number, numero: number): Promise<ArquivoDto> {
  const { data } = await clienteHttp.post<unknown>(`/arquivos/${id}/versoes/${numero}/restaurar`);
  return arquivoSchema.parse(data);
}

export async function preVisualizarArquivoBlob(id: number, versao?: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/arquivos/${id}/pre-visualizacao`, {
    params: versao !== undefined ? { versao } : undefined,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function baixarArquivoBlob(id: number, versao?: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/arquivos/${id}/download`, {
    params: versao !== undefined ? { versao } : undefined,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function listarDownloadsArquivo(id: number, pagina = 1): Promise<Pagina<DownloadArquivoDto>> {
  const { data } = await clienteHttp.get<unknown>(`/arquivos/${id}/downloads`, { params: { pagina, por_pagina: 20 } });
  return paginaDownloads.parse(data);
}

export async function criarLinkDownload(id: number, entrada: CriarLinkDownloadEntrada): Promise<LinkDownloadDto> {
  const { data } = await clienteHttp.post<unknown>(`/arquivos/${id}/links`, entrada);
  return linkDownloadSchema.parse(data);
}

export async function listarLixeiraArquivos(pagina = 1): Promise<Pagina<ItemLixeiraDto>> {
  const { data } = await clienteHttp.get<unknown>('/arquivos/lixeira', { params: { pagina, por_pagina: 20 } });
  return paginaLixeira.parse(data);
}

export async function restaurarItemLixeira(id: number): Promise<void> {
  await clienteHttp.post(`/arquivos/lixeira/${id}/restaurar`);
}
