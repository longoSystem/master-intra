import { FrequenciaRecorrencia, type Recorrencia } from '@master-intra/contratos';
import { DIA_MS, deLocal, diaLocal, paraLocal } from '../../compartilhado/utilitarios/fuso.js';

export interface Periodo {
  inicio: Date;
  termino: Date;
}

export interface Serie {
  inicioEm: Date;
  terminoEm: Date;
  recorrencia: Recorrencia | null;
}

/** Contém séries sem fim: a consulta nunca olha tão longe. */
const LIMITE_PASSOS = 20_000;

/** Dia da semana local (0 = domingo). */
export const diaDaSemanaLocal = (instante: Date): number => paraLocal(instante).getUTCDay();

/** Inícios em horário local, sem os limites `ate`/`ocorrencias`. Mês sem o dia da série é pulado. */
function* iniciosLocais(base: Date, r: Recorrencia): Generator<Date> {
  for (let passo = 0; passo < LIMITE_PASSOS; passo += 1) {
    const n = passo * r.intervalo;
    if (r.frequencia === FrequenciaRecorrencia.DIARIA) {
      yield new Date(base.getTime() + n * DIA_MS);
    } else if (r.frequencia === FrequenciaRecorrencia.SEMANAL) {
      const domingo = base.getTime() - base.getUTCDay() * DIA_MS + n * 7 * DIA_MS;
      for (const dia of [...new Set(r.dias_semana ?? [base.getUTCDay()])].sort((a, b) => a - b)) {
        const inicio = domingo + dia * DIA_MS;
        if (inicio >= base.getTime()) yield new Date(inicio);
      }
    } else {
      const meses = r.frequencia === FrequenciaRecorrencia.ANUAL ? n * 12 : n;
      const inicio = new Date(base);
      inicio.setUTCMonth(base.getUTCMonth() + meses);
      if (inicio.getUTCDate() === base.getUTCDate()) yield inicio;
    }
  }
}

/** Ocorrências em ordem cronológica. */
export function* ocorrencias(s: Serie): Generator<Periodo> {
  if (s.recorrencia === null) {
    yield { inicio: s.inicioEm, termino: s.terminoEm };
    return;
  }
  const duracao = s.terminoEm.getTime() - s.inicioEm.getTime();
  const { ate, ocorrencias: maximo } = s.recorrencia;
  let total = 0;
  for (const local of iniciosLocais(paraLocal(s.inicioEm), s.recorrencia)) {
    const inicio = deLocal(local);
    if (maximo !== undefined && total >= maximo) return;
    if (ate !== undefined && diaLocal(inicio) > ate) return;
    total += 1;
    yield { inicio, termino: new Date(inicio.getTime() + duracao) };
  }
}

/** Ocorrências que tocam o intervalo [de, ate). */
export function expandir(s: Serie, de: Date, ate: Date): Periodo[] {
  const lista: Periodo[] = [];
  for (const o of ocorrencias(s)) {
    if (o.inicio >= ate) break;
    if (o.termino > de || o.inicio >= de) lista.push(o);
  }
  return lista;
}

/** Primeira ocorrência ainda não terminada. */
export function proximaNaoTerminada(s: Serie, agora: Date): Periodo | null {
  for (const o of ocorrencias(s)) if (o.termino > agora) return o;
  return null;
}

/** Recorta ao intervalo e une períodos sobrepostos ou contíguos (RN-AGE-01: não revela quantos são). */
export function mesclar(periodos: readonly Periodo[], de: Date, ate: Date): Periodo[] {
  const recortados = periodos
    .map((p) => ({ inicio: p.inicio < de ? de : p.inicio, termino: p.termino > ate ? ate : p.termino }))
    .filter((p) => p.termino > p.inicio)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const lista: Periodo[] = [];
  for (const p of recortados) {
    const ultimo = lista.at(-1);
    if (ultimo && p.inicio <= ultimo.termino) {
      if (p.termino > ultimo.termino) ultimo.termino = p.termino;
    } else lista.push(p);
  }
  return lista;
}
