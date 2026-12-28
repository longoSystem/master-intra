import {
  calcularPaginacaoMeta,
  FormatoImportacaoHolerite,
  inconsistenciaHoleriteSchema,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
  type Id,
  type InconsistenciaHoleriteDto,
  type PaginacaoEntrada,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { obterClienteTransacao as tx } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import { deslocamento as salto } from '../../compartilhado/utilitarios/listagem.js';
import type {
  DivergenciaHoleriteRegistro,
  HoleriteRegistro,
  ImportacaoHoleriteRegistro,
  RepositorioHolerites,
  TipoHoleriteRegistro,
  TotaisConferenciaHolerite,
  UsuarioAlvoHolerite,
} from './ports.js';

const totaisSchema = z.object({
  total_proventos: z.number(),
  total_descontos: z.number(),
  total_liquido: z.number(),
});

const inconsistenciasJsonSchema = z.object({
  totais: totaisSchema.optional(),
  itens: z.array(inconsistenciaHoleriteSchema).optional(),
});

function competenciaParaDate(competencia: string): Date {
  return new Date(`${competencia}-01T00:00:00.000Z`);
}

function dateParaCompetencia(data: Date): string {
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}`;
}

function mapImportacao(r: {
  id: number;
  tipo_holerite_id: number;
  tipo_holerite: { codigo: string; nome: string };
  competencia: Date;
  formato: string;
  status: string;
  total_registros: number;
  total_validos: number;
  total_inconsistencias: number;
  inconsistencias_json: Prisma.JsonValue | null;
  anexo_id: number | null;
  importado_por_id: number;
  publicado_por_id: number | null;
  publicado_em: Date | null;
  criado_em: Date;
}): ImportacaoHoleriteRegistro {
  const parsed = inconsistenciasJsonSchema.safeParse(r.inconsistencias_json);
  const totais: TotaisConferenciaHolerite = parsed.success && parsed.data.totais
    ? parsed.data.totais
    : { total_proventos: 0, total_descontos: 0, total_liquido: 0 };
  const inconsistencias: InconsistenciaHoleriteDto[] = parsed.success && parsed.data.itens ? parsed.data.itens : [];
  return {
    id: r.id,
    tipoHoleriteId: r.tipo_holerite_id,
    tipoCodigo: r.tipo_holerite.codigo,
    tipoNome: r.tipo_holerite.nome,
    competencia: dateParaCompetencia(r.competencia),
    formato: r.formato as FormatoImportacaoHolerite,
    status: r.status as StatusImportacaoHolerite,
    totalRegistros: r.total_registros,
    totalValidos: r.total_validos,
    totalInconsistencias: r.total_inconsistencias,
    totaisConferencia: totais,
    inconsistencias,
    anexoId: r.anexo_id,
    importadoPorId: r.importado_por_id,
    publicadoPorId: r.publicado_por_id,
    publicadoEm: r.publicado_em,
    criadoEm: r.criado_em,
  };
}

function mapHolerite(r: {
  id: number;
  usuario_id: number;
  tipo_holerite_id: number;
  tipo_holerite: { codigo: string; nome: string };
  importacao_id: number | null;
  competencia: Date;
  versao: number;
  substituido_por_id: number | null;
  dados_cifrados: Uint8Array;
  publicado: boolean;
  publicado_em: Date | null;
  ciencias: Array<{ ciente_em: Date }>;
  divergencias: Array<{ status: string }>;
  criado_em: Date;
}): HoleriteRegistro {
  const ciencia = r.ciencias[0];
  return {
    id: r.id,
    usuarioId: r.usuario_id,
    tipoHoleriteId: r.tipo_holerite_id,
    tipoCodigo: r.tipo_holerite.codigo,
    tipoNome: r.tipo_holerite.nome,
    importacaoId: r.importacao_id,
    competencia: dateParaCompetencia(r.competencia),
    versao: r.versao,
    substituidoPorId: r.substituido_por_id,
    dadosCifrados: Buffer.from(r.dados_cifrados),
    publicado: r.publicado,
    publicadoEm: r.publicado_em,
    ciente: Boolean(ciencia),
    cienteEm: ciencia?.ciente_em ?? null,
    divergenciasAbertas: r.divergencias.filter(
      (d) => d.status === StatusDivergenciaHolerite.ABERTA || d.status === StatusDivergenciaHolerite.EM_ANALISE,
    ).length,
    criadoEm: r.criado_em,
  };
}

function mapDivergencia(r: {
  id: number;
  holerite_id: number;
  usuario_id: number;
  descricao: string;
  status: string;
  resposta_rh: string | null;
  respondido_por_id: number | null;
  respondido_em: Date | null;
  criado_em: Date;
}): DivergenciaHoleriteRegistro {
  return {
    id: r.id,
    holeriteId: r.holerite_id,
    usuarioId: r.usuario_id,
    descricao: r.descricao,
    status: r.status as StatusDivergenciaHolerite,
    respostaRh: r.resposta_rh,
    respondidoPorId: r.respondido_por_id,
    respondidoEm: r.respondido_em,
    criadoEm: r.criado_em,
  };
}

export class RepositorioHoleritesPrisma implements RepositorioHolerites {
  async listarTipos(ctx: ContextoTransacao): Promise<TipoHoleriteRegistro[]> {
    const linhas = await tx(ctx).tipoHolerite.findMany({
      where: { excluido_em: null },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
    });
    return linhas.map((t: { id: number; codigo: string; nome: string; ativo: boolean; ordem: number; criado_em: Date }) => ({
      id: t.id,
      codigo: t.codigo,
      nome: t.nome,
      ativo: t.ativo,
      ordem: t.ordem,
      criadoEm: t.criado_em,
    }));
  }

  async buscarTipoPorId(ctx: ContextoTransacao, id: Id): Promise<TipoHoleriteRegistro | null> {
    const t = await tx(ctx).tipoHolerite.findFirst({ where: { id, excluido_em: null } });
    return t ? { id: t.id, codigo: t.codigo, nome: t.nome, ativo: t.ativo, ordem: t.ordem, criadoEm: t.criado_em } : null;
  }

  async buscarTipoPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<TipoHoleriteRegistro | null> {
    const t = await tx(ctx).tipoHolerite.findFirst({ where: { codigo, excluido_em: null } });
    return t ? { id: t.id, codigo: t.codigo, nome: t.nome, ativo: t.ativo, ordem: t.ordem, criadoEm: t.criado_em } : null;
  }

  async criarTipo(
    ctx: ContextoTransacao,
    dados: { codigo: string; nome: string; ativo: boolean; ordem: number },
  ): Promise<TipoHoleriteRegistro> {
    const t = await tx(ctx).tipoHolerite.create({
      data: { empresa_id: ctx.empresaId, codigo: dados.codigo, nome: dados.nome, ativo: dados.ativo, ordem: dados.ordem },
    });
    return { id: t.id, codigo: t.codigo, nome: t.nome, ativo: t.ativo, ordem: t.ordem, criadoEm: t.criado_em };
  }

  async atualizarTipo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { nome?: string; ativo?: boolean; ordem?: number },
  ): Promise<TipoHoleriteRegistro | null> {
    const atualizado = await tx(ctx).tipoHolerite.updateMany({
      where: { id, excluido_em: null },
      data: {
        ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
        ...(dados.ativo !== undefined ? { ativo: dados.ativo } : {}),
        ...(dados.ordem !== undefined ? { ordem: dados.ordem } : {}),
      },
    });
    if (atualizado.count === 0) return null;
    return this.buscarTipoPorId(ctx, id);
  }

  async resolverUsuario(ctx: ContextoTransacao, identificador: string): Promise<UsuarioAlvoHolerite | null> {
    const limpo = identificador.trim();
    const u = await tx(ctx).usuario.findFirst({
      where: {
        desligado_em: null,
        anonimizado_em: null,
        OR: [{ matricula: limpo }, { email: { equals: limpo, mode: 'insensitive' } }],
      },
      select: { id: true, nome: true, email: true, matricula: true },
    });
    return u;
  }

  async criarImportacao(
    ctx: ContextoTransacao,
    dados: {
      tipoHoleriteId: Id;
      competencia: string;
      formato: FormatoImportacaoHolerite;
      status: StatusImportacaoHolerite;
      totalRegistros: number;
      totalValidos: number;
      totalInconsistencias: number;
      totaisConferencia: TotaisConferenciaHolerite;
      inconsistencias: InconsistenciaHoleriteDto[];
      anexoId: Id | null;
      importadoPorId: Id;
    },
  ): Promise<ImportacaoHoleriteRegistro> {
    const jsonInconsistencias: Prisma.InputJsonObject = {
      totais: {
        total_proventos: dados.totaisConferencia.total_proventos,
        total_descontos: dados.totaisConferencia.total_descontos,
        total_liquido: dados.totaisConferencia.total_liquido,
      },
      itens: dados.inconsistencias.map((item) => ({
        linha: item.linha,
        identificador: item.identificador,
        motivo: item.motivo,
      })),
    };
    const imp = await tx(ctx).importacaoHolerite.create({
      data: {
        empresa_id: ctx.empresaId,
        tipo_holerite_id: dados.tipoHoleriteId,
        competencia: competenciaParaDate(dados.competencia),
        formato: dados.formato,
        status: dados.status,
        total_registros: dados.totalRegistros,
        total_validos: dados.totalValidos,
        total_inconsistencias: dados.totalInconsistencias,
        inconsistencias_json: jsonInconsistencias,
        anexo_id: dados.anexoId,
        importado_por_id: dados.importadoPorId,
      },
    });
    const completa = await this.buscarImportacao(ctx, imp.id);
    if (!completa) throw new Error('Falha ao carregar importação recém-criada.');
    return completa;
  }

  async buscarImportacao(ctx: ContextoTransacao, id: Id): Promise<ImportacaoHoleriteRegistro | null> {
    const imp = await tx(ctx).importacaoHolerite.findFirst({
      where: { id },
      include: { tipo_holerite: { select: { codigo: true, nome: true } } },
    });
    return imp ? mapImportacao(imp) : null;
  }

  async listarImportacoes(
    ctx: ContextoTransacao,
    filtro: { competencia?: string; tipoHoleriteId?: Id; status?: StatusImportacaoHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<ImportacaoHoleriteRegistro>> {
    const where: Prisma.ImportacaoHoleriteWhereInput = {
      ...(filtro.competencia ? { competencia: competenciaParaDate(filtro.competencia) } : {}),
      ...(filtro.tipoHoleriteId ? { tipo_holerite_id: filtro.tipoHoleriteId } : {}),
      ...(filtro.status ? { status: filtro.status } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).importacaoHolerite.count({ where }),
      tx(ctx).importacaoHolerite.findMany({
        where,
        include: { tipo_holerite: { select: { codigo: true, nome: true } } },
        orderBy: [{ criado_em: 'desc' }],
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapImportacao), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async publicarImportacao(
    ctx: ContextoTransacao,
    importacaoId: Id,
    publicadoPorId: Id,
    publicadoEm: Date,
  ): Promise<void> {
    await tx(ctx).importacaoHolerite.updateMany({
      where: { id: importacaoId },
      data: {
        status: StatusImportacaoHolerite.PUBLICADA,
        publicado_por_id: publicadoPorId,
        publicado_em: publicadoEm,
      },
    });
    await tx(ctx).holerite.updateMany({
      where: { importacao_id: importacaoId },
      data: { publicado: true, publicado_em: publicadoEm },
    });
  }

  async buscarHoleriteAtivo(
    ctx: ContextoTransacao,
    usuarioId: Id,
    tipoHoleriteId: Id,
    competencia: string,
  ): Promise<HoleriteRegistro | null> {
    const h = await tx(ctx).holerite.findFirst({
      where: {
        usuario_id: usuarioId,
        tipo_holerite_id: tipoHoleriteId,
        competencia: competenciaParaDate(competencia),
        substituido_por_id: null,
      },
      include: {
        tipo_holerite: { select: { codigo: true, nome: true } },
        ciencias: { select: { ciente_em: true } },
        divergencias: { select: { status: true } },
      },
      orderBy: { versao: 'desc' },
    });
    return h ? mapHolerite(h) : null;
  }

  async criarHolerite(
    ctx: ContextoTransacao,
    dados: {
      usuarioId: Id;
      tipoHoleriteId: Id;
      importacaoId: Id;
      competencia: string;
      versao: number;
      dadosCifrados: Buffer;
      publicado: boolean;
      publicadoEm: Date | null;
    },
  ): Promise<HoleriteRegistro> {
    const h = await tx(ctx).holerite.create({
      data: {
        empresa_id: ctx.empresaId,
        usuario_id: dados.usuarioId,
        tipo_holerite_id: dados.tipoHoleriteId,
        importacao_id: dados.importacaoId,
        competencia: competenciaParaDate(dados.competencia),
        versao: dados.versao,
        dados_cifrados: new Uint8Array(dados.dadosCifrados),
        publicado: dados.publicado,
        publicado_em: dados.publicadoEm,
      },
      include: {
        tipo_holerite: { select: { codigo: true, nome: true } },
        ciencias: { select: { ciente_em: true } },
        divergencias: { select: { status: true } },
      },
    });
    return mapHolerite(h);
  }

  async marcarSubstituido(ctx: ContextoTransacao, holeriteAnteriorId: Id, novoHoleriteId: Id): Promise<void> {
    await tx(ctx).holerite.updateMany({
      where: { id: holeriteAnteriorId },
      data: { substituido_por_id: novoHoleriteId },
    });
  }

  async listarTitularesDaImportacao(ctx: ContextoTransacao, importacaoId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).holerite.findMany({
      where: { importacao_id: importacaoId },
      select: { usuario_id: true },
    });
    return linhas.map((l: { usuario_id: number }) => l.usuario_id);
  }

  async buscarHoleritePorId(ctx: ContextoTransacao, id: Id): Promise<HoleriteRegistro | null> {
    const h = await tx(ctx).holerite.findFirst({
      where: { id },
      include: {
        tipo_holerite: { select: { codigo: true, nome: true } },
        ciencias: { select: { ciente_em: true } },
        divergencias: { select: { status: true } },
      },
    });
    return h ? mapHolerite(h) : null;
  }

  async listarHolerites(
    ctx: ContextoTransacao,
    filtro: { usuarioId?: Id; competencia?: string; tipoHoleriteId?: Id; apenasPublicados: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<HoleriteRegistro>> {
    const where: Prisma.HoleriteWhereInput = {
      substituido_por_id: null,
      ...(filtro.usuarioId !== undefined ? { usuario_id: filtro.usuarioId } : {}),
      ...(filtro.competencia ? { competencia: competenciaParaDate(filtro.competencia) } : {}),
      ...(filtro.tipoHoleriteId ? { tipo_holerite_id: filtro.tipoHoleriteId } : {}),
      ...(filtro.apenasPublicados ? { publicado: true } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).holerite.count({ where }),
      tx(ctx).holerite.findMany({
        where,
        include: {
          tipo_holerite: { select: { codigo: true, nome: true } },
          ciencias: { select: { ciente_em: true } },
          divergencias: { select: { status: true } },
        },
        orderBy: [{ competencia: 'desc' }, { versao: 'desc' }],
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapHolerite), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async listarHoleritesPendentesCiencia(ctx: ContextoTransacao, usuarioId: Id, limite: number): Promise<HoleriteRegistro[]> {
    const linhas = await tx(ctx).holerite.findMany({
      where: {
        usuario_id: usuarioId,
        publicado: true,
        substituido_por_id: null,
        ciencias: { none: { usuario_id: usuarioId } },
      },
      include: {
        tipo_holerite: { select: { codigo: true, nome: true } },
        ciencias: { select: { ciente_em: true } },
        divergencias: { select: { status: true } },
      },
      orderBy: [{ competencia: 'desc' }],
      take: limite,
    });
    return linhas.map(mapHolerite);
  }

  async registrarCiencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    cienteEm: Date,
    ipHash: string | null,
  ): Promise<void> {
    await tx(ctx).holeriteCiencia.upsert({
      where: { empresa_id_holerite_id_usuario_id: { empresa_id: ctx.empresaId, holerite_id: holeriteId, usuario_id: usuarioId } },
      update: { ciente_em: cienteEm, ip_hash: ipHash },
      create: { empresa_id: ctx.empresaId, holerite_id: holeriteId, usuario_id: usuarioId, ciente_em: cienteEm, ip_hash: ipHash },
    });
  }

  async listarDivergenciasDoHolerite(ctx: ContextoTransacao, holeriteId: Id): Promise<DivergenciaHoleriteRegistro[]> {
    const linhas = await tx(ctx).holeriteDivergencia.findMany({
      where: { holerite_id: holeriteId },
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map(mapDivergencia);
  }

  async listarDivergencias(
    ctx: ContextoTransacao,
    filtro: { status?: StatusDivergenciaHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<DivergenciaHoleriteRegistro>> {
    const where: Prisma.HoleriteDivergenciaWhereInput = {
      ...(filtro.status ? { status: filtro.status } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).holeriteDivergencia.count({ where }),
      tx(ctx).holeriteDivergencia.findMany({
        where,
        orderBy: { criado_em: 'desc' },
        skip: salto(pag),
        take: pag.por_pagina,
      }),
    ]);
    return { itens: linhas.map(mapDivergencia), paginacao: calcularPaginacaoMeta(pag, total) };
  }

  async buscarDivergenciaPorId(ctx: ContextoTransacao, id: Id): Promise<DivergenciaHoleriteRegistro | null> {
    const d = await tx(ctx).holeriteDivergencia.findFirst({ where: { id } });
    return d ? mapDivergencia(d) : null;
  }

  async criarDivergencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    descricao: string,
  ): Promise<DivergenciaHoleriteRegistro> {
    const d = await tx(ctx).holeriteDivergencia.create({
      data: {
        empresa_id: ctx.empresaId,
        holerite_id: holeriteId,
        usuario_id: usuarioId,
        descricao,
        status: StatusDivergenciaHolerite.ABERTA,
      },
    });
    return mapDivergencia(d);
  }

  async responderDivergencia(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusDivergenciaHolerite; respostaRh: string; respondidoPorId: Id; respondidoEm: Date },
  ): Promise<DivergenciaHoleriteRegistro | null> {
    const atual = await tx(ctx).holeriteDivergencia.updateMany({
      where: { id },
      data: {
        status: dados.status,
        resposta_rh: dados.respostaRh,
        respondido_por_id: dados.respondidoPorId,
        respondido_em: dados.respondidoEm,
      },
    });
    if (atual.count === 0) return null;
    return this.buscarDivergenciaPorId(ctx, id);
  }
}
