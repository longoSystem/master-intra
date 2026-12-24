import type { Prisma, PrismaClient } from '@prisma/client';
import type { Id } from '@master-intra/contratos';
import type {
  ContextoTransacao,
  OpcoesContextoTransacao,
  UnidadeTrabalho,
} from '../ports/index.js';

/** Cliente Prisma restrito a uma transação. */
export type ClienteTransacao = Prisma.TransactionClient;

/** Associa o contexto opaco do port ao cliente da transação (sem casts). */
const clientesPorContexto = new WeakMap<ContextoTransacao, ClienteTransacao>();

/** Usado pelos repositórios Prisma para obter o cliente da transação corrente. */
export function obterClienteTransacao(contexto: ContextoTransacao): ClienteTransacao {
  const cliente = clientesPorContexto.get(contexto);
  if (!cliente) {
    throw new Error('Contexto de transação inválido ou já encerrado');
  }
  return cliente;
}

function validarId(valor: Id, nome: string): void {
  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw new Error(`${nome} inválido para o contexto RLS`);
  }
}

/**
 * Define os GUCs locais à transação lidos pelas políticas RLS:
 * app.empresa_id_atual, app.usuario_id_atual e app.escopo_ampliado.
 * Valores sempre parametrizados; string vazia equivale a "ausente" (fail-closed).
 */
export async function definirContextoRls(
  tx: ClienteTransacao,
  empresaId: Id,
  opcoes: OpcoesContextoTransacao = {},
): Promise<void> {
  validarId(empresaId, 'empresaId');
  if (opcoes.usuarioId !== undefined) validarId(opcoes.usuarioId, 'usuarioId');

  const empresa = String(empresaId);
  const usuario = opcoes.usuarioId === undefined ? '' : String(opcoes.usuarioId);
  const escopo = (opcoes.escopoAmpliado ?? []).join(',');

  await tx.$executeRaw`SELECT
    set_config('app.empresa_id_atual', ${empresa}, true),
    set_config('app.usuario_id_atual', ${usuario}, true),
    set_config('app.escopo_ampliado', ${escopo}, true)`;
}

/**
 * Executa `fn` com `app.usuario_id_atual` trocado para `usuarioId` na MESMA transação
 * (políticas do titular, ex.: notificações), dentro de um SAVEPOINT: em caso de erro o
 * savepoint é desfeito (inclusive o GUC) e a transação externa continua utilizável.
 * Não usa BYPASSRLS: o isolamento por empresa continua valendo.
 */
export async function executarComoUsuario<T>(
  contexto: ContextoTransacao,
  usuarioId: Id,
  fn: (tx: ClienteTransacao) => Promise<T>,
): Promise<T> {
  validarId(usuarioId, 'usuarioId');
  const tx = obterClienteTransacao(contexto);
  const original = contexto.usuarioId === null ? '' : String(contexto.usuarioId);
  await tx.$executeRaw`SAVEPOINT sp_como_usuario`;
  try {
    await tx.$executeRaw`SELECT set_config('app.usuario_id_atual', ${String(usuarioId)}, true)`;
    const resultado = await fn(tx);
    await tx.$executeRaw`SELECT set_config('app.usuario_id_atual', ${original}, true)`;
    await tx.$executeRaw`RELEASE SAVEPOINT sp_como_usuario`;
    return resultado;
  } catch (erro) {
    await tx.$executeRaw`ROLLBACK TO SAVEPOINT sp_como_usuario`;
    throw erro;
  }
}

/** Unidade de trabalho: uma transação por operação, sempre no contexto de uma empresa. */
export class UnidadeTrabalhoPrisma implements UnidadeTrabalho {
  constructor(private readonly prisma: PrismaClient) {}

  /** Executa `fn` em transação com o contexto RLS da empresa (uso pela infraestrutura). */
  executarNoContextoEmpresa<T>(
    empresaId: Id,
    fn: (tx: ClienteTransacao) => Promise<T>,
    opcoes: OpcoesContextoTransacao = {},
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, empresaId, opcoes);
      return fn(tx);
    });
  }

  executar<T>(
    empresaId: Id,
    operacao: (contexto: ContextoTransacao) => Promise<T>,
    opcoes: OpcoesContextoTransacao = {},
  ): Promise<T> {
    return this.executarNoContextoEmpresa(
      empresaId,
      async (tx) => {
        const contexto: ContextoTransacao = Object.freeze({
          empresaId,
          usuarioId: opcoes.usuarioId ?? null,
        });
        clientesPorContexto.set(contexto, tx);
        try {
          return await operacao(contexto);
        } finally {
          clientesPorContexto.delete(contexto);
        }
      },
      opcoes,
    );
  }
}
