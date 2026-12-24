import { z } from 'zod';
import {
  alcanceComunicadoSchema,
  comunicadoDetalheSchema,
  comunicadoResumoSchema,
  eventoComunicadoSchema,
  finalidadeComunicadoSchema,
  posicionamentoSchema,
  respostaPaginadaSchema,
  resultadoPosicionamentoSchema,
  type AlcanceComunicadoDto,
  type ComunicadoDetalheDto,
  type ComunicadoResumoDto,
  type EventoComunicadoDto,
  type FiltroCaixaEntrada,
  type FinalidadeComunicadoDto,
  type PosicionamentoDto,
  type PosicionarEntrada,
  type ResultadoPosicionamentoDto,
  type SalvarComunicadoEntrada,
  type SalvarFinalidadeEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** Caixas do módulo (RF-COM-10..12, RF-COM-18): a caixa vira o endpoint de listagem. */
export type CaixaComunicados = 'entrada' | 'saida' | 'arquivo' | 'gestao';

export interface FiltroComunicados {
  readonly pagina: number;
  readonly busca?: string;
  readonly filtro?: FiltroCaixaEntrada;
  readonly ordenarPor?: string;
  readonly direcao?: 'asc' | 'desc';
}

const paginaResumo = respostaPaginadaSchema(comunicadoResumoSchema);

export async function listarComunicados(caixa: CaixaComunicados, filtro: FiltroComunicados): Promise<Pagina<ComunicadoResumoDto>> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: 20 };
  if (filtro.busca?.trim()) params['busca'] = filtro.busca.trim();
  if (filtro.ordenarPor) params['ordenar_por'] = filtro.ordenarPor;
  if (filtro.direcao) params['direcao'] = filtro.direcao;
  let caminho = '/comunicados/enviados';
  if (caixa === 'entrada') {
    caminho = '/comunicados/caixa-entrada';
    if (filtro.filtro) params['filtro'] = filtro.filtro;
  } else if (caixa === 'gestao') {
    caminho = '/comunicados/gestao';
  } else if (caixa === 'arquivo') {
    params['arquivados'] = 'true';
  }
  const { data } = await clienteHttp.get<unknown>(caminho, { params });
  return paginaResumo.parse(data);
}

export async function buscarComunicado(id: number): Promise<ComunicadoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/comunicados/${id}`);
  return comunicadoDetalheSchema.parse(data);
}

export async function criarComunicado(entrada: SalvarComunicadoEntrada): Promise<ComunicadoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/comunicados', entrada);
  return comunicadoDetalheSchema.parse(data);
}

export async function atualizarComunicado(id: number, entrada: SalvarComunicadoEntrada): Promise<ComunicadoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/comunicados/${id}`, entrada);
  return comunicadoDetalheSchema.parse(data);
}

export async function cancelarComunicado(id: number): Promise<void> {
  await clienteHttp.post(`/comunicados/${id}/cancelar`);
}

/** Decisão 13.6: encerramento manual (motivo MANUAL) de comunicado sem limite de retorno. */
export async function encerrarComunicado(id: number): Promise<ComunicadoResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/comunicados/${id}/encerrar`);
  return comunicadoResumoSchema.parse(data);
}

export async function posicionar(id: number, entrada: PosicionarEntrada): Promise<ResultadoPosicionamentoDto> {
  const { data } = await clienteHttp.post<unknown>(`/comunicados/${id}/posicionamentos`, entrada);
  return resultadoPosicionamentoSchema.parse(data);
}

export async function listarPosicionamentos(id: number): Promise<PosicionamentoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/comunicados/${id}/posicionamentos`);
  return z.array(posicionamentoSchema).parse(data);
}

export async function buscarAlcanceComunicado(id: number): Promise<AlcanceComunicadoDto> {
  const { data } = await clienteHttp.get<unknown>(`/comunicados/${id}/alcance`);
  return alcanceComunicadoSchema.parse(data);
}

export async function listarHistoricoComunicado(id: number): Promise<EventoComunicadoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/comunicados/${id}/historico`);
  return z.array(eventoComunicadoSchema).parse(data);
}

export async function arquivarComunicado(id: number, arquivado: boolean): Promise<void> {
  await clienteHttp.post(`/comunicados/${id}/arquivar`, { arquivado });
}

/** RF-COM-20: PDF de evidência gerado na API. */
export async function baixarPdfComunicado(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/comunicados/${id}/pdf`, { responseType: 'blob', timeout: 60_000 });
  return data;
}

export async function baixarAnexoComunicado(id: number, anexoId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/comunicados/${id}/anexos/${anexoId}/download`, { responseType: 'blob', timeout: 60_000 });
  return data;
}

export async function listarFinalidades(incluirInativas = false): Promise<FinalidadeComunicadoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/comunicados/finalidades', { params: { incluir_inativas: String(incluirInativas) } });
  return z.array(finalidadeComunicadoSchema).parse(data);
}

export async function salvarFinalidade(id: number | null, entrada: SalvarFinalidadeEntrada): Promise<FinalidadeComunicadoDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/comunicados/finalidades', entrada) : await clienteHttp.put<unknown>(`/comunicados/finalidades/${id}`, entrada);
  return finalidadeComunicadoSchema.parse(data);
}
