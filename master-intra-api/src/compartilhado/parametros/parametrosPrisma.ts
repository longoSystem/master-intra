import { jsonValorSchema, type ChaveParametro, type JsonValor } from '@master-intra/contratos';
import { obterClienteTransacao } from '../bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../ports/index.js';
import type { RepositorioParametros } from './index.js';

export class RepositorioParametrosPrisma implements RepositorioParametros {
  async obter(contexto: ContextoTransacao, chave: ChaveParametro): Promise<JsonValor | null> {
    const linha = await obterClienteTransacao(contexto).parametroEmpresa.findFirst({ where: { chave }, select: { valor: true } });
    if (!linha) return null;
    const r = jsonValorSchema.safeParse(linha.valor);
    return r.success ? r.data : null;
  }

  async salvar(contexto: ContextoTransacao, chave: ChaveParametro, valor: { [chave: string]: JsonValor }): Promise<void> {
    await obterClienteTransacao(contexto).parametroEmpresa.upsert({
      where: { empresa_id_chave: { empresa_id: contexto.empresaId, chave } },
      create: { empresa_id: contexto.empresaId, chave, valor },
      update: { valor },
    });
  }
}
