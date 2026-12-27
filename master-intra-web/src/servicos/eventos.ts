import { z } from 'zod';
import {
  auditoriaSorteioSchema,
  eventoDetalheSchema,
  eventoResumoSchema,
  fotoSchema,
  participanteEventoSchema,
  progressoFotosSchema,
  respostaPaginadaSchema,
  sorteioDetalheSchema,
  sorteioResumoSchema,
  type AuditoriaSorteioDto,
  type EventoDetalheDto,
  type EventoResumoDto,
  type FotoDto,
  type ListarEventosQuery,
  type ListarParticipantesQuery,
  type ListarSorteiosQuery,
  type ParticipanteEventoDto,
  type ProgressoFotosDto,
  type RespostaEvento,
  type SalvarEventoEntrada,
  type SalvarSorteioEntrada,
  type SorteioDetalheDto,
  type SorteioResumoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaEventos = respostaPaginadaSchema(eventoResumoSchema);
const paginaSorteios = respostaPaginadaSchema(sorteioResumoSchema);
const paginaFotos = respostaPaginadaSchema(fotoSchema);
const paginaParticipantes = respostaPaginadaSchema(participanteEventoSchema);

/** RF-EVE-01/02: listagem de eventos com filtros por situação, período e categoria. */
export async function listarEventos(query: Partial<ListarEventosQuery>): Promise<Pagina<EventoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/eventos', { params: query });
  return paginaEventos.parse(data);
}

/** RF-EVE-11: eventos em que o usuário confirmou, recusou ou está em espera. */
export async function minhasParticipacoesEventos(pagina = 1, porPagina = 20): Promise<Pagina<EventoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/eventos/minhas-participacoes', { params: { pagina, por_pagina: porPagina } });
  return paginaEventos.parse(data);
}

export async function buscarEvento(id: number): Promise<EventoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/eventos/${id}`);
  return eventoDetalheSchema.parse(data);
}

export async function salvarEvento(id: number | null, entrada: SalvarEventoEntrada): Promise<EventoDetalheDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/eventos', entrada) : await clienteHttp.put<unknown>(`/eventos/${id}`, entrada);
  return eventoDetalheSchema.parse(data);
}

export async function excluirEvento(id: number): Promise<void> {
  await clienteHttp.delete(`/eventos/${id}`);
}

export async function baixarCapaEvento(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/eventos/${id}/capa`, { responseType: 'blob' });
  return data;
}

/** RF-EVE-04/06/07: confirmar ou recusar presença (atualiza vagas/lista de espera e agenda). */
export async function responderEvento(id: number, resposta: RespostaEvento): Promise<EventoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/${id}/participacao`, { resposta });
  return eventoDetalheSchema.parse(data);
}

export async function listarParticipantesEvento(id: number, query: Partial<ListarParticipantesQuery>): Promise<Pagina<ParticipanteEventoDto>> {
  const { data } = await clienteHttp.get<unknown>(`/eventos/${id}/participantes`, { params: query });
  return paginaParticipantes.parse(data);
}

/** RF-EVE-05: fotos do evento. */
export async function listarFotosEvento(id: number, pagina = 1, porPagina = 30): Promise<Pagina<FotoDto>> {
  const { data } = await clienteHttp.get<unknown>(`/eventos/${id}/fotos`, { params: { pagina, por_pagina: porPagina } });
  return paginaFotos.parse(data);
}

export async function adicionarFotosEvento(id: number, anexoIds: readonly number[]): Promise<ProgressoFotosDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/${id}/fotos`, { anexo_ids: anexoIds });
  return progressoFotosSchema.parse(data);
}

export async function reprocessarFotosEvento(id: number): Promise<ProgressoFotosDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/${id}/fotos/reprocessar`);
  return progressoFotosSchema.parse(data);
}

export async function baixarFotoEvento(eventoId: number, fotoId: number, miniatura = false): Promise<Blob> {
  const sufixo = miniatura ? 'miniatura' : 'arquivo';
  const { data } = await clienteHttp.get<Blob>(`/eventos/${eventoId}/fotos/${fotoId}/${sufixo}`, { responseType: 'blob' });
  return data;
}

export async function excluirFotoEvento(eventoId: number, fotoId: number): Promise<void> {
  await clienteHttp.delete(`/eventos/${eventoId}/fotos/${fotoId}`);
}

// ------------------------------------------------------------------ sorteios

export async function listarSorteios(query: Partial<ListarSorteiosQuery>): Promise<Pagina<SorteioResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/eventos/sorteios', { params: query });
  return paginaSorteios.parse(data);
}

export async function minhasParticipacoesSorteios(pagina = 1, porPagina = 20): Promise<Pagina<SorteioResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/eventos/sorteios/minhas-participacoes', { params: { pagina, por_pagina: porPagina } });
  return paginaSorteios.parse(data);
}

export async function buscarSorteio(id: number): Promise<SorteioDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/eventos/sorteios/${id}`);
  return sorteioDetalheSchema.parse(data);
}

export async function salvarSorteio(id: number | null, entrada: SalvarSorteioEntrada): Promise<SorteioDetalheDto> {
  const { data } =
    id === null ? await clienteHttp.post<unknown>('/eventos/sorteios', entrada) : await clienteHttp.put<unknown>(`/eventos/sorteios/${id}`, entrada);
  return sorteioDetalheSchema.parse(data);
}

export async function baixarCapaSorteio(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/eventos/sorteios/${id}/capa`, { responseType: 'blob' });
  return data;
}

export async function auditoriaSorteio(id: number): Promise<AuditoriaSorteioDto> {
  const { data } = await clienteHttp.get<unknown>(`/eventos/sorteios/${id}/auditoria`);
  return auditoriaSorteioSchema.parse(data);
}

export async function inscreverSorteio(id: number): Promise<SorteioDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/sorteios/${id}/inscricao`);
  return sorteioDetalheSchema.parse(data);
}

export async function cancelarInscricaoSorteio(id: number): Promise<SorteioDetalheDto> {
  const { data } = await clienteHttp.delete<unknown>(`/eventos/sorteios/${id}/inscricao`);
  return sorteioDetalheSchema.parse(data);
}

export async function executarSorteio(id: number): Promise<SorteioDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/sorteios/${id}/executar`);
  return sorteioDetalheSchema.parse(data);
}

export async function cancelarSorteio(id: number): Promise<SorteioDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/eventos/sorteios/${id}/cancelar`);
  return sorteioDetalheSchema.parse(data);
}

export const _esquemaListaEventos = z.array(eventoResumoSchema);
