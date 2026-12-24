import { Prisma } from '@prisma/client';
import {
  jsonValorSchema,
  MODULO_DO_CONTEUDO,
  TipoConteudo,
  TipoReacao,
  type CategoriaDto,
  type ComentarioDto,
  type Id,
  type JsonValor,
  type ModuloCodigo,
  type RascunhoDto,
  type RegraVisibilidade,
  type ResultadoBuscaDto,
  type ResumoReacoesDto,
  type SalvarCategoriaEntrada,
  type SalvarRascunhoEntrada,
  type StatusAntivirus,
  type VisualizacaoDto,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type {
  AnexoInterno,
  ComentarioAcesso,
  ConteudoAcesso,
  FiltroBusca,
  NovoAnexo,
  NovoComentario,
  Pagina,
  RepositorioComum,
} from './ports.js';

const tx = obterClienteTransacao;

/** Agrupa as linhas de `regras_visibilidade` no formato do contrato. */
export function regraDe(visibilidade: RegraVisibilidade['visibilidade'], linhas: readonly { criterio: RegraVisibilidade['criterios'][number]['criterio']; valor_id: number }[]): RegraVisibilidade {
  const porCriterio = new Map<RegraVisibilidade['criterios'][number]['criterio'], Id[]>();
  for (const l of linhas) porCriterio.set(l.criterio, [...(porCriterio.get(l.criterio) ?? []), l.valor_id]);
  return { visibilidade, criterios: [...porCriterio.entries()].map(([criterio, ids]) => ({ criterio, ids })) };
}

function dadosRascunho(valor: Prisma.JsonValue): Record<string, JsonValor> {
  const r = jsonValorSchema.safeParse(valor);
  return r.success && r.data !== null && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data : {};
}

type ComentarioRow = Prisma.ComentarioGetPayload<{ include: { autor: { select: { nome: true } } } }>;
function comentario(c: ComentarioRow): ComentarioDto {
  return {
    id: c.id,
    conteudo_id: c.conteudo_id,
    comentario_pai_id: c.comentario_pai_id,
    autor_id: c.autor_id,
    autor_nome: c.autor.nome,
    texto: c.texto,
    criado_em: c.criado_em.toISOString(),
    atualizado_em: c.atualizado_em.toISOString(),
  };
}

type CategoriaRow = Prisma.CategoriaGetPayload<object>;
function categoria(c: CategoriaRow): CategoriaDto {
  return { id: c.id, modulo: c.modulo, nome: c.nome, icone: c.icone, ordem: c.ordem };
}

type RascunhoRow = Prisma.RascunhoGetPayload<object>;
function rascunho(r: RascunhoRow): RascunhoDto {
  return {
    id: r.id,
    modulo: r.modulo,
    recurso_tipo: r.recurso_tipo,
    recurso_id: r.recurso_id,
    dados: dadosRascunho(r.dados),
    atualizado_em: r.atualizado_em.toISOString(),
  };
}

type AnexoRow = Prisma.AnexoGetPayload<object>;
export function anexo(a: AnexoRow): AnexoInterno {
  return {
    id: a.id,
    recurso_tipo: a.recurso_tipo,
    recurso_id: a.recurso_id,
    nome_original: a.nome_original,
    mime_real: a.mime_real,
    tamanho_bytes: a.tamanho_bytes,
    sha256: a.sha256,
    status_antivirus: a.status_antivirus,
    criado_em: a.criado_em.toISOString(),
    enviadoPorId: a.enviado_por_id,
    chave: a.chave_armazenamento,
  };
}

interface LinhaBusca {
  id: number;
  tipo: TipoConteudo;
  titulo: string;
  resumo: string | null;
  publicado_em: Date | null;
  relevancia: number;
}

export class RepositorioComumPrisma implements RepositorioComum {
  async buscarConteudo(ctx: ContextoTransacao, id: Id): Promise<ConteudoAcesso | null> {
    const c = await tx(ctx).conteudo.findFirst({ where: { id, excluido_em: null } });
    if (!c) return null;
    const regras = await tx(ctx).regraVisibilidade.findMany({
      where: { recurso_tipo: c.tipo, recurso_id: c.id },
      select: { criterio: true, valor_id: true },
    });
    return {
      id: c.id,
      tipo: c.tipo,
      autorId: c.autor_id,
      titulo: c.titulo,
      status: c.status,
      publicadoEm: c.publicado_em,
      expiraEm: c.expira_em,
      arquivadoEm: c.arquivado_em,
      regra: regraDe(c.visibilidade, regras),
    };
  }

  async buscar(ctx: ContextoTransacao, perfil: PerfilVisibilidade, filtro: FiltroBusca): Promise<PaginaRegistros<ResultadoBuscaDto>> {
    const consulta = Prisma.sql`websearch_to_tsquery('portuguese', unaccent(${filtro.termo}))`;
    const onde = Prisma.sql`c.excluido_em IS NULL
      AND c.busca @@ ${consulta}
      AND c.tipo::text = ANY(${[...filtro.tipos]}::text[])
      AND (
        c.tipo::text = ANY(${[...filtro.tiposGerenciados]}::text[])
        OR c.autor_id = ${perfil.usuarioId}
        OR (c.status = 'PUBLICADO' AND c.arquivado_em IS NULL AND c.publicado_em <= ${filtro.agora}
            AND (c.expira_em IS NULL OR c.expira_em > ${filtro.agora})
            AND ${filtroSqlVisibilidadeConteudo(perfil, 'c')})
      )`;
    const [contagem] = await tx(ctx).$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM conteudos c WHERE ${onde}`;
    const linhas = await tx(ctx).$queryRaw<LinhaBusca[]>`
      SELECT c.id, c.tipo::text AS tipo, c.titulo, c.resumo, c.publicado_em,
             ts_rank(c.busca, ${consulta})::float8 AS relevancia
      FROM conteudos c
      WHERE ${onde}
      ORDER BY relevancia DESC, c.id DESC
      LIMIT ${filtro.por_pagina} OFFSET ${deslocamento(filtro)}`;
    return {
      total: contagem?.total ?? 0,
      itens: linhas.map((l) => ({
        id: l.id,
        tipo: l.tipo,
        modulo: MODULO_DO_CONTEUDO[l.tipo],
        titulo: l.titulo,
        resumo: l.resumo,
        publicado_em: l.publicado_em?.toISOString() ?? null,
        relevancia: l.relevancia,
      })),
    };
  }

  // ------------------------------------------------------------------ comentários

  async listarComentarios(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<ComentarioDto>> {
    const where = { conteudo_id: conteudoId, excluido_em: null };
    const [total, linhas] = await Promise.all([
      tx(ctx).comentario.count({ where }),
      tx(ctx).comentario.findMany({
        where,
        include: { autor: { select: { nome: true } } },
        orderBy: [{ criado_em: 'asc' }, { id: 'asc' }],
        skip: deslocamento(pagina),
        take: pagina.por_pagina,
      }),
    ]);
    return { total, itens: linhas.map(comentario) };
  }

  async buscarComentario(ctx: ContextoTransacao, id: Id): Promise<ComentarioAcesso | null> {
    const c = await tx(ctx).comentario.findFirst({ where: { id, excluido_em: null }, select: { id: true, conteudo_id: true, autor_id: true } });
    return c ? { id: c.id, conteudoId: c.conteudo_id, autorId: c.autor_id } : null;
  }

  async criarComentario(ctx: ContextoTransacao, dados: NovoComentario): Promise<ComentarioDto> {
    return comentario(
      await tx(ctx).comentario.create({
        data: {
          empresa_id: ctx.empresaId,
          conteudo_id: dados.conteudoId,
          autor_id: dados.autorId,
          comentario_pai_id: dados.comentarioPaiId,
          texto: dados.texto,
        },
        include: { autor: { select: { nome: true } } },
      }),
    );
  }

  async excluirComentario(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).comentario.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  // ------------------------------------------------------------------ reações

  async reagir(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id, tipo: TipoReacao): Promise<void> {
    await tx(ctx).reacao.upsert({
      where: {
        empresa_id_usuario_id_alvo_tipo_alvo_id: { empresa_id: ctx.empresaId, usuario_id: usuarioId, alvo_tipo: alvoTipo, alvo_id: alvoId },
      },
      create: { empresa_id: ctx.empresaId, usuario_id: usuarioId, alvo_tipo: alvoTipo, alvo_id: alvoId, tipo },
      update: { tipo },
    });
  }

  async removerReacao(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id): Promise<void> {
    await tx(ctx).reacao.deleteMany({ where: { usuario_id: usuarioId, alvo_tipo: alvoTipo, alvo_id: alvoId } });
  }

  async resumoReacoes(ctx: ContextoTransacao, alvoTipo: TipoConteudo, alvoId: Id, usuarioId: Id): Promise<ResumoReacoesDto> {
    const grupos = await tx(ctx).reacao.groupBy({ by: ['tipo'], where: { alvo_tipo: alvoTipo, alvo_id: alvoId }, _count: { _all: true } });
    const minha = await tx(ctx).reacao.findFirst({ where: { alvo_tipo: alvoTipo, alvo_id: alvoId, usuario_id: usuarioId }, select: { tipo: true } });
    const porTipo: ResumoReacoesDto['por_tipo'] = {};
    for (const t of Object.values(TipoReacao)) porTipo[t] = 0;
    let total = 0;
    for (const g of grupos) {
      porTipo[g.tipo] = g._count._all;
      total += g._count._all;
    }
    return { total, por_tipo: porTipo, minha: minha?.tipo ?? null };
  }

  // ------------------------------------------------------------------ visualizações

  async registrarVisualizacao(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, quando: Date): Promise<void> {
    await tx(ctx).visualizacao.upsert({
      where: { empresa_id_conteudo_id_usuario_id: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, usuario_id: usuarioId, visualizado_em: quando },
      update: { visualizado_em: quando },
    });
  }

  async listarVisualizacoes(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<VisualizacaoDto>> {
    const where = { conteudo_id: conteudoId };
    const [total, linhas] = await Promise.all([
      tx(ctx).visualizacao.count({ where }),
      tx(ctx).visualizacao.findMany({
        where,
        include: { usuario: { select: { nome: true } } },
        orderBy: [{ visualizado_em: 'desc' }, { id: 'desc' }],
        skip: deslocamento(pagina),
        take: pagina.por_pagina,
      }),
    ]);
    return {
      total,
      itens: linhas.map((v) => ({ usuario_id: v.usuario_id, nome: v.usuario.nome, visualizado_em: v.visualizado_em.toISOString() })),
    };
  }

  // ------------------------------------------------------------------ arquivar / excluir

  async definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    await tx(ctx).conteudo.updateMany({ where: { id, excluido_em: null }, data: { arquivado_em: quando } });
  }

  async excluirConteudo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).conteudo.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  // ------------------------------------------------------------------ categorias

  async listarCategorias(ctx: ContextoTransacao, modulo: ModuloCodigo): Promise<CategoriaDto[]> {
    const linhas = await tx(ctx).categoria.findMany({ where: { modulo, excluido_em: null }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }] });
    return linhas.map(categoria);
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaDto | null> {
    const c = await tx(ctx).categoria.findFirst({ where: { id, excluido_em: null } });
    return c ? categoria(c) : null;
  }

  async criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaEntrada): Promise<CategoriaDto> {
    return categoria(
      await tx(ctx).categoria.create({
        data: { empresa_id: ctx.empresaId, modulo: dados.modulo, nome: dados.nome, icone: dados.icone ?? null, ordem: dados.ordem },
      }),
    );
  }

  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaEntrada): Promise<CategoriaDto> {
    return categoria(await tx(ctx).categoria.update({ where: { id }, data: { nome: dados.nome, icone: dados.icone ?? null, ordem: dados.ordem } }));
  }

  async excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).categoria.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  // ------------------------------------------------------------------ rascunhos

  async listarRascunhos(
    ctx: ContextoTransacao,
    usuarioId: Id,
    filtro: { modulo?: ModuloCodigo | undefined; recurso_tipo?: string | undefined; recurso_id?: Id | undefined },
  ): Promise<RascunhoDto[]> {
    const linhas = await tx(ctx).rascunho.findMany({
      where: {
        usuario_id: usuarioId,
        ...(filtro.modulo ? { modulo: filtro.modulo } : {}),
        ...(filtro.recurso_tipo ? { recurso_tipo: filtro.recurso_tipo } : {}),
        ...(filtro.recurso_id ? { recurso_id: filtro.recurso_id } : {}),
      },
      orderBy: { atualizado_em: 'desc' },
      take: 100,
    });
    return linhas.map(rascunho);
  }

  async salvarRascunho(ctx: ContextoTransacao, usuarioId: Id, dados: SalvarRascunhoEntrada): Promise<RascunhoDto> {
    const recursoId = dados.recurso_id ?? null;
    const atual = await tx(ctx).rascunho.findFirst({
      where: { usuario_id: usuarioId, modulo: dados.modulo, recurso_tipo: dados.recurso_tipo, recurso_id: recursoId },
      select: { id: true },
    });
    const valor: Prisma.InputJsonObject = dados.dados;
    if (atual) return rascunho(await tx(ctx).rascunho.update({ where: { id: atual.id }, data: { dados: valor } }));
    return rascunho(
      await tx(ctx).rascunho.create({
        data: {
          empresa_id: ctx.empresaId,
          usuario_id: usuarioId,
          modulo: dados.modulo,
          recurso_tipo: dados.recurso_tipo,
          recurso_id: recursoId,
          dados: valor,
        },
      }),
    );
  }

  async excluirRascunho(ctx: ContextoTransacao, usuarioId: Id, id: Id): Promise<boolean> {
    const r = await tx(ctx).rascunho.deleteMany({ where: { id, usuario_id: usuarioId } });
    return r.count > 0;
  }

  // ------------------------------------------------------------------ anexos

  async criarAnexo(ctx: ContextoTransacao, dados: NovoAnexo): Promise<AnexoInterno> {
    return anexo(
      await tx(ctx).anexo.create({
        data: {
          empresa_id: ctx.empresaId,
          recurso_tipo: dados.recursoTipo,
          recurso_id: dados.recursoId,
          enviado_por_id: dados.enviadoPorId,
          nome_original: dados.nomeOriginal,
          mime_real: dados.mimeReal,
          tamanho_bytes: dados.tamanhoBytes,
          sha256: dados.sha256,
          chave_armazenamento: dados.chave,
          status_antivirus: dados.statusAntivirus,
        },
      }),
    );
  }

  async buscarAnexo(ctx: ContextoTransacao, id: Id): Promise<AnexoInterno | null> {
    const a = await tx(ctx).anexo.findFirst({ where: { id, excluido_em: null } });
    return a ? anexo(a) : null;
  }

  async definirStatusAntivirus(ctx: ContextoTransacao, id: Id, status: StatusAntivirus): Promise<void> {
    await tx(ctx).anexo.updateMany({ where: { id }, data: { status_antivirus: status } });
  }

  async excluirAnexo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).anexo.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }
}
