const UNIDADES: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3600, d: 86_400 };

/** Converte '15m', '1h', '30s', '7d' ou '900' em segundos. */
export function duracaoEmSegundos(valor: string): number {
  const correspondencia = /^(\d+)\s*([smhd]?)$/.exec(valor.trim());
  if (!correspondencia) throw new Error('Duração inválida (use 900, 30s, 15m, 1h ou 7d).');
  const [, numero = '0', unidade = ''] = correspondencia;
  const segundos = Number(numero) * (UNIDADES[unidade] ?? 1);
  if (!Number.isSafeInteger(segundos) || segundos <= 0) throw new Error('Duração deve ser positiva.');
  return segundos;
}
