import { z } from 'zod';
import {
  consentimentoSchema,
  exportacaoDadosTitularSchema,
  incidenteLgpdSchema,
  operacaoTratamentoSchema,
  politicaPrivacidadeSchema,
  prazosGuardaSchema,
  respostaPaginadaSchema,
  resultadoEliminacaoSchema,
  solicitacaoLgpdSchema,
  type AtualizarIncidenteLgpdEntrada,
  type AtualizarSolicitacaoLgpdEntrada,
  type ConsentimentoDto,
  type CriarIncidenteLgpdEntrada,
  type CriarSolicitacaoLgpdEntrada,
  type ExportacaoDadosTitularDto,
  type IncidenteLgpdDto,
  type ModoEliminacaoLgpd,
  type OperacaoTratamentoDto,
  type PaginacaoMeta,
  type PoliticaPrivacidadeDto,
  type PrazosGuardaDto,
  type RegistrarConsentimentoEntrada,
  type ResultadoEliminacaoDto,
  type SalvarOperacaoTratamentoEntrada,
  type SolicitacaoLgpdDto,
  type StatusIncidenteLgpd,
  type StatusSolicitacaoLgpd,
  type TipoSolicitacaoLgpd,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

export interface Pagina<T> {
  readonly itens: T[];
  readonly paginacao: PaginacaoMeta;
}

// ----- Titular (RF-LGP-01..05, CA-08) -----
export async function buscarPolitica(): Promise<PoliticaPrivacidadeDto> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/politica');
  return politicaPrivacidadeSchema.parse(data);
}

export async function criarSolicitacao(entrada: CriarSolicitacaoLgpdEntrada): Promise<SolicitacaoLgpdDto> {
  const { data } = await clienteHttp.post<unknown>('/lgpd/solicitacoes', entrada);
  return solicitacaoLgpdSchema.parse(data);
}

export async function listarMinhasSolicitacoes(pagina = 1): Promise<Pagina<SolicitacaoLgpdDto>> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/minhas-solicitacoes', { params: { pagina } });
  return respostaPaginadaSchema(solicitacaoLgpdSchema).parse(data);
}

export async function exportarMeusDados(): Promise<ExportacaoDadosTitularDto> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/meus-dados/exportar');
  return exportacaoDadosTitularSchema.parse(data);
}

export async function listarConsentimentos(): Promise<ConsentimentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/consentimentos');
  return z.array(consentimentoSchema).parse(data);
}

export async function registrarConsentimento(entrada: RegistrarConsentimentoEntrada): Promise<ConsentimentoDto[]> {
  const { data } = await clienteHttp.put<unknown>('/lgpd/consentimentos', entrada);
  return z.array(consentimentoSchema).parse(data);
}

// ----- Encarregado/DPO (RF-LGP-06..10) -----
export interface FiltroSolicitacoes {
  readonly status?: StatusSolicitacaoLgpd;
  readonly tipo?: TipoSolicitacaoLgpd;
  readonly atrasadas?: boolean;
  readonly pagina: number;
}

export async function listarSolicitacoes(filtro: FiltroSolicitacoes): Promise<Pagina<SolicitacaoLgpdDto>> {
  const params: Record<string, string | number> = { pagina: filtro.pagina };
  if (filtro.status) params['status'] = filtro.status;
  if (filtro.tipo) params['tipo'] = filtro.tipo;
  if (filtro.atrasadas) params['atrasadas'] = 'true';
  const { data } = await clienteHttp.get<unknown>('/lgpd/solicitacoes', { params });
  return respostaPaginadaSchema(solicitacaoLgpdSchema).parse(data);
}

export async function atualizarSolicitacao(id: number, entrada: AtualizarSolicitacaoLgpdEntrada): Promise<SolicitacaoLgpdDto> {
  const { data } = await clienteHttp.patch<unknown>(`/lgpd/solicitacoes/${id}`, entrada);
  return solicitacaoLgpdSchema.parse(data);
}

export async function eliminarTitular(titularId: number, modo: ModoEliminacaoLgpd, solicitacaoId: number | null): Promise<ResultadoEliminacaoDto> {
  const corpo: { modo: ModoEliminacaoLgpd; confirmar: true; solicitacao_id?: number } = { modo, confirmar: true };
  if (solicitacaoId !== null) corpo.solicitacao_id = solicitacaoId;
  const { data } = await clienteHttp.post<unknown>(`/lgpd/titulares/${titularId}/eliminar`, corpo);
  return resultadoEliminacaoSchema.parse(data);
}

export async function listarOperacoes(): Promise<OperacaoTratamentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/operacoes');
  return z.array(operacaoTratamentoSchema).parse(data);
}

export async function salvarOperacao(id: number | null, entrada: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/lgpd/operacoes', entrada) : await clienteHttp.put<unknown>(`/lgpd/operacoes/${id}`, entrada);
  return operacaoTratamentoSchema.parse(data);
}

export async function buscarPrazosGuarda(): Promise<PrazosGuardaDto> {
  const { data } = await clienteHttp.get<unknown>('/lgpd/prazos-guarda');
  return prazosGuardaSchema.parse(data);
}

export async function salvarPrazosGuarda(entrada: PrazosGuardaDto): Promise<PrazosGuardaDto> {
  const { data } = await clienteHttp.put<unknown>('/lgpd/prazos-guarda', entrada);
  return prazosGuardaSchema.parse(data);
}

export async function listarIncidentes(pagina: number, status?: StatusIncidenteLgpd): Promise<Pagina<IncidenteLgpdDto>> {
  const params: Record<string, string | number> = { pagina };
  if (status) params['status'] = status;
  const { data } = await clienteHttp.get<unknown>('/lgpd/incidentes', { params });
  return respostaPaginadaSchema(incidenteLgpdSchema).parse(data);
}

export async function criarIncidente(entrada: CriarIncidenteLgpdEntrada): Promise<IncidenteLgpdDto> {
  const { data } = await clienteHttp.post<unknown>('/lgpd/incidentes', entrada);
  return incidenteLgpdSchema.parse(data);
}

export async function atualizarIncidente(id: number, entrada: AtualizarIncidenteLgpdEntrada): Promise<IncidenteLgpdDto> {
  const { data } = await clienteHttp.patch<unknown>(`/lgpd/incidentes/${id}`, entrada);
  return incidenteLgpdSchema.parse(data);
}
