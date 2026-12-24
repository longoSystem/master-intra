import { z } from 'zod';
import {
  dadosInstitucionaisSchema,
  paginaInstitucionalSchema,
  respostaPaginadaSchema,
  unidadeInstitucionalSchema,
  visaoInstitucionalSchema,
  type DadosInstitucionaisDto,
  type PaginaInstitucionalDto,
  type SalvarDadosInstitucionaisEntrada,
  type SalvarPaginaInstitucionalEntrada,
  type SecaoInstitucional,
  type UnidadeInstitucionalDto,
  type VisaoInstitucionalDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** RF-INS-01/02: dados da empresa + sobre/missão/visão/valores. */
export async function buscarVisaoInstitucional(): Promise<VisaoInstitucionalDto> {
  const { data } = await clienteHttp.get<unknown>('/institucional');
  return visaoInstitucionalSchema.parse(data);
}

export async function salvarDadosInstitucionais(entrada: SalvarDadosInstitucionaisEntrada): Promise<DadosInstitucionaisDto> {
  const { data } = await clienteHttp.put<unknown>('/institucional/dados', entrada);
  return dadosInstitucionaisSchema.parse(data);
}

export async function baixarImagemEmpresa(qual: 'capa' | 'logotipo'): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/institucional/dados/imagens/${qual}`, { responseType: 'blob' });
  return data;
}

/** RF-INS-04: unidades do cadastro único. */
export async function listarUnidadesInstitucionais(): Promise<UnidadeInstitucionalDto[]> {
  const { data } = await clienteHttp.get<unknown>('/institucional/unidades');
  return z.array(unidadeInstitucionalSchema).parse(data);
}

/** RF-INS-03: páginas por seção (fotos paginadas). */
export async function listarPaginasInstitucionais(secao: SecaoInstitucional, pagina: number, porPagina = 12): Promise<Pagina<PaginaInstitucionalDto>> {
  const { data } = await clienteHttp.get<unknown>('/institucional/paginas', {
    params: { secao, pagina, por_pagina: porPagina, direcao: 'asc' },
  });
  return respostaPaginadaSchema(paginaInstitucionalSchema).parse(data);
}

export async function salvarPaginaInstitucional(id: number | null, entrada: SalvarPaginaInstitucionalEntrada): Promise<PaginaInstitucionalDto> {
  const { data } =
    id === null ? await clienteHttp.post<unknown>('/institucional/paginas', entrada) : await clienteHttp.put<unknown>(`/institucional/paginas/${id}`, entrada);
  return paginaInstitucionalSchema.parse(data);
}

export async function excluirPaginaInstitucional(id: number): Promise<void> {
  await clienteHttp.delete(`/institucional/paginas/${id}`);
}

export async function baixarImagemPagina(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/institucional/paginas/${id}/imagem`, { responseType: 'blob' });
  return data;
}
