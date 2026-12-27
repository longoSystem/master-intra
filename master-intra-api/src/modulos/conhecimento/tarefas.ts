import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import { DIAS_AVISO_VENCIMENTO } from './regras.js';
import type { ServicoConhecimento } from './servico.js';

/** RF-BAS-16 / RF-NOT-08: conteúdo a vencer ou vencido. */
export function agendamentoConhecimento(servico: ServicoConhecimento, notificador: Notificador): Agendamento {
  return criarAgendamentoLembretePrazo(notificador, {
    nome: 'conhecimento.lembrete_vencimento',
    intervaloMs: DIA_MS,
    antecedenciaMs: DIAS_AVISO_VENCIMENTO * DIA_MS,
    buscarPendentes: (ctx, agora, limite) => servico.lembretes(ctx, agora, limite),
  });
}
