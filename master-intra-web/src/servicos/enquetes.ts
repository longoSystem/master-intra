import {
  enqueteDetalheSchema,
  enqueteResumoSchema,
  rankingQuizSchema,
  respostaPaginadaSchema,
  resultadoEnqueteSchema,
  votoRegistradoSchema,
  type EnqueteDetalheDto,
  type EnqueteResumoDto,
  type FiltroEnquetes,
  type FormatoExportacao,
  type RankingQuizDto,
  type ResultadoEnqueteDto,
  type SalvarEnqueteEntrada,
  type TipoEnquete,
  type VotoRegistradoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroListaEnquetes {
  readonly pagina: number;
  readonly filtro: FiltroEnquetes;
  readonly tipo: TipoEnquete;
  readonly busca?: string;
}

const pagina = respostaPaginadaSchema(enqueteResumoSchema);

/** RF-ENQ-04/05/09: lista com filtro Abertas/Fechadas/Todas por tipo. */
export async function listarEnquetes(f: FiltroListaEnquetes): Promise<Pagina<EnqueteResumoDto>> {
  const params: Record<string, string | number> = { pagina: f.pagina, por_pagina: 20, filtro: f.filtro, tipo: f.tipo };
  if (f.busca?.trim()) params['busca'] = f.busca.trim();
  const { data } = await clienteHttp.get<unknown>('/enquetes', { params });
  return pagina.parse(data);
}

export async function buscarEnquete(id: number): Promise<EnqueteDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/enquetes/${id}`);
  return enqueteDetalheSchema.parse(data);
}

export async function salvarEnquete(id: number | null, entrada: SalvarEnqueteEntrada): Promise<EnqueteDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/enquetes', entrada) : await clienteHttp.put<unknown>(`/enquetes/${id}`, entrada);
  return enqueteDetalheSchema.parse(data);
}

export async function excluirEnquete(id: number): Promise<void> {
  await clienteHttp.delete(`/enquetes/${id}`);
}

export async function encerrarEnquete(id: number): Promise<EnqueteDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/enquetes/${id}/encerrar`);
  return enqueteDetalheSchema.parse(data);
}

/** RF-ENQ-06: voto único (a API recusa o segundo voto). */
export async function votarEnquete(id: number, opcaoIds: readonly number[]): Promise<VotoRegistradoDto> {
  const { data } = await clienteHttp.post<unknown>(`/enquetes/${id}/votar`, { opcao_ids: opcaoIds });
  return votoRegistradoSchema.parse(data);
}

/** RF-ENQ-07 / RN-ENQ-03. */
export async function buscarResultadoEnquete(id: number): Promise<ResultadoEnqueteDto> {
  const { data } = await clienteHttp.get<unknown>(`/enquetes/${id}/resultado`);
  return resultadoEnqueteSchema.parse(data);
}

/** RF-ENQ-10: classificação do quiz (criador). */
export async function buscarRankingQuiz(id: number): Promise<RankingQuizDto> {
  const { data } = await clienteHttp.get<unknown>(`/enquetes/${id}/ranking`);
  return rankingQuizSchema.parse(data);
}

/** RF-ENQ-11: exportação sem identificar votantes em enquete anônima. */
export async function exportarResultadoEnquete(id: number, formato: FormatoExportacao): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/enquetes/${id}/resultado/exportar`, { params: { formato }, responseType: 'blob', timeout: 120_000 });
  return data;
}
