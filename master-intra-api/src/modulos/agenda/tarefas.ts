import type { ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import { TAREFA_RESERVA_CANCELADA, TAREFA_RESERVA_CONFIRMADA, type ConsumidorReservas } from './integracoes.js';
import { TAREFA_LEMBRETE_AGENDA, type ServicoAgenda } from './servico.js';

export function manipuladoresAgenda(servico: ServicoAgenda, reservas: ConsumidorReservas): [string, ManipuladorTarefa][] {
  return [
    [TAREFA_LEMBRETE_AGENDA, (ctx, carga) => servico.enviarLembrete(ctx, carga)],
    [TAREFA_RESERVA_CONFIRMADA, (ctx, carga) => reservas.confirmada(ctx, carga)],
    [TAREFA_RESERVA_CANCELADA, (ctx, carga) => reservas.cancelada(ctx, carga)],
  ];
}
