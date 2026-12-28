import {
  SituacaoUsuario,
  StatusNewsletter,
  StatusPublicacao,
  TipoBlocoHotsite,
  TipoConteudo,
  TipoEventoNewsletter,
  type ConfiguracaoBlocoHotsite,
  type Id,
  type PaginacaoEntrada,
  type RegraVisibilidade,
  type Visibilidade,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  BlogRegistro,
  ConteudoCandidatoTv,
  DadosBlog,
  DadosHotsite,
  DadosNewsletter,
  DadosPostBlog,
  DadosTvItem,
  HotsiteRegistro,
  NewsletterDestinatario,
  NewsletterRegistro,
  PostBlogRegistro,
  RepositorioCanais,
  TvItemRegistro,
  TvLocalRegistro,
  TvProgramacaoRegistro,
} from './ports.js';

function paraJsonInput(valor: ConfiguracaoBlocoHotsite): Prisma.InputJsonValue {
  return valor as unknown as Prisma.InputJsonValue;
}

export class RepositorioCanaisPrisma implements RepositorioCanais {
  async criarBlog(ctx: ContextoTransacao, dados: DadosBlog): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const b = await tx.blog.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        slug: dados.slug,
        descricao: dados.descricao,
        ativo: dados.ativo,
        autores: {
          create: dados.autoresIds.map((usuarioId) => ({ empresa_id: ctx.empresaId, usuario_id: usuarioId })),
        },
      },
      select: { id: true },
    });
    return b.id;
  }

  async atualizarBlog(ctx: ContextoTransacao, id: Id, dados: DadosBlog): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const atual = await tx.blog.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null }, select: { id: true } });
    if (!atual) return false;

    await tx.blog.update({
      where: { id },
      data: { nome: dados.nome, slug: dados.slug, descricao: dados.descricao, ativo: dados.ativo },
    });
    await tx.blogAutor.deleteMany({ where: { empresa_id: ctx.empresaId, blog_id: id } });
    await tx.blogAutor.createMany({
      data: dados.autoresIds.map((usuarioId) => ({ empresa_id: ctx.empresaId, blog_id: id, usuario_id: usuarioId })),
    });
    return true;
  }

  async buscarBlog(ctx: ContextoTransacao, id: Id): Promise<BlogRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const b = await tx.blog.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { autores: { include: { usuario: { select: { id: true, nome: true } } } } },
    });
    if (!b) return null;
    return {
      id: b.id,
      nome: b.nome,
      slug: b.slug,
      descricao: b.descricao,
      ativo: b.ativo,
      autores: b.autores.map((a) => ({ id: a.usuario.id, nome: a.usuario.nome })),
      criadoEm: b.criado_em,
    };
  }

  async listarBlogs(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<BlogRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      ...(termo ? { nome: { contains: termo, mode: 'insensitive' as const } } : {}),
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.blog.findMany({
        where,
        skip,
        take,
        orderBy: { nome: 'asc' },
        include: { autores: { include: { usuario: { select: { id: true, nome: true } } } } },
      }),
      tx.blog.count({ where }),
    ]);
    return {
      itens: linhas.map((b) => ({
        id: b.id,
        nome: b.nome,
        slug: b.slug,
        descricao: b.descricao,
        ativo: b.ativo,
        autores: b.autores.map((a) => ({ id: a.usuario.id, nome: a.usuario.nome })),
        criadoEm: b.criado_em,
      })),
      total,
    };
  }

  async criarPostBlog(ctx: ContextoTransacao, dados: DadosPostBlog): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.conteudo.create({
      data: {
        empresa_id: ctx.empresaId,
        tipo: TipoConteudo.BLOG_POST,
        blog_id: dados.blogId,
        autor_id: dados.autorId,
        titulo: dados.titulo,
        resumo: dados.resumo,
        corpo_html: dados.corpoHtml,
        categoria_id: dados.categoriaId,
        visibilidade: dados.regra.visibilidade,
        status: StatusPublicacao.PUBLICADO,
        publicado_em: dados.agora,
      },
      select: { id: true },
    });
    if (dados.regra.criterios.length > 0) {
      await tx.regraVisibilidade.createMany({
        data: dados.regra.criterios.flatMap((cr) =>
          cr.ids.map((alvoId) => ({
            empresa_id: ctx.empresaId,
            recurso_tipo: TipoConteudo.BLOG_POST,
            recurso_id: c.id,
            criterio: cr.criterio,
            valor_id: alvoId,
          })),
        ),
      });
    }
    return c.id;
  }

  async buscarPostBlog(ctx: ContextoTransacao, postId: Id): Promise<PostBlogRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.conteudo.findFirst({
      where: { id: postId, empresa_id: ctx.empresaId, tipo: TipoConteudo.BLOG_POST, excluido_em: null },
      include: {
        autor: { select: { id: true, nome: true } },
      },
    });
    if (!c || c.blog_id === null) return null;
    const regras = await tx.regraVisibilidade.findMany({
      where: { empresa_id: ctx.empresaId, recurso_tipo: TipoConteudo.BLOG_POST, recurso_id: c.id },
      select: { criterio: true, valor_id: true },
    });
    return {
      id: c.id,
      blogId: c.blog_id,
      titulo: c.titulo,
      resumo: c.resumo,
      corpoHtml: c.corpo_html,
      autor: { id: c.autor.id, nome: c.autor.nome },
      regra: agruparRegra(c.visibilidade as Visibilidade, regras),
      publicadoEm: c.publicado_em,
      criadoEm: c.criado_em,
    };
  }

  async listarPostsBlog(ctx: ContextoTransacao, blogId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<PostBlogRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = { empresa_id: ctx.empresaId, blog_id: blogId, tipo: TipoConteudo.BLOG_POST, excluido_em: null };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.conteudo.findMany({
        where,
        skip,
        take,
        orderBy: { publicado_em: 'desc' },
        include: {
          autor: { select: { id: true, nome: true } },
        },
      }),
      tx.conteudo.count({ where }),
    ]);
    const regras = linhas.length
      ? await tx.regraVisibilidade.findMany({
          where: { empresa_id: ctx.empresaId, recurso_tipo: TipoConteudo.BLOG_POST, recurso_id: { in: linhas.map((l) => l.id) } },
          select: { recurso_id: true, criterio: true, valor_id: true },
        })
      : [];
    return {
      itens: linhas.map((c) => ({
        id: c.id,
        blogId: c.blog_id ?? blogId,
        titulo: c.titulo,
        resumo: c.resumo,
        corpoHtml: c.corpo_html,
        autor: { id: c.autor.id, nome: c.autor.nome },
        regra: agruparRegra(
          c.visibilidade as Visibilidade,
          regras.filter((r) => r.recurso_id === c.id),
        ),
        publicadoEm: c.publicado_em,
        criadoEm: c.criado_em,
      })),
      total,
    };
  }

  async criarHotsite(ctx: ContextoTransacao, dados: DadosHotsite): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const h = await tx.hotsite.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        slug: dados.slug,
        publicado: dados.publicado,
        publicado_em: dados.publicadoEm,
        expira_em: dados.expiraEm,
        criado_por_id: dados.criadoPorId,
        blocos: {
          create: dados.blocos.map((b) => ({
            empresa_id: ctx.empresaId,
            tipo: b.tipo,
            ordem: b.ordem,
            configuracao: paraJsonInput(b.configuracao),
          })),
        },
      },
      select: { id: true },
    });
    return h.id;
  }

  async atualizarHotsite(ctx: ContextoTransacao, id: Id, dados: Omit<DadosHotsite, 'criadoPorId'>): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const atual = await tx.hotsite.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null }, select: { id: true } });
    if (!atual) return false;
    await tx.hotsite.update({
      where: { id },
      data: {
        titulo: dados.titulo,
        slug: dados.slug,
        publicado: dados.publicado,
        publicado_em: dados.publicadoEm,
        expira_em: dados.expiraEm,
      },
    });
    await tx.hotsiteBloco.deleteMany({ where: { empresa_id: ctx.empresaId, hotsite_id: id } });
    if (dados.blocos.length > 0) {
      await tx.hotsiteBloco.createMany({
        data: dados.blocos.map((b) => ({
          empresa_id: ctx.empresaId,
          hotsite_id: id,
          tipo: b.tipo,
          ordem: b.ordem,
          configuracao: paraJsonInput(b.configuracao),
        })),
      });
    }
    return true;
  }

  async buscarHotsite(ctx: ContextoTransacao, id: Id): Promise<HotsiteRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const h = await tx.hotsite.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { blocos: { orderBy: { ordem: 'asc' } } },
    });
    return h ? mapearHotsite(h) : null;
  }

  async buscarHotsitePorSlug(ctx: ContextoTransacao, slug: string): Promise<HotsiteRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const h = await tx.hotsite.findFirst({
      where: { slug, empresa_id: ctx.empresaId, excluido_em: null },
      include: { blocos: { orderBy: { ordem: 'asc' } } },
    });
    return h ? mapearHotsite(h) : null;
  }

  async listarHotsites(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<HotsiteRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = {
      empresa_id: ctx.empresaId,
      excluido_em: null,
      ...(termo ? { titulo: { contains: termo, mode: 'insensitive' as const } } : {}),
    };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.hotsite.findMany({ where, skip, take, orderBy: { criado_em: 'desc' }, include: { blocos: { orderBy: { ordem: 'asc' } } } }),
      tx.hotsite.count({ where }),
    ]);
    return { itens: linhas.map(mapearHotsite), total };
  }

  async criarNewsletter(ctx: ContextoTransacao, dados: DadosNewsletter): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const n = await tx.newsletter.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        assunto: dados.assunto,
        corpo_html: dados.corpoHtml,
        status: dados.status,
        agendada_em: dados.agendadaEm,
        criado_por_id: dados.criadoPorId,
      },
      select: { id: true },
    });
    return n.id;
  }

  async atualizarNewsletter(ctx: ContextoTransacao, id: Id, dados: Omit<DadosNewsletter, 'criadoPorId'>): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.newsletter.updateMany({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      data: {
        titulo: dados.titulo,
        assunto: dados.assunto,
        corpo_html: dados.corpoHtml,
        status: dados.status,
        agendada_em: dados.agendadaEm,
      },
    });
    return r.count > 0;
  }

  async buscarNewsletter(ctx: ContextoTransacao, id: Id): Promise<NewsletterRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const n = await tx.newsletter.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null } });
    if (!n) return null;
    const metricas = await this.carregarMetricasNewsletter(ctx, id);
    return {
      id: n.id,
      titulo: n.titulo,
      assunto: n.assunto,
      corpoHtml: n.corpo_html,
      status: n.status as StatusNewsletter,
      agendadaEm: n.agendada_em,
      enviadaEm: n.enviada_em,
      criadoPorId: n.criado_por_id,
      metricas,
      criadoEm: n.criado_em,
    };
  }

  async listarNewsletters(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<NewsletterRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = { empresa_id: ctx.empresaId, excluido_em: null };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.newsletter.findMany({ where, skip, take, orderBy: { criado_em: 'desc' } }),
      tx.newsletter.count({ where }),
    ]);
    const itens = await Promise.all(
      linhas.map(async (n) => ({
        id: n.id,
        titulo: n.titulo,
        assunto: n.assunto,
        corpoHtml: n.corpo_html,
        status: n.status as StatusNewsletter,
        agendadaEm: n.agendada_em,
        enviadaEm: n.enviada_em,
        criadoPorId: n.criado_por_id,
        metricas: await this.carregarMetricasNewsletter(ctx, n.id),
        criadoEm: n.criado_em,
      })),
    );
    return { itens, total };
  }

  private async carregarMetricasNewsletter(ctx: ContextoTransacao, newsletterId: Id) {
    const tx = obterClienteTransacao(ctx);
    const [totalEnvios, enviados, falhas, aberturas, cliques] = await Promise.all([
      tx.newsletterEnvio.count({ where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId } }),
      tx.newsletterEnvio.count({ where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, enviado_em: { not: null } } }),
      tx.newsletterEnvio.count({ where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, falha: { not: null } } }),
      tx.newsletterEvento.count({ where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, tipo: TipoEventoNewsletter.ABERTURA } }),
      tx.newsletterEvento.count({ where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, tipo: TipoEventoNewsletter.CLIQUE } }),
    ]);
    return { total_envios: totalEnvios, enviados, falhas, aberturas, cliques };
  }

  async atualizarStatusNewsletter(ctx: ContextoTransacao, id: Id, status: StatusNewsletter, enviadaEm?: Date): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.newsletter.updateMany({
      where: { id, empresa_id: ctx.empresaId },
      data: { status, ...(enviadaEm ? { enviada_em: enviadaEm } : {}) },
    });
  }

  async prepararEnviosNewsletter(ctx: ContextoTransacao, newsletterId: Id, usuariosIds?: readonly Id[]): Promise<NewsletterDestinatario[]> {
    const tx = obterClienteTransacao(ctx);
    const usuarios = await tx.usuario.findMany({
      where: {
        empresa_id: ctx.empresaId,
        situacao: SituacaoUsuario.ATIVO,
        desligado_em: null,
        ...(usuariosIds && usuariosIds.length > 0 ? { id: { in: [...usuariosIds] } } : {}),
      },
      select: { id: true, nome: true, email: true },
    });
    const resultado: NewsletterDestinatario[] = [];
    for (const u of usuarios) {
      const existente = await tx.newsletterEnvio.findFirst({
        where: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, usuario_id: u.id },
        select: { id: true },
      });
      const envio =
        existente ??
        (await tx.newsletterEnvio.create({
          data: { empresa_id: ctx.empresaId, newsletter_id: newsletterId, usuario_id: u.id },
          select: { id: true },
        }));
      resultado.push({ envioId: envio.id, usuarioId: u.id, email: u.email, nome: u.nome });
    }
    return resultado;
  }

  async marcarEnvioNewsletter(ctx: ContextoTransacao, envioId: Id, enviadoEm: Date | null, falha: string | null): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    await tx.newsletterEnvio.updateMany({
      where: { id: envioId, empresa_id: ctx.empresaId },
      data: { enviado_em: enviadoEm, falha },
    });
  }

  async registrarEventoNewsletter(
    ctx: ContextoTransacao,
    newsletterId: Id,
    envioId: Id,
    tipo: TipoEventoNewsletter,
    urlDestino: string | null,
    agora: Date,
  ): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const envio = await tx.newsletterEnvio.findFirst({
      where: { id: envioId, empresa_id: ctx.empresaId, newsletter_id: newsletterId },
      select: { id: true },
    });
    if (!envio) return false;
    await tx.newsletterEvento.create({
      data: {
        empresa_id: ctx.empresaId,
        newsletter_id: newsletterId,
        envio_id: envioId,
        tipo,
        url_destino: urlDestino,
        ocorrido_em: agora,
      },
    });
    return true;
  }

  async criarTvLocal(ctx: ContextoTransacao, dados: { nome: string; unidadeId: Id | null; descricao: string | null; ativo: boolean }): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const l = await tx.tvLocal.create({
      data: { empresa_id: ctx.empresaId, nome: dados.nome, unidade_id: dados.unidadeId, descricao: dados.descricao, ativo: dados.ativo },
      select: { id: true },
    });
    return l.id;
  }

  async buscarTvLocal(ctx: ContextoTransacao, id: Id): Promise<TvLocalRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const l = await tx.tvLocal.findFirst({ where: { id, empresa_id: ctx.empresaId, excluido_em: null } });
    if (!l) return null;
    return { id: l.id, nome: l.nome, unidadeId: l.unidade_id, descricao: l.descricao, ativo: l.ativo, criadoEm: l.criado_em };
  }

  async listarTvLocais(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvLocalRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = { empresa_id: ctx.empresaId, excluido_em: null };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.tvLocal.findMany({ where, skip, take, orderBy: { nome: 'asc' } }),
      tx.tvLocal.count({ where }),
    ]);
    return {
      itens: linhas.map((l) => ({
        id: l.id,
        nome: l.nome,
        unidadeId: l.unidade_id,
        descricao: l.descricao,
        ativo: l.ativo,
        criadoEm: l.criado_em,
      })),
      total,
    };
  }

  async criarTvProgramacao(ctx: ContextoTransacao, dados: { tvLocalId: Id; titulo: string; ativa: boolean }): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const p = await tx.tvProgramacao.create({
      data: { empresa_id: ctx.empresaId, tv_local_id: dados.tvLocalId, titulo: dados.titulo, ativa: dados.ativa },
      select: { id: true },
    });
    return p.id;
  }

  async buscarTvProgramacao(ctx: ContextoTransacao, id: Id): Promise<TvProgramacaoRegistro | null> {
    const tx = obterClienteTransacao(ctx);
    const p = await tx.tvProgramacao.findFirst({
      where: { id, empresa_id: ctx.empresaId, excluido_em: null },
      include: { itens: { orderBy: { ordem: 'asc' } } },
    });
    if (!p) return null;
    return mapearProgramacao(p);
  }

  async listarTvProgramacoes(ctx: ContextoTransacao, tvLocalId: Id | undefined, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvProgramacaoRegistro>> {
    const tx = obterClienteTransacao(ctx);
    const where = { empresa_id: ctx.empresaId, excluido_em: null, ...(tvLocalId ? { tv_local_id: tvLocalId } : {}) };
    const skip = deslocamento(paginacao);
    const take = paginacao.por_pagina;
    const [linhas, total] = await Promise.all([
      tx.tvProgramacao.findMany({ where, skip, take, orderBy: { criado_em: 'desc' }, include: { itens: { orderBy: { ordem: 'asc' } } } }),
      tx.tvProgramacao.count({ where }),
    ]);
    return { itens: linhas.map(mapearProgramacao), total };
  }

  async criarTvItem(ctx: ContextoTransacao, dados: DadosTvItem): Promise<Id> {
    const tx = obterClienteTransacao(ctx);
    const item = await tx.tvItem.create({
      data: {
        empresa_id: ctx.empresaId,
        programacao_id: dados.programacaoId,
        conteudo_id: dados.conteudoId,
        anexo_id: dados.anexoId,
        titulo: dados.titulo,
        ordem: dados.ordem,
        duracao_segundos: dados.duracaoSegundos,
        inicio_em: dados.inicioEm,
        termino_em: dados.terminoEm,
        ativo: dados.ativo,
      },
      select: { id: true },
    });
    return item.id;
  }

  async buscarConteudoParaTv(ctx: ContextoTransacao, conteudoId: Id): Promise<ConteudoCandidatoTv | null> {
    const tx = obterClienteTransacao(ctx);
    const c = await tx.conteudo.findFirst({
      where: { id: conteudoId, empresa_id: ctx.empresaId, excluido_em: null },
      select: { id: true, titulo: true, resumo: true, corpo_html: true, visibilidade: true },
    });
    if (!c) return null;
    return { id: c.id, titulo: c.titulo, resumo: c.resumo, corpoHtml: c.corpo_html, visibilidade: c.visibilidade };
  }

  async listarItensAtivosPlaylist(ctx: ContextoTransacao, tvLocalId: Id, agora: Date): Promise<TvItemRegistro[]> {
    const tx = obterClienteTransacao(ctx);
    const itens = await tx.tvItem.findMany({
      where: {
        empresa_id: ctx.empresaId,
        ativo: true,
        programacao: { tv_local_id: tvLocalId, ativa: true, excluido_em: null },
        AND: [
          { OR: [{ inicio_em: null }, { inicio_em: { lte: agora } }] },
          { OR: [{ termino_em: null }, { termino_em: { gte: agora } }] },
        ],
      },
      orderBy: { ordem: 'asc' },
    });
    return itens.map(mapearTvItem);
  }
}

