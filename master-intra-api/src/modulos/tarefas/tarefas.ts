import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import type { ServicoTarefas } from './servico.js';

/** RF-NOT-08: aviso diário ao responsável, da véspera em diante. */
export function agendamentoTarefas(servico: ServicoTarefas, notificador: Notificador): Agendamento {
  return criarAgendamentoLembretePrazo(notificador, {
    nome: 'tarefas.lembrete_prazo',
    intervaloMs: DIA_MS,
    antecedenciaMs: DIA_MS,
    buscarPendentes: (ctx, agora, limite) => servico.lembretes(ctx, agora, limite),
  });
}
