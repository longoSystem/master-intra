import {
  acessosRespostaSchema,
  engajamentoRespostaSchema,
  painelIndicadoresSchema,
  perfilRespostaSchema,
  prazosRespostaSchema,
  relatorioAgendadoSchema,
  respostaPaginadaSchema,
  type AcessosQuery,
  type AcessosRespostaDto,
  type EngajamentoRespostaDto,
  type ExportarIndicadoresQuery,
  type FiltroIndicadoresQuery,
  type PainelIndicadoresDto,
  type PerfilIndicadoresDto,
  type PrazosRespostaDto,
  type RelatorioAgendadoDto,
  type SalvarRelatorioEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaRelatorios = respostaPaginadaSchema(relatorioAgendadoSchema);

export async function obterPainelIndicadores(query: Partial<FiltroIndicadoresQuery>): Promise<PainelIndicadoresDto> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/painel', { params: query });
  return painelIndicadoresSchema.parse(data);
}

export async function obterAcessosIndicadores(query: Partial<AcessosQuery>): Promise<AcessosRespostaDto> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/acessos', { params: query });
  return acessosRespostaSchema.parse(data);
}

export async function obterEngajamentoIndicadores(query: Partial<FiltroIndicadoresQuery>): Promise<EngajamentoRespostaDto> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/engajamento', { params: query });
  return engajamentoRespostaSchema.parse(data);
}

export async function obterPrazosIndicadores(query: Partial<FiltroIndicadoresQuery>): Promise<PrazosRespostaDto> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/prazos', { params: query });
  return prazosRespostaSchema.parse(data);
}

export async function obterPerfilIndicadores(): Promise<PerfilIndicadoresDto> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/perfil');
  return perfilRespostaSchema.parse(data);
}

export async function exportarIndicadores(query: Partial<ExportarIndicadoresQuery>): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>('/indicadores/exportar', {
    params: query,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function listarRelatoriosAgendados(pagina = 1, porPagina = 20): Promise<Pagina<RelatorioAgendadoDto>> {
  const { data } = await clienteHttp.get<unknown>('/indicadores/relatorios', { params: { pagina, por_pagina: porPagina } });
  return paginaRelatorios.parse(data);
}

export async function criarRelatorioAgendado(entrada: SalvarRelatorioEntrada): Promise<RelatorioAgendadoDto> {
  const { data } = await clienteHttp.post<unknown>('/indicadores/relatorios', entrada);
  return relatorioAgendadoSchema.parse(data);
}

export async function atualizarRelatorioAgendado(id: number, entrada: SalvarRelatorioEntrada): Promise<RelatorioAgendadoDto> {
  const { data } = await clienteHttp.put<unknown>(`/indicadores/relatorios/${id}`, entrada);
  return relatorioAgendadoSchema.parse(data);
}

export async function excluirRelatorioAgendado(id: number): Promise<void> {
  await clienteHttp.delete(`/indicadores/relatorios/${id}`);
}
