import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { ServicoArquivos } from './servico.js';

export function agendamentoArquivos(servico: ServicoArquivos): Agendamento {
  return { nome: 'arquivos.expurgar_lixeira', intervaloMs: 3_600_000, executar: (ctx, agora) => servico.expurgar(ctx, agora) };
}
