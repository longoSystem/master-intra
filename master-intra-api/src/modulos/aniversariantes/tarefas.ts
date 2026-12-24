import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { ServicoAniversariantes } from './servico.js';

const HORA_MS = 3_600_000;

/** RF-ANI-06/07: idempotente por dia (chave automática), então rodar de hora em hora é seguro. */
export function agendamentosAniversariantes(servico: ServicoAniversariantes): Agendamento[] {
  return [{ nome: 'aniversariantes.rotina_diaria', intervaloMs: HORA_MS, executar: (ctx, agora) => servico.rotinaDiaria(ctx, agora) }];
}
