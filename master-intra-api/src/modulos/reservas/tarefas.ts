import { ModuloCodigo } from '@master-intra/contratos';
import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import type { ServicoReservas } from './servico.js';

const HORA_MS = 3_600_000;

export function agendamentosReservas(servico: ServicoReservas, notificador: Notificador): Agendamento[] {
  return [
    { nome: 'reservas.virada', intervaloMs: 5 * 60_000, executar: (ctx, agora) => servico.virar(ctx, agora) },
    // RF-NOT-08: lembra quem decide antes de o pedido expirar.
    criarAgendamentoLembretePrazo(notificador, {
      nome: 'reservas.lembrete_decisao',
      intervaloMs: HORA_MS,
      antecedenciaMs: 4 * HORA_MS,
      buscarPendentes: async (ctx, agora, limite) =>
        (await servico.perdendoPrazo(ctx, limite))
          .filter((r) => r.expiraEm !== null && r.expiraEm > agora)
          .map((r) => ({
            modulo: ModuloCodigo.RES,
            tipo: 'reserva.prazo_decisao',
            titulo: `Pedido de reserva perto de expirar: ${r.recurso.nome}`,
            link: `/reservas/${r.id}`,
            destinatarios: r.responsaveisIds,
            chave: `reserva:${r.id}:prazo`,
          })),
    }),
  ];
}
