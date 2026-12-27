import type { Prisma } from '@prisma/client';
import {
  PerfilAcessoCodigo,
  StatusPublicacaoPrevista,
  TipoConteudo,
  type Id,
  type ListarExecucoesQuery,
  type ListarPrevistasQuery,
  type PaginacaoEntrada,
  type RegraVisibilidade,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, paraData, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { regraDe } from '../comum/repositorioPrisma.js';
import type {
  AutomacaoRegistro,
  CampanhaRegistro,
  DadosAutomacao,
  DadosCampanha,
  ExecucaoRegistro,
  MudancaCargo,
  NovaExecucao,
  NovaPrevista,
  PrevistaRegistro,
  RepositorioCampanhas,
} from './ports.js';

const tx = obterClienteTransacao;
const REF = { select: { id: true, nome: true } } as const;
const pagina = (q: PaginacaoEntrada) => ({ skip: deslocamento(q), take: q.por_pagina });
/** O nome é único na empresa: o sufixo o libera para um novo cadastro. */
const nomeExcluido = (nome: string, id: Id): string => `${nome.slice(0, 125)} (excluída ${id})`;

const colunasAutomacao = (d: DadosAutomacao) => ({
  tipo: d.tipo,
  nome: d.nome,
  visibilidade: d.regra.visibilidade,
  horario_minutos: d.horarioMinutos,
  marcos_anos: [...d.marcosAnos],
  modelo_titulo: d.modeloTitulo,
  modelo_html: d.modeloHtml,
});

const colunasCampanha = (d: DadosCampanha) => ({
  nome: d.nome,
  descricao: d.descricao,
  cor: d.cor,
  dia_inicio: d.diaInicio,
  mes_inicio: d.mesInicio,
  dia_fim: d.diaFim,
  mes_fim: d.mesFim,
  automacao_id: d.automacaoId,
  modelo_titulo: d.modeloTitulo,
  modelo_html: d.modeloHtml,
  ativa: d.ativa,
});

const campanha = (c: Prisma.CalendarioCampanhaGetPayload<object>): CampanhaRegistro => ({
  id: c.id,
  nome: c.nome,
  descricao: c.descricao,
  cor: c.cor,
  diaInicio: c.dia_inicio,
  mesInicio: c.mes_inicio,
  diaFim: c.dia_fim,
  mesFim: c.mes_fim,
  automacaoId: c.automacao_id,
  modeloTitulo: c.modelo_titulo,
  modeloHtml: c.modelo_html,
  ativa: c.ativa,
});

const INCLUIR_PREVISTA = { automacao: { select: { id: true, nome: true, tipo: true } }, usuario: REF, campanha: REF } satisfies Prisma.PublicacaoPrevistaInclude;
const prevista = (p: Prisma.PublicacaoPrevistaGetPayload<{ include: typeof INCLUIR_PREVISTA }>): PrevistaRegistro => ({
  id: p.id,
  automacaoId: p.automacao_id,
  usuarioId: p.usuario_id,
  campanhaId: p.campanha_id,
  chavePeriodo: p.chave_periodo,
  previstaPara: p.prevista_para,
  status: p.status,
  tipo: p.automacao.tipo,
  automacao: { id: p.automacao.id, nome: p.automacao.nome },
  usuario: p.usuario,
  campanha: p.campanha,
});

export class RepositorioCampanhasPrisma implements RepositorioCampanhas {
  private async salvarRegra(ctx: ContextoTransacao, id: Id, regra: RegraVisibilidade): Promise<void> {
    const alvo = { recurso_tipo: TipoConteudo.AUTOMACAO_PUBLICACAO, recurso_id: id };
    await tx(ctx).regraVisibilidade.deleteMany({ where: { ...alvo, empresa_id: ctx.empresaId } });
    const linhas = regra.criterios.flatMap((c) => [...new Set(c.ids)].map((valor_id) => ({ empresa_id: ctx.empresaId, ...alvo, criterio: c.criterio, valor_id })));
    if (linhas.length > 0) await tx(ctx).regraVisibilidade.createMany({ data: linhas });
  }

  private async comRegras(ctx: ContextoTransacao, linhas: Prisma.AutomacaoPublicacaoGetPayload<object>[]): Promise<AutomacaoRegistro[]> {
    const regras = await tx(ctx).regraVisibilidade.findMany({
      where: { empresa_id: ctx.empresaId, recurso_tipo: TipoConteudo.AUTOMACAO_PUBLICACAO, recurso_id: { in: linhas.map((l) => l.id) } },
      select: { recurso_id: true, criterio: true, valor_id: true },
    });
    return linhas.map((a) => ({
      id: a.id,
      tipo: a.tipo,
      nome: a.nome,
      ativa: a.ativa,
      regra: regraDe(a.visibilidade, regras.filter((r) => r.recurso_id === a.id)),
      horarioMinutos: a.horario_minutos,
      marcosAnos: a.marcos_anos,
      modeloTitulo: a.modelo_titulo,
      modeloHtml: a.modelo_html,
    }));
  }

  async criarAutomacao(ctx: ContextoTransacao, d: DadosAutomacao): Promise<Id> {
    const { id } = await tx(ctx).automacaoPublicacao.create({ data: { empresa_id: ctx.empresaId, ...colunasAutomacao(d) }, select: { id: true } });
    await this.salvarRegra(ctx, id, d.regra);
    return id;
  }

  async atualizarAutomacao(ctx: ContextoTransacao, id: Id, d: DadosAutomacao): Promise<void> {
    await tx(ctx).automacaoPublicacao.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: colunasAutomacao(d) });
    await this.salvarRegra(ctx, id, d.regra);
  }

  async ativarAutomacao(ctx: ContextoTransacao, id: Id, ativa: boolean): Promise<void> {
    await tx(ctx).automacaoPublicacao.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: { ativa } });
  }

  async excluirAutomacao(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const where = { id, empresa_id: ctx.empresaId };
    const { nome } = await tx(ctx).automacaoPublicacao.findFirstOrThrow({ where, select: { nome: true } });
    await tx(ctx).automacaoPublicacao.updateMany({ where, data: { excluido_em: em, ativa: false, nome: nomeExcluido(nome, id) } });
    await tx(ctx).calendarioCampanha.updateMany({ where: { empresa_id: ctx.empresaId, automacao_id: id }, data: { automacao_id: null, ativa: false } });
    await tx(ctx).publicacaoPrevista.updateMany({
      where: { empresa_id: ctx.empresaId, automacao_id: id, status: { in: [StatusPublicacaoPrevista.PREVISTA, StatusPublicacaoPrevista.ADIADA] } },
      data: { status: StatusPublicacaoPrevista.CANCELADA },
    });
  }

  async automacao(ctx: ContextoTransacao, id: Id): Promise<AutomacaoRegistro | null> {
    const l = await tx(ctx).automacaoPublicacao.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null } });
    return l ? ((await this.comRegras(ctx, [l]))[0] ?? null) : null;
  }

  async listarAutomacoes(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<AutomacaoRegistro>> {
    const where = { empresa_id: ctx.empresaId, excluido_em: null };
    const total = await tx(ctx).automacaoPublicacao.count({ where });
    const linhas = await tx(ctx).automacaoPublicacao.findMany({ where, orderBy: [{ nome: 'asc' }, { id: 'asc' }], ...pagina(q) });
    return { itens: await this.comRegras(ctx, linhas), total };
  }

  async automacoesAtivas(ctx: ContextoTransacao): Promise<AutomacaoRegistro[]> {
    return this.comRegras(ctx, await tx(ctx).automacaoPublicacao.findMany({ where: { empresa_id: ctx.empresaId, excluido_em: null, ativa: true }, orderBy: { id: 'asc' } }));
  }

  async criarCampanha(ctx: ContextoTransacao, d: DadosCampanha): Promise<Id> {
    return (await tx(ctx).calendarioCampanha.create({ data: { empresa_id: ctx.empresaId, ...colunasCampanha(d) }, select: { id: true } })).id;
  }

  async atualizarCampanha(ctx: ContextoTransacao, id: Id, d: DadosCampanha): Promise<void> {
    await tx(ctx).calendarioCampanha.updateMany({ where: { id, empresa_id: ctx.empresaId }, data: colunasCampanha(d) });
  }

  async excluirCampanha(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const where = { id, empresa_id: ctx.empresaId };
    const { nome } = await tx(ctx).calendarioCampanha.findFirstOrThrow({ where, select: { nome: true } });
    await tx(ctx).calendarioCampanha.updateMany({ where, data: { excluido_em: em, ativa: false, nome: nomeExcluido(nome, id) } });
  }

  async campanha(ctx: ContextoTransacao, id: Id): Promise<CampanhaRegistro | null> {
    const l = await tx(ctx).calendarioCampanha.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null } });
    return l && campanha(l);
  }

  async listarCampanhas(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<CampanhaRegistro>> {
    const where = { empresa_id: ctx.empresaId, excluido_em: null };
    const total = await tx(ctx).calendarioCampanha.count({ where });
    const linhas = await tx(ctx).calendarioCampanha.findMany({ where, orderBy: [{ mes_inicio: 'asc' }, { dia_inicio: 'asc' }, { id: 'asc' }], ...pagina(q) });
    return { itens: linhas.map(campanha), total };
  }

  async campanhas(ctx: ContextoTransacao): Promise<CampanhaRegistro[]> {
    return (await tx(ctx).calendarioCampanha.findMany({ where: { empresa_id: ctx.empresaId, excluido_em: null }, orderBy: { id: 'asc' } })).map(campanha);
  }

  async mudancasCargo(ctx: ContextoTransacao, f: { desde?: string; usuarioId?: Id }): Promise<MudancaCargo[]> {
    const base = { empresa_id: ctx.empresaId, ...(f.usuarioId === undefined ? {} : { usuario_id: f.usuarioId }) };
    let usuarios: Id[] | undefined;
    if (f.desde !== undefined) {
      const recentes = await tx(ctx).usuarioMovimentacao.findMany({ where: { ...base, vigente_desde: { gte: paraData(f.desde) } }, select: { usuario_id: true }, distinct: ['usuario_id'] });
      usuarios = recentes.map((r) => r.usuario_id);
      if (usuarios.length === 0) return [];
    }
    // O cargo anterior vem do histórico completo de quem teve movimentação no período.
    const linhas = await tx(ctx).usuarioMovimentacao.findMany({
      where: { ...base, ...(usuarios ? { usuario_id: { in: usuarios } } : {}) },
      select: { id: true, usuario_id: true, vigente_desde: true, cargo: { select: { id: true, nome: true, nivel: true } } },
      orderBy: [{ vigente_desde: 'asc' }, { id: 'asc' }],
    });
    const ultimo = new Map<Id, MudancaCargo['cargo']>();
    const mudancas: MudancaCargo[] = [];
    for (const l of linhas) {
      const dia = l.vigente_desde.toISOString().slice(0, 10);
      const anterior = ultimo.get(l.usuario_id);
      ultimo.set(l.usuario_id, l.cargo);
      if (f.desde === undefined || dia >= f.desde) mudancas.push({ id: l.id, usuarioId: l.usuario_id, dia, cargo: l.cargo, anterior });
    }
    return mudancas;
  }

  async sincronizarPrevistas(ctx: ContextoTransacao, previstas: readonly NovaPrevista[]): Promise<void> {
    await tx(ctx).publicacaoPrevista.createMany({
      data: previstas.map((p) => ({ empresa_id: ctx.empresaId, automacao_id: p.automacaoId, usuario_id: p.usuarioId, campanha_id: p.campanhaId, chave_periodo: p.chavePeriodo, prevista_para: p.previstaPara })),
      skipDuplicates: true,
    });
    const chave = (p: Pick<NovaPrevista, 'automacaoId' | 'usuarioId' | 'campanhaId' | 'chavePeriodo'>): string => [p.automacaoId, p.usuarioId, p.campanhaId, p.chavePeriodo].join('|');
    const alvo = new Map(previstas.map((p) => [chave(p), p.previstaPara]));
    const atuais = await tx(ctx).publicacaoPrevista.findMany({
      where: { empresa_id: ctx.empresaId, status: StatusPublicacaoPrevista.PREVISTA, automacao_id: { in: [...new Set(previstas.map((p) => p.automacaoId))] } },
      select: { id: true, automacao_id: true, usuario_id: true, campanha_id: true, chave_periodo: true, prevista_para: true },
    });
    for (const a of atuais) {
      const data = alvo.get(chave({ automacaoId: a.automacao_id, usuarioId: a.usuario_id, campanhaId: a.campanha_id, chavePeriodo: a.chave_periodo }));
      if (data && data.getTime() !== a.prevista_para.getTime()) await this.atualizarPrevista(ctx, a.id, { previstaPara: data });
    }
  }

  async prevista(ctx: ContextoTransacao, id: Id): Promise<PrevistaRegistro | null> {
    const l = await tx(ctx).publicacaoPrevista.findFirst({ where: { id, empresa_id: ctx.empresaId }, include: INCLUIR_PREVISTA });
    return l && prevista(l);
  }

  async previstasDevidas(ctx: ContextoTransacao, ate: Date, limite: number): Promise<PrevistaRegistro[]> {
    const linhas = await tx(ctx).publicacaoPrevista.findMany({
      where: {
        empresa_id: ctx.empresaId,
        status: { in: [StatusPublicacaoPrevista.PREVISTA, StatusPublicacaoPrevista.ADIADA] },
        prevista_para: { lte: ate },
        automacao: { ativa: true, excluido_em: null },
      },
      include: INCLUIR_PREVISTA,
      orderBy: [{ prevista_para: 'asc' }, { id: 'asc' }],
      take: limite,
    });
    return linhas.map(prevista);
  }

  async atualizarPrevista(ctx: ContextoTransacao, id: Id, d: Parameters<RepositorioCampanhas['atualizarPrevista']>[2]): Promise<void> {
    await tx(ctx).publicacaoPrevista.updateMany({
      where: { id, empresa_id: ctx.empresaId },
      data: {
        ...(d.status === undefined ? {} : { status: d.status }),
        ...(d.previstaPara === undefined ? {} : { prevista_para: d.previstaPara }),
        ...(d.adiadaPorId === undefined ? {} : { adiada_por_id: d.adiadaPorId }),
        ...(d.adiadaEm === undefined ? {} : { adiada_em: d.adiadaEm }),
      },
    });
  }

  async listarPrevistas(ctx: ContextoTransacao, q: ListarPrevistasQuery): Promise<PaginaRegistros<PrevistaRegistro>> {
    const where = {
      empresa_id: ctx.empresaId,
      ...(q.automacao_id === undefined ? {} : { automacao_id: q.automacao_id }),
      ...(q.status === undefined ? {} : { status: q.status }),
    };
    const total = await tx(ctx).publicacaoPrevista.count({ where });
    const linhas = await tx(ctx).publicacaoPrevista.findMany({ where, include: INCLUIR_PREVISTA, orderBy: [{ prevista_para: 'asc' }, { id: 'asc' }], ...pagina(q) });
    return { itens: linhas.map(prevista), total };
  }

  async registrarExecucao(ctx: ContextoTransacao, d: NovaExecucao): Promise<void> {
    await tx(ctx).execucaoAutomacao.create({
      data: {
        empresa_id: ctx.empresaId,
        automacao_id: d.automacaoId,
        usuario_id: d.usuarioId,
        campanha_id: d.campanhaId,
        chave_periodo: d.chavePeriodo,
        status: d.status,
        conteudo_id: d.conteudoId,
        motivo: d.motivo?.slice(0, 300) ?? null,
      },
    });
  }

  async listarExecucoes(ctx: ContextoTransacao, q: ListarExecucoesQuery): Promise<PaginaRegistros<ExecucaoRegistro>> {
    const where = {
      empresa_id: ctx.empresaId,
      ...(q.automacao_id === undefined ? {} : { automacao_id: q.automacao_id }),
      ...(q.status === undefined ? {} : { status: q.status }),
    };
    const total = await tx(ctx).execucaoAutomacao.count({ where });
    const linhas = await tx(ctx).execucaoAutomacao.findMany({ where, include: { automacao: REF, usuario: REF, campanha: REF }, orderBy: { id: 'desc' }, ...pagina(q) });
    return {
      total,
      itens: linhas.map((l) => ({
        id: l.id,
        automacaoId: l.automacao_id,
        usuarioId: l.usuario_id,
        campanhaId: l.campanha_id,
        chavePeriodo: l.chave_periodo,
        status: l.status,
        conteudoId: l.conteudo_id,
        motivo: l.motivo,
        automacao: l.automacao,
        usuario: l.usuario,
        campanha: l.campanha,
        criadoEm: l.criado_em,
      })),
    };
  }

  async autorInstitucional(ctx: ContextoTransacao): Promise<Id | null> {
    for (const codigo of [PerfilAcessoCodigo.COMUNICACAO, PerfilAcessoCodigo.ADMIN_GERAL]) {
      const u = await tx(ctx).usuario.findFirst({
        where: { empresa_id: ctx.empresaId, situacao: { not: 'INATIVO' }, desligado_em: null, anonimizado_em: null, usuario_perfis: { some: { perfil: { codigo } } } },
        select: { id: true },
        orderBy: { id: 'asc' },
      });
      if (u) return u.id;
    }
    return null;
  }
}
