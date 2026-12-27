import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { ServicoIndicadores } from './servico.js';

const MINUTO_MS = 60_000;

/** Agregação periódica (<= 1 h, RN-IND-03) e envio agendado de relatórios (RF-IND-08). */
export function agendamentosIndicadores(servico: ServicoIndicadores): Agendamento[] {
  return [
    {
      nome: 'indicadores.agregar',
      intervaloMs: 30 * MINUTO_MS,
      executar: (ctx, agora) => servico.agregar(ctx, agora),
    },
    {
      nome: 'indicadores.relatorios',
      intervaloMs: 15 * MINUTO_MS,
      executar: (ctx, agora) => servico.enviarAgendados(ctx, agora),
    },
  ];
}
