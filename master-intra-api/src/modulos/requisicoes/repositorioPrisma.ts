import { Prisma } from '@prisma/client';
import {
  AcaoTramite,
  CaixaRequisicao,
  SensibilidadeFluxo,
  SituacaoListaRequisicao,
  StatusRequisicao,
  TipoConteudo,
  type EtiquetaRequisicaoDto,
  type Id,
  type PaginacaoEntrada,
  type SalvarEtiquetaRequisicaoEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { AnexoInterno } from '../comum/ports.js';
import { anexo } from '../comum/repositorioPrisma.js';
import { contemSql, naOrdem, paginarIds } from '../comum/sqlPublicavel.js';
import { lerValor } from './formulario.js';
import type {
  AcessoRequisicoes,
  AlteracaoRequisicao,
  ColunaRequisicao,
  ContagemFluxo,
  DadosSolicitante,
  DelegacaoRegistro,
  FiltroRequisicoes,
  NovaDelegacao,
  NovaRequisicao,
  NovoTramite,
  PeriodoFluxo,
  Referencia,
  RepositorioRequisicoes,
  RequisicaoRegistro,
  RespostaGravada,
  TramiteRegistro,
} from './ports.js';
import { STATUS_ABERTOS } from './regras.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;
const cifrado = (texto: string | null | undefined) => (texto === null || texto === undefined ? null : Buffer.from(texto, 'utf8'));
const textoCifrado = (bytes: Uint8Array | null): string | null => (bytes === null ? null : Buffer.from(bytes).toString('utf8'));

const incluir = {
  fluxo: { select: { id: true, nome: true, gestor_id: true, sensibilidade: true, permite_anexos: true } },
  versao_fluxo: { select: { id: true, numero: true } },
  solicitante: referencia,
  responsavel_atual: referencia,
  etapa_atual: { include: { responsavel_segmento: referencia, responsavel_cargo: referencia } },
} satisfies Prisma.RequisicaoInclude;

function registro(r: Prisma.RequisicaoGetPayload<{ include: typeof incluir }>): RequisicaoRegistro {
  const e = r.etapa_atual;
  return {
    id: r.id,
    numero: r.numero,
    titulo: r.titulo,
    fluxo: { id: r.fluxo.id, nome: r.fluxo.nome, gestorId: r.fluxo.gestor_id, sensibilidade: r.fluxo.sensibilidade, permiteAnexos: r.fluxo.permite_anexos },
    versao: r.versao_fluxo,
    solicitante: r.solicitante,
    status: r.status,
    observacoesHtml: r.observacoes_html,
    observacoesCifradas: textoCifrado(r.observacoes_cifradas),
    etapaAtual: e && {
      id: e.id,
      nome: e.nome,
      ordem: e.ordem,
      tipo: e.tipo_responsavel,
      segmentoId: e.responsavel_segmento_id,
      cargoId: e.responsavel_cargo_id,
      nomeResponsavel: (e.responsavel_segmento ?? e.responsavel_cargo)?.nome ?? null,
    },
    responsavelAtual: r.responsavel_atual,
    prazoEm: r.prazo_em,
    pausadoEm: r.pausado_em,
    enviadaEm: r.enviada_em,
    ultimaMovimentacaoEm: r.ultima_movimentacao_em,
    concluidaEm: r.concluida_em,
    arquivadaEm: r.arquivada_em,
    criadoEm: r.criado_em,
  };
}

const incluirDelegacao = { delegante: referencia, delegado: referencia, fluxo: referencia } satisfies Prisma.DelegacaoAprovacaoInclude;
const delegacao = (d: Prisma.DelegacaoAprovacaoGetPayload<{ include: typeof incluirDelegacao }>): DelegacaoRegistro => ({
  id: d.id,
  delegante: d.delegante,
  delegado: d.delegado,
  fluxo: d.fluxo,
  motivo: d.motivo,
  inicioEm: d.inicio_em,
  fimEm: d.fim_em,
  revogadaEm: d.revogada_em,
});

const COLUNAS: Record<ColunaRequisicao, Prisma.Sql> = {
  numero: Prisma.sql`r.numero`,
  titulo: Prisma.sql`r.titulo`,
  criado_em: Prisma.sql`r.criado_em`,
  ultima_movimentacao_em: Prisma.sql`r.ultima_movimentacao_em`,
  prazo_em: Prisma.sql`r.prazo_em`,
};
const ABERTAS = Prisma.sql`r.status::text = ANY(${[...STATUS_ABERTOS]}::text[])`;
const DE = Prisma.sql`FROM requisicoes r
  JOIN fluxos f ON f.empresa_id = r.empresa_id AND f.id = r.fluxo_id
  LEFT JOIN etapas_fluxo e ON e.empresa_id = r.empresa_id AND e.id = r.etapa_atual_id`;

/** Espelho em SQL de `decisor` (regras.ts). */
function decideSql(a: AcessoRequisicoes): Prisma.Sql {
  if (a.identidades.length === 0) return Prisma.sql`FALSE`;
  const porIdentidade = a.identidades.map(
    (i) => Prisma.sql`(r.solicitante_id <> ${i.usuarioId}
      AND ${i.fluxoId === null ? Prisma.sql`TRUE` : Prisma.sql`r.fluxo_id = ${i.fluxoId}`}
      AND ((f.gestor_id = ${i.usuarioId} AND r.prazo_em <= ${a.agora})
        OR r.responsavel_atual_id = ${i.usuarioId}
        OR (r.responsavel_atual_id IS NULL AND e.tipo_responsavel = 'GRUPO' AND e.responsavel_segmento_id = ANY(${[...i.segmentoIds]}::int[]))
        OR (r.responsavel_atual_id IS NULL AND e.tipo_responsavel = 'CARGO' AND e.responsavel_cargo_id = ${i.cargoId}::int)))`,
  );
  return Prisma.sql`(r.status = 'EM_ANDAMENTO' AND r.solicitante_id <> ${a.usuarioId} AND (${Prisma.join(porIdentidade, ' OR ')}))`;
}

const participouSql = (a: AcessoRequisicoes): Prisma.Sql => Prisma.sql`EXISTS (SELECT 1 FROM tramites t
  WHERE t.empresa_id = r.empresa_id AND t.requisicao_id = r.id AND (t.ator_id = ${a.usuarioId} OR t.encaminhado_para_id = ${a.usuarioId}))`;

/** Espelho em SQL de `podeVer` (regras.ts), recortado pela caixa. */
function caixaSql(a: AcessoRequisicoes, caixa: CaixaRequisicao): Prisma.Sql {
  switch (caixa) {
    case CaixaRequisicao.ENTRADA:
      return Prisma.sql`(r.solicitante_id <> ${a.usuarioId} AND r.enviada_em IS NOT NULL AND (${decideSql(a)} OR ${participouSql(a)}))`;
    case CaixaRequisicao.SAIDA:
      return Prisma.sql`r.solicitante_id = ${a.usuarioId}`;
    case CaixaRequisicao.PENDENTES:
      return Prisma.sql`(${decideSql(a)} OR (r.solicitante_id = ${a.usuarioId} AND r.status = 'DEVOLVIDA'))`;
    case CaixaRequisicao.TODAS:
      return Prisma.sql`(r.solicitante_id = ${a.usuarioId} OR (r.enviada_em IS NOT NULL AND (
        f.gestor_id = ${a.usuarioId}
        OR (${a.administra}::boolean AND f.sensibilidade::text = ${SensibilidadeFluxo.NENHUMA})
        OR ${decideSql(a)}
        OR ${participouSql(a)})))`;
  }
}

export class RepositorioRequisicoesPrisma implements RepositorioRequisicoes {
  async criar(ctx: ContextoTransacao, d: NovaRequisicao): Promise<Id> {
    const r = await tx(ctx).requisicao.create({
      data: {
        empresa_id: ctx.empresaId,
        fluxo_id: d.fluxoId,
        versao_fluxo_id: d.versaoId,
        solicitante_id: d.solicitanteId,
        titulo: d.titulo,
        ultima_movimentacao_em: d.agora,
        criado_em: d.agora,
      },
      select: { id: true },
    });
    return r.id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, d: AlteracaoRequisicao): Promise<void> {
    const data: Prisma.RequisicaoUncheckedUpdateManyInput = {};
    if (d.titulo !== undefined) data.titulo = d.titulo;
    if (d.observacoesHtml !== undefined) data.observacoes_html = d.observacoesHtml;
    if (d.observacoesCifradas !== undefined) data.observacoes_cifradas = cifrado(d.observacoesCifradas);
    if (d.status !== undefined) data.status = d.status;
    if (d.etapaAtualId !== undefined) data.etapa_atual_id = d.etapaAtualId;
    if (d.responsavelAtualId !== undefined) data.responsavel_atual_id = d.responsavelAtualId;
    if (d.prazoEm !== undefined) data.prazo_em = d.prazoEm;
    if (d.pausadoEm !== undefined) data.pausado_em = d.pausadoEm;
    if (d.enviadaEm !== undefined) data.enviada_em = d.enviadaEm;
    if (d.ultimaMovimentacaoEm !== undefined) data.ultima_movimentacao_em = d.ultimaMovimentacaoEm;
    if (d.concluidaEm !== undefined) data.concluida_em = d.concluidaEm;
    if (d.arquivadaEm !== undefined) data.arquivada_em = d.arquivadaEm;
    await tx(ctx).requisicao.updateMany({ where: { id }, data });
  }

  async buscar(ctx: ContextoTransacao, id: Id, travar = false): Promise<RequisicaoRegistro | null> {
    if (travar) await tx(ctx).$queryRaw`SELECT id FROM requisicoes WHERE empresa_id = ${ctx.empresaId} AND id = ${id} FOR UPDATE`;
    const r = await tx(ctx).requisicao.findFirst({ where: { id }, include: incluir });
    return r && registro(r);
  }

  private async porIds(ctx: ContextoTransacao, ids: readonly Id[]): Promise<RequisicaoRegistro[]> {
    if (ids.length === 0) return [];
    return naOrdem(ids, (await tx(ctx).requisicao.findMany({ where: { id: { in: [...ids] } }, include: incluir })).map(registro));
  }

  async listar(ctx: ContextoTransacao, acesso: AcessoRequisicoes, f: FiltroRequisicoes): Promise<PaginaRegistros<RequisicaoRegistro>> {
    const conds = [Prisma.sql`r.empresa_id = ${ctx.empresaId}`, caixaSql(acesso, f.caixa)];
    if (f.situacao === SituacaoListaRequisicao.EM_ANDAMENTO) conds.push(ABERTAS);
    if (f.situacao === SituacaoListaRequisicao.ARQUIVADOS) conds.push(Prisma.sql`NOT ${ABERTAS}`);
    if (f.status !== undefined) conds.push(Prisma.sql`r.status::text = ${f.status}`);
    if (f.fluxoId !== undefined) conds.push(Prisma.sql`r.fluxo_id = ${f.fluxoId}`);
    if (f.paradaDesde !== undefined) conds.push(Prisma.sql`${ABERTAS} AND r.ultima_movimentacao_em <= ${f.paradaDesde}`);
    if (f.etiquetaId !== undefined) {
      conds.push(Prisma.sql`EXISTS (SELECT 1 FROM requisicao_etiquetas re
        JOIN etiquetas_requisicao et ON et.empresa_id = re.empresa_id AND et.id = re.etiqueta_id
        WHERE re.empresa_id = r.empresa_id AND re.requisicao_id = r.id AND et.id = ${f.etiquetaId} AND et.usuario_id = ${acesso.usuarioId})`);
    }
    if (f.busca !== undefined) conds.push(Prisma.sql`(${contemSql(Prisma.sql`r.titulo`, f.busca)} OR r.numero::text = ${f.busca})`);
    const direcao = f.direcao === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const { itens, total } = await paginarIds(
      ctx,
      Prisma.sql`r.id`,
      Prisma.sql`${DE} WHERE ${Prisma.join(conds, ' AND ')}`,
      Prisma.sql`${COLUNAS[f.ordenarPor]} ${direcao} NULLS LAST, r.id ${direcao}`,
      f,
    );
    return { itens: await this.porIds(ctx, itens), total };
  }

  async contarPorFluxo(ctx: ContextoTransacao, acesso: AcessoRequisicoes, caixa: CaixaRequisicao): Promise<ContagemFluxo[]> {
    const linhas = await tx(ctx).$queryRaw<{ id: number; nome: string; total: number; em_andamento: number }[]>`
      SELECT f.id, f.nome, count(*)::int AS total, (count(*) FILTER (WHERE ${ABERTAS}))::int AS em_andamento
      ${DE} WHERE r.empresa_id = ${ctx.empresaId} AND ${caixaSql(acesso, caixa)}
      GROUP BY f.id, f.nome ORDER BY f.nome`;
    return linhas.map((l) => ({ fluxo: { id: l.id, nome: l.nome }, total: l.total, emAndamento: l.em_andamento }));
  }

  // ------------------------------------------------------------- formulário e histórico
  async substituirRespostas(ctx: ContextoTransacao, id: Id, respostas: readonly RespostaGravada[]): Promise<void> {
    await tx(ctx).requisicaoResposta.deleteMany({ where: { requisicao_id: id } });
    await tx(ctx).requisicaoResposta.createMany({
      data: respostas.map((r) => ({ empresa_id: ctx.empresaId, requisicao_id: id, campo_id: r.campoId, valor: r.valor ?? Prisma.DbNull, valor_cifrado: cifrado(r.cifrado) })),
    });
  }

  async respostas(ctx: ContextoTransacao, ids: readonly Id[]): Promise<(RespostaGravada & { requisicaoId: Id; chave: string })[]> {
    const linhas = await tx(ctx).requisicaoResposta.findMany({ where: { requisicao_id: { in: [...ids] } }, include: { campo: { select: { chave: true } } }, orderBy: { id: 'asc' } });
    return linhas.map((l) => ({ requisicaoId: l.requisicao_id, campoId: l.campo_id, chave: l.campo.chave, valor: lerValor(l.valor), cifrado: textoCifrado(l.valor_cifrado) }));
  }

  async registrarTramite(ctx: ContextoTransacao, d: NovoTramite): Promise<void> {
    await tx(ctx).tramite.create({
      data: {
        empresa_id: ctx.empresaId,
        requisicao_id: d.requisicaoId,
        etapa_id: d.etapaId,
        acao: d.acao,
        ator_id: d.atorId,
        delegado_de_id: d.delegadoDeId ?? null,
        encaminhado_para_id: d.encaminhadoParaId ?? null,
        justificativa: d.justificativa ?? null,
        justificativa_cifrada: cifrado(d.justificativaCifrada),
        criado_em: d.criadoEm,
      },
    });
  }

  async tramites(ctx: ContextoTransacao, ids: readonly Id[]): Promise<TramiteRegistro[]> {
    const linhas = await tx(ctx).tramite.findMany({
      where: { requisicao_id: { in: [...ids] } },
      include: { etapa: referencia, ator: referencia, delegado_de: referencia, encaminhado_para: referencia },
      orderBy: [{ criado_em: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((t) => ({
      id: t.id,
      requisicaoId: t.requisicao_id,
      etapa: t.etapa,
      acao: t.acao,
      ator: t.ator,
      delegadoDe: t.delegado_de,
      encaminhadoPara: t.encaminhado_para,
      justificativa: t.justificativa,
      justificativaCifrada: textoCifrado(t.justificativa_cifrada),
      criadoEm: t.criado_em,
    }));
  }

  async etapasDasVersoes(ctx: ContextoTransacao, versaoIds: readonly Id[]): Promise<(Referencia & { versaoId: Id; ordem: number })[]> {
    const linhas = await tx(ctx).etapaFluxo.findMany({
      where: { versao_id: { in: [...versaoIds] } },
      select: { id: true, nome: true, ordem: true, versao_id: true },
      orderBy: { ordem: 'asc' },
    });
    return linhas.map(({ versao_id, ...e }) => ({ ...e, versaoId: versao_id }));
  }

  async anexos(ctx: ContextoTransacao, id: Id): Promise<AnexoInterno[]> {
    return (await tx(ctx).anexo.findMany({ where: { recurso_tipo: TipoConteudo.REQUISICAO, recurso_id: id, excluido_em: null }, orderBy: { id: 'asc' } })).map(anexo);
  }

  async solicitante(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosSolicitante | null> {
    const u = await tx(ctx).usuario.findFirst({
      where: { id: usuarioId },
      select: { id: true, nome: true, superior_id: true, unidade_id: true, unidade: { select: { fuso_horario: true } } },
    });
    return u && { id: u.id, nome: u.nome, superiorId: u.superior_id, unidadeId: u.unidade_id, fuso: u.unidade?.fuso_horario ?? null };
  }

  // ------------------------------------------------------------- prazos e relatórios
  async vencidasSemEscalonar(ctx: ContextoTransacao, agora: Date, limite: number): Promise<RequisicaoRegistro[]> {
    const ids = await tx(ctx).$queryRaw<{ id: number }[]>`
      SELECT r.id FROM requisicoes r
      WHERE r.empresa_id = ${ctx.empresaId} AND r.status = 'EM_ANDAMENTO' AND r.prazo_em <= ${agora}
        AND NOT EXISTS (SELECT 1 FROM tramites t WHERE t.empresa_id = r.empresa_id AND t.requisicao_id = r.id
          AND t.acao::text = ${AcaoTramite.ESCALONAR} AND t.criado_em >= r.prazo_em)
      ORDER BY r.prazo_em LIMIT ${limite}`;
    return this.porIds(ctx, ids.map((l) => l.id));
  }

  async aLembrar(ctx: ContextoTransacao, agora: Date, limite: Date, paradaDesde: Date): Promise<RequisicaoRegistro[]> {
    const linhas = await tx(ctx).requisicao.findMany({
      where: {
        OR: [
          { status: StatusRequisicao.EM_ANDAMENTO, prazo_em: { gt: agora, lte: limite } },
          { status: { in: [StatusRequisicao.EM_ANDAMENTO, StatusRequisicao.DEVOLVIDA] }, ultima_movimentacao_em: { lte: paradaDesde } },
        ],
      },
      include: incluir,
      orderBy: { id: 'asc' },
    });
    return linhas.map(registro);
  }

  async enviadasNoPeriodo(ctx: ContextoTransacao, p: PeriodoFluxo, paginacao?: PaginacaoEntrada): Promise<PaginaRegistros<RequisicaoRegistro>> {
    const where = { fluxo_id: p.fluxoId, enviada_em: { gte: p.de, lt: p.ate } };
    const linhas = await tx(ctx).requisicao.findMany({
      where,
      include: incluir,
      orderBy: { numero: 'desc' },
      ...(paginacao ? { skip: deslocamento(paginacao), take: paginacao.por_pagina } : {}),
    });
    return { itens: linhas.map(registro), total: paginacao ? await tx(ctx).requisicao.count({ where }) : linhas.length };
  }

  // ------------------------------------------------------------- etiquetas
  listarEtiquetas(ctx: ContextoTransacao, usuarioId: Id): Promise<EtiquetaRequisicaoDto[]> {
    return tx(ctx).etiquetaRequisicao.findMany({ where: { usuario_id: usuarioId }, select: { id: true, nome: true, cor: true }, orderBy: { nome: 'asc' } });
  }

  async salvarEtiqueta(ctx: ContextoTransacao, usuarioId: Id, id: Id | null, d: SalvarEtiquetaRequisicaoEntrada): Promise<Id> {
    const data = { nome: d.nome, cor: d.cor };
    if (id === null) return (await tx(ctx).etiquetaRequisicao.create({ data: { empresa_id: ctx.empresaId, usuario_id: usuarioId, ...data }, select: { id: true } })).id;
    await tx(ctx).etiquetaRequisicao.updateMany({ where: { id, usuario_id: usuarioId }, data });
    return id;
  }

  async excluirEtiqueta(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).requisicaoEtiqueta.deleteMany({ where: { etiqueta_id: id } });
    await tx(ctx).etiquetaRequisicao.deleteMany({ where: { id } });
  }

  async etiquetar(ctx: ContextoTransacao, usuarioId: Id, requisicaoId: Id, etiquetaIds: readonly Id[]): Promise<void> {
    await tx(ctx).requisicaoEtiqueta.deleteMany({ where: { requisicao_id: requisicaoId, etiqueta: { usuario_id: usuarioId } } });
    await tx(ctx).requisicaoEtiqueta.createMany({ data: etiquetaIds.map((e) => ({ empresa_id: ctx.empresaId, requisicao_id: requisicaoId, etiqueta_id: e })) });
  }

  async etiquetasDe(ctx: ContextoTransacao, usuarioId: Id, ids: readonly Id[]): Promise<(EtiquetaRequisicaoDto & { requisicaoId: Id })[]> {
    const linhas = await tx(ctx).requisicaoEtiqueta.findMany({
      where: { requisicao_id: { in: [...ids] }, etiqueta: { usuario_id: usuarioId } },
      select: { requisicao_id: true, etiqueta: { select: { id: true, nome: true, cor: true } } },
      orderBy: { etiqueta: { nome: 'asc' } },
    });
    return linhas.map((l) => ({ ...l.etiqueta, requisicaoId: l.requisicao_id }));
  }

  // ------------------------------------------------------------- delegações
  async criarDelegacao(ctx: ContextoTransacao, d: NovaDelegacao): Promise<Id> {
    const nova = await tx(ctx).delegacaoAprovacao.create({
      data: { empresa_id: ctx.empresaId, delegante_id: d.deleganteId, delegado_id: d.delegadoId, fluxo_id: d.fluxoId, inicio_em: d.inicioEm, fim_em: d.fimEm, motivo: d.motivo },
      select: { id: true },
    });
    return nova.id;
  }

  async listarDelegacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<DelegacaoRegistro[]> {
    const linhas = await tx(ctx).delegacaoAprovacao.findMany({
      where: { OR: [{ delegante_id: usuarioId }, { delegado_id: usuarioId }] },
      include: incluirDelegacao,
      orderBy: [{ inicio_em: 'desc' }, { id: 'desc' }],
    });
    return linhas.map(delegacao);
  }

  async revogarDelegacao(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void> {
    await tx(ctx).delegacaoAprovacao.updateMany({ where: { id, revogada_em: null }, data: { revogada_em: agora } });
  }

  async delegacoesVigentes(ctx: ContextoTransacao, de: { delegadoId: Id } | { deleganteIds: readonly Id[] }, agora: Date): Promise<DelegacaoRegistro[]> {
    const linhas = await tx(ctx).delegacaoAprovacao.findMany({
      where: {
        ...('delegadoId' in de ? { delegado_id: de.delegadoId } : { delegante_id: { in: [...de.deleganteIds] } }),
        revogada_em: null,
        inicio_em: { lte: agora },
        fim_em: { gt: agora },
      },
      include: incluirDelegacao,
      orderBy: { id: 'asc' },
    });
    return linhas.map(delegacao);
  }
}
