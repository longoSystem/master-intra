import type { Prisma } from '@prisma/client';
import {
  regraSegmentoSchema,
  SituacaoUsuario,
  type AtualizarCargoEntrada,
  type AtualizarCompetenciaEntrada,
  type AtualizarDepartamentoEntrada,
  type AtualizarUnidadeEntrada,
  type CargoDetalheDto,
  type CargoDto,
  type CompetenciaDto,
  type CriarCargoEntrada,
  type CriarCompetenciaEntrada,
  type CriarDepartamentoEntrada,
  type CriarUnidadeEntrada,
  type DepartamentoDto,
  type Id,
  type MembroResumo,
  type MeuCargoResposta,
  type RegraSegmento,
  type SegmentoDto,
  type UnidadeDto,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { UsuarioSegmentavel } from './avaliadorRegra.js';
import type { EntidadeEstrutura, Filtro, NovoSegmento, RepositorioEstrutura } from './ports.js';

const USUARIO_ATIVO = {
  situacao: { in: [SituacaoUsuario.ATIVO, SituacaoUsuario.PRIMEIRO_ACESSO] },
  desligado_em: null,
  anonimizado_em: null,
} satisfies Prisma.UsuarioWhereInput;

/** where/orderBy/paginação comuns às listagens (busca por nome, inativos opcionais). */
function consulta(filtro: Filtro) {
  return {
    where: {
      ...(filtro.incluirInativos ? {} : { excluido_em: null }),
      ...(filtro.busca ? { nome: { contains: filtro.busca, mode: 'insensitive' as const } } : {}),
    },
    orderBy: [{ [filtro.ordenarPor]: filtro.direcao }, { id: 'asc' as const }],
    skip: deslocamento(filtro),
    take: filtro.por_pagina,
  };
}

/** Remove chaves `undefined` (PATCH parcial) mantendo `null` explícito. */
function definidos<T extends object>(dados: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

type UnidadeRow = Prisma.UnidadeGetPayload<object>;
function unidade(u: UnidadeRow): UnidadeDto {
  return {
    id: u.id,
    tipo: u.tipo,
    matriz_id: u.matriz_id,
    nome: u.nome,
    logradouro: u.logradouro,
    numero: u.numero,
    complemento: u.complemento,
    bairro: u.bairro,
    cidade: u.cidade,
    uf: u.uf,
    cep: u.cep,
    fuso_horario: u.fuso_horario,
    ativo: u.excluido_em === null,
    criado_em: u.criado_em.toISOString(),
  };
}

function departamento(d: Prisma.DepartamentoGetPayload<object>): DepartamentoDto {
  return {
    id: d.id,
    nome: d.nome,
    sigla: d.sigla,
    superior_id: d.superior_id,
    responsavel_id: d.responsavel_id,
    ativo: d.excluido_em === null,
    criado_em: d.criado_em.toISOString(),
  };
}

function cargo(c: Prisma.CargoGetPayload<object>): CargoDto {
  return {
    id: c.id,
    nome: c.nome,
    descricao: c.descricao,
    responsabilidades: c.responsabilidades,
    requisitos: c.requisitos,
    nivel: c.nivel,
    ativo: c.excluido_em === null,
    criado_em: c.criado_em.toISOString(),
  };
}

function competencia(c: Prisma.CompetenciaGetPayload<object>): CompetenciaDto {
  return { id: c.id, nome: c.nome, descricao: c.descricao, ativo: c.excluido_em === null, criado_em: c.criado_em.toISOString() };
}

function regra(valor: Prisma.JsonValue | null): RegraSegmento | null {
  const r = regraSegmentoSchema.safeParse(valor);
  return r.success ? r.data : null;
}

function segmento(s: Prisma.SegmentoGetPayload<object>): SegmentoDto {
  return {
    id: s.id,
    nome: s.nome,
    descricao: s.descricao,
    tipo: s.tipo,
    regra: regra(s.regra),
    ativo: s.excluido_em === null,
    criado_em: s.criado_em.toISOString(),
  };
}

const INCLUIR_COMPETENCIAS = {
  cargo_competencias: { select: { competencia_id: true, nivel_esperado: true, competencia: { select: { nome: true } } } },
} satisfies Prisma.CargoInclude;

function cargoDetalhe(c: Prisma.CargoGetPayload<{ include: typeof INCLUIR_COMPETENCIAS }>): CargoDetalheDto {
  return {
    ...cargo(c),
    competencias: c.cargo_competencias
      .map((cc) => ({ competencia_id: cc.competencia_id, nome: cc.competencia.nome, nivel_esperado: cc.nivel_esperado }))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  };
}

export class RepositorioEstruturaPrisma implements RepositorioEstrutura {
  async definirExclusao(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id, excluidoEm: Date | null): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    const args = { where: { id }, data: { excluido_em: excluidoEm } };
    switch (entidade) {
      case 'unidades':
        await tx.unidade.updateMany(args);
        return;
      case 'departamentos':
        await tx.departamento.updateMany(args);
        return;
      case 'cargos':
        await tx.cargo.updateMany(args);
        return;
      case 'competencias':
        await tx.competencia.updateMany(args);
        return;
      case 'segmentos':
        await tx.segmento.updateMany(args);
        return;
    }
  }

  async excluir(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    switch (entidade) {
      case 'unidades':
        await tx.unidade.deleteMany({ where: { id } });
        return;
      case 'departamentos':
        await tx.departamento.deleteMany({ where: { id } });
        return;
      case 'cargos':
        await tx.cargo.deleteMany({ where: { id } });
        return;
      case 'competencias':
        await tx.competencia.deleteMany({ where: { id } });
        return;
      case 'segmentos':
        await tx.segmento.deleteMany({ where: { id } });
        return;
    }
  }

  async contarVinculos(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id): Promise<number> {
    const tx = obterClienteTransacao(ctx);
    switch (entidade) {
      case 'unidades':
        return (
          (await tx.usuario.count({ where: { unidade_id: id } })) +
          (await tx.usuarioUnidade.count({ where: { unidade_id: id } })) +
          (await tx.unidade.count({ where: { matriz_id: id } })) +
          (await tx.usuarioMovimentacao.count({ where: { unidade_id: id } }))
        );
      case 'departamentos':
        return (
          (await tx.usuario.count({ where: { departamento_id: id } })) +
          (await tx.departamento.count({ where: { superior_id: id } })) +
          (await tx.usuarioMovimentacao.count({ where: { departamento_id: id } }))
        );
      case 'cargos':
        return (await tx.usuario.count({ where: { cargo_id: id } })) + (await tx.usuarioMovimentacao.count({ where: { cargo_id: id } }));
      case 'competencias':
        return tx.cargoCompetencia.count({ where: { competencia_id: id } });
      case 'segmentos':
        return tx.segmentoMembro.count({ where: { segmento_id: id } });
    }
  }

  async usuarioAtivoExiste(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await obterClienteTransacao(ctx).usuario.count({ where: { id, ...USUARIO_ATIVO } })) > 0;
  }

  contarUsuariosExistentes(ctx: ContextoTransacao, ids: readonly Id[]): Promise<number> {
    return obterClienteTransacao(ctx).usuario.count({ where: { id: { in: [...ids] }, anonimizado_em: null } });
  }

  // ---------------------------------------------------------------- unidades

  async limiteUnidades(ctx: ContextoTransacao): Promise<number> {
    const empresa = await obterClienteTransacao(ctx).empresa.findFirst({ where: { id: ctx.empresaId }, select: { limite_unidades: true } });
    return empresa?.limite_unidades ?? 0;
  }

  contarUnidadesAtivas(ctx: ContextoTransacao): Promise<number> {
    return obterClienteTransacao(ctx).unidade.count({ where: { excluido_em: null } });
  }

  async listarUnidades(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<UnidadeDto>> {
    const tx = obterClienteTransacao(ctx);
    const q = consulta(filtro);
    const [itens, total] = [await tx.unidade.findMany(q), await tx.unidade.count({ where: q.where })];
    return { itens: itens.map(unidade), total };
  }

  async buscarUnidade(ctx: ContextoTransacao, id: Id): Promise<UnidadeDto | null> {
    const u = await obterClienteTransacao(ctx).unidade.findFirst({ where: { id } });
    return u ? unidade(u) : null;
  }

  async criarUnidade(ctx: ContextoTransacao, dados: CriarUnidadeEntrada): Promise<UnidadeDto> {
    return unidade(
      await obterClienteTransacao(ctx).unidade.create({
        data: { ...definidos(dados), tipo: dados.tipo, nome: dados.nome, empresa_id: ctx.empresaId },
      }),
    );
  }

  async atualizarUnidade(ctx: ContextoTransacao, id: Id, dados: AtualizarUnidadeEntrada): Promise<UnidadeDto> {
    const tx = obterClienteTransacao(ctx);
    await tx.unidade.updateMany({ where: { id }, data: definidos(dados) });
    return unidade(await tx.unidade.findFirstOrThrow({ where: { id } }));
  }

  // ---------------------------------------------------------------- departamentos

  async listarDepartamentos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<DepartamentoDto>> {
    const tx = obterClienteTransacao(ctx);
    const q = consulta(filtro);
    const [itens, total] = [await tx.departamento.findMany(q), await tx.departamento.count({ where: q.where })];
    return { itens: itens.map(departamento), total };
  }

  async buscarDepartamento(ctx: ContextoTransacao, id: Id): Promise<DepartamentoDto | null> {
    const d = await obterClienteTransacao(ctx).departamento.findFirst({ where: { id } });
    return d ? departamento(d) : null;
  }

  async criarDepartamento(ctx: ContextoTransacao, dados: CriarDepartamentoEntrada): Promise<DepartamentoDto> {
    return departamento(
      await obterClienteTransacao(ctx).departamento.create({ data: { ...definidos(dados), nome: dados.nome, empresa_id: ctx.empresaId } }),
    );
  }

  async atualizarDepartamento(ctx: ContextoTransacao, id: Id, dados: AtualizarDepartamentoEntrada): Promise<DepartamentoDto> {
    const tx = obterClienteTransacao(ctx);
    await tx.departamento.updateMany({ where: { id }, data: definidos(dados) });
    return departamento(await tx.departamento.findFirstOrThrow({ where: { id } }));
  }

  async hierarquiaDepartamentos(ctx: ContextoTransacao): Promise<Map<Id, Id | null>> {
    const linhas = await obterClienteTransacao(ctx).departamento.findMany({ select: { id: true, superior_id: true } });
    return new Map(linhas.map((l) => [l.id, l.superior_id]));
  }

  // ---------------------------------------------------------------- cargos

  async listarCargos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<CargoDto>> {
    const tx = obterClienteTransacao(ctx);
    const q = consulta(filtro);
    const [itens, total] = [await tx.cargo.findMany(q), await tx.cargo.count({ where: q.where })];
    return { itens: itens.map(cargo), total };
  }

  async buscarCargo(ctx: ContextoTransacao, id: Id): Promise<CargoDetalheDto | null> {
    const c = await obterClienteTransacao(ctx).cargo.findFirst({ where: { id }, include: INCLUIR_COMPETENCIAS });
    return c ? cargoDetalhe(c) : null;
  }

  async criarCargo(ctx: ContextoTransacao, dados: CriarCargoEntrada): Promise<CargoDto> {
    return cargo(await obterClienteTransacao(ctx).cargo.create({ data: { ...definidos(dados), nome: dados.nome, empresa_id: ctx.empresaId } }));
  }

  async atualizarCargo(ctx: ContextoTransacao, id: Id, dados: AtualizarCargoEntrada): Promise<CargoDto> {
    const tx = obterClienteTransacao(ctx);
    await tx.cargo.updateMany({ where: { id }, data: definidos(dados) });
    return cargo(await tx.cargo.findFirstOrThrow({ where: { id } }));
  }

  async definirCompetenciasCargo(
    ctx: ContextoTransacao,
    cargoId: Id,
    itens: readonly { competenciaId: Id; nivelEsperado: number | null }[],
  ): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.cargoCompetencia.deleteMany({ where: { cargo_id: cargoId } });
    if (itens.length === 0) return;
    await tx.cargoCompetencia.createMany({
      data: itens.map((i) => ({ empresa_id: ctx.empresaId, cargo_id: cargoId, competencia_id: i.competenciaId, nivel_esperado: i.nivelEsperado })),
    });
  }

  contarCompetenciasAtivas(ctx: ContextoTransacao, ids: readonly Id[]): Promise<number> {
    return obterClienteTransacao(ctx).competencia.count({ where: { id: { in: [...ids] }, excluido_em: null } });
  }

  // ---------------------------------------------------------------- competências

  async listarCompetencias(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<CompetenciaDto>> {
    const tx = obterClienteTransacao(ctx);
    const q = consulta(filtro);
    const [itens, total] = [await tx.competencia.findMany(q), await tx.competencia.count({ where: q.where })];
    return { itens: itens.map(competencia), total };
  }

  async buscarCompetencia(ctx: ContextoTransacao, id: Id): Promise<CompetenciaDto | null> {
    const c = await obterClienteTransacao(ctx).competencia.findFirst({ where: { id } });
    return c ? competencia(c) : null;
  }

  async criarCompetencia(ctx: ContextoTransacao, dados: CriarCompetenciaEntrada): Promise<CompetenciaDto> {
    return competencia(
      await obterClienteTransacao(ctx).competencia.create({ data: { ...definidos(dados), nome: dados.nome, empresa_id: ctx.empresaId } }),
    );
  }

  async atualizarCompetencia(ctx: ContextoTransacao, id: Id, dados: AtualizarCompetenciaEntrada): Promise<CompetenciaDto> {
    const tx = obterClienteTransacao(ctx);
    await tx.competencia.updateMany({ where: { id }, data: definidos(dados) });
    return competencia(await tx.competencia.findFirstOrThrow({ where: { id } }));
  }

  // ---------------------------------------------------------------- segmentos

  async listarSegmentos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<SegmentoDto>> {
    const tx = obterClienteTransacao(ctx);
    const q = consulta(filtro);
    const [itens, total] = [await tx.segmento.findMany(q), await tx.segmento.count({ where: q.where })];
    return { itens: itens.map(segmento), total };
  }

  async buscarSegmento(ctx: ContextoTransacao, id: Id): Promise<SegmentoDto | null> {
    const s = await obterClienteTransacao(ctx).segmento.findFirst({ where: { id } });
    return s ? segmento(s) : null;
  }

  async criarSegmento(ctx: ContextoTransacao, dados: NovoSegmento): Promise<SegmentoDto> {
    return segmento(
      await obterClienteTransacao(ctx).segmento.create({
        data: {
          empresa_id: ctx.empresaId,
          nome: dados.nome,
          descricao: dados.descricao,
          tipo: dados.tipo,
          ...(dados.regra ? { regra: dados.regra } : {}),
        },
      }),
    );
  }

  async atualizarSegmento(ctx: ContextoTransacao, id: Id, dados: Partial<Omit<NovoSegmento, 'tipo'>>): Promise<SegmentoDto> {
    const tx = obterClienteTransacao(ctx);
    const data: Prisma.SegmentoUpdateManyMutationInput = {};
    if (dados.nome !== undefined) data.nome = dados.nome;
    if (dados.descricao !== undefined) data.descricao = dados.descricao;
    if (dados.regra) data.regra = dados.regra;
    await tx.segmento.updateMany({ where: { id }, data });
    return segmento(await tx.segmento.findFirstOrThrow({ where: { id } }));
  }

  async definirMembrosSegmento(ctx: ContextoTransacao, segmentoId: Id, usuarioIds: readonly Id[]): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.segmentoMembro.deleteMany({ where: { segmento_id: segmentoId } });
    if (usuarioIds.length === 0) return;
    await tx.segmentoMembro.createMany({
      data: usuarioIds.map((usuario_id) => ({ empresa_id: ctx.empresaId, segmento_id: segmentoId, usuario_id })),
    });
  }

  async listarMembrosManuais(ctx: ContextoTransacao, segmentoId: Id): Promise<MembroResumo[]> {
    const membros = await obterClienteTransacao(ctx).segmentoMembro.findMany({
      where: { segmento_id: segmentoId, usuario: USUARIO_ATIVO },
      select: { usuario: { select: { id: true, nome: true, email: true } } },
      orderBy: { usuario: { nome: 'asc' } },
    });
    return membros.map((m) => m.usuario);
  }

  async listarSegmentaveis(ctx: ContextoTransacao): Promise<UsuarioSegmentavel[]> {
    const usuarios = await obterClienteTransacao(ctx).usuario.findMany({
      where: USUARIO_ATIVO,
      select: {
        id: true,
        nome: true,
        email: true,
        unidade_id: true,
        departamento_id: true,
        cargo_id: true,
        admissao: true,
        usuario_perfis: { select: { perfil_id: true } },
      },
      orderBy: { nome: 'asc' },
    });
    return usuarios.map((u) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      unidadeId: u.unidade_id,
      departamentoId: u.departamento_id,
      cargoId: u.cargo_id,
      admissao: u.admissao,
      perfilIds: u.usuario_perfis.map((p) => p.perfil_id),
    }));
  }

  // ---------------------------------------------------------------- meu cargo

  async meuCargo(ctx: ContextoTransacao, usuarioId: Id): Promise<MeuCargoResposta> {
    const u = await obterClienteTransacao(ctx).usuario.findFirst({
      where: { id: usuarioId },
      select: {
        cargo: { include: INCLUIR_COMPETENCIAS },
        departamento: true,
        unidade: { select: { id: true, nome: true, tipo: true } },
        superior: { select: { id: true, nome: true } },
      },
    });
    return {
      cargo: u?.cargo ? cargoDetalhe(u.cargo) : null,
      departamento: u?.departamento ? departamento(u.departamento) : null,
      unidade: u?.unidade ?? null,
      superior: u?.superior ?? null,
    };
  }
}
