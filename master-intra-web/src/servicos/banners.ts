import { bannerSchema, respostaPaginadaSchema, type BannerDto, type SalvarBannerEntrada } from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** RF-CAN-01: gestão de banners (início e login), ordenados pela ordem de exibição. */
export async function listarBannersGestao(pagina: number, busca?: string): Promise<Pagina<BannerDto>> {
  const params: Record<string, string | number> = { pagina, por_pagina: 20, ordenar_por: 'ordem', direcao: 'asc' };
  if (busca?.trim()) params['busca'] = busca.trim();
  const { data } = await clienteHttp.get<unknown>('/banners/gestao', { params });
  return respostaPaginadaSchema(bannerSchema).parse(data);
}

export async function salvarBanner(id: number | null, entrada: SalvarBannerEntrada): Promise<BannerDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/banners', entrada) : await clienteHttp.put<unknown>(`/banners/${id}`, entrada);
  return bannerSchema.parse(data);
}

export async function excluirBanner(id: number): Promise<void> {
  await clienteHttp.delete(`/banners/${id}`);
}
