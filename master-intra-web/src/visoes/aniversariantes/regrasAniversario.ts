import type { FiltroAniversariantes } from '@master-intra/contratos';
import { ptBR } from '@/i18n/pt-BR';

/** RN-ANI-01: a data exibida é sempre "dia de mês", nunca ano nem idade. */
export function formatarDiaMes(dia: number, mes: number): string {
  const nome = ptBR.aniversariantes.meses[mes - 1] ?? '';
  return ptBR.aniversariantes.dataDia(dia, nome);
}

export const FILTROS_PERIODO: readonly FiltroAniversariantes[] = [
  'HOJE',
  'SEMANA',
  'ULTIMOS_7_DIAS',
  'ESTE_MES',
  'PROXIMOS_15_DIAS',
  'PROXIMOS_30_DIAS',
  'POR_MES',
];
