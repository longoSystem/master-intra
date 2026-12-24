import { z } from 'zod';
import {
  atividadeRecenteSchema,
  bannerSchema,
  contadoresInicioSchema,
  grupoMenuInicioSchema,
  linkAplicativoSchema,
  paineisInicioSchema,
  pendenciaSchema,
  pendentesLoginSchema,
  respostaPaginadaSchema,
  type AtividadeRecenteDto,
  type BannerDto,
  type ContadoresInicioDto,
  type GrupoMenuInicioDto,
  type LinkAplicativoDto,
  type PaineisInicioDto,
  type PendenciaDto,
  type PendentesLoginDto,
  type SalvarPaineisInicioEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

/** RN-INI-02: contadores do cabeçalho. */
export async function buscarContadores(): Promise<ContadoresInicioDto> {
  const { data } = await clienteHttp.get<unknown>('/inicio/contadores');
  return contadoresInicioSchema.parse(data);
}

/** RF-INI-01/03: menu agrupado por permissão e configuração. */
export async function buscarMenu(): Promise<GrupoMenuInicioDto[]> {
  const { data } = await clienteHttp.get<unknown>('/inicio/menu');
  return z.array(grupoMenuInicioSchema).parse(data);
}

export async function buscarPaineis(): Promise<PaineisInicioDto> {
  const { data } = await clienteHttp.get<unknown>('/inicio/paineis');
  return paineisInicioSchema.parse(data);
}

export async function salvarPaineis(entrada: SalvarPaineisInicioEntrada): Promise<PaineisInicioDto> {
  const { data } = await clienteHttp.put<unknown>('/inicio/paineis', entrada);
  return paineisInicioSchema.parse(data);
}

export async function listarAtividades(limite = 10): Promise<AtividadeRecenteDto[]> {
  const { data } = await clienteHttp.get<unknown>('/inicio/atividades', { params: { limite } });
  return z.array(atividadeRecenteSchema).parse(data);
}

export async function listarPendencias(): Promise<PendenciaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/inicio/pendencias');
  return z.array(pendenciaSchema).parse(data);
}

export async function listarAplicativos(): Promise<LinkAplicativoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/inicio/aplicativos');
  return z.array(linkAplicativoSchema).parse(data);
}

/** RF-INI-10, RN-INI-01. */
export async function buscarComunicadosPendentes(): Promise<PendentesLoginDto> {
  const { data } = await clienteHttp.get<unknown>('/comunicados/pendentes-login');
  return pendentesLoginSchema.parse(data);
}

/** RF-INI-06: banners vigentes da página inicial. */
export async function listarBannersVigentes(): Promise<BannerDto[]> {
  const { data } = await clienteHttp.get<unknown>('/banners', { params: { pagina: 1, por_pagina: 10, ordenar_por: 'ordem', direcao: 'asc' } });
  return respostaPaginadaSchema(bannerSchema).parse(data).itens;
}

/** Imagem protegida: baixada com o access token e exibida via object URL. */
export async function baixarImagemBanner(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/banners/${id}/imagem`, { responseType: 'blob' });
  return data;
}
