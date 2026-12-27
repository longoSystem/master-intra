import { PeriodoTarefa, SituacaoTarefa, type Recorrencia } from '@master-intra/contratos';
import { DIA_MS, deLocal, diaLocal, paraLocal } from '../../compartilhado/utilitarios/fuso.js';
import { ocorrencias } from '../agenda/recorrencia.js';

export const EM_ABERTO: readonly SituacaoTarefa[] = [SituacaoTarefa.A_FAZER, SituacaoTarefa.EM_ANDAMENTO];
export const NAO_ARQUIVADAS: readonly SituacaoTarefa[] = [...EM_ABERTO, SituacaoTarefa.CONCLUIDA];

/** RN-TAR-01: vencida = em aberto com entrega anterior a hoje. */
export const vencida = (t: { situacao: SituacaoTarefa; entregaEm: string | null }, hoje: string): boolean => t.entregaEm !== null && t.entregaEm < hoje && EM_ABERTO.includes(t.situacao);

export const diaAnterior = (dia: string): string => new Date(Date.parse(dia) - DIA_MS).toISOString().slice(0, 10);

/** RF-TAR-04: semana de domingo a sábado. */
export function intervaloDoPeriodo(periodo: PeriodoTarefa, agora: Date): { entregaDe?: string; entregaAte?: string } {
  const hoje = diaLocal(agora);
  if (periodo === PeriodoTarefa.TODAS) return {};
  if (periodo === PeriodoTarefa.HOJE) return { entregaDe: hoje, entregaAte: hoje };
  const domingo = Date.parse(hoje) - paraLocal(agora).getUTCDay() * DIA_MS;
  return { entregaDe: new Date(domingo).toISOString().slice(0, 10), entregaAte: new Date(domingo + 6 * DIA_MS).toISOString().slice(0, 10) };
}

/**
 * `EXECUTAR`: quem executa pode mudar; `ACEITE`: só quem pediu reabre ou aceita a conclusão;
 * `null`: transição inexistente.
 */
export function transicao(de: SituacaoTarefa, para: SituacaoTarefa): 'EXECUTAR' | 'ACEITE' | null {
  if (EM_ABERTO.includes(de)) return para === SituacaoTarefa.ARQUIVADA ? null : 'EXECUTAR';
  if (de === SituacaoTarefa.CONCLUIDA) return para === SituacaoTarefa.EM_ANDAMENTO || para === SituacaoTarefa.ARQUIVADA ? 'ACEITE' : null;
  return null;
}

/** RF-TAR-13: próxima entrega da série, ou `null` quando ela termina. */
export function proximaOcorrencia(entregaEm: string, recorrencia: Recorrencia): { entregaEm: string; recorrencia: Recorrencia } | null {
  const { ocorrencias: restantes, ...regra } = recorrencia;
  if (restantes !== undefined && restantes <= 1) return null;
  const base = deLocal(new Date(`${entregaEm}T12:00:00.000Z`));
  for (const o of ocorrencias({ inicioEm: base, terminoEm: base, recorrencia: regra })) {
    if (o.inicio > base) return { entregaEm: diaLocal(o.inicio), recorrencia: restantes === undefined ? regra : { ...regra, ocorrencias: restantes - 1 } };
  }
  return null;
}
