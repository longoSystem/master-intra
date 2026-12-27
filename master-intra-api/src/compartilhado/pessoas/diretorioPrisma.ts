import type { Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../ports/index.js';
import type { DiretorioPessoas, PessoaAtiva } from './diretorio.js';

const REFERENCIA = { select: { id: true, nome: true } } as const;

export class DiretorioPessoasPrisma implements DiretorioPessoas {
  async ativas(ctx: ContextoTransacao, ids?: readonly Id[]): Promise<PessoaAtiva[]> {
    const linhas = await obterClienteTransacao(ctx).usuario.findMany({
      where: {
        externo: false,
        situacao: { not: 'INATIVO' },
        desligado_em: null,
        anonimizado_em: null,
        ...(ids ? { id: { in: [...ids] } } : {}),
      },
      select: {
        id: true,
        nome: true,
        superior_id: true,
        admissao: true,
        avatar_chave: true,
        unidade: REFERENCIA,
        departamento: REFERENCIA,
        cargo: REFERENCIA,
        preferencias_privacidade: { select: { exibir_tempo_casa: true } },
      },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((l) => ({
      id: l.id,
      nome: l.nome,
      unidade: l.unidade,
      departamento: l.departamento,
      cargo: l.cargo,
      superiorId: l.superior_id,
      admissao: l.admissao?.toISOString().slice(0, 10) ?? null,
      avatarChave: l.avatar_chave,
      exibirTempoCasa: l.preferencias_privacidade?.exibir_tempo_casa ?? true,
    }));
  }
}
