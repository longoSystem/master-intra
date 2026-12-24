import type { Prisma } from '@prisma/client';
import { SituacaoUsuario, PerfilAcessoCodigo, type Id, type PermissaoCatalogoDto } from '@master-intra/contratos';
import { obterClienteTransacao, type UnidadeTrabalhoPrisma } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type FiltroListagem, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AtribuicaoRegistro,
  AutorizacaoUsuario,
  ColunaOrdenacaoPerfil,
  PerfilRegistro,
  RepositorioAcessos,
} from './ports.js';
import type { RelacoesUsuarios } from './verificadorPermissao.js';

const SELECAO_PERFIL = {
  id: true,
  codigo: true,
  nome: true,
  descricao: true,
  sistema: true,
  excluido_em: true,
  perfil_permissoes: { select: { permissao: { select: { codigo: true } } } },
} satisfies Prisma.PerfilAcessoSelect;

type PerfilSelecionado = Prisma.PerfilAcessoGetPayload<{ select: typeof SELECAO_PERFIL }>;

function paraPerfil(p: PerfilSelecionado): PerfilRegistro {
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    descricao: p.descricao,
    sistema: p.sistema,
    excluidoEm: p.excluido_em,
    permissoes: p.perfil_permissoes.map((pp) => pp.permissao.codigo),
  };
}

const USUARIO_ATIVO = {
  situacao: { in: [SituacaoUsuario.ATIVO, SituacaoUsuario.PRIMEIRO_ACESSO] },
  desligado_em: null,
  anonimizado_em: null,
} satisfies Prisma.UsuarioWhereInput;

export class RepositorioAcessosPrisma implements RepositorioAcessos {
  async carregarAutorizacao(contexto: ContextoTransacao, usuarioId: Id): Promise<AutorizacaoUsuario> {
    const vinculos = await obterClienteTransacao(contexto).usuarioPerfil.findMany({
      where: { usuario_id: usuarioId, perfil: { excluido_em: null } },
      select: {
        modulo: true,
        perfil: {
          select: {
            id: true,
            codigo: true,
            nome: true,
            perfil_permissoes: { select: { permissao: { select: { modulo: true, recurso: true, acao: true, escopo: true } } } },
          },
        },
      },
    });
    const permissoes = new Map<string, AutorizacaoUsuario['permissoes'][number]>();
    for (const v of vinculos) {
      for (const { permissao } of v.perfil.perfil_permissoes) {
        permissoes.set(`${permissao.modulo}.${permissao.recurso}.${permissao.acao}.${permissao.escopo}`, permissao);
      }
    }
    return {
      perfis: vinculos.map((v) => ({ perfilId: v.perfil.id, codigo: v.perfil.codigo, nome: v.perfil.nome, modulo: v.modulo })),
      permissoes: [...permissoes.values()],
    };
  }

  async listarCatalogo(contexto: ContextoTransacao): Promise<PermissaoCatalogoDto[]> {
    return obterClienteTransacao(contexto).permissao.findMany({
      select: { codigo: true, modulo: true, recurso: true, acao: true, escopo: true, descricao: true },
      orderBy: { codigo: 'asc' },
    });
  }

  async listarPerfis(
    contexto: ContextoTransacao,
    filtro: FiltroListagem<ColunaOrdenacaoPerfil>,
  ): Promise<PaginaRegistros<PerfilRegistro>> {
    const cliente = obterClienteTransacao(contexto);
    const where: Prisma.PerfilAcessoWhereInput = {
      ...(filtro.incluirInativos ? {} : { excluido_em: null }),
      ...(filtro.busca ? { OR: [{ nome: { contains: filtro.busca, mode: 'insensitive' } }, { codigo: { contains: filtro.busca, mode: 'insensitive' } }] } : {}),
    };
    const [itens, total] = await Promise.all([
      cliente.perfilAcesso.findMany({
        where,
        select: SELECAO_PERFIL,
        orderBy: [{ [filtro.ordenarPor]: filtro.direcao }, { id: 'asc' }],
        skip: deslocamento(filtro),
        take: filtro.por_pagina,
      }),
      cliente.perfilAcesso.count({ where }),
    ]);
    return { itens: itens.map(paraPerfil), total };
  }

