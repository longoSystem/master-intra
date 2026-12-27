import {
  FrequenciaRecorrencia,
  MotivoConflitoReserva,
  SituacaoDiaRecurso,
  type HorarioRecursoDto,
  type VerificarReservaEntrada,
} from '@master-intra/contratos';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { ocorrencias } from '../agenda/recorrencia.js';
import { deslocamentoDoFuso } from '../requisicoes/calendario.js';
import type { OcupacaoRecurso, PeriodoReserva, RecursoRegistro } from './ports.js';

export const FUSO_PADRAO = 'America/Sao_Paulo';
export const MAXIMO_DATAS_SERIE = 366;
const MINUTO_MS = 60_000;

type Funcionamento = Pick<RecursoRegistro, 'fuso' | 'aberturaMinutos' | 'fechamentoMinutos' | 'intervaloMinutos' | 'diasSemana' | 'antecedenciaMinimaMinutos' | 'antecedenciaMaximaDias'>;

/** Instante da meia-noite do dia civil no fuso do recurso. */
export function inicioDoDia(data: string, fuso: string): Date {
  const utc = Date.parse(`${data}T00:00:00.000Z`);
  return new Date(utc - deslocamentoDoFuso(fuso, new Date(utc)));
}

export function periodoDoHorario(r: Funcionamento, data: string, inicioMinutos: number): PeriodoReserva {
  const inicio = inicioDoDia(data, r.fuso).getTime() + inicioMinutos * MINUTO_MS;
  return { inicioEm: new Date(inicio), fimEm: new Date(inicio + r.intervaloMinutos * MINUTO_MS) };
}

/** RN-RES-06: grade de horários derivada da configuração do recurso (minutos). */
export function gradeDoDia(r: Funcionamento, data: string): number[] {
  if (!r.diasSemana.includes(new Date(`${data}T00:00:00.000Z`).getUTCDay())) return [];
  const grade: number[] = [];
  for (let m = r.aberturaMinutos; m + r.intervaloMinutos <= r.fechamentoMinutos; m += r.intervaloMinutos) grade.push(m);
  return grade;
}

export function dentroDaAntecedencia(r: Funcionamento, inicio: Date, agora: Date): boolean {
  const falta = inicio.getTime() - agora.getTime();
  return falta > 0 && falta >= r.antecedenciaMinimaMinutos * MINUTO_MS && (r.antecedenciaMaximaDias === null || falta <= r.antecedenciaMaximaDias * DIA_MS);
}

export const sobrepoe = (a: PeriodoReserva, b: PeriodoReserva): boolean => a.inicioEm < b.fimEm && b.inicioEm < a.fimEm;

export function horariosDoDia(r: Funcionamento, data: string, ocupacoes: readonly OcupacaoRecurso[], agora: Date): HorarioRecursoDto[] {
  const meiaNoite = inicioDoDia(data, r.fuso).getTime();
  return gradeDoDia(r, data).map((m) => {
    const inicioEm = new Date(meiaNoite + m * MINUTO_MS);
    const fimEm = new Date(inicioEm.getTime() + r.intervaloMinutos * MINUTO_MS);
    const o = ocupacoes.find((x) => sobrepoe(x, { inicioEm, fimEm }));
    return {
      inicio_minutos: m,
      fim_minutos: m + r.intervaloMinutos,
      inicio_em: inicioEm.toISOString(),
      fim_em: fimEm.toISOString(),
      disponivel: o === undefined && dentroDaAntecedencia(r, inicioEm, agora),
      reserva: o ? { id: o.reservaId, solicitante: o.solicitante, status: o.status, finalidade: o.finalidade, observacoes: o.observacoes } : null,
    };
  });
}

/** RF-RES-04. */
export function situacaoDoDia(horarios: readonly Pick<HorarioRecursoDto, 'disponivel'>[]): SituacaoDiaRecurso {
  const livres = horarios.filter((h) => h.disponivel).length;
  if (livres === 0) return SituacaoDiaRecurso.INDISPONIVEL;
  return livres === horarios.length ? SituacaoDiaRecurso.DISPONIVEL : SituacaoDiaRecurso.PARCIAL;
}

/** RF-RES-07: dias da série, incluindo a data final. */
export function datasDaReserva({ data, repeticao }: Pick<VerificarReservaEntrada, 'data' | 'repeticao'>): string[] {
  if (repeticao === null) return [data];
  const { dias_semana, ...regra } = repeticao;
  const recorrencia = { ...regra, ...(dias_semana && regra.frequencia === FrequenciaRecorrencia.SEMANAL ? { dias_semana } : {}) };
  const inicioEm = new Date(`${data}T15:00:00.000Z`);
  const datas: string[] = [];
  for (const o of ocorrencias({ inicioEm, terminoEm: new Date(inicioEm.getTime() + MINUTO_MS), recorrencia })) {
    datas.push(diaLocal(o.inicio));
    if (datas.length > MAXIMO_DATAS_SERIE) break;
  }
  return datas;
}

/** Motivo que impede reservar todos os horários na data; `null` = livre. */
export function conflitoNaData(r: Funcionamento, data: string, horarios: readonly number[], ocupacoes: readonly OcupacaoRecurso[], agora: Date): MotivoConflitoReserva | null {
  const grade = gradeDoDia(r, data);
  if (horarios.some((h) => !grade.includes(h))) return MotivoConflitoReserva.FORA_DO_FUNCIONAMENTO;
  const periodos = horarios.map((h) => periodoDoHorario(r, data, h));
  if (periodos.some((p) => !dentroDaAntecedencia(r, p.inicioEm, agora))) return MotivoConflitoReserva.FORA_DA_ANTECEDENCIA;
  return periodos.some((p) => ocupacoes.some((o) => sobrepoe(o, p))) ? MotivoConflitoReserva.OCUPADO : null;
}
