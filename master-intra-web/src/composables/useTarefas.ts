import { SituacaoTarefa, type TarefaDto } from '@master-intra/contratos';

export const COLUNAS_KANBAN: readonly SituacaoTarefa[] = [
  SituacaoTarefa.A_FAZER,
  SituacaoTarefa.EM_ANDAMENTO,
  SituacaoTarefa.CONCLUIDA,
  SituacaoTarefa.ARQUIVADA,
];

export function formatarMinutosDuracao(minutos: number | null | undefined): string {
  if (minutos === null || minutos === undefined || minutos <= 0) return '0h';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto}min`;
  return resto === 0 ? `${horas}h` : `${horas}h ${resto}min`;
}

export function validarPrazoRecorrencia(temRecorrencia: boolean, entregaEm: string | null | undefined): boolean {
  if (!temRecorrencia) return true;
  return typeof entregaEm === 'string' && entregaEm.trim().length > 0;
}

/** Calcula a próxima coluna do Kanban para navegação por teclado (WCAG 2.2 AA). */
export function colunaAdjacenteKanban(atual: SituacaoTarefa, direcao: -1 | 1): SituacaoTarefa | null {
  const indice = COLUNAS_KANBAN.indexOf(atual);
  if (indice === -1) return null;
  const destino = indice + direcao;
  if (destino < 0 || destino >= COLUNAS_KANBAN.length) return null;
  return COLUNAS_KANBAN[destino] ?? null;
}

/** Calcula a nova posição ao reordenar uma tarefa dentro da mesma coluna. */
export function calcularNovaPosicaoColuna(tarefas: readonly TarefaDto[], tarefaId: number, delta: -1 | 1): number | null {
  const indice = tarefas.findIndex((item) => item.id === tarefaId);
  if (indice === -1) return null;
  const destino = indice + delta;
  if (destino < 0 || destino >= tarefas.length) return null;
  return destino;
}