  async buscarPerfil(contexto: ContextoTransacao, id: Id): Promise<PerfilRegistro | null> {
    const perfil = await obterClienteTransacao(contexto).perfilAcesso.findFirst({ where: { id }, select: SELECAO_PERFIL });
    return perfil ? paraPerfil(perfil) : null;
  }

  private async idsPermissoes(contexto: ContextoTransacao, codigos: readonly string[]): Promise<Id[]> {
    const linhas = await obterClienteTransacao(contexto).permissao.findMany({
      where: { codigo: { in: [...codigos] } },
      select: { id: true },
    });
    return linhas.map((l) => l.id);
  }

  async criarPerfil(
    contexto: ContextoTransacao,
    dados: { codigo: string; nome: string; descricao: string | null },
    permissoes: readonly string[],
  ): Promise<PerfilRegistro> {
    const cliente = obterClienteTransacao(contexto);
    const ids = await this.idsPermissoes(contexto, permissoes);
    const criado = await cliente.perfilAcesso.create({
      data: { empresa_id: contexto.empresaId, codigo: dados.codigo, nome: dados.nome, descricao: dados.descricao },
      select: { id: true },
    });
    if (ids.length > 0) {
      await cliente.perfilPermissao.createMany({
        data: ids.map((permissao_id) => ({ empresa_id: contexto.empresaId, perfil_id: criado.id, permissao_id })),
      });
    }
    const perfil = await this.buscarPerfil(contexto, criado.id);
    if (!perfil) throw new Error('Perfil recém-criado não encontrado');
    return perfil;
  }

  async atualizarPerfil(
    contexto: ContextoTransacao,
    id: Id,
    dados: { nome?: string; descricao?: string | null },
    permissoes: readonly string[] | undefined,
  ): Promise<PerfilRegistro> {
    const cliente = obterClienteTransacao(contexto);
    await cliente.perfilAcesso.update({ where: { id }, data: dados });
    if (permissoes !== undefined) {
      const ids = await this.idsPermissoes(contexto, permissoes);
      await cliente.perfilPermissao.deleteMany({ where: { perfil_id: id } });
      if (ids.length > 0) {
        await cliente.perfilPermissao.createMany({
          data: ids.map((permissao_id) => ({ empresa_id: contexto.empresaId, perfil_id: id, permissao_id })),
        });
      }
    }
    const perfil = await this.buscarPerfil(contexto, id);
    if (!perfil) throw new Error('Perfil não encontrado após atualização');
    return perfil;
  }

  async definirExclusaoPerfil(contexto: ContextoTransacao, id: Id, excluidoEm: Date | null): Promise<void> {
    await obterClienteTransacao(contexto).perfilAcesso.update({ where: { id }, data: { excluido_em: excluidoEm } });
  }

  contarUsuariosAtivosComPerfil(contexto: ContextoTransacao, perfilId: Id): Promise<number> {
    return obterClienteTransacao(contexto).usuarioPerfil.count({ where: { perfil_id: perfilId, usuario: USUARIO_ATIVO } });
  }

  async usuarioExiste(contexto: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    return (await obterClienteTransacao(contexto).usuario.count({ where: { id: usuarioId, anonimizado_em: null } })) > 0;
  }

  async listarAtribuicoes(contexto: ContextoTransacao, usuarioId: Id): Promise<AtribuicaoRegistro[]> {
    const linhas = await obterClienteTransacao(contexto).usuarioPerfil.findMany({
      where: { usuario_id: usuarioId },
      select: { id: true, usuario_id: true, perfil_id: true, modulo: true, perfil: { select: { codigo: true, nome: true } } },
      orderBy: { id: 'asc' },
    });
    return linhas.map((l) => ({
      id: l.id,
      usuarioId: l.usuario_id,
      perfilId: l.perfil_id,
      codigo: l.perfil.codigo,
      nome: l.perfil.nome,
      modulo: l.modulo,
    }));
  }

