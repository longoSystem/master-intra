import { jsonValorSchema, type Id } from '@master-intra/contratos';
import type { PrismaClient } from '@prisma/client';
import { obterClienteTransacao } from '../bancoDados/unidadeTrabalhoPrisma.js';
import type { CargaTarefa, ContextoTransacao, FilaTarefas, TarefaFila } from '../ports/index.js';
import type { RepositorioFila, TarefaReservada } from './worker.js';

interface LinhaTarefa {
  id: bigint;
  tipo: string;
  payload: unknown;
  tentativas: number;
  max_tentativas: number;
}

function paraCarga(payload: unknown): CargaTarefa {
  const valor = jsonValorSchema.parse(payload);
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return {};
  return valor;
}

/** `tarefas_fila` com Prisma: enfileiramento transacional + reserva `FOR UPDATE SKIP LOCKED`. */
export class FilaTarefasPrisma implements FilaTarefas, RepositorioFila {
  constructor(private readonly prisma: PrismaClient) {}

  async enfileirar<TCarga extends CargaTarefa>(contexto: ContextoTransacao, tarefa: TarefaFila<TCarga>): Promise<void> {
    await obterClienteTransacao(contexto).tarefaFila.create({
      data: {
        empresa_id: contexto.empresaId,
        tipo: tarefa.tipo,
        payload: tarefa.carga,
        ...(tarefa.executarEm ? { executar_em: tarefa.executarEm } : {}),
        ...(tarefa.maxTentativas ? { max_tentativas: tarefa.maxTentativas } : {}),
      },
    });
  }

  async listarEmpresasAtivas(): Promise<Id[]> {
    const linhas = await this.prisma.empresaIdentificador.findMany({ where: { ativo: true }, select: { empresa_id: true }, distinct: ['empresa_id'] });
    return linhas.map((l) => l.empresa_id);
  }

  async reservar(contexto: ContextoTransacao, agora: Date, limite: number): Promise<TarefaReservada[]> {
    const tx = obterClienteTransacao(contexto);
    const linhas = await tx.$queryRaw<LinhaTarefa[]>`
      SELECT id, tipo, payload, tentativas, max_tentativas FROM tarefas_fila
      WHERE status = 'PENDENTE' AND executar_em <= ${agora}
      ORDER BY executar_em, id
      LIMIT ${limite}
      FOR UPDATE SKIP LOCKED`;
    if (linhas.length > 0) {
      await tx.tarefaFila.updateMany({ where: { id: { in: linhas.map((l) => l.id) } }, data: { status: 'EM_EXECUCAO', travado_em: agora } });
    }
    return linhas.map((l) => ({
      id: l.id.toString(),
      tipo: l.tipo,
      carga: paraCarga(l.payload),
      tentativas: l.tentativas,
      maxTentativas: l.max_tentativas,
    }));
  }

  async isolar<T>(contexto: ContextoTransacao, fn: () => Promise<T>): Promise<T> {
    const tx = obterClienteTransacao(contexto);
    await tx.$executeRaw`SAVEPOINT sp_tarefa`;
    try {
      const resultado = await fn();
      await tx.$executeRaw`RELEASE SAVEPOINT sp_tarefa`;
      return resultado;
    } catch (erro) {
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT sp_tarefa`;
      throw erro;
    }
  }

  async concluir(contexto: ContextoTransacao, id: string, agora: Date): Promise<void> {
    await obterClienteTransacao(contexto).tarefaFila.update({
      where: { id: BigInt(id) },
      data: { status: 'CONCLUIDA', concluido_em: agora, travado_em: null, erro: null },
    });
  }

  async reagendar(contexto: ContextoTransacao, id: string, tentativas: number, executarEm: Date, erro: string): Promise<void> {
    await obterClienteTransacao(contexto).tarefaFila.update({
      where: { id: BigInt(id) },
      data: { status: 'PENDENTE', tentativas, executar_em: executarEm, travado_em: null, erro },
    });
  }

  async falhar(contexto: ContextoTransacao, id: string, tentativas: number, erro: string): Promise<void> {
    await obterClienteTransacao(contexto).tarefaFila.update({
      where: { id: BigInt(id) },
      data: { status: 'FALHOU', tentativas, travado_em: null, erro },
    });
  }
}
