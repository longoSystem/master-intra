import { TAMANHO_MINIMO_GRUPO } from '@master-intra/contratos';
import { FUSO_PADRAO } from '@/utils/formatacao';

export type PresetPeriodoIndicadores = 7 | 30 | 90;

export function calcularIntervaloIndicadores(dias: PresetPeriodoIndicadores, referencia: Date = new Date()): { de: string; ate: string } {
  const fim = new Date(Date.UTC(referencia.getUTCFullYear(), referencia.getUTCMonth(), referencia.getUTCDate()));
  const inicio = new Date(fim.getTime() - (dias - 1) * 86_400_000);
  return {
    de: inicio.toISOString().slice(0, 10),
    ate: fim.toISOString().slice(0, 10),
  };
}

/** RN-IND-03: exibe exatamente HH:mm no fuso da empresa. */
export function formatarHoraAtualizacao(iso: string | null | undefined, fuso: string = FUSO_PADRAO): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: fuso,
  }).format(data);
}

/** RN-IND-01: grupos com menos de 5 pessoas devem ser suprimidos. */
export function grupoSuprimidoPorPrivacidade(item: { suprimido: boolean; tamanho_grupo?: number | null }): boolean {
  if (item.suprimido) return true;
  if (item.tamanho_grupo !== undefined && item.tamanho_grupo !== null && item.tamanho_grupo < TAMANHO_MINIMO_GRUPO) {
    return true;
  }
  return false;
}
