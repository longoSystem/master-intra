import { z } from 'zod';
import {
  anotacaoSchema,
  compromissoDetalheSchema,
  disponibilidadeSchema,
  feriadoSchema,
  ocorrenciaSchema,
  relatorioAgendaSchema,
  respostaPaginadaSchema,
  situacaoSincronizacaoSchema,
  type AnotacaoDto,
  type CompromissoDetalheDto,
  type DisponibilidadeDto,
  type FeriadoDto,
  type IntervaloAgendaQuery,
  type ListarAnotacoesQuery,
  type OcorrenciaDto,
  type RelatorioAgendaDto,
  type ResponderConviteEntrada,
  type SalvarAnotacaoEntrada,
  type SalvarCompromissoEntrada,
  type SalvarFeriadoEntrada,
  type SituacaoSincronizacaoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaAnotacoes = respostaPaginadaSchema(anotacaoSchema);

/** RF-AGE-01/02: ocorrências expandidas no intervalo [de, ate). */
export async function listarOcorrencias(intervalo: IntervaloAgendaQuery): Promise<OcorrenciaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/agenda', { params: intervalo });
  return z.array(ocorrenciaSchema).parse(data);
}

/** RF-AGE-03: próximos 30 dias. */
export async function listarProximos(): Promise<OcorrenciaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/agenda/proximos');
  return z.array(ocorrenciaSchema).parse(data);
}

export async function listarConvites(): Promise<CompromissoDetalheDto[]> {
  const { data } = await clienteHttp.get<unknown>('/agenda/convites');
  return z.array(compromissoDetalheSchema).parse(data);
}

/** RN-AGE-01: retorna apenas faixas ocupadas (sem assunto ou participantes). */
export async function consultarDisponibilidade(usuarioId: number, intervalo: IntervaloAgendaQuery): Promise<DisponibilidadeDto> {
  const { data } = await clienteHttp.get<unknown>(`/agenda/disponibilidade/${usuarioId}`, { params: intervalo });
  return disponibilidadeSchema.parse(data);
}

export async function relatorioAgenda(intervalo: IntervaloAgendaQuery): Promise<RelatorioAgendaDto> {
  const { data } = await clienteHttp.get<unknown>('/agenda/relatorio', { params: intervalo });
  return relatorioAgendaSchema.parse(data);
}

export async function situacaoSincronizacao(): Promise<SituacaoSincronizacaoDto> {
  const { data } = await clienteHttp.get<unknown>('/agenda/sincronizacao');
  return situacaoSincronizacaoSchema.parse(data);
}

export async function buscarCompromisso(id: number): Promise<CompromissoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/agenda/eventos/${id}`);
  return compromissoDetalheSchema.parse(data);
}

export async function salvarCompromisso(id: number | null, entrada: SalvarCompromissoEntrada): Promise<CompromissoDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/agenda/eventos', entrada) : await clienteHttp.put<unknown>(`/agenda/eventos/${id}`, entrada);
  return compromissoDetalheSchema.parse(data);
}

export async function excluirCompromisso(id: number): Promise<void> {
  await clienteHttp.delete(`/agenda/eventos/${id}`);
}

export async function responderConvite(id: number, entrada: ResponderConviteEntrada): Promise<CompromissoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/agenda/eventos/${id}/resposta`, entrada);
  return compromissoDetalheSchema.parse(data);
}

// ------------------------------------------------------------------ feriados (RF-AGE-08)

export async function listarFeriados(intervalo: IntervaloAgendaQuery): Promise<FeriadoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/agenda/feriados', { params: intervalo });
  return z.array(feriadoSchema).parse(data);
}

export async function listarCadastroFeriados(): Promise<FeriadoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/agenda/feriados/cadastro');
  return z.array(feriadoSchema).parse(data);
}

export async function salvarFeriado(id: number | null, entrada: SalvarFeriadoEntrada): Promise<FeriadoDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/agenda/feriados', entrada) : await clienteHttp.put<unknown>(`/agenda/feriados/${id}`, entrada);
  return feriadoSchema.parse(data);
}

export async function excluirFeriado(id: number): Promise<void> {
  await clienteHttp.delete(`/agenda/feriados/${id}`);
}

// ------------------------------------------------------------------ anotações (RN-AGE-02)

export async function listarAnotacoes(query: Partial<ListarAnotacoesQuery>): Promise<Pagina<AnotacaoDto>> {
  const { data } = await clienteHttp.get<unknown>('/agenda/anotacoes', { params: query });
  return paginaAnotacoes.parse(data);
}

export async function salvarAnotacao(id: number | null, entrada: SalvarAnotacaoEntrada): Promise<AnotacaoDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/agenda/anotacoes', entrada) : await clienteHttp.put<unknown>(`/agenda/anotacoes/${id}`, entrada);
  return anotacaoSchema.parse(data);
}

export async function excluirAnotacao(id: number): Promise<void> {
  await clienteHttp.delete(`/agenda/anotacoes/${id}`);
}
