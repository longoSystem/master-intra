import type { Id } from '@master-intra/contratos';
import { ErroServicoIndisponivel } from '../../compartilhado/erros/index.js';
import type { CriadorTarefas } from './ports.js';

/** Ocupa o port até a wave 05: converter responde 503 e a ideia não muda. */
export class CriadorTarefasIndisponivel implements CriadorTarefas {
  criarDeIdeia(): Promise<Id> {
    return Promise.reject(new ErroServicoIndisponivel('O módulo de tarefas ainda não está disponível.'));
  }
}
