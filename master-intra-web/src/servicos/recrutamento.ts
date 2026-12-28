import {
  avaliacaoCandidatoSchema,
  candidatoSchema,
  candidaturaSchema,
  indicacaoSchema,
  quadroVagaSchema,
  respostaPaginadaSchema,
  vagaSchema,
  type AtualizarStatusCandidaturaEntrada,
  type AtualizarVagaEntrada,
  type AvaliacaoCandidatoDto,
  type CandidatoDto,
  type CandidaturaDto,
  type CandidaturaExternaEntrada,
  type CriarAvaliacaoCandidatoEntrada,
  type CriarCandidatoEntrada,
  type CriarIndicacaoEntrada,
  type CriarVagaEntrada,
  type IndicacaoDto,
  type ListarCandidatosQuery,
  type ListarCandidaturasQuery,
  type ListarVagasQuery,
  type MoverEtapaCandidaturaEntrada,
  type PaginacaoMeta,
  type QuadroVagaDto,
  type VagaDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function listarVagas(
  query: Partial<ListarVagasQuery> = {},
): Promise<{ itens: VagaDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/recrutamento/vagas', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(vagaSchema).parse(data);
}

export async function obterVaga(id: number): Promise<VagaDto> {
  const { data } = await clienteHttp.get<unknown>(`/recrutamento/vagas/${id}`);
  return vagaSchema.parse(data);
}

export async function criarVaga(entrada: CriarVagaEntrada): Promise<VagaDto> {
  const { data } = await clienteHttp.post<unknown>('/recrutamento/vagas', entrada);
  return vagaSchema.parse(data);
}

export async function atualizarVaga(id: number, entrada: AtualizarVagaEntrada): Promise<VagaDto> {
  const { data } = await clienteHttp.patch<unknown>(`/recrutamento/vagas/${id}`, entrada);
  return vagaSchema.parse(data);
}

export async function listarCandidatos(
  query: Partial<ListarCandidatosQuery> = {},
): Promise<{ itens: CandidatoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/recrutamento/candidatos', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(candidatoSchema).parse(data);
}

export async function cadastrarCandidatoExterno(entrada: CriarCandidatoEntrada): Promise<CandidatoDto> {
  const { data } = await clienteHttp.post<unknown>('/recrutamento/candidatos', entrada);
  return candidatoSchema.parse(data);
}

export async function renovarPrivacidadeCandidato(id: number): Promise<CandidatoDto> {
  const { data } = await clienteHttp.post<unknown>(`/recrutamento/candidatos/${id}/renovar-privacidade`);
  return candidatoSchema.parse(data);
}

export async function candidatarInternamente(vagaId: number): Promise<CandidaturaDto> {
  const { data } = await clienteHttp.post<unknown>(`/recrutamento/vagas/${vagaId}/candidaturas/interna`);
  return candidaturaSchema.parse(data);
}

export async function registrarCandidaturaExterna(
  vagaId: number,
  entrada: CandidaturaExternaEntrada,
): Promise<CandidaturaDto> {
  const { data } = await clienteHttp.post<unknown>(`/recrutamento/vagas/${vagaId}/candidaturas/externa`, entrada);
  return candidaturaSchema.parse(data);
}

export async function listarMinhasCandidaturas(): Promise<CandidaturaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/recrutamento/minhas-candidaturas');
  return z.array(candidaturaSchema).parse(data);
}

export async function listarCandidaturasDaVaga(
  vagaId: number,
  query: Partial<ListarCandidaturasQuery> = {},
): Promise<{ itens: CandidaturaDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>(`/recrutamento/vagas/${vagaId}/candidaturas`, {
    params: { pagina: 1, por_pagina: 50, ...query },
  });
  return respostaPaginadaSchema(candidaturaSchema).parse(data);
}

export async function obterQuadroVaga(vagaId: number): Promise<QuadroVagaDto> {
  const { data } = await clienteHttp.get<unknown>(`/recrutamento/vagas/${vagaId}/quadro`);
  return quadroVagaSchema.parse(data);
}

export async function moverEtapaCandidatura(
  candidaturaId: number,
  entrada: MoverEtapaCandidaturaEntrada,
): Promise<CandidaturaDto> {
  const { data } = await clienteHttp.patch<unknown>(`/recrutamento/candidaturas/${candidaturaId}/etapa`, entrada);
  return candidaturaSchema.parse(data);
}

export async function atualizarStatusCandidatura(
  candidaturaId: number,
  entrada: AtualizarStatusCandidaturaEntrada,
): Promise<CandidaturaDto> {
  const { data } = await clienteHttp.patch<unknown>(`/recrutamento/candidaturas/${candidaturaId}/status`, entrada);
  return candidaturaSchema.parse(data);
}

export async function criarIndicacao(vagaId: number, entrada: CriarIndicacaoEntrada): Promise<IndicacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/recrutamento/vagas/${vagaId}/indicacoes`, entrada);
  return indicacaoSchema.parse(data);
}

export async function listarIndicacoesDaVaga(vagaId: number): Promise<IndicacaoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/recrutamento/vagas/${vagaId}/indicacoes`);
  return z.array(indicacaoSchema).parse(data);
}

export async function avaliarCandidatura(
  candidaturaId: number,
  entrada: CriarAvaliacaoCandidatoEntrada,
): Promise<AvaliacaoCandidatoDto> {
  const { data } = await clienteHttp.post<unknown>(`/recrutamento/candidaturas/${candidaturaId}/avaliacoes`, entrada);
  return avaliacaoCandidatoSchema.parse(data);
}

export async function listarAvaliacoesCandidatura(candidaturaId: number): Promise<AvaliacaoCandidatoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/recrutamento/candidaturas/${candidaturaId}/avaliacoes`);
  return z.array(avaliacaoCandidatoSchema).parse(data);
}