function agruparRegra(visibilidade: Visibilidade, linhas: { criterio: string; valor_id: number }[]): RegraVisibilidade {
  const mapa = new Map<string, number[]>();
  for (const l of linhas) {
    const arr = mapa.get(l.criterio) ?? [];
    arr.push(l.valor_id);
    mapa.set(l.criterio, arr);
  }
  return {
    visibilidade,
    criterios: [...mapa.entries()].map(([criterio, ids]) => ({
      criterio: criterio as RegraVisibilidade['criterios'][number]['criterio'],
      ids,
    })),
  };
}

function mapearHotsite(h: {
  id: number;
  titulo: string;
  slug: string;
  conteudo_id: number | null;
  publicado: boolean;
  publicado_em: Date | null;
  expira_em: Date | null;
  criado_por_id: number;
  criado_em: Date;
  blocos: { id: number; tipo: string; ordem: number; configuracao: unknown }[];
}): HotsiteRegistro {
  return {
    id: h.id,
    titulo: h.titulo,
    slug: h.slug,
    conteudoId: h.conteudo_id,
    publicado: h.publicado,
    publicadoEm: h.publicado_em,
    expiraEm: h.expira_em,
    criadoPorId: h.criado_por_id,
    blocos: h.blocos.map((b) => ({
      id: b.id,
      tipo: b.tipo as TipoBlocoHotsite,
      ordem: b.ordem,
      configuracao: b.configuracao as ConfiguracaoBlocoHotsite,
    })),
    criadoEm: h.criado_em,
  };
}

function mapearTvItem(i: {
  id: number;
  programacao_id: number;
  conteudo_id: number | null;
  anexo_id: number | null;
  titulo: string;
  ordem: number;
  duracao_segundos: number;
  inicio_em: Date | null;
  termino_em: Date | null;
  ativo: boolean;
}): TvItemRegistro {
  return {
    id: i.id,
    programacaoId: i.programacao_id,
    conteudoId: i.conteudo_id,
    anexoId: i.anexo_id,
    titulo: i.titulo,
    ordem: i.ordem,
    duracaoSegundos: i.duracao_segundos,
    inicioEm: i.inicio_em,
    terminoEm: i.termino_em,
    ativo: i.ativo,
  };
}

function mapearProgramacao(p: {
  id: number;
  tv_local_id: number;
  titulo: string;
  ativa: boolean;
  criado_em: Date;
  itens: Parameters<typeof mapearTvItem>[0][];
}): TvProgramacaoRegistro {
  return {
    id: p.id,
    tvLocalId: p.tv_local_id,
    titulo: p.titulo,
    ativa: p.ativa,
    itens: p.itens.map(mapearTvItem),
    criadoEm: p.criado_em,
  };
}
