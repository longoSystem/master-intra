import {
  calcularPaginacaoMeta,
  ChaveParametro,
  regrasBibliotecaSchema,
  StatusEmprestimo,
  StatusReservaObra,
  type CriarExemplarEntrada,
  type ExemplarDto,
  type Id,
  type ListarEmprestimosQuery,
  type ListarObrasQuery,
  type ObraAvaliacaoDto,
  type ObraDto,
  type RegrasBibliotecaDto,
  type ReservaObraDto,
  type SalvarObraEntrada,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import type {
  EmprestimoRegistro,
  FonteRegrasBiblioteca,
  ExemplarRegistro,
  RepositorioBiblioteca,
  ReservaObraRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const REGRAS_PADRAO: RegrasBibliotecaDto = { limite_itens: 2, dias_emprestimo: 15, max_renovacoes: 1 };

export class FonteRegrasBibliotecaPrisma implements FonteRegrasBiblioteca {
  async obterRegras(ctx: ContextoTransacao): Promise<RegrasBibliotecaDto> {
    const p = await tx(ctx).parametroEmpresa.findFirst({
      where: { chave: ChaveParametro.PRAZOS_GUARDA },
      select: { valor: true },
    });
    const obj = p?.valor && typeof p.valor === 'object' && !Array.isArray(p.valor) ? (p.valor as Record<string, unknown>) : {};
    const parsed = regrasBibliotecaSchema.safeParse(obj.biblioteca);
    return parsed.success ? parsed.data : REGRAS_PADRAO;
  }

  async salvarRegras(ctx: ContextoTransacao, regras: RegrasBibliotecaDto): Promise<RegrasBibliotecaDto> {
    const existente = await tx(ctx).parametroEmpresa.findFirst({
      where: { chave: ChaveParametro.PRAZOS_GUARDA },
      select: { id: true, valor: true },
    });
    const base =
      existente?.valor && typeof existente.valor === 'object' && !Array.isArray(existente.valor)
        ? (existente.valor as Record<string, Prisma.InputJsonValue>)
        : {};
    const novoValor: Prisma.InputJsonObject = { ...base, biblioteca: regras };
    if (existente) {
      await tx(ctx).parametroEmpresa.update({ where: { id: existente.id }, data: { valor: novoValor } });
    } else {
      await tx(ctx).parametroEmpresa.create({
        data: { empresa_id: ctx.empresaId, chave: ChaveParametro.PRAZOS_GUARDA, valor: novoValor },
      });
    }
    return regras;
  }
}

export class RepositorioBibliotecaPrisma implements RepositorioBiblioteca {
  private mapearObra(o: {
    id: Id;
    titulo: string;
    autor: string;
    isbn: string | null;
    assunto: string | null;
    tipo: ObraDto['tipo'];
    anexo_digital_id: Id | null;
    descricao: string | null;
    ativo: boolean;
    criado_em: Date;
    exemplares: { disponivel: boolean; excluido_em: Date | null }[];
    avaliacoes: { nota: number }[];
  }): ObraDto {
    const ativos = o.exemplares.filter((e) => e.excluido_em === null);
    const disp = ativos.filter((e) => e.disponivel).length;
    const soma = o.avaliacoes.reduce((acc, a) => acc + a.nota, 0);
    return {
      id: o.id,
      titulo: o.titulo,
      autor: o.autor,
      isbn: o.isbn,
      assunto: o.assunto,
      tipo: o.tipo,
      anexo_digital_id: o.anexo_digital_id,
      descricao: o.descricao,
      ativo: o.ativo,
      exemplares_disponiveis: disp,
      exemplares_total: ativos.length,
      nota_media: o.avaliacoes.length > 0 ? Math.round((soma / o.avaliacoes.length) * 100) / 100 : null,
      criado_em: o.criado_em.toISOString(),
    };
  }

  private readonly includeObra = {
    exemplares: { select: { disponivel: true, excluido_em: true } },
    avaliacoes: { select: { nota: true } },
  } as const;

  async listarObras(ctx: ContextoTransacao, query: ListarObrasQuery): Promise<ResultadoPaginado<ObraDto>> {
    const where: Prisma.ObraWhereInput = {
      excluido_em: null,
      ...(query.tipo ? { tipo: query.tipo } : {}),
      ...(query.assunto ? { assunto: { contains: query.assunto, mode: 'insensitive' } } : {}),
      ...(query.busca
        ? {
            OR: [
              { titulo: { contains: query.busca, mode: 'insensitive' } },
              { autor: { contains: query.busca, mode: 'insensitive' } },
              { assunto: { contains: query.busca, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.disponivel === true ? { exemplares: { some: { disponivel: true, excluido_em: null } } } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).obra.count({ where }),
      tx(ctx).obra.findMany({
        where,
        include: this.includeObra,
        orderBy: { titulo: 'asc' },
        skip: (query.pagina - 1) * query.por_pagina,
        take: query.por_pagina,
      }),
    ]);
    return { itens: linhas.map((l) => this.mapearObra(l)), paginacao: calcularPaginacaoMeta(query, total) };
  }

  async buscarObra(ctx: ContextoTransacao, id: Id): Promise<ObraDto | null> {
    const o = await tx(ctx).obra.findFirst({ where: { id, excluido_em: null }, include: this.includeObra });
    return o ? this.mapearObra(o) : null;
  }

  async criarObra(ctx: ContextoTransacao, dados: SalvarObraEntrada): Promise<ObraDto> {
    const o = await tx(ctx).obra.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        autor: dados.autor,
        isbn: dados.isbn ?? null,
        assunto: dados.assunto ?? null,
        tipo: dados.tipo,
        anexo_digital_id: dados.anexo_digital_id ?? null,
        descricao: dados.descricao ?? null,
        ativo: dados.ativo,
      },
      include: this.includeObra,
    });
    return this.mapearObra(o);
  }

  async atualizarObra(ctx: ContextoTransacao, id: Id, dados: SalvarObraEntrada): Promise<ObraDto> {
    const o = await tx(ctx).obra.update({
      where: { id },
      data: {
        titulo: dados.titulo,
        autor: dados.autor,
        isbn: dados.isbn ?? null,
        assunto: dados.assunto ?? null,
        tipo: dados.tipo,
        anexo_digital_id: dados.anexo_digital_id ?? null,
        descricao: dados.descricao ?? null,
        ativo: dados.ativo,
      },
      include: this.includeObra,
    });
    return this.mapearObra(o);
  }

  async listarExemplares(ctx: ContextoTransacao, obraId: Id): Promise<ExemplarDto[]> {
    const linhas = await tx(ctx).exemplar.findMany({ where: { obra_id: obraId, excluido_em: null }, orderBy: { id: 'asc' } });
    return linhas.map((e) => ({
      id: e.id,
      obra_id: e.obra_id,
      codigo_patrimonio: e.codigo_patrimonio,
      unidade_id: e.unidade_id,
      disponivel: e.disponivel,
    }));
  }

  async buscarExemplar(ctx: ContextoTransacao, id: Id): Promise<ExemplarRegistro | null> {
    const e = await tx(ctx).exemplar.findFirst({
      where: { id, excluido_em: null },
      include: { obra: { select: { titulo: true } } },
    });
    return e
      ? {
          id: e.id,
          obraId: e.obra_id,
          obraTitulo: e.obra.titulo,
          codigoPatrimonio: e.codigo_patrimonio,
          unidadeId: e.unidade_id,
          disponivel: e.disponivel,
        }
      : null;
  }

  async criarExemplar(ctx: ContextoTransacao, obraId: Id, dados: CriarExemplarEntrada): Promise<ExemplarDto> {
    const e = await tx(ctx).exemplar.create({
      data: {
        empresa_id: ctx.empresaId,
        obra_id: obraId,
        codigo_patrimonio: dados.codigo_patrimonio,
        unidade_id: dados.unidade_id ?? null,
      },
    });
    return {
      id: e.id,
      obra_id: e.obra_id,
      codigo_patrimonio: e.codigo_patrimonio,
      unidade_id: e.unidade_id,
      disponivel: e.disponivel,
    };
  }

  async definirDisponibilidadeExemplar(ctx: ContextoTransacao, id: Id, disponivel: boolean): Promise<void> {
    await tx(ctx).exemplar.update({ where: { id }, data: { disponivel } });
  }

  private mapearEmprestimo(e: {
    id: Id;
    exemplar_id: Id;
    usuario_id: Id;
    retirado_em: Date;
    prazo_em: Date;
    renovacoes: number;
    devolvido_em: Date | null;
    status: StatusEmprestimo;
    exemplar: { codigo_patrimonio: string; obra_id: Id; obra: { titulo: string } };
  }): EmprestimoRegistro {
    return {
      id: e.id,
      exemplarId: e.exemplar_id,
      obraId: e.exemplar.obra_id,
      obraTitulo: e.exemplar.obra.titulo,
      codigoPatrimonio: e.exemplar.codigo_patrimonio,
      usuarioId: e.usuario_id,
      retiradoEm: e.retirado_em,
      prazoEm: e.prazo_em,
      renovacoes: e.renovacoes,
      devolvidoEm: e.devolvido_em,
      status: e.status,
    };
  }

  private readonly includeEmprestimo = {
    exemplar: { select: { codigo_patrimonio: true, obra_id: true, obra: { select: { titulo: true } } } },
  } as const;

  async listarEmprestimos(ctx: ContextoTransacao, query: ListarEmprestimosQuery): Promise<ResultadoPaginado<EmprestimoRegistro>> {
    const where: Prisma.EmprestimoWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.usuario_id ? { usuario_id: query.usuario_id } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).emprestimo.count({ where }),
      tx(ctx).emprestimo.findMany({
        where,
        include: this.includeEmprestimo,
        orderBy: { prazo_em: 'asc' },
        skip: (query.pagina - 1) * query.por_pagina,
        take: query.por_pagina,
      }),
    ]);
    return { itens: linhas.map((l) => this.mapearEmprestimo(l)), paginacao: calcularPaginacaoMeta(query, total) };
  }

  async buscarEmprestimo(ctx: ContextoTransacao, id: Id): Promise<EmprestimoRegistro | null> {
    const e = await tx(ctx).emprestimo.findFirst({ where: { id }, include: this.includeEmprestimo });
    return e ? this.mapearEmprestimo(e) : null;
  }

  async contarEmprestimosAtivos(ctx: ContextoTransacao, usuarioId: Id): Promise<number> {
    return tx(ctx).emprestimo.count({
      where: { usuario_id: usuarioId, status: { in: [StatusEmprestimo.ATIVO, StatusEmprestimo.ATRASADO] } },
    });
  }

  async possuiEmprestimoAtrasado(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<boolean> {
    const qtd = await tx(ctx).emprestimo.count({
      where: {
        usuario_id: usuarioId,
        OR: [
          { status: StatusEmprestimo.ATRASADO },
          { status: StatusEmprestimo.ATIVO, prazo_em: { lt: agora } },
        ],
      },
    });
    return qtd > 0;
  }

  async criarEmprestimo(ctx: ContextoTransacao, exemplarId: Id, usuarioId: Id, retiradoEm: Date, prazoEm: Date): Promise<EmprestimoRegistro> {
    const e = await tx(ctx).emprestimo.create({
      data: { empresa_id: ctx.empresaId, exemplar_id: exemplarId, usuario_id: usuarioId, retirado_em: retiradoEm, prazo_em: prazoEm },
      include: this.includeEmprestimo,
    });
    return this.mapearEmprestimo(e);
  }

  async atualizarEmprestimo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { prazoEm?: Date; renovacoes?: number; devolvidoEm?: Date | null; status?: StatusEmprestimo },
  ): Promise<EmprestimoRegistro> {
    const e = await tx(ctx).emprestimo.update({
      where: { id },
      data: {
        ...(dados.prazoEm !== undefined ? { prazo_em: dados.prazoEm } : {}),
        ...(dados.renovacoes !== undefined ? { renovacoes: dados.renovacoes } : {}),
        ...(dados.devolvidoEm !== undefined ? { devolvido_em: dados.devolvidoEm } : {}),
        ...(dados.status !== undefined ? { status: dados.status } : {}),
      },
      include: this.includeEmprestimo,
    });
    return this.mapearEmprestimo(e);
  }

  async listarEmprestimosAtivosParaAviso(ctx: ContextoTransacao): Promise<EmprestimoRegistro[]> {
    const linhas = await tx(ctx).emprestimo.findMany({
      where: { status: { in: [StatusEmprestimo.ATIVO, StatusEmprestimo.ATRASADO] } },
      include: this.includeEmprestimo,
    });
    return linhas.map((l) => this.mapearEmprestimo(l));
  }

  async contarReservasAguardando(ctx: ContextoTransacao, obraId: Id): Promise<number> {
    return tx(ctx).reservaObra.count({ where: { obra_id: obraId, status: StatusReservaObra.AGUARDANDO } });
  }

  async proximaReservaAguardando(ctx: ContextoTransacao, obraId: Id): Promise<ReservaObraRegistro | null> {
    const r = await tx(ctx).reservaObra.findFirst({
      where: { obra_id: obraId, status: StatusReservaObra.AGUARDANDO },
      include: { obra: { select: { titulo: true } } },
      orderBy: { posicao_fila: 'asc' },
    });
    return r
      ? {
          id: r.id,
          obraId: r.obra_id,
          obraTitulo: r.obra.titulo,
          usuarioId: r.usuario_id,
          posicaoFila: r.posicao_fila,
          status: r.status,
          notificadoEm: r.notificado_em,
          criadoEm: r.criado_em,
        }
      : null;
  }

  async listarReservasUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<ReservaObraRegistro[]> {
    const linhas = await tx(ctx).reservaObra.findMany({
      where: { usuario_id: usuarioId },
      include: { obra: { select: { titulo: true } } },
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map((r) => ({
      id: r.id,
      obraId: r.obra_id,
      obraTitulo: r.obra.titulo,
      usuarioId: r.usuario_id,
      posicaoFila: r.posicao_fila,
      status: r.status,
      notificadoEm: r.notificado_em,
      criadoEm: r.criado_em,
    }));
  }

  async criarReserva(ctx: ContextoTransacao, obraId: Id, usuarioId: Id): Promise<ReservaObraRegistro> {
    const ult = await tx(ctx).reservaObra.aggregate({ where: { obra_id: obraId }, _max: { posicao_fila: true } });
    const posicao = (ult._max.posicao_fila ?? 0) + 1;
    const r = await tx(ctx).reservaObra.create({
      data: { empresa_id: ctx.empresaId, obra_id: obraId, usuario_id: usuarioId, posicao_fila: posicao },
      include: { obra: { select: { titulo: true } } },
    });
    return {
      id: r.id,
      obraId: r.obra_id,
      obraTitulo: r.obra.titulo,
      usuarioId: r.usuario_id,
      posicaoFila: r.posicao_fila,
      status: r.status,
      notificadoEm: r.notificado_em,
      criadoEm: r.criado_em,
    };
  }

  async atualizarReserva(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusReservaObra; notificadoEm?: Date | null },
  ): Promise<ReservaObraRegistro> {
    const r = await tx(ctx).reservaObra.update({
      where: { id },
      data: { status: dados.status, ...(dados.notificadoEm !== undefined ? { notificado_em: dados.notificadoEm } : {}) },
      include: { obra: { select: { titulo: true } } },
    });
    return {
      id: r.id,
      obraId: r.obra_id,
      obraTitulo: r.obra.titulo,
      usuarioId: r.usuario_id,
      posicaoFila: r.posicao_fila,
      status: r.status,
      notificadoEm: r.notificado_em,
      criadoEm: r.criado_em,
    };
  }

  async listarAvaliacoes(ctx: ContextoTransacao, obraId: Id): Promise<ObraAvaliacaoDto[]> {
    const linhas = await tx(ctx).obraAvaliacao.findMany({
      where: { obra_id: obraId },
      include: { usuario: { select: { nome: true } } },
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map((a) => ({
      id: a.id,
      obra_id: a.obra_id,
      usuario_id: a.usuario_id,
      usuario_nome: a.usuario.nome,
      nota: a.nota,
      comentario: a.comentario,
      criado_em: a.criado_em.toISOString(),
    }));
  }

  async salvarAvaliacao(ctx: ContextoTransacao, obraId: Id, usuarioId: Id, nota: number, comentario: string | null): Promise<ObraAvaliacaoDto> {
    const a = await tx(ctx).obraAvaliacao.upsert({
      where: { empresa_id_obra_id_usuario_id: { empresa_id: ctx.empresaId, obra_id: obraId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, obra_id: obraId, usuario_id: usuarioId, nota, comentario },
      update: { nota, comentario },
      include: { usuario: { select: { nome: true } } },
    });
    return {
      id: a.id,
      obra_id: a.obra_id,
      usuario_id: a.usuario_id,
      usuario_nome: a.usuario.nome,
      nota: a.nota,
      comentario: a.comentario,
      criado_em: a.criado_em.toISOString(),
    };
  }
}

export type ReservaDtoAlias = ReservaObraDto;
