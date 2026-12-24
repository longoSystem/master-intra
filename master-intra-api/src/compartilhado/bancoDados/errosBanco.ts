import { Prisma } from '@prisma/client';
import type { Id } from '@master-intra/contratos';
import { ErroConflito } from '../erros/index.js';
import type { ContextoTransacao, OpcoesContextoTransacao, UnidadeTrabalho } from '../ports/index.js';

const LIMITE_UNIDADES = /Limite de \d+ unidade\(s\) ativa\(s\) atingido/;

/** Converte erros do banco (gatilhos/constraints) em erros de domínio; demais são relançados. */
export function traduzirErroBanco(erro: unknown): unknown {
  if (erro instanceof Error && LIMITE_UNIDADES.test(erro.message)) {
    return new ErroConflito('Limite de unidades ativas da empresa atingido.');
  }
  if (erro instanceof Prisma.PrismaClientKnownRequestError) {
    if (erro.code === 'P2002') return new ErroConflito('Já existe um registro com estes dados.');
    if (erro.code === 'P2003') return new ErroConflito('O registro está vinculado a outros dados.');
  }
  return erro;
}

/** Decorator da unidade de trabalho que aplica `traduzirErroBanco` (mantém o domínio livre do Prisma). */
export class UnidadeTrabalhoComTraducao implements UnidadeTrabalho {
  constructor(private readonly interna: UnidadeTrabalho) {}

  async executar<T>(
    empresaId: Id,
    operacao: (contexto: ContextoTransacao) => Promise<T>,
    opcoes?: OpcoesContextoTransacao,
  ): Promise<T> {
    try {
      return await this.interna.executar(empresaId, operacao, opcoes);
    } catch (erro) {
      throw traduzirErroBanco(erro);
    }
  }
}
