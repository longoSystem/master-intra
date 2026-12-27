import { Prisma } from '@prisma/client';
import { OrdemIdeias, SituacaoCampanha, SituacaoIdeia, TipoConteudo, type Id, type PaginacaoEntrada } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { condicoesPublicavel, contemSql, incluirConteudo, naOrdem, paginarIds, resumoDe } from '../comum/sqlPublicavel.js';
import type {
  CampanhaRegistro,
  ComentarioRegistro,
  DadosCampanha,
  DadosCriterio,
  FiltroCampanhas,
  FiltroIdeias,
  IdeiaRegistro,
  LeitorIdeias,
  NotaIdeia,
  NovaIdeia,
  RepositorioIdeias,
  RetornoRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;
const semDecisao = { excluido_em: null, situacao: { in: [SituacaoIdeia.ENVIADA, SituacaoIdeia.EM_AVALIACAO] } };

const incluirCampanha = {
  ...incluirConteudo,
  responsavel: referencia,
  criterios_campanha: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }], select: { id: true, nome: true, descricao: true, peso: true, ordem: true } },
  _count: { select: { ideias: { where: { excluido_em: null } } } },
} satisfies Prisma.CampanhaIdeiaInclude;

const incluirIdeia = {
  autor: referencia,
  campanha: { select: { conteudo: { select: { id: true, titulo: true } } } },
  _count: { select: { ideia_votos: true, ideia_comentarios: { where: { excluido_em: null } } } },
} satisfies Prisma.IdeiaInclude;

const colunasCampanha = (d: DadosCampanha) => ({
  responsavel_id: d.responsavelId,
  inicio_em: d.inicioEm,
  termino_em: d.terminoEm,
  aceita_anonimo: d.aceitaAnonimo,
  premiacao: d.premiacao,
});

/** Campanha visível ao leitor, ou de quem a criou/responde por ela. */
function condicoesCampanha(f: LeitorIdeias, busca?: string): Prisma.Sql[] {
  const conds = condicoesPublicavel(TipoConteudo.CAMPANHA_IDEIA, null, f.agora, busca);
  if (f.leitor) {
    const visivel = Prisma.join(condicoesPublicavel(TipoConteudo.CAMPANHA_IDEIA, f.leitor, f.agora), ' AND ');
    conds.push(Prisma.sql`((${visivel}) OR cp.responsavel_id = ${f.usuarioId} OR c.autor_id = ${f.usuarioId})`);
  }
  return conds;
}

export class RepositorioIdeiasPrisma implements RepositorioIdeias {
  // ---------------------------------------------------------------- campanhas

