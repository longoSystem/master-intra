/**
 * Horário de Brasília com deslocamento fixo (UTC−3): o Brasil não adota horário de verão desde 2019.
 * Usado apenas onde a regra depende do dia civil ("hoje", "este mês", dias da semana da recorrência).
 */
const DESLOCAMENTO_MS = -3 * 3_600_000;
export const DIA_MS = 86_400_000;

/** Date cujos campos UTC representam o horário local. */
export function paraLocal(instante: Date): Date {
  return new Date(instante.getTime() + DESLOCAMENTO_MS);
}

export function deLocal(local: Date): Date {
  return new Date(local.getTime() - DESLOCAMENTO_MS);
}

/** Dia civil local em AAAA-MM-DD. */
export function diaLocal(instante: Date): string {
  return paraLocal(instante).toISOString().slice(0, 10);
}

export function inicioDoDiaLocal(instante: Date): Date {
  return deLocal(new Date(`${diaLocal(instante)}T00:00:00.000Z`));
}

/** Intervalo [de, ate) do mês civil local informado em AAAA-MM. */
export function intervaloDoMes(mes: string): { de: Date; ate: Date } {
  const [ano = 1970, numero = 1] = mes.split('-').map(Number);
  return { de: deLocal(new Date(Date.UTC(ano, numero - 1, 1))), ate: deLocal(new Date(Date.UTC(ano, numero, 1))) };
}
