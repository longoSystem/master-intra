import type { Id } from '@master-intra/contratos';
import type { CargaTarefa, ContextoTransacao, Relogio, UnidadeTrabalho } from '../ports/index.js';

export interface TarefaReservada {
  id: string;
  tipo: string;
  carga: CargaTarefa;
  tentativas: number;
  maxTentativas: number;
}

/** Port de persistência da fila (`tarefas_fila`) usado pelo worker. */
export interface RepositorioFila {
  /** Empresas ativas (via `empresa_identificadores`, leitura pública — sem BYPASSRLS). */
  listarEmpresasAtivas(): Promise<Id[]>;
  /** `FOR UPDATE SKIP LOCKED`: reserva tarefas vencidas e as marca EM_EXECUCAO. */
  reservar(contexto: ContextoTransacao, agora: Date, limite: number): Promise<TarefaReservada[]>;
  /** Executa em SAVEPOINT: a falha de uma tarefa não desfaz as demais do lote. */
  isolar<T>(contexto: ContextoTransacao, fn: () => Promise<T>): Promise<T>;
  concluir(contexto: ContextoTransacao, id: string, agora: Date): Promise<void>;
  reagendar(contexto: ContextoTransacao, id: string, tentativas: number, executarEm: Date, erro: string): Promise<void>;
  falhar(contexto: ContextoTransacao, id: string, tentativas: number, erro: string): Promise<void>;
}

export type ManipuladorTarefa = (contexto: ContextoTransacao, carga: CargaTarefa) => Promise<void>;

/** Rotina periódica (lembretes, expurgos, resumo diário) executada POR EMPRESA no contexto RLS. */
export interface Agendamento {
  nome: string;
  intervaloMs: number;
  executar(contexto: ContextoTransacao, agora: Date): Promise<void>;
}

export interface LoggerWorker {
  info(objeto: object, mensagem: string): void;
  error(objeto: object, mensagem: string): void;
}

const MINUTO_MS = 60_000;
const BACKOFF_MAXIMO_MS = 6 * 60 * MINUTO_MS;

/** Backoff exponencial: 1, 2, 4, 8, 16 min... (teto de 6 h). */
export function calcularBackoffMs(tentativa: number): number {
  return Math.min(MINUTO_MS * 2 ** Math.max(0, tentativa - 1), BACKOFF_MAXIMO_MS);
}

export interface OpcoesWorker {
  uow: UnidadeTrabalho;
  repositorio: RepositorioFila;
  relogio: Relogio;
  logger: LoggerWorker;
  intervaloMs: number;
  tamanhoLote?: number;
}

/**
 * Worker da fila: a cada ciclo percorre as empresas ativas e, dentro de
 * `UnidadeTrabalho.executar(empresaId)` (contexto RLS da empresa), processa as tarefas e os agendamentos.
 */
export class WorkerFila {
  private readonly manipuladores = new Map<string, ManipuladorTarefa>();
  private readonly agendamentos: Agendamento[] = [];
  private readonly ultimaExecucao = new Map<string, number>();
  private temporizador: NodeJS.Timeout | null = null;
  private cicloAtual: Promise<void> | null = null;

  constructor(private readonly opcoes: OpcoesWorker) {}

  registrar(tipo: string, manipulador: ManipuladorTarefa): this {
    this.manipuladores.set(tipo, manipulador);
    return this;
  }

  agendar(agendamento: Agendamento): this {
    this.agendamentos.push(agendamento);
    return this;
  }

  iniciar(): void {
    if (this.temporizador) return;
    this.temporizador = setInterval(() => {
      if (!this.cicloAtual) this.cicloAtual = this.executarCiclo().finally(() => (this.cicloAtual = null));
    }, this.opcoes.intervaloMs);
    this.temporizador.unref();
  }

  async parar(): Promise<void> {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
    await this.cicloAtual;
  }

  /** Um ciclo completo (exposto para testes). */
  async executarCiclo(): Promise<void> {
    const { uow, repositorio, logger } = this.opcoes;
    let empresas: Id[];
    try {
      empresas = await repositorio.listarEmpresasAtivas();
    } catch (erro) {
      logger.error({ erro: String(erro) }, 'worker: falha ao listar empresas');
      return;
    }
    for (const empresaId of empresas) {
      try {
        await uow.executar(empresaId, (ctx) => this.processarEmpresa(ctx));
      } catch (erro) {
        logger.error({ empresaId, erro: String(erro) }, 'worker: falha no ciclo da empresa');
      }
    }
  }

  private async processarEmpresa(contexto: ContextoTransacao): Promise<void> {
    const { repositorio, relogio, logger } = this.opcoes;
    const agora = relogio.agora();
    const tarefas = await repositorio.reservar(contexto, agora, this.opcoes.tamanhoLote ?? 20);
    for (const tarefa of tarefas) {
      const tentativas = tarefa.tentativas + 1;
      try {
        const manipulador = this.manipuladores.get(tarefa.tipo);
        if (!manipulador) throw new Error(`Tipo de tarefa sem manipulador: ${tarefa.tipo}`);
        await repositorio.isolar(contexto, () => manipulador(contexto, tarefa.carga));
        await repositorio.concluir(contexto, tarefa.id, agora);
      } catch (erro) {
        const mensagem = erro instanceof Error ? erro.message.slice(0, 500) : 'erro desconhecido';
        if (tentativas >= tarefa.maxTentativas) {
          await repositorio.falhar(contexto, tarefa.id, tentativas, mensagem);
          logger.error({ tarefaId: tarefa.id, tipo: tarefa.tipo, tentativas }, 'worker: tarefa esgotou as tentativas');
        } else {
          await repositorio.reagendar(contexto, tarefa.id, tentativas, new Date(agora.getTime() + calcularBackoffMs(tentativas)), mensagem);
        }
      }
    }
    for (const agendamento of this.agendamentos) {
      const chave = `${contexto.empresaId}:${agendamento.nome}`;
      const ultima = this.ultimaExecucao.get(chave);
      if (ultima !== undefined && agora.getTime() - ultima < agendamento.intervaloMs) continue;
      try {
        await repositorio.isolar(contexto, () => agendamento.executar(contexto, agora));
        this.ultimaExecucao.set(chave, agora.getTime());
      } catch (erro) {
        logger.error({ agendamento: agendamento.nome, erro: String(erro) }, 'worker: falha no agendamento');
      }
    }
  }
}
