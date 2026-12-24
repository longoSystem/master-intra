import type { Prisma } from '@prisma/client';
import { SituacaoUsuario, type Id, type MovimentacaoDto, type UsuarioDto } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ValorJson } from '../../compartilhado/ports/index.js';
import { dataIso, deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AprovacaoPendente,
  DadosUsuario,
  FiltroUsuarios,
  PosicaoUsuario,
  RepositorioUsuarios,
  TransferidorAtividades,
  UsuarioRegistro,
} from './ports.js';

const USUARIO_ATIVO = {
  situacao: { in: [SituacaoUsuario.ATIVO, SituacaoUsuario.PRIMEIRO_ACESSO] },
  desligado_em: null,
  anonimizado_em: null,
} satisfies Prisma.UsuarioWhereInput;

const COM_UNIDADES = { usuario_unidades: { select: { unidade_id: true }, orderBy: { unidade_id: 'asc' } } } satisfies Prisma.UsuarioInclude;
type UsuarioRow = Prisma.UsuarioGetPayload<object>;
type UsuarioComUnidades = Prisma.UsuarioGetPayload<{ include: typeof COM_UNIDADES }>;

function dto(u: UsuarioRow): UsuarioDto {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    matricula: u.matricula,
    nascimento: dataIso(u.nascimento),
    admissao: dataIso(u.admissao),
    situacao: u.situacao,
    superior_id: u.superior_id,
    unidade_id: u.unidade_id,
    departamento_id: u.departamento_id,
    cargo_id: u.cargo_id,
    ramal: u.ramal,
    telefone: u.telefone,
    externo: u.externo,
    desligado_em: u.desligado_em?.toISOString() ?? null,
    criado_em: u.criado_em.toISOString(),
  };
}

function registro(u: UsuarioComUnidades): UsuarioRegistro {
  return {
    ...dto(u),
    cpfCifrado: u.cpf_cifrado === null ? null : Buffer.from(u.cpf_cifrado).toString('utf8'),
    cpfHash: u.cpf_hash,
    unidadesAcesso: u.usuario_unidades.map((x) => x.unidade_id),
  };
}

function colunas(d: DadosUsuario): Prisma.UsuarioUncheckedUpdateInput {
  const saida: Prisma.UsuarioUncheckedUpdateInput = {};
  if (d.nome !== undefined) saida.nome = d.nome;
  if (d.email !== undefined) saida.email = d.email;
  if (d.cpfCifrado !== undefined) saida.cpf_cifrado = d.cpfCifrado === null ? null : Buffer.from(d.cpfCifrado, 'utf8');
  if (d.cpfHash !== undefined) saida.cpf_hash = d.cpfHash;
  if (d.matricula !== undefined) saida.matricula = d.matricula;
  if (d.nascimento !== undefined) saida.nascimento = d.nascimento;
  if (d.admissao !== undefined) saida.admissao = d.admissao;
  if (d.superiorId !== undefined) saida.superior_id = d.superiorId;
  if (d.unidadeId !== undefined) saida.unidade_id = d.unidadeId;
  if (d.departamentoId !== undefined) saida.departamento_id = d.departamentoId;
  if (d.cargoId !== undefined) saida.cargo_id = d.cargoId;
  if (d.ramal !== undefined) saida.ramal = d.ramal;
  if (d.telefone !== undefined) saida.telefone = d.telefone;
  if (d.externo !== undefined) saida.externo = d.externo;
  return saida;
}

/** Usuários não anonimizados (anonimizados saem de todas as telas — LGPD). */
const VISIVEL = { anonimizado_em: null } satisfies Prisma.UsuarioWhereInput;

