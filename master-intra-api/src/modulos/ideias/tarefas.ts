import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import type { ServicoIdeias } from './servico.js';

/** RF-NOT-08: campanha encerrada com ideias ainda sem retorno (RN-IDE-02). */
export function agendamentoIdeias(servico: ServicoIdeias, notificador: Notificador): Agendamento {
  return criarAgendamentoLembretePrazo(notificador, {
    nome: 'ideias.lembrete_retorno',
    intervaloMs: DIA_MS,
    antecedenciaMs: 0,
    buscarPendentes: (ctx, agora) => servico.lembretes(ctx, agora),
  });
}
