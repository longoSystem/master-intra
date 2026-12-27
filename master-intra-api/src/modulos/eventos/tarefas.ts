import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import type { ServicoEventos } from './servico.js';
import type { ServicoSorteios } from './servicoSorteios.js';

/** RF-NOT-08: evento na véspera e sorteio vencido aguardando execução. */
export function agendamentosEventos(eventos: ServicoEventos, sorteios: ServicoSorteios, notificador: Notificador): Agendamento[] {
  return [
    criarAgendamentoLembretePrazo(notificador, {
      nome: 'eventos.lembrete_evento',
      intervaloMs: DIA_MS,
      antecedenciaMs: DIA_MS,
      buscarPendentes: (ctx, agora, limite) => eventos.lembretes(ctx, agora, limite),
    }),
    criarAgendamentoLembretePrazo(notificador, {
      nome: 'eventos.lembrete_sorteio',
      intervaloMs: DIA_MS,
      antecedenciaMs: 0,
      buscarPendentes: (ctx, agora) => sorteios.lembretes(ctx, agora),
    }),
  ];
}
