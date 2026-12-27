import { z } from 'zod';
import {
  automacaoSchema,
  campanhaCalendarioSchema,
  campanhaProntaSchema,
  execucaoAutomacaoSchema,
  previaAutomacaoSchema,
  publicacaoPrevistaSchema,
  respostaPaginadaSchema,
  type AdiarPrevistaEntrada,
  type AdotarCampanhasEntrada,
  type AutomacaoDto,
  type CampanhaCalendarioDto,
  type CampanhaProntaDto,
  type ExecucaoAutomacaoDto,
  type ListarExecucoesQuery,
  type ListarPrevistasQuery,
  type PreviaAutomacaoDto,
  type PreviaAutomacaoEntrada,
  type PublicacaoPrevistaDto,
  type SalvarAutomacaoEntrada,
  type SalvarCampanhaCalendarioEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaAutomacoes = respostaPaginadaSchema(automacaoSchema);
const paginaCampanhas = respostaPaginadaSchema(campanhaCalendarioSchema);
const paginaPrevistas = respostaPaginadaSchema(publicacaoPrevistaSchema);
const paginaExecucoes = respostaPaginadaSchema(execucaoAutomacaoSchema);

export async function listarAutomacoes(pagina = 1, porPagina = 20): Promise<Pagina<AutomacaoDto>> {
  const { data } = await clienteHttp.get<unknown>('/campanhas/automacoes', { params: { pagina, por_pagina: porPagina } });
  return paginaAutomacoes.parse(data);
}

export async function obterAutomacao(id: number): Promise<AutomacaoDto> {
  const { data } = await clienteHttp.get<unknown>(`/campanhas/automacoes/${id}`);
  return automacaoSchema.parse(data);
}

export async function criarAutomacao(entrada: SalvarAutomacaoEntrada): Promise<AutomacaoDto> {
  const { data } = await clienteHttp.post<unknown>('/campanhas/automacoes', entrada);
  return automacaoSchema.parse(data);
}

export async function atualizarAutomacao(id: number, entrada: SalvarAutomacaoEntrada): Promise<AutomacaoDto> {
  const { data } = await clienteHttp.put<unknown>(`/campanhas/automacoes/${id}`, entrada);
  return automacaoSchema.parse(data);
}

export async function ativarAutomacao(id: number, ativa: boolean): Promise<AutomacaoDto> {
  const { data } = await clienteHttp.put<unknown>(`/campanhas/automacoes/${id}/ativacao`, { ativa });
  return automacaoSchema.parse(data);
}

export async function excluirAutomacao(id: number): Promise<void> {
  await clienteHttp.delete(`/campanhas/automacoes/${id}`);
}

export async function preVisualizarAutomacao(id: number, entrada: PreviaAutomacaoEntrada): Promise<PreviaAutomacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/campanhas/automacoes/${id}/previa`, entrada);
  return previaAutomacaoSchema.parse(data);
}

export async function listarCampanhasCalendario(pagina = 1, porPagina = 50): Promise<Pagina<CampanhaCalendarioDto>> {
  const { data } = await clienteHttp.get<unknown>('/campanhas/calendario', { params: { pagina, por_pagina: porPagina } });
  return paginaCampanhas.parse(data);
}

export async function criarCampanhaCalendario(entrada: SalvarCampanhaCalendarioEntrada): Promise<CampanhaCalendarioDto> {
  const { data } = await clienteHttp.post<unknown>('/campanhas/calendario', entrada);
  return campanhaCalendarioSchema.parse(data);
}

export async function atualizarCampanhaCalendario(id: number, entrada: SalvarCampanhaCalendarioEntrada): Promise<CampanhaCalendarioDto> {
  const { data } = await clienteHttp.put<unknown>(`/campanhas/calendario/${id}`, entrada);
  return campanhaCalendarioSchema.parse(data);
}

export async function excluirCampanhaCalendario(id: number): Promise<void> {
  await clienteHttp.delete(`/campanhas/calendario/${id}`);
}

export async function listarCampanhasProntas(): Promise<CampanhaProntaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/campanhas/prontas');
  return z.array(campanhaProntaSchema).parse(data);
}

export async function adotarCampanhasProntas(entrada: AdotarCampanhasEntrada): Promise<CampanhaProntaDto[]> {
  const { data } = await clienteHttp.post<unknown>('/campanhas/prontas/adotar', entrada);
  return z.array(campanhaProntaSchema).parse(data);
}

export async function listarPublicacoesPrevistas(query: Partial<ListarPrevistasQuery>): Promise<Pagina<PublicacaoPrevistaDto>> {
  const { data } = await clienteHttp.get<unknown>('/campanhas/previstas', { params: query });
  return paginaPrevistas.parse(data);
}

export async function adiarPublicacaoPrevista(id: number, entrada: AdiarPrevistaEntrada): Promise<PublicacaoPrevistaDto> {
  const { data } = await clienteHttp.post<unknown>(`/campanhas/previstas/${id}/adiar`, entrada);
  return publicacaoPrevistaSchema.parse(data);
}

export async function cancelarPublicacaoPrevista(id: number): Promise<PublicacaoPrevistaDto> {
  const { data } = await clienteHttp.post<unknown>(`/campanhas/previstas/${id}/cancelar`);
  return publicacaoPrevistaSchema.parse(data);
}

export async function listarExecucoesCampanhas(query: Partial<ListarExecucoesQuery>): Promise<Pagina<ExecucaoAutomacaoDto>> {
  const { data } = await clienteHttp.get<unknown>('/campanhas/execucoes', { params: query });
  return paginaExecucoes.parse(data);
}
