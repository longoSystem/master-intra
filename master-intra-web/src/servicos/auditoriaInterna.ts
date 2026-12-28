import {
  acaoCorretivaSchema,
  auditoriaSchema,
  modeloChecklistSchema,
  naoConformidadeSchema,
  planoAuditoriaSchema,
  relatorioAuditoriaComparativoSchema,
  respostaPaginadaSchema,
  type AcaoCorretivaDto,
  type AuditoriaDto,
  type ConcluirAcaoCorretivaEntrada,
  type CriarAcaoCorretivaEntrada,
  type CriarAuditoriaEntrada,
  type CriarNaoConformidadeEntrada,
  type CriarPlanoAuditoriaEntrada,
  type ExecutarAuditoriaEntrada,
  type ListarAuditoriasQuery,
  type ModeloChecklistDto,
  type NaoConformidadeDto,
  type PaginacaoMeta,
  type PlanoAuditoriaDto,
  type RelatorioAuditoriaComparativoDto,
  type SalvarModeloChecklistEntrada,
  type VerificarEficaciaEntrada,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function listarPlanosAuditoria(): Promise<PlanoAuditoriaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/auditoria-interna/planos');
  return z.array(planoAuditoriaSchema).parse(data);
}

export async function criarPlanoAuditoria(entrada: CriarPlanoAuditoriaEntrada): Promise<PlanoAuditoriaDto> {
  const { data } = await clienteHttp.post<unknown>('/auditoria-interna/planos', entrada);
  return planoAuditoriaSchema.parse(data);
}

export async function listarModelosChecklist(): Promise<ModeloChecklistDto[]> {
  const { data } = await clienteHttp.get<unknown>('/auditoria-interna/modelos');
  return z.array(modeloChecklistSchema).parse(data);
}

export async function criarModeloChecklist(entrada: SalvarModeloChecklistEntrada): Promise<ModeloChecklistDto> {
  const { data } = await clienteHttp.post<unknown>('/auditoria-interna/modelos', entrada);
  return modeloChecklistSchema.parse(data);
}

export async function listarAuditorias(
  query: Partial<ListarAuditoriasQuery> = {},
): Promise<{ itens: AuditoriaDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/auditoria-interna/auditorias', {
    params: { pagina: 1, por_pagina: 20, ...query },
  });
  return respostaPaginadaSchema(auditoriaSchema).parse(data);
}

export async function criarAuditoria(entrada: CriarAuditoriaEntrada): Promise<AuditoriaDto> {
  const { data } = await clienteHttp.post<unknown>('/auditoria-interna/auditorias', entrada);
  return auditoriaSchema.parse(data);
}

export async function detalharAuditoria(id: number): Promise<AuditoriaDto> {
  const { data } = await clienteHttp.get<unknown>(`/auditoria-interna/auditorias/${id}`);
  return auditoriaSchema.parse(data);
}

export async function executarAuditoria(id: number, entrada: ExecutarAuditoriaEntrada): Promise<AuditoriaDto> {
  const { data } = await clienteHttp.post<unknown>(`/auditoria-interna/auditorias/${id}/executar`, entrada);
  return auditoriaSchema.parse(data);
}

export async function obterRelatorioAuditoria(id: number): Promise<RelatorioAuditoriaComparativoDto> {
  const { data } = await clienteHttp.get<unknown>(`/auditoria-interna/auditorias/${id}/relatorio`);
  return relatorioAuditoriaComparativoSchema.parse(data);
}

export async function listarNaoConformidades(auditoriaId: number): Promise<NaoConformidadeDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/auditoria-interna/auditorias/${auditoriaId}/nao-conformidades`);
  return z.array(naoConformidadeSchema).parse(data);
}

export async function criarNaoConformidade(
  auditoriaId: number,
  entrada: CriarNaoConformidadeEntrada,
): Promise<NaoConformidadeDto> {
  const { data } = await clienteHttp.post<unknown>(`/auditoria-interna/auditorias/${auditoriaId}/nao-conformidades`, entrada);
  return naoConformidadeSchema.parse(data);
}

export async function listarAcoesCorretivas(naoConformidadeId: number): Promise<AcaoCorretivaDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/auditoria-interna/nao-conformidades/${naoConformidadeId}/acoes`);
  return z.array(acaoCorretivaSchema).parse(data);
}

export async function criarAcaoCorretiva(
  naoConformidadeId: number,
  entrada: CriarAcaoCorretivaEntrada,
): Promise<AcaoCorretivaDto> {
  const { data } = await clienteHttp.post<unknown>(`/auditoria-interna/nao-conformidades/${naoConformidadeId}/acoes`, entrada);
  return acaoCorretivaSchema.parse(data);
}

export async function concluirAcaoCorretiva(
  acaoId: number,
  entrada: ConcluirAcaoCorretivaEntrada,
): Promise<AcaoCorretivaDto> {
  const { data } = await clienteHttp.post<unknown>(`/auditoria-interna/acoes/${acaoId}/concluir`, entrada);
  return acaoCorretivaSchema.parse(data);
}

export async function verificarEficaciaNaoConformidade(
  naoConformidadeId: number,
  entrada: VerificarEficaciaEntrada,
): Promise<NaoConformidadeDto> {
  const { data } = await clienteHttp.post<unknown>(
    `/auditoria-interna/nao-conformidades/${naoConformidadeId}/verificar-eficacia`,
    entrada,
  );
  return naoConformidadeSchema.parse(data);
}
