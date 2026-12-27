import type { FeriadoDto } from '@master-intra/contratos';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';

const HORA_MS = 3_600_000;
/** Expediente local de segunda a sexta (8 horas úteis por dia), em horas. */
const EXPEDIENTE: readonly (readonly [number, number])[] = [
  [9, 12],
  [13, 18],
];

/** RN-REQ-05: fuso e feriados da unidade do solicitante. */
export interface CalendarioUtil {
  /** Deslocamento do fuso em relação a UTC, em ms. */
  deslocamentoMs: number;
  /** Recebe o dia civil local em AAAA-MM-DD. */
  feriado(dia: string): boolean;
}

export function deslocamentoDoFuso(fuso: string, instante: Date): number {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: fuso,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instante);
  const n = (tipo: Intl.DateTimeFormatPartTypes): number => Number(partes.find((p) => p.type === tipo)?.value);
  const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return local - Math.floor(instante.getTime() / 1000) * 1000;
}

export function criarCalendario(fuso: string, feriados: readonly Pick<FeriadoDto, 'data' | 'recorrente_anual'>[], instante: Date): CalendarioUtil {
  const datas = new Set(feriados.filter((f) => !f.recorrente_anual).map((f) => f.data));
  const anuais = new Set(feriados.filter((f) => f.recorrente_anual).map((f) => f.data.slice(5)));
  return { deslocamentoMs: deslocamentoDoFuso(fuso, instante), feriado: (dia) => datas.has(dia) || anuais.has(dia.slice(5)) };
}

/** Períodos de expediente a partir do dia de `inicio`, em ms locais. */
function* periodos(inicioLocal: number, cal: CalendarioUtil): Generator<readonly [number, number]> {
  for (let dia = Math.floor(inicioLocal / DIA_MS) * DIA_MS; ; dia += DIA_MS) {
    const data = new Date(dia);
    const semana = data.getUTCDay();
    if (semana === 0 || semana === 6 || cal.feriado(data.toISOString().slice(0, 10))) continue;
    for (const [de, ate] of EXPEDIENTE) yield [dia + de * HORA_MS, dia + ate * HORA_MS];
  }
}

/** Instante em que se completam `duracaoMs` de expediente a partir de `inicio`. */
export function somarTempoUtil(inicio: Date, duracaoMs: number, cal: CalendarioUtil): Date {
  if (duracaoMs <= 0) return inicio;
  const local = inicio.getTime() + cal.deslocamentoMs;
  let restante = duracaoMs;
  for (const [de, ate] of periodos(local, cal)) {
    const comeco = Math.max(de, local);
    if (comeco >= ate) continue;
    if (restante <= ate - comeco) return new Date(comeco + restante - cal.deslocamentoMs);
    restante -= ate - comeco;
  }
  return inicio;
}

export function somarHorasUteis(inicio: Date, horas: number, cal: CalendarioUtil): Date {
  return somarTempoUtil(inicio, horas * HORA_MS, cal);
}

/** Tempo de expediente em ms entre dois instantes (0 se `fim` não for posterior). */
export function tempoUtilEntre(inicio: Date, fim: Date, cal: CalendarioUtil): number {
  const a = inicio.getTime() + cal.deslocamentoMs;
  const b = fim.getTime() + cal.deslocamentoMs;
  if (b <= a) return 0;
  let total = 0;
  for (const [de, ate] of periodos(a, cal)) {
    if (de >= b) break;
    total += Math.max(0, Math.min(ate, b) - Math.max(de, a));
  }
  return total;
}
