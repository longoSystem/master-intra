import {
  divergenciaHoleriteSchema,
  holeriteDetalheSchema,
  holeriteResumoSchema,
  importacaoHoleriteSchema,
  reautenticarHoleriteRespostaSchema,
  respostaPaginadaSchema,
  tipoHoleriteSchema,
  type AtualizarTipoHoleriteEntrada,
  type CriarDivergenciaEntrada,
  type CriarTipoHoleriteEntrada,
  type DivergenciaHoleriteDto,
  type FormatoExportacao,
  type HoleriteDetalheDto,
  type HoleriteResumoDto,
  type ImportacaoHoleriteDto,
  type ImportarHoleriteEntrada,
  type ListarDivergenciasQuery,
  type ListarHoleritesQuery,
  type ListarImportacoesQuery,
  type PaginacaoMeta,
  type ReautenticarHoleriteResposta,
  type ResponderDivergenciaEntrada,
  type TipoHoleriteDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function listarTiposHolerite(): Promise<TipoHoleriteDto[]> {
  const { data } = await clienteHttp.get<unknown>('/holerites/tipos');
  return z.array(tipoHoleriteSchema).parse(data);
}

export async function criarTipoHolerite(entrada: CriarTipoHoleriteEntrada): Promise<TipoHoleriteDto> {
  const { data } = await clienteHttp.post<unknown>('/holerites/tipos', entrada);
  return tipoHoleriteSchema.parse(data);
}

export async function atualizarTipoHolerite(id: number, entrada: AtualizarTipoHoleriteEntrada): Promise<TipoHoleriteDto> {
  const { data } = await clienteHttp.patch<unknown>(`/holerites/tipos/${id}`, entrada);
  return tipoHoleriteSchema.parse(data);
}

export async function reautenticarHolerite(senha: string): Promise<ReautenticarHoleriteResposta> {
  const { data } = await clienteHttp.post<unknown>('/holerites/reautenticar', { senha });
  return reautenticarHoleriteRespostaSchema.parse(data);
}

export async function listarHolerites(
  query: Partial<ListarHoleritesQuery> = {},
): Promise<{ itens: HoleriteResumoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/holerites', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(holeriteResumoSchema).parse(data);
}

export async function obterHolerite(id: number, tokenReautenticacao?: string | null): Promise<HoleriteDetalheDto> {
  const headers = tokenReautenticacao ? { 'x-reautenticacao-holerite': tokenReautenticacao } : undefined;
  const { data } = await clienteHttp.get<unknown>(`/holerites/${id}`, { headers });
  return holeriteDetalheSchema.parse(data);
}

export async function baixarPdfHolerite(id: number, tokenReautenticacao?: string | null): Promise<Blob> {
  const headers = tokenReautenticacao ? { 'x-reautenticacao-holerite': tokenReautenticacao } : undefined;
  const { data } = await clienteHttp.get<Blob>(`/holerites/${id}/pdf`, { headers, responseType: 'blob' });
  return data;
}

export async function registrarCienciaHolerite(id: number): Promise<void> {
  await clienteHttp.post(`/holerites/${id}/ciencia`);
}

export async function apontarDivergenciaHolerite(
  id: number,
  entrada: CriarDivergenciaEntrada,
): Promise<DivergenciaHoleriteDto> {
  const { data } = await clienteHttp.post<unknown>(`/holerites/${id}/divergencias`, entrada);
  return divergenciaHoleriteSchema.parse(data);
}

export async function importarLoteHolerite(entrada: ImportarHoleriteEntrada): Promise<ImportacaoHoleriteDto> {
  const { data } = await clienteHttp.post<unknown>('/holerites/importacoes', entrada);
  return importacaoHoleriteSchema.parse(data);
}

export async function listarImportacoesHolerite(
  query: Partial<ListarImportacoesQuery> = {},
): Promise<{ itens: ImportacaoHoleriteDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/holerites/importacoes', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(importacaoHoleriteSchema).parse(data);
}

export async function obterImportacaoHolerite(id: number): Promise<ImportacaoHoleriteDto> {
  const { data } = await clienteHttp.get<unknown>(`/holerites/importacoes/${id}`);
  return importacaoHoleriteSchema.parse(data);
}

export async function publicarImportacaoHolerite(id: number): Promise<ImportacaoHoleriteDto> {
  const { data } = await clienteHttp.post<unknown>(`/holerites/importacoes/${id}/publicar`);
  return importacaoHoleriteSchema.parse(data);
}

export async function exportarConferenciaHolerite(id: number, formato: FormatoExportacao = 'csv'): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/holerites/importacoes/${id}/exportar`, {
    params: { formato },
    responseType: 'blob',
  });
  return data;
}

export async function listarDivergenciasHolerite(
  query: Partial<ListarDivergenciasQuery> = {},
): Promise<{ itens: DivergenciaHoleriteDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/holerites/divergencias', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(divergenciaHoleriteSchema).parse(data);
}

export async function responderDivergenciaHolerite(
  id: number,
  entrada: ResponderDivergenciaEntrada,
): Promise<DivergenciaHoleriteDto> {
  const { data } = await clienteHttp.patch<unknown>(`/holerites/divergencias/${id}`, entrada);
  return divergenciaHoleriteSchema.parse(data);
}
