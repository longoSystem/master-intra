import type { ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import { TAREFA_ENVIAR_NEWSLETTER, type ServicoCanais } from './servico.js';

export function manipuladoresCanais(servico: ServicoCanais): [string, ManipuladorTarefa][] {
  return [[TAREFA_ENVIAR_NEWSLETTER, (ctx, carga) => servico.processarEnvioNewsletter(ctx, carga)]];
}
