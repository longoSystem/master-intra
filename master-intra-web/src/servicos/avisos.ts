import {
  alcanceAvisoSchema,
  avisoDetalheSchema,
  avisoResumoSchema,
  respostaPaginadaSchema,
  vistoAvisoSchema,
  type AbaAvisos,
  type AlcanceAvisoDto,
  type AvisoDetalheDto,
  type AvisoResumoDto,
  type SalvarAvisoEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroAvisos {
  readonly pagina: number;
  readonly aba?: AbaAvisos;
  readonly de?: string | null;
  readonly ate?: string | null;
  readonly assunto?: string;
  readonly autorId?: number | null;
}

function parametros(filtro: FiltroAvisos): Record<string, string | number> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: 20 };
  if (filtro.aba) params['aba'] = filtro.aba;
  if (filtro.de) params['de'] = filtro.de;
  if (filtro.ate) params['ate'] = filtro.ate;
  if (filtro.assunto?.trim()) params['assunto'] = filtro.assunto.trim();
  if (filtro.autorId) params['autor_id'] = filtro.autorId;
  return params;
}

const pagina = respostaPaginadaSchema(avisoResumoSchema);

/** RF-AVI-01..03: lista do usuário (abas Não vistos/Vistos). */
export async function listarAvisos(filtro: FiltroAvisos): Promise<Pagina<AvisoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/avisos', { params: parametros(filtro) });
  return pagina.parse(data);
}

/** RF-AVI-07: avisos que o usuário pode gerenciar. */
export async function listarAvisosGestao(filtro: FiltroAvisos): Promise<Pagina<AvisoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/avisos/gestao', { params: parametros({ ...filtro, aba: 'TODOS' }) });
  return pagina.parse(data);
}

/** RN-AVI-02: GET do detalhe não marca como visto. */
export async function buscarAviso(id: number): Promise<AvisoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/avisos/${id}`);
  return avisoDetalheSchema.parse(data);
}

export async function vistarAviso(id: number): Promise<string> {
  const { data } = await clienteHttp.post<unknown>(`/avisos/${id}/vistar`);
  return vistoAvisoSchema.parse(data).visto_em;
}

export async function salvarAviso(id: number | null, entrada: SalvarAvisoEntrada): Promise<AvisoDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/avisos', entrada) : await clienteHttp.put<unknown>(`/avisos/${id}`, entrada);
  return avisoDetalheSchema.parse(data);
}

export async function encerrarAviso(id: number): Promise<AvisoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/avisos/${id}/encerrar`);
  return avisoDetalheSchema.parse(data);
}

export async function excluirAviso(id: number): Promise<void> {
  await clienteHttp.delete(`/avisos/${id}`);
}

/** RF-AVI-08: quem viu / quem não viu e percentual. */
export async function buscarAlcanceAviso(id: number): Promise<AlcanceAvisoDto> {
  const { data } = await clienteHttp.get<unknown>(`/avisos/${id}/alcance`);
  return alcanceAvisoSchema.parse(data);
}
