import { z } from 'zod';
import {
  diaRecursoSchema,
  horarioRecursoSchema,
  painelReservasSchema,
  recursoSchema,
  reservasCriadasSchema,
  reservaSchema,
  respostaPaginadaSchema,
  revisaoReservaSchema,
  tipoRecursoSchema,
  totaisReservasSchema,
  type CalendarioRecursoQuery,
  type CancelarReservaEntrada,
  type CriarReservaEntrada,
  type DecidirReservaEntrada,
  type DiaRecursoDto,
  type HorarioRecursoDto,
  type ListarRecursosQuery,
  type ListarReservasQuery,
  type PainelReservasDto,
  type PainelReservasQuery,
  type RecursoDto,
  type RegistrarRetiradaEntrada,
  type ReservaDto,
  type ReservasCriadasDto,
  type RevisaoReservaDto,
  type SalvarRecursoEntrada,
  type SalvarTipoRecursoEntrada,
  type TipoRecursoDto,
  type TotaisReservasDto,
  type VerificarReservaEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaRecursos = respostaPaginadaSchema(recursoSchema);
const paginaReservas = respostaPaginadaSchema(reservaSchema);

// ------------------------------------------------------------------ Tipos e recursos

export async function listarTiposRecurso(): Promise<TipoRecursoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/reservas/tipos');
  return z.array(tipoRecursoSchema).parse(data);
}

export async function salvarTipoRecurso(id: number | null, entrada: SalvarTipoRecursoEntrada): Promise<TipoRecursoDto> {
  const { data } =
    id === null
      ? await clienteHttp.post<unknown>('/reservas/tipos', entrada)
      : await clienteHttp.put<unknown>(`/reservas/tipos/${id}`, entrada);
  return tipoRecursoSchema.parse(data);
}

export async function excluirTipoRecurso(id: number): Promise<void> {
  await clienteHttp.delete(`/reservas/tipos/${id}`);
}

export async function listarRecursos(query: Partial<ListarRecursosQuery>): Promise<Pagina<RecursoDto>> {
  const { data } = await clienteHttp.get<unknown>('/reservas/recursos', { params: query });
  return paginaRecursos.parse(data);
}

export async function buscarRecurso(id: number): Promise<RecursoDto> {
  const { data } = await clienteHttp.get<unknown>(`/reservas/recursos/${id}`);
  return recursoSchema.parse(data);
}

export async function salvarRecurso(id: number | null, entrada: SalvarRecursoEntrada): Promise<RecursoDto> {
  const { data } =
    id === null
      ? await clienteHttp.post<unknown>('/reservas/recursos', entrada)
      : await clienteHttp.put<unknown>(`/reservas/recursos/${id}`, entrada);
  return recursoSchema.parse(data);
}

export async function excluirRecurso(id: number): Promise<void> {
  await clienteHttp.delete(`/reservas/recursos/${id}`);
}

export async function baixarFotoRecurso(recursoId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/reservas/recursos/${recursoId}/foto`, { responseType: 'blob' });
  return data;
}

export async function consultarCalendarioRecurso(recursoId: number, query: CalendarioRecursoQuery): Promise<DiaRecursoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/reservas/recursos/${recursoId}/calendario`, { params: query });
  return z.array(diaRecursoSchema).parse(data);
}

export async function consultarHorariosRecurso(recursoId: number, dataDia: string): Promise<HorarioRecursoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/reservas/recursos/${recursoId}/horarios`, { params: { data: dataDia } });
  return z.array(horarioRecursoSchema).parse(data);
}

// ------------------------------------------------------------------ Totais, painel e exportação

export async function obterTotaisReservas(): Promise<TotaisReservasDto> {
  const { data } = await clienteHttp.get<unknown>('/reservas/totais');
  return totaisReservasSchema.parse(data);
}

export async function obterPainelReservas(query: PainelReservasQuery): Promise<PainelReservasDto> {
  const { data } = await clienteHttp.get<unknown>('/reservas/painel', { params: query });
  return painelReservasSchema.parse(data);
}

export async function exportarReservas(query: PainelReservasQuery & { formato: 'csv' | 'xlsx' }): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>('/reservas/painel/exportar', {
    params: query,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

// ------------------------------------------------------------------ Reservas e ciclo de uso

export async function verificarReserva(entrada: VerificarReservaEntrada): Promise<RevisaoReservaDto> {
  const { data } = await clienteHttp.post<unknown>('/reservas/verificar', entrada);
  return revisaoReservaSchema.parse(data);
}

export async function listarReservas(query: Partial<ListarReservasQuery>): Promise<Pagina<ReservaDto>> {
  const { data } = await clienteHttp.get<unknown>('/reservas', { params: query });
  return paginaReservas.parse(data);
}

export async function criarReserva(entrada: CriarReservaEntrada): Promise<ReservasCriadasDto> {
  const { data } = await clienteHttp.post<unknown>('/reservas', entrada);
  return reservasCriadasSchema.parse(data);
}

export async function buscarReserva(id: number): Promise<ReservaDto> {
  const { data } = await clienteHttp.get<unknown>(`/reservas/${id}`);
  return reservaSchema.parse(data);
}

export async function baixarAnexoReserva(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/reservas/${id}/anexo`, { responseType: 'blob', timeout: 60_000 });
  return data;
}

export async function decidirReserva(id: number, entrada: DecidirReservaEntrada): Promise<ReservaDto> {
  const { data } = await clienteHttp.post<unknown>(`/reservas/${id}/decisao`, entrada);
  return reservaSchema.parse(data);
}

export async function cancelarReserva(id: number, entrada: CancelarReservaEntrada): Promise<ReservaDto> {
  const { data } = await clienteHttp.post<unknown>(`/reservas/${id}/cancelar`, entrada);
  return reservaSchema.parse(data);
}

export async function registrarRetirada(id: number, entrada: RegistrarRetiradaEntrada): Promise<ReservaDto> {
  const { data } = await clienteHttp.post<unknown>(`/reservas/${id}/retirada`, entrada);
  return reservaSchema.parse(data);
}

export async function registrarDevolucao(id: number, entrada: RegistrarRetiradaEntrada): Promise<ReservaDto> {
  const { data } = await clienteHttp.post<unknown>(`/reservas/${id}/devolucao`, entrada);
  return reservaSchema.parse(data);
}