export class RepositorioUsuariosPrisma implements RepositorioUsuarios {
  async listar(ctx: ContextoTransacao, filtro: FiltroUsuarios): Promise<PaginaRegistros<UsuarioDto>> {
    const db = obterClienteTransacao(ctx);
    const where: Prisma.UsuarioWhereInput = {
      ...VISIVEL,
      ...(filtro.situacao ? { situacao: filtro.situacao } : {}),
      ...(filtro.unidadeId ? { unidade_id: filtro.unidadeId } : {}),
      ...(filtro.departamentoId ? { departamento_id: filtro.departamentoId } : {}),
      ...(filtro.cargoId ? { cargo_id: filtro.cargoId } : {}),
      ...(filtro.busca
        ? {
            OR: [
              { nome: { contains: filtro.busca, mode: 'insensitive' } },
              { email: { contains: filtro.busca, mode: 'insensitive' } },
              { matricula: { contains: filtro.busca, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const total = await db.usuario.count({ where });
    const linhas = await db.usuario.findMany({
      where,
      orderBy: [{ [filtro.ordenarPor]: filtro.direcao }, { id: 'asc' }],
      skip: deslocamento(filtro),
      take: filtro.por_pagina,
    });
    return { itens: linhas.map(dto), total };
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<UsuarioRegistro | null> {
    const u = await obterClienteTransacao(ctx).usuario.findFirst({ where: { id, ...VISIVEL }, include: COM_UNIDADES });
    return u ? registro(u) : null;
  }

  async listarParaImportacao(ctx: ContextoTransacao): Promise<UsuarioRegistro[]> {
    const linhas = await obterClienteTransacao(ctx).usuario.findMany({ where: VISIVEL, include: COM_UNIDADES, orderBy: { id: 'asc' } });
    return linhas.map(registro);
  }

  async camposEmUso(
    ctx: ContextoTransacao,
    dados: { email?: string; cpfHash?: string | null; matricula?: string | null },
    ignorarId?: Id,
  ): Promise<string[]> {
    const db = obterClienteTransacao(ctx);
    const outro = ignorarId === undefined ? {} : { id: { not: ignorarId } };
    const emUso: string[] = [];
    if (dados.email && (await db.usuario.count({ where: { ...outro, email: { equals: dados.email, mode: 'insensitive' } } })) > 0) emUso.push('email');
    if (dados.cpfHash && (await db.usuario.count({ where: { ...outro, cpf_hash: dados.cpfHash } })) > 0) emUso.push('cpf');
    if (dados.matricula && (await db.usuario.count({ where: { ...outro, matricula: dados.matricula } })) > 0) emUso.push('matricula');
    return emUso;
  }

  async criar(ctx: ContextoTransacao, dados: DadosUsuario & { nome: string; email: string }): Promise<Id> {
    const { id } = await obterClienteTransacao(ctx).usuario.create({
      data: { ...(colunas(dados) as Prisma.UsuarioUncheckedCreateInput), nome: dados.nome, email: dados.email, empresa_id: ctx.empresaId },
      select: { id: true },
    });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosUsuario): Promise<void> {
    const data = colunas(dados);
    if (Object.keys(data).length === 0) return;
    await obterClienteTransacao(ctx).usuario.update({ where: { empresa_id_id: { empresa_id: ctx.empresaId, id } }, data });
  }

  async definirUnidadesAcesso(ctx: ContextoTransacao, id: Id, unidadeIds: readonly Id[]): Promise<void> {
    const db = obterClienteTransacao(ctx);
    await db.usuarioUnidade.deleteMany({ where: { usuario_id: id, unidade_id: { notIn: [...unidadeIds] } } });
    await db.usuarioUnidade.createMany({
      data: unidadeIds.map((unidadeId) => ({ empresa_id: ctx.empresaId, usuario_id: id, unidade_id: unidadeId })),
      skipDuplicates: true,
    });
  }

  async definirSituacao(ctx: ContextoTransacao, id: Id, situacao: SituacaoUsuario): Promise<void> {
    await obterClienteTransacao(ctx).usuario.update({ where: { empresa_id_id: { empresa_id: ctx.empresaId, id } }, data: { situacao } });
  }

  async superiorDe(ctx: ContextoTransacao, id: Id): Promise<Id | null> {
    const u = await obterClienteTransacao(ctx).usuario.findFirst({ where: { id }, select: { superior_id: true } });
    return u?.superior_id ?? null;
  }

  async usuarioAtivo(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await obterClienteTransacao(ctx).usuario.count({ where: { id, ...USUARIO_ATIVO } })) > 0;
  }

  async registrarMovimentacao(ctx: ContextoTransacao, usuarioId: Id, posicao: PosicaoUsuario, vigenteDesde: Date, registradoPorId: Id | null): Promise<void> {
    const db = obterClienteTransacao(ctx);
    const vigente = await db.usuarioMovimentacao.findFirst({ where: { usuario_id: usuarioId, vigente_ate: null }, orderBy: { vigente_desde: 'desc' } });
    if (vigente) {
      // Não permite retroagir antes do início da posição vigente (ck_usuario_movimentacoes_vigencia).
      const fim = vigenteDesde < vigente.vigente_desde ? vigente.vigente_desde : vigenteDesde;
      await db.usuarioMovimentacao.update({ where: { id: vigente.id }, data: { vigente_ate: fim } });
    }
    await db.usuarioMovimentacao.create({
      data: {
        empresa_id: ctx.empresaId,
        usuario_id: usuarioId,
        cargo_id: posicao.cargoId,
        departamento_id: posicao.departamentoId,
        unidade_id: posicao.unidadeId,
        superior_id: posicao.superiorId,
        vigente_desde: vigente && vigenteDesde < vigente.vigente_desde ? vigente.vigente_desde : vigenteDesde,
        registrado_por_id: registradoPorId,
      },
    });
  }

  async listarMovimentacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<MovimentacaoDto[]> {
    const linhas = await obterClienteTransacao(ctx).usuarioMovimentacao.findMany({
      where: { usuario_id: usuarioId },
      orderBy: [{ vigente_desde: 'desc' }, { id: 'desc' }],
    });
    return linhas.map((m) => ({
      id: m.id,
      cargo_id: m.cargo_id,
      departamento_id: m.departamento_id,
      unidade_id: m.unidade_id,
      superior_id: m.superior_id,
      vigente_desde: m.vigente_desde.toISOString().slice(0, 10),
      vigente_ate: dataIso(m.vigente_ate),
    }));
  }

  async revogarSessoes(ctx: ContextoTransacao, usuarioId: Id, quando: Date, motivo: string): Promise<number> {
    const r = await obterClienteTransacao(ctx).sessao.updateMany({
      where: { usuario_id: usuarioId, revogada_em: null },
      data: { revogada_em: quando, motivo_revogacao: motivo },
    });
    return r.count;
  }

  async criarAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string, carga: ValorJson): Promise<void> {
    const payload = typeof carga === 'object' && carga !== null && !Array.isArray(carga) ? { ...carga, aprovacao_id: aprovacaoId } : { carga, aprovacao_id: aprovacaoId };
    await obterClienteTransacao(ctx).tarefaFila.create({
      // Fica fora do alcance do worker até ser aprovada (executar_em distante; status consumido aqui).
      data: { empresa_id: ctx.empresaId, tipo, payload, executar_em: new Date('9999-12-31T00:00:00.000Z') },
    });
  }

  async buscarAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string): Promise<AprovacaoPendente | null> {
    const t = await obterClienteTransacao(ctx).tarefaFila.findFirst({
      where: { tipo, status: 'PENDENTE', payload: { path: ['aprovacao_id'], equals: aprovacaoId } },
    });
    if (!t || typeof t.payload !== 'object' || t.payload === null || Array.isArray(t.payload)) return null;
    const { solicitante_id: solicitante, assinatura } = t.payload;
    return typeof solicitante === 'number' && typeof assinatura === 'string' ? { solicitanteId: solicitante, assinatura } : null;
  }

  async concluirAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string, quando: Date): Promise<void> {
    await obterClienteTransacao(ctx).tarefaFila.updateMany({
      where: { tipo, status: 'PENDENTE', payload: { path: ['aprovacao_id'], equals: aprovacaoId } },
      data: { status: 'CONCLUIDA', concluido_em: quando },
    });
  }
}

/** RF-ADM-10: subordinados diretos passam a responder ao destino. */
export const transferidorSubordinados: TransferidorAtividades = {
  tipo: 'SUBORDINADOS',
  async transferir(ctx, origemId, destinoId) {
    const r = await obterClienteTransacao(ctx).usuario.updateMany({
      where: { superior_id: origemId, id: { not: destinoId } },
      data: { superior_id: destinoId },
    });
    return r.count;
  },
};

/** RF-ADM-10: departamentos sob responsabilidade da origem passam ao destino. */
export const transferidorResponsavelDepartamento: TransferidorAtividades = {
  tipo: 'RESPONSAVEL_DEPARTAMENTO',
  async transferir(ctx, origemId, destinoId) {
    const r = await obterClienteTransacao(ctx).departamento.updateMany({ where: { responsavel_id: origemId }, data: { responsavel_id: destinoId } });
    return r.count;
  },
};
