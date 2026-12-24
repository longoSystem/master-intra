import { z } from 'zod';
import {
  listaNotificacoesSchema,
  marcarTodasRespostaSchema,
  preferenciaNotificacaoSchema,
  type ListaNotificacoesDto,
  type ModuloCodigo,
  type PreferenciaNotificacaoDto,
  type SalvarPreferenciasEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

export interface FiltroNotificacoes {
  pagina: number;
  por_pagina: number;
  modulo?: ModuloCodigo;
  nao_lidas?: boolean;
}

export async function listarNotificacoes(filtro: FiltroNotificacoes): Promise<ListaNotificacoesDto> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: filtro.por_pagina };
  if (filtro.modulo) params['modulo'] = filtro.modulo;
  if (filtro.nao_lidas) params['nao_lidas'] = 'true';
  const { data } = await clienteHttp.get<unknown>('/notificacoes', { params });
  return listaNotificacoesSchema.parse(data);
}

export async function marcarLida(id: number): Promise<void> {
  await clienteHttp.post(`/notificacoes/${id}/lida`);
}

export async function marcarTodas(modulo?: ModuloCodigo): Promise<number> {
  const { data } = await clienteHttp.post<unknown>('/notificacoes/marcar-todas', modulo ? { modulo } : {});
  return marcarTodasRespostaSchema.parse(data).atualizadas;
}

export async function listarPreferencias(): Promise<PreferenciaNotificacaoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/notificacoes/preferencias');
  return z.array(preferenciaNotificacaoSchema).parse(data);
}

export async function salvarPreferencias(entrada: SalvarPreferenciasEntrada): Promise<PreferenciaNotificacaoDto[]> {
  const { data } = await clienteHttp.put<unknown>('/notificacoes/preferencias', entrada);
  return z.array(preferenciaNotificacaoSchema).parse(data);
}
