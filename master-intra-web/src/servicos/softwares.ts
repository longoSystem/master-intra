import { z } from 'zod';
import {
  acessoSoftwareSchema,
  categoriaSoftwareSchema,
  respostaPaginadaSchema,
  softwareSchema,
  type AcessoSoftwareDto,
  type CategoriaSoftwareDto,
  type SalvarCategoriaSoftwareEntrada,
  type SalvarSoftwareEntrada,
  type SoftwareDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroSoftwares {
  readonly pagina: number;
  readonly porPagina?: number;
  readonly categoriaId?: number | null;
  readonly busca?: string;
  readonly favoritos?: boolean;
}

/** RF-SOF-01/03: categorias com a contagem visível ao usuário. */
export async function listarCategoriasSoftware(): Promise<CategoriaSoftwareDto[]> {
  const { data } = await clienteHttp.get<unknown>('/softwares/categorias');
  return z.array(categoriaSoftwareSchema).parse(data);
}

export async function salvarCategoriaSoftware(id: number | null, entrada: SalvarCategoriaSoftwareEntrada): Promise<CategoriaSoftwareDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/softwares/categorias', entrada) : await clienteHttp.put<unknown>(`/softwares/categorias/${id}`, entrada);
  return categoriaSoftwareSchema.parse(data);
}

export async function excluirCategoriaSoftware(id: number): Promise<void> {
  await clienteHttp.delete(`/softwares/categorias/${id}`);
}

/** RF-SOF-05: busca e filtros. */
export async function listarSoftwares(f: FiltroSoftwares): Promise<Pagina<SoftwareDto>> {
  const params: Record<string, string | number> = { pagina: f.pagina, por_pagina: f.porPagina ?? 100 };
  if (f.categoriaId) params['categoria_id'] = f.categoriaId;
  if (f.busca?.trim()) params['busca'] = f.busca.trim();
  if (f.favoritos) params['favoritos'] = 'true';
  const { data } = await clienteHttp.get<unknown>('/softwares', { params });
  return respostaPaginadaSchema(softwareSchema).parse(data);
}

/** Percorre todas as páginas: a tela agrupa e conta por categoria, então não pode truncar em 100. */
export async function listarTodosSoftwares(f: Omit<FiltroSoftwares, 'pagina' | 'porPagina'> = {}): Promise<SoftwareDto[]> {
  const itens: SoftwareDto[] = [];
  for (let pagina = 1; ; pagina++) {
    const r = await listarSoftwares({ ...f, pagina, porPagina: 100 });
    itens.push(...r.itens);
    if (!r.itens.length || itens.length >= r.paginacao.total) return itens;
  }
}

/** RF-SOF-04. */
export async function listarMaisAcessados(limite = 6): Promise<SoftwareDto[]> {
  const { data } = await clienteHttp.get<unknown>('/softwares/mais-acessados', { params: { limite } });
  return z.array(softwareSchema).parse(data);
}

export async function salvarSoftware(id: number | null, entrada: SalvarSoftwareEntrada): Promise<SoftwareDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/softwares', entrada) : await clienteHttp.put<unknown>(`/softwares/${id}`, entrada);
  return softwareSchema.parse(data);
}

export async function excluirSoftware(id: number): Promise<void> {
  await clienteHttp.delete(`/softwares/${id}`);
}

export async function definirFavorito(id: number, favorito: boolean): Promise<void> {
  if (favorito) await clienteHttp.put(`/softwares/${id}/favorito`);
  else await clienteHttp.delete(`/softwares/${id}/favorito`);
}

/** RF-SOF-02/04: registra o acesso (contagem de mais acessados). */
export async function registrarAcesso(id: number): Promise<AcessoSoftwareDto> {
  const { data } = await clienteHttp.post<unknown>(`/softwares/${id}/acesso`);
  return acessoSoftwareSchema.parse(data);
}
