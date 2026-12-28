import {
  calcularPaginacaoMeta,
  StatusAuditoriaInterna,
  StatusNaoConformidade,
  type CriarAcaoCorretivaEntrada,
  type CriarAuditoriaEntrada,
  type CriarNaoConformidadeEntrada,
  type CriarPlanoAuditoriaEntrada,
  type Id,
  type ListarAuditoriasQuery,
  type ModeloChecklistDto,
  type PlanoAuditoriaDto,
  type RelatorioAuditoriaComparativoDto,
  type RespostaAuditoriaEntrada,
  type SalvarModeloChecklistEntrada,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import type {
  AcaoCorretivaRegistro,
  AuditoriaRegistro,
  NaoConformidadeRegistro,
  RepositorioAuditoriaInterna,
} from './ports.js';

const tx = obterClienteTransacao;

export class RepositorioAuditoriaInternaPrisma implements RepositorioAuditoriaInterna {
  async departamentoDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<Id | null> {
    const u = await tx(ctx).usuario.findFirst({ where: { id: usuarioId }, select: { departamento_id: true } });
    return u?.departamento_id ?? null;
  }

  async listarPlanos(ctx: ContextoTransacao): Promise<PlanoAuditoriaDto[]> {
    const linhas = await tx(ctx).planoAuditoria.findMany({ where: { excluido_em: null }, orderBy: [{ ano: 'desc' }, { id: 'desc' }] });
    return linhas.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      ano: p.ano,
      objetivo: p.objetivo,
      status: p.status,
      criado_por_id: p.criado_por_id,
      criado_em: p.criado_em.toISOString(),
    }));
  }

  async criarPlano(ctx: ContextoTransacao, criadoPorId: Id, dados: CriarPlanoAuditoriaEntrada): Promise<PlanoAuditoriaDto> {
    const p = await tx(ctx).planoAuditoria.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        ano: dados.ano,
        objetivo: dados.objetivo ?? null,
        criado_por_id: criadoPorId,
      },
    });
    return {
      id: p.id,
      titulo: p.titulo,
      ano: p.ano,
      objetivo: p.objetivo,
      status: p.status,
      criado_por_id: p.criado_por_id,
      criado_em: p.criado_em.toISOString(),
    };
  }

  private mapearModelo(m: {
    id: Id;
    nome: string;
    descricao: string | null;
    ativo: boolean;
    perguntas: { id: Id; modelo_id: Id; texto: string; peso: number; ordem: number }[];
  }): ModeloChecklistDto {
    return {
      id: m.id,
      nome: m.nome,
      descricao: m.descricao,
      ativo: m.ativo,
      perguntas: m.perguntas.map((q) => ({ id: q.id, modelo_id: q.modelo_id, texto: q.texto, peso: q.peso, ordem: q.ordem })),
    };
  }

  async listarModelos(ctx: ContextoTransacao): Promise<ModeloChecklistDto[]> {
    const linhas = await tx(ctx).modeloChecklist.findMany({
      where: { excluido_em: null },
      include: { perguntas: { orderBy: { ordem: 'asc' } } },
      orderBy: { nome: 'asc' },
    });
    return linhas.map((m) => this.mapearModelo(m));
  }

  async buscarModelo(ctx: ContextoTransacao, id: Id): Promise<ModeloChecklistDto | null> {
    const m = await tx(ctx).modeloChecklist.findFirst({
      where: { id, excluido_em: null },
      include: { perguntas: { orderBy: { ordem: 'asc' } } },
    });
    return m ? this.mapearModelo(m) : null;
  }

  async criarModelo(ctx: ContextoTransacao, dados: SalvarModeloChecklistEntrada): Promise<ModeloChecklistDto> {
    const m = await tx(ctx).modeloChecklist.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        descricao: dados.descricao ?? null,
        ativo: dados.ativo,
        perguntas: {
          create: dados.perguntas.map((p) => ({
            empresa_id: ctx.empresaId,
            texto: p.texto,
            peso: p.peso,
            ordem: p.ordem,
          })),
        },
      },
      include: { perguntas: { orderBy: { ordem: 'asc' } } },
    });
    return this.mapearModelo(m);
  }

  private mapearAuditoria(a: {
    id: Id;
    plano_id: Id | null;
    modelo_id: Id;
    departamento_id: Id;
    departamento: { nome: string };
    auditor_id: Id;
    auditor: { nome: string };
    titulo: string;
    data_prevista: Date;
    realizada_em: Date | null;
    nota_final: Prisma.Decimal | null;
    status: StatusAuditoriaInterna;
    criado_em: Date;
  }): AuditoriaRegistro {
    return {
      id: a.id,
      planoId: a.plano_id,
      modeloId: a.modelo_id,
      departamentoId: a.departamento_id,
      departamentoNome: a.departamento.nome,
      auditorId: a.auditor_id,
      auditorNome: a.auditor.nome,
      titulo: a.titulo,
      dataPrevista: a.data_prevista,
      realizadaEm: a.realizada_em,
      notaFinal: a.nota_final !== null ? Number(a.nota_final) : null,
      status: a.status,
      criadoEm: a.criado_em,
    };
  }

  private readonly includeAuditoria = {
    departamento: { select: { nome: true } },
    auditor: { select: { nome: true } },
  } as const;

  async listarAuditorias(ctx: ContextoTransacao, query: ListarAuditoriasQuery): Promise<ResultadoPaginado<AuditoriaRegistro>> {
    const where: Prisma.AuditoriaWhereInput = {
      excluido_em: null,
      ...(query.departamento_id ? { departamento_id: query.departamento_id } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.plano_id ? { plano_id: query.plano_id } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).auditoria.count({ where }),
      tx(ctx).auditoria.findMany({
        where,
        include: this.includeAuditoria,
        orderBy: { data_prevista: 'desc' },
        skip: (query.pagina - 1) * query.por_pagina,
        take: query.por_pagina,
      }),
    ]);
    return { itens: linhas.map((l) => this.mapearAuditoria(l)), paginacao: calcularPaginacaoMeta(query, total) };
  }

  async buscarAuditoria(ctx: ContextoTransacao, id: Id): Promise<AuditoriaRegistro | null> {
    const a = await tx(ctx).auditoria.findFirst({ where: { id, excluido_em: null }, include: this.includeAuditoria });
    return a ? this.mapearAuditoria(a) : null;
  }

  async criarAuditoria(ctx: ContextoTransacao, dados: CriarAuditoriaEntrada): Promise<AuditoriaRegistro> {
    const a = await tx(ctx).auditoria.create({
      data: {
        empresa_id: ctx.empresaId,
        plano_id: dados.plano_id ?? null,
        modelo_id: dados.modelo_id,
        departamento_id: dados.departamento_id,
        auditor_id: dados.auditor_id,
        titulo: dados.titulo,
        data_prevista: new Date(`${dados.data_prevista}T00:00:00.000Z`),
      },
      include: this.includeAuditoria,
    });
    return this.mapearAuditoria(a);
  }

  async registrarExecucao(
    ctx: ContextoTransacao,
    auditoriaId: Id,
    respostas: readonly RespostaAuditoriaEntrada[],
    notaFinal: number,
    realizadaEm: Date,
  ): Promise<AuditoriaRegistro> {
    for (const r of respostas) {
      await tx(ctx).respostaAuditoria.upsert({
        where: {
          empresa_id_auditoria_id_pergunta_id: {
            empresa_id: ctx.empresaId,
            auditoria_id: auditoriaId,
            pergunta_id: r.pergunta_id,
          },
        },
        create: {
          empresa_id: ctx.empresaId,
          auditoria_id: auditoriaId,
          pergunta_id: r.pergunta_id,
          conforme: r.conforme,
          evidencia: r.evidencia ?? null,
          observacao: r.observacao ?? null,
          anexo_id: r.anexo_id ?? null,
        },
        update: {
          conforme: r.conforme,
          evidencia: r.evidencia ?? null,
          observacao: r.observacao ?? null,
          anexo_id: r.anexo_id ?? null,
        },
      });
    }
    const a = await tx(ctx).auditoria.update({
      where: { id: auditoriaId },
      data: { nota_final: notaFinal, realizada_em: realizadaEm, status: StatusAuditoriaInterna.CONCLUIDA },
      include: this.includeAuditoria,
    });
    return this.mapearAuditoria(a);
  }

  private mapearNc(nc: {
    id: Id;
    auditoria_id: Id;
    resposta_id: Id | null;
    descricao: string;
    responsavel_id: Id;
    responsavel: { nome: string };
    prazo: Date;
    verificador_id: Id | null;
    verificada_em: Date | null;
    eficaz: boolean | null;
    status: StatusNaoConformidade;
    criado_em: Date;
  }): NaoConformidadeRegistro {
    return {
      id: nc.id,
      auditoriaId: nc.auditoria_id,
      respostaId: nc.resposta_id,
      descricao: nc.descricao,
      responsavelId: nc.responsavel_id,
      responsavelNome: nc.responsavel.nome,
      prazo: nc.prazo,
      verificadorId: nc.verificador_id,
      verificadaEm: nc.verificada_em,
      eficaz: nc.eficaz,
      status: nc.status,
      criadoEm: nc.criado_em,
    };
  }

  async listarNaoConformidades(ctx: ContextoTransacao, auditoriaId?: Id, responsavelId?: Id): Promise<NaoConformidadeRegistro[]> {
    const linhas = await tx(ctx).naoConformidade.findMany({
      where: {
        ...(auditoriaId !== undefined ? { auditoria_id: auditoriaId } : {}),
        ...(responsavelId !== undefined ? { responsavel_id: responsavelId } : {}),
      },
      include: { responsavel: { select: { nome: true } } },
      orderBy: { prazo: 'asc' },
    });
    return linhas.map((l) => this.mapearNc(l));
  }

  async buscarNaoConformidade(ctx: ContextoTransacao, id: Id): Promise<NaoConformidadeRegistro | null> {
    const nc = await tx(ctx).naoConformidade.findFirst({
      where: { id },
      include: { responsavel: { select: { nome: true } } },
    });
    return nc ? this.mapearNc(nc) : null;
  }

  async criarNaoConformidade(ctx: ContextoTransacao, auditoriaId: Id, dados: CriarNaoConformidadeEntrada): Promise<NaoConformidadeRegistro> {
    const nc = await tx(ctx).naoConformidade.create({
      data: {
        empresa_id: ctx.empresaId,
        auditoria_id: auditoriaId,
        resposta_id: dados.resposta_id ?? null,
        descricao: dados.descricao,
        responsavel_id: dados.responsavel_id,
        prazo: new Date(`${dados.prazo}T00:00:00.000Z`),
      },
      include: { responsavel: { select: { nome: true } } },
    });
    return this.mapearNc(nc);
  }

  async atualizarNaoConformidade(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusNaoConformidade; verificadorId?: Id | null; verificadaEm?: Date | null; eficaz?: boolean | null },
  ): Promise<NaoConformidadeRegistro> {
    const nc = await tx(ctx).naoConformidade.update({
      where: { id },
      data: {
        status: dados.status,
        ...(dados.verificadorId !== undefined ? { verificador_id: dados.verificadorId } : {}),
        ...(dados.verificadaEm !== undefined ? { verificada_em: dados.verificadaEm } : {}),
        ...(dados.eficaz !== undefined ? { eficaz: dados.eficaz } : {}),
      },
      include: { responsavel: { select: { nome: true } } },
    });
    return this.mapearNc(nc);
  }

  async listarAcoes(ctx: ContextoTransacao, naoConformidadeId: Id): Promise<AcaoCorretivaRegistro[]> {
    const linhas = await tx(ctx).acaoCorretiva.findMany({ where: { nao_conformidade_id: naoConformidadeId }, orderBy: { prazo: 'asc' } });
    return linhas.map((a) => ({
      id: a.id,
      naoConformidadeId: a.nao_conformidade_id,
      descricao: a.descricao,
      responsavelId: a.responsavel_id,
      prazo: a.prazo,
      concluidaEm: a.concluida_em,
      evidencia: a.evidencia,
    }));
  }

  async buscarAcao(ctx: ContextoTransacao, id: Id): Promise<AcaoCorretivaRegistro | null> {
    const a = await tx(ctx).acaoCorretiva.findFirst({ where: { id } });
    return a
      ? {
          id: a.id,
          naoConformidadeId: a.nao_conformidade_id,
          descricao: a.descricao,
          responsavelId: a.responsavel_id,
          prazo: a.prazo,
          concluidaEm: a.concluida_em,
          evidencia: a.evidencia,
        }
      : null;
  }

  async criarAcao(ctx: ContextoTransacao, naoConformidadeId: Id, dados: CriarAcaoCorretivaEntrada): Promise<AcaoCorretivaRegistro> {
    const a = await tx(ctx).acaoCorretiva.create({
      data: {
        empresa_id: ctx.empresaId,
        nao_conformidade_id: naoConformidadeId,
        descricao: dados.descricao,
        responsavel_id: dados.responsavel_id,
        prazo: new Date(`${dados.prazo}T00:00:00.000Z`),
      },
    });
    return {
      id: a.id,
      naoConformidadeId: a.nao_conformidade_id,
      descricao: a.descricao,
      responsavelId: a.responsavel_id,
      prazo: a.prazo,
      concluidaEm: a.concluida_em,
      evidencia: a.evidencia,
    };
  }

  async concluirAcao(ctx: ContextoTransacao, id: Id, evidencia: string, concluidaEm: Date): Promise<AcaoCorretivaRegistro> {
    const a = await tx(ctx).acaoCorretiva.update({
      where: { id },
      data: { evidencia, concluida_em: concluidaEm },
    });
    return {
      id: a.id,
      naoConformidadeId: a.nao_conformidade_id,
      descricao: a.descricao,
      responsavelId: a.responsavel_id,
      prazo: a.prazo,
      concluidaEm: a.concluida_em,
      evidencia: a.evidencia,
    };
  }

  async relatorioComparativo(ctx: ContextoTransacao, auditoriaId: Id): Promise<RelatorioAuditoriaComparativoDto | null> {
    const aud = await this.buscarAuditoria(ctx, auditoriaId);
    if (!aud) return null;

    const [respostas, ncs, historico] = await Promise.all([
      tx(ctx).respostaAuditoria.findMany({ where: { auditoria_id: auditoriaId }, select: { conforme: true } }),
      tx(ctx).naoConformidade.findMany({ where: { auditoria_id: auditoriaId }, select: { status: true } }),
      tx(ctx).auditoria.findMany({
        where: { departamento_id: aud.departamentoId, excluido_em: null, status: StatusAuditoriaInterna.CONCLUIDA },
        orderBy: { realizada_em: 'desc' },
        take: 10,
        select: { id: true, titulo: true, realizada_em: true, nota_final: true },
      }),
    ]);

    return {
      auditoria: {
        id: aud.id,
        plano_id: aud.planoId,
        modelo_id: aud.modeloId,
        departamento_id: aud.departamentoId,
        departamento_nome: aud.departamentoNome,
        auditor_id: aud.auditorId,
        auditor_nome: aud.auditorNome,
        titulo: aud.titulo,
        data_prevista: aud.dataPrevista.toISOString().slice(0, 10),
        realizada_em: aud.realizadaEm?.toISOString() ?? null,
        nota_final: aud.notaFinal,
        status: aud.status,
        criado_em: aud.criadoEm.toISOString(),
      },
      total_perguntas: respostas.length,
      conformes: respostas.filter((r) => r.conforme).length,
      nao_conformidades_abertas: ncs.filter((n) => n.status !== StatusNaoConformidade.ENCERRADA).length,
      nao_conformidades_encerradas: ncs.filter((n) => n.status === StatusNaoConformidade.ENCERRADA).length,
      historico_departamento: historico.map((h) => ({
        auditoria_id: h.id,
        titulo: h.titulo,
        realizada_em: h.realizada_em?.toISOString() ?? null,
        nota_final: h.nota_final !== null ? Number(h.nota_final) : null,
      })),
    };
  }
}
