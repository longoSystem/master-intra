import {
  cargoDetalheSchema,
  cargoSchema,
  competenciaSchema,
  departamentoSchema,
  meuCargoRespostaSchema,
  previaSegmentoRespostaSchema,
  respostaPaginadaSchema,
  segmentoSchema,
  unidadeSchema,
  type AtualizarCargoEntrada,
  type AtualizarCompetenciaEntrada,
  type AtualizarDepartamentoEntrada,
  type AtualizarSegmentoEntrada,
  type AtualizarUnidadeEntrada,
  type CargoDetalheDto,
  type CargoDto,
  type CompetenciaDto,
  type CriarCargoEntrada,
  type CriarCompetenciaEntrada,
  type CriarDepartamentoEntrada,
  type CriarSegmentoEntrada,
  type CriarUnidadeEntrada,
  type DefinirCompetenciasCargoEntrada,
  type DepartamentoDto,
  type MeuCargoResposta,
  type PreviaSegmentoResposta,
  type RegraSegmento,
  type SegmentoDto,
  type UnidadeDto,
} from '@master-intra/contratos';
import type { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** Entidades da estrutura organizacional (RF-EST-01..07). */
export type EntidadeEstrutura = 'unidades' | 'departamentos' | 'cargos' | 'competencias' | 'segmentos';

export interface MapaEntidades {
  unidades: { dto: UnidadeDto; criar: CriarUnidadeEntrada; atualizar: AtualizarUnidadeEntrada };
  departamentos: { dto: DepartamentoDto; criar: CriarDepartamentoEntrada; atualizar: AtualizarDepartamentoEntrada };
  cargos: { dto: CargoDto; criar: CriarCargoEntrada; atualizar: AtualizarCargoEntrada };
  competencias: { dto: CompetenciaDto; criar: CriarCompetenciaEntrada; atualizar: AtualizarCompetenciaEntrada };
  segmentos: { dto: SegmentoDto; criar: CriarSegmentoEntrada; atualizar: AtualizarSegmentoEntrada };
}

/** DTO retornado pela listagem de cada entidade. */
export type DtoEstrutura<E extends EntidadeEstrutura> = MapaEntidades[E]['dto'];

const ESQUEMAS: { [E in EntidadeEstrutura]: z.ZodType<MapaEntidades[E]['dto'], z.ZodTypeDef, unknown> } = {
  unidades: unidadeSchema,
  departamentos: departamentoSchema,
  cargos: cargoSchema,
  competencias: competenciaSchema,
  segmentos: segmentoSchema,
};

export interface FiltroEstrutura {
  readonly pagina: number;
  readonly busca?: string;
  readonly incluirInativos?: boolean;
  readonly porPagina?: number;
}

export async function listarEstrutura<E extends EntidadeEstrutura>(entidade: E, filtro: FiltroEstrutura): Promise<Pagina<MapaEntidades[E]['dto']>> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: filtro.porPagina ?? 20 };
  if (filtro.busca?.trim()) params['busca'] = filtro.busca.trim();
  if (filtro.incluirInativos) params['incluir_inativos'] = 'true';
  const { data } = await clienteHttp.get<unknown>(`/estrutura/${entidade}`, { params });
  return respostaPaginadaSchema(ESQUEMAS[entidade]).parse(data);
}

export async function criarEstrutura<E extends EntidadeEstrutura>(entidade: E, entrada: MapaEntidades[E]['criar']): Promise<MapaEntidades[E]['dto']> {
  const { data } = await clienteHttp.post<unknown>(`/estrutura/${entidade}`, entrada);
  return ESQUEMAS[entidade].parse(data);
}

export async function atualizarEstrutura<E extends EntidadeEstrutura>(
  entidade: E,
  id: number,
  entrada: MapaEntidades[E]['atualizar'],
): Promise<MapaEntidades[E]['dto']> {
  const { data } = await clienteHttp.patch<unknown>(`/estrutura/${entidade}/${id}`, entrada);
  return ESQUEMAS[entidade].parse(data);
}

export async function alternarEstrutura(entidade: EntidadeEstrutura, id: number, ativar: boolean): Promise<void> {
  await clienteHttp.post(`/estrutura/${entidade}/${id}/${ativar ? 'reativar' : 'inativar'}`);
}

export async function excluirEstrutura(entidade: EntidadeEstrutura, id: number): Promise<void> {
  await clienteHttp.delete(`/estrutura/${entidade}/${id}`);
}

export async function buscarCargo(id: number): Promise<CargoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/estrutura/cargos/${id}`);
  return cargoDetalheSchema.parse(data);
}

export async function definirCompetenciasCargo(id: number, entrada: DefinirCompetenciasCargoEntrada): Promise<CargoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/estrutura/cargos/${id}/competencias`, entrada);
  return cargoDetalheSchema.parse(data);
}

/** RF-EST-06: prévia dos membros de um segmento por regra. */
export async function previaSegmento(regra: RegraSegmento): Promise<PreviaSegmentoResposta> {
  const { data } = await clienteHttp.post<unknown>('/estrutura/segmentos/previa', { regra });
  return previaSegmentoRespostaSchema.parse(data);
}

/** Prévia de um segmento salvo (manual: membros atuais; regra: avaliação atual). */
export async function previaSegmentoSalvo(id: number): Promise<PreviaSegmentoResposta> {
  const { data } = await clienteHttp.get<unknown>(`/estrutura/segmentos/${id}/previa`);
  return previaSegmentoRespostaSchema.parse(data);
}

/** RF-EST-08: meu cargo. */
export async function buscarMeuCargo(): Promise<MeuCargoResposta> {
  const { data } = await clienteHttp.get<unknown>('/estrutura/meu-cargo');
  return meuCargoRespostaSchema.parse(data);
}
