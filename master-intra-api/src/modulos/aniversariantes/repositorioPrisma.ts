import type { Id } from '@master-intra/contratos';
import { Prisma, SituacaoUsuario } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { NovaMensagemAniversario, PessoaDatasRegistro, RepositorioAniversariantes } from './ports.js';

const tx = obterClienteTransacao;

const ATIVO_INTERNO = { externo: false, situacao: { not: SituacaoUsuario.INATIVO }, desligado_em: null, anonimizado_em: null } satisfies Prisma.UsuarioWhereInput;

const selecao = {
  id: true,
  nome: true,
  superior_id: true,
  nascimento: true,
  admissao: true,
  unidade: { select: { nome: true } },
  cargo: { select: { nome: true } },
  departamento: { select: { nome: true } },
  preferencias_privacidade: { select: { exibir_aniversario: true, exibir_tempo_casa: true } },
} satisfies Prisma.UsuarioSelect;

type Linha = Prisma.UsuarioGetPayload<{ select: typeof selecao }>;

function registro(l: Linha): PessoaDatasRegistro {
  return {
    id: l.id,
    nome: l.nome,
    unidade: l.unidade?.nome ?? null,
    cargo: l.cargo?.nome ?? null,
    departamento: l.departamento?.nome ?? null,
    superiorId: l.superior_id,
    nascimento: l.nascimento,
    admissao: l.admissao,
    exibirAniversario: l.preferencias_privacidade?.exibir_aniversario ?? true,
    exibirTempoCasa: l.preferencias_privacidade?.exibir_tempo_casa ?? true,
  };
}

export class RepositorioAniversariantesPrisma implements RepositorioAniversariantes {
  async pessoas(ctx: ContextoTransacao): Promise<PessoaDatasRegistro[]> {
    const linhas = await tx(ctx).usuario.findMany({
      where: { ...ATIVO_INTERNO, OR: [{ nascimento: { not: null } }, { admissao: { not: null } }] },
      select: selecao,
      orderBy: { nome: 'asc' },
    });
    return linhas.map(registro);
  }

  async pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaDatasRegistro | null> {
    const l = await tx(ctx).usuario.findFirst({ where: { ...ATIVO_INTERNO, id }, select: selecao });
    return l ? registro(l) : null;
  }

  async registrarMensagem(ctx: ContextoTransacao, dados: NovaMensagemAniversario): Promise<Id> {
    const l = await tx(ctx).mensagemAniversario.create({
      data: { empresa_id: ctx.empresaId, remetente_id: dados.remetenteId, destinatario_id: dados.destinatarioId, tipo: dados.tipo, ano: dados.ano, texto: dados.texto },
      select: { id: true },
    });
    return l.id;
  }
}