  async criarCampanha(ctx: ContextoTransacao, conteudoId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[]): Promise<Id> {
    const { id } = await tx(ctx).campanhaIdeia.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...colunasCampanha(dados) }, select: { id: true } });
    await this.gravarCriterios(ctx, id, criterios);
    return id;
  }

  async atualizarCampanha(ctx: ContextoTransacao, campanhaId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[] | null): Promise<void> {
    await tx(ctx).campanhaIdeia.update({ where: { id: campanhaId }, data: colunasCampanha(dados) });
    if (criterios === null) return;
    await tx(ctx).criterioCampanha.deleteMany({ where: { campanha_id: campanhaId } });
    await this.gravarCriterios(ctx, campanhaId, criterios);
  }

  async encerrarCampanha(ctx: ContextoTransacao, campanhaId: Id, quando: Date): Promise<void> {
    await tx(ctx).campanhaIdeia.update({ where: { id: campanhaId }, data: { encerrada_em: quando } });
  }

  async buscarCampanha(ctx: ContextoTransacao, conteudoId: Id): Promise<CampanhaRegistro | null> {
    return (await this.campanhas(ctx, [conteudoId]))[0] ?? null;
  }

  async listarCampanhas(ctx: ContextoTransacao, f: FiltroCampanhas): Promise<PaginaRegistros<CampanhaRegistro>> {
    const conds = condicoesCampanha(f, f.busca);
    if (f.situacao === SituacaoCampanha.AGENDADA) conds.push(Prisma.sql`cp.encerrada_em IS NULL AND cp.inicio_em > ${f.agora}`);
    if (f.situacao === SituacaoCampanha.ABERTA) conds.push(Prisma.sql`cp.encerrada_em IS NULL AND cp.inicio_em <= ${f.agora} AND cp.termino_em > ${f.agora}`);
    if (f.situacao === SituacaoCampanha.ENCERRADA) conds.push(Prisma.sql`(cp.encerrada_em IS NOT NULL OR cp.termino_em <= ${f.agora})`);
    const { itens, total } = await paginarIds(
      ctx,
      Prisma.sql`c.id`,
      Prisma.sql`FROM campanhas_ideias cp JOIN conteudos c ON c.empresa_id = cp.empresa_id AND c.id = cp.conteudo_id WHERE ${Prisma.join(conds, ' AND ')}`,
      Prisma.sql`cp.termino_em DESC, c.id DESC`,
      f,
    );
    return { itens: naOrdem(itens, await this.campanhas(ctx, itens)), total };
  }

  async temAvaliacoes(ctx: ContextoTransacao, campanhaId: Id): Promise<boolean> {
    return (await tx(ctx).ideiaAvaliacao.count({ where: { ideia: { campanha_id: campanhaId } } })) > 0;
  }

  // ---------------------------------------------------------------- ideias

  async enviar(ctx: ContextoTransacao, campanhaId: Id, i: NovaIdeia): Promise<Id> {
    const ideia = await tx(ctx).ideia.create({
      data: {
        empresa_id: ctx.empresaId,
        campanha_id: campanhaId,
        autor_id: i.autorId,
        anonima: i.autorId === null,
        codigo_acompanhamento_hash: i.codigoHash,
        titulo: i.titulo,
        descricao_html: i.descricaoHtml,
        anexo_id: i.anexoId,
      },
      select: { id: true },
    });
    return ideia.id;
  }

  async buscar(ctx: ContextoTransacao, id: Id, usuarioId: Id | null): Promise<IdeiaRegistro | null> {
    return (await this.ideias(ctx, { id }, usuarioId))[0] ?? null;
  }

  async buscarPorCodigo(ctx: ContextoTransacao, codigoHash: string): Promise<IdeiaRegistro | null> {
    return (await this.ideias(ctx, { codigo_acompanhamento_hash: codigoHash }, null))[0] ?? null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroIdeias): Promise<PaginaRegistros<IdeiaRegistro>> {
    const conds = f.minhas ? condicoesPublicavel(TipoConteudo.CAMPANHA_IDEIA, null, f.agora) : condicoesCampanha(f);
    conds.push(Prisma.sql`i.excluido_em IS NULL`);
    if (f.minhas) conds.push(Prisma.sql`i.autor_id = ${f.usuarioId}`);
    if (f.campanha_id !== undefined) conds.push(Prisma.sql`c.id = ${f.campanha_id}`);
    if (f.situacao) conds.push(Prisma.sql`i.situacao::text = ${f.situacao}`);
    if (f.busca) conds.push(contemSql(Prisma.sql`i.titulo`, f.busca));
    const votos = Prisma.sql`(SELECT count(*) FROM ideia_votos v WHERE v.empresa_id = i.empresa_id AND v.ideia_id = i.id)`;
    const { itens, total } = await paginarIds(
      ctx,
      Prisma.sql`i.id`,
      Prisma.sql`FROM ideias i JOIN campanhas_ideias cp ON cp.empresa_id = i.empresa_id AND cp.id = i.campanha_id JOIN conteudos c ON c.empresa_id = cp.empresa_id AND c.id = cp.conteudo_id WHERE ${Prisma.join(conds, ' AND ')}`,
      f.ordem === OrdemIdeias.MAIS_VOTADAS ? Prisma.sql`${votos} DESC, i.id DESC` : Prisma.sql`i.criado_em DESC, i.id DESC`,
      f,
    );
    return { itens: naOrdem(itens, await this.ideias(ctx, { id: { in: itens } }, f.usuarioId)), total };
  }

  async travar(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).$queryRaw`SELECT id FROM ideias WHERE id = ${id} FOR NO KEY UPDATE`;
  }

  // ---------------------------------------------------------------- votos e comentários

  async votar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).ideiaVoto.createMany({ data: [{ empresa_id: ctx.empresaId, ideia_id: id, usuario_id: usuarioId }], skipDuplicates: true });
  }

  async removerVoto(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).ideiaVoto.deleteMany({ where: { ideia_id: id, usuario_id: usuarioId } });
  }

  async comentar(ctx: ContextoTransacao, id: Id, autorId: Id, texto: string): Promise<ComentarioRegistro> {
    return this.comentario(await tx(ctx).ideiaComentario.create({ data: { empresa_id: ctx.empresaId, ideia_id: id, autor_id: autorId, texto }, include: { autor: referencia } }));
  }

  async comentarios(ctx: ContextoTransacao, id: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<ComentarioRegistro>> {
    const where = { ideia_id: id, excluido_em: null };
    const total = await tx(ctx).ideiaComentario.count({ where });
    const linhas = await tx(ctx).ideiaComentario.findMany({ where, include: { autor: referencia }, orderBy: [{ criado_em: 'asc' }, { id: 'asc' }], skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map((l) => this.comentario(l)), total };
  }

  async buscarComentario(ctx: ContextoTransacao, id: Id, comentarioId: Id): Promise<ComentarioRegistro | null> {
    const l = await tx(ctx).ideiaComentario.findFirst({ where: { id: comentarioId, ideia_id: id, excluido_em: null }, include: { autor: referencia } });
    return l && this.comentario(l);
  }

  async excluirComentario(ctx: ContextoTransacao, comentarioId: Id, quando: Date): Promise<void> {
    await tx(ctx).ideiaComentario.update({ where: { id: comentarioId }, data: { excluido_em: quando } });
  }

  // ---------------------------------------------------------------- avaliação e retorno

  async avaliacoes(ctx: ContextoTransacao, id: Id) {
    const linhas = await tx(ctx).ideiaAvaliacao.findMany({ where: { ideia_id: id }, orderBy: { id: 'asc' } });
    return linhas.map((l) => ({ criterioId: l.criterio_id, avaliadorId: l.avaliador_id, nota: l.nota, comentario: l.comentario }));
  }

  async salvarAvaliacao(ctx: ContextoTransacao, id: Id, avaliadorId: Id, notas: readonly NotaIdeia[]): Promise<void> {
    for (const n of notas) {
      const chave = { empresa_id: ctx.empresaId, ideia_id: id, criterio_id: n.criterioId, avaliador_id: avaliadorId };
      const dados = { nota: n.nota, comentario: n.comentario };
      await tx(ctx).ideiaAvaliacao.upsert({ where: { empresa_id_ideia_id_criterio_id_avaliador_id: chave }, create: { ...chave, ...dados }, update: dados });
    }
  }

  async definirSituacao(ctx: ContextoTransacao, id: Id, situacao: SituacaoIdeia, premio?: { premio: string; quando: Date }): Promise<void> {
    await tx(ctx).ideia.update({ where: { id }, data: { situacao, ...(premio ? { premio: premio.premio, premiada_em: premio.quando } : {}) } });
  }

  async registrarRetorno(ctx: ContextoTransacao, id: Id, responsavelId: Id, situacao: SituacaoIdeia, mensagem: string): Promise<void> {
    await tx(ctx).ideiaRetorno.create({ data: { empresa_id: ctx.empresaId, ideia_id: id, responsavel_id: responsavelId, situacao, mensagem } });
  }

  async retornos(ctx: ContextoTransacao, id: Id): Promise<RetornoRegistro[]> {
    const linhas = await tx(ctx).ideiaRetorno.findMany({ where: { ideia_id: id }, orderBy: { id: 'asc' } });
    return linhas.map((l) => ({ situacao: l.situacao, mensagem: l.mensagem, criadoEm: l.criado_em }));
  }

  async vincularTarefa(ctx: ContextoTransacao, id: Id, tarefaId: Id): Promise<void> {
    await tx(ctx).ideia.update({ where: { id }, data: { tarefa_id: tarefaId } });
  }

  aguardandoRetorno(ctx: ContextoTransacao, responsavelId: Id, limite: number): Promise<{ id: Id; titulo: string }[]> {
    return tx(ctx).ideia.findMany({
      where: { ...semDecisao, campanha: { responsavel_id: responsavelId, conteudo: { excluido_em: null } } },
      select: { id: true, titulo: true },
      orderBy: [{ criado_em: 'asc' }, { id: 'asc' }],
      take: limite,
    });
  }

  async campanhasSemRetorno(ctx: ContextoTransacao, agora: Date): Promise<{ id: Id; titulo: string; responsavelId: Id }[]> {
    const linhas = await tx(ctx).campanhaIdeia.findMany({
      where: { conteudo: { excluido_em: null }, OR: [{ termino_em: { lte: agora } }, { encerrada_em: { not: null } }], ideias: { some: semDecisao } },
      select: { responsavel_id: true, conteudo: { select: { id: true, titulo: true } } },
    });
    return linhas.map((l) => ({ id: l.conteudo.id, titulo: l.conteudo.titulo, responsavelId: l.responsavel_id }));
  }

  // ---------------------------------------------------------------- internos

  private async gravarCriterios(ctx: ContextoTransacao, campanhaId: Id, criterios: readonly DadosCriterio[]): Promise<void> {
    await tx(ctx).criterioCampanha.createMany({ data: criterios.map((c, ordem) => ({ empresa_id: ctx.empresaId, campanha_id: campanhaId, nome: c.nome, descricao: c.descricao, peso: c.peso, ordem })) });
  }

  private async campanhas(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<CampanhaRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const linhas = await tx(ctx).campanhaIdeia.findMany({ where: { conteudo_id: { in: [...conteudoIds] }, conteudo: { excluido_em: null } }, include: incluirCampanha });
    return linhas.map((l) => ({
      ...resumoDe(l.conteudo),
      campanhaId: l.id,
      descricaoHtml: l.conteudo.corpo_html,
      responsavel: l.responsavel,
      inicioEm: l.inicio_em,
      terminoEm: l.termino_em,
      aceitaAnonimo: l.aceita_anonimo,
      premiacao: l.premiacao,
      encerradaEm: l.encerrada_em,
      criterios: l.criterios_campanha,
      totalIdeias: l._count.ideias,
    }));
  }

  private async ideias(ctx: ContextoTransacao, where: Prisma.IdeiaWhereInput, usuarioId: Id | null): Promise<IdeiaRegistro[]> {
    const linhas = await tx(ctx).ideia.findMany({ where: { ...where, excluido_em: null }, include: incluirIdeia });
    const votos = usuarioId === null ? [] : await tx(ctx).ideiaVoto.findMany({ where: { usuario_id: usuarioId, ideia_id: { in: linhas.map((l) => l.id) } }, select: { ideia_id: true } });
    const votadas = new Set(votos.map((v) => v.ideia_id));
    return linhas.map((l) => ({
      id: l.id,
      campanha: l.campanha.conteudo,
      titulo: l.titulo,
      descricaoHtml: l.descricao_html,
      autor: l.autor,
      anonima: l.anonima,
      situacao: l.situacao,
      anexoId: l.anexo_id,
      premio: l.premio,
      tarefaId: l.tarefa_id,
      criadoEm: l.criado_em,
      totalVotos: l._count.ideia_votos,
      totalComentarios: l._count.ideia_comentarios,
      votei: votadas.has(l.id),
    }));
  }

  private comentario(l: { id: Id; autor: { id: Id; nome: string }; texto: string; criado_em: Date }): ComentarioRegistro {
    return { id: l.id, autor: l.autor, texto: l.texto, criadoEm: l.criado_em };
  }
}
