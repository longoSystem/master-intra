import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { ServicoSoftwares } from './servico.js';

const HORA_MS = 60 * 60 * 1000;

/** RF-SOF-07: verificação periódica de links (lote por ciclo). */
export function agendamentosSoftwares(servico: ServicoSoftwares): Agendamento[] {
  return [{ nome: 'softwares.verificar_links', intervaloMs: HORA_MS, executar: (ctx, agora) => servico.verificarLinks(ctx, agora) }];
}
