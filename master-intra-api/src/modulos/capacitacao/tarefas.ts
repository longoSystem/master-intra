import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo } from '../notificacoes/tarefas.js';
import type { ServicoAprendizagem } from './servicoAprendizagem.js';
import type { ServicoCursos } from './servicoCursos.js';

const DIAS_AVISO_PRAZO = 7;

/** Obrigatórios: matrícula de quem passou a casar com as regras (RF-CAP-12) e avisos de prazo (RN-CAP-02 / RF-NOT-08). */
export function agendamentosCapacitacao(cursos: ServicoCursos, aprendizagem: ServicoAprendizagem, notificador: Notificador): Agendamento[] {
  return [
    { nome: 'capacitacao.sincronizar_obrigatorios', intervaloMs: DIA_MS, executar: (ctx) => cursos.sincronizarTodos(ctx) },
    criarAgendamentoLembretePrazo(notificador, {
      nome: 'capacitacao.lembrete_prazo',
      intervaloMs: DIA_MS,
      antecedenciaMs: DIAS_AVISO_PRAZO * DIA_MS,
      buscarPendentes: (ctx, agora, limite) => aprendizagem.lembretes(ctx, agora, limite),
    }),
  ];
}