  async atribuirPerfil(
    contexto: ContextoTransacao,
    usuarioId: Id,
    perfilId: Id,
    modulo: AtribuicaoRegistro['modulo'],
  ): Promise<AtribuicaoRegistro> {
    const l = await obterClienteTransacao(contexto).usuarioPerfil.create({
      data: { empresa_id: contexto.empresaId, usuario_id: usuarioId, perfil_id: perfilId, modulo },
      select: { id: true, usuario_id: true, perfil_id: true, modulo: true, perfil: { select: { codigo: true, nome: true } } },
    });
    return { id: l.id, usuarioId: l.usuario_id, perfilId: l.perfil_id, codigo: l.perfil.codigo, nome: l.perfil.nome, modulo: l.modulo };
  }

  async removerAtribuicao(contexto: ContextoTransacao, atribuicaoId: Id): Promise<void> {
    await obterClienteTransacao(contexto).usuarioPerfil.delete({ where: { id: atribuicaoId } });
  }

  async contarAdminsGeraisAtivos(contexto: ContextoTransacao, ignorarUsuarioId?: Id): Promise<number> {
    const linhas = await obterClienteTransacao(contexto).usuarioPerfil.findMany({
      where: {
        perfil: { codigo: PerfilAcessoCodigo.ADMIN_GERAL, excluido_em: null },
        usuario: USUARIO_ATIVO,
        ...(ignorarUsuarioId === undefined ? {} : { usuario_id: { not: ignorarUsuarioId } }),
      },
      select: { usuario_id: true },
      distinct: ['usuario_id'],
    });
    return linhas.length;
  }
}

/** Relações para escopos EQUIPE/AREA e concessões de ficha médica (cada consulta em sua transação RLS). */
export class RelacoesUsuariosPrisma implements RelacoesUsuarios {
  constructor(private readonly uow: UnidadeTrabalhoPrisma) {}

  ehSubordinado(empresaId: Id, gestorId: Id, alvoId: Id): Promise<boolean> {
    return this.uow.executarNoContextoEmpresa(empresaId, async (tx) => {
      const linhas = await tx.$queryRaw<{ existe: boolean }[]>`
        WITH RECURSIVE cadeia AS (
          SELECT id, superior_id, 1 AS nivel FROM usuarios WHERE id = ${alvoId}
          UNION ALL
          SELECT u.id, u.superior_id, c.nivel + 1 FROM usuarios u JOIN cadeia c ON u.id = c.superior_id WHERE c.nivel < 50
        )
        SELECT EXISTS (SELECT 1 FROM cadeia WHERE superior_id = ${gestorId}) AS existe`;
      return linhas[0]?.existe === true;
    });
  }

  mesmoDepartamento(empresaId: Id, usuarioA: Id, usuarioB: Id): Promise<boolean> {
    return this.uow.executarNoContextoEmpresa(empresaId, async (tx) => {
      const linhas = await tx.usuario.findMany({ where: { id: { in: [usuarioA, usuarioB] } }, select: { departamento_id: true } });
      const [a, b] = linhas;
      return linhas.length === 2 && a !== undefined && b !== undefined && a.departamento_id !== null && a.departamento_id === b.departamento_id;
    });
  }

  possuiConcessaoFichaMedica(empresaId: Id, titularId: Id, autorizadoId: Id): Promise<boolean> {
    return this.uow.executarNoContextoEmpresa(
      empresaId,
      async (tx) => {
        const agora = new Date();
        const total = await tx.autorizacaoFichaMedica.count({
          where: {
            titular_id: titularId,
            autorizado_id: autorizadoId,
            revogado_em: null,
            OR: [{ expira_em: null }, { expira_em: { gt: agora } }],
            autorizado: USUARIO_ATIVO,
          },
        });
        return total > 0;
      },
      { usuarioId: autorizadoId },
    );
  }
}
