import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  StatusNewsletter,
  TipoBlocoHotsite,
  TipoEventoNewsletter,
  Visibilidade,
  type BlogDto,
  type ConfiguracaoBlocoHotsite,
  type CriarPostBlogEntrada,
  type EnviarNewsletterEntrada,
  type HotsiteDto,
  type Id,
  type ListarCanaisQuery,
  type NewsletterDto,
  type PaginacaoEntrada,
  type PostBlogDto,
  type SalvarBlogEntrada,
  type SalvarHotsiteEntrada,
  type SalvarNewsletterEntrada,
  type SalvarTvItemEntrada,
  type SalvarTvLocalEntrada,
  type SalvarTvProgramacaoEntrada,
  type TvItemDto,
  type TvLocalDto,
  type TvPlaylistResposta,
  type TvProgramacaoDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  CargaTarefa,
  ContextoTransacao,
  FilaTarefas,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  ServicoEmail,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
const iso = (d: Date): string => d.toISOString();
const isoOpt = (d: Date | null): string | null => (d ? d.toISOString() : null);
import type { FontePerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import {
  assinarTokenDispositivoTv,
  assinarTokenNewsletter,
  verificarTokenDispositivoTv,
  verificarTokenNewsletter,
} from './assinaturaNewsletter.js';
import type {
  BlogRegistro,
  HotsiteRegistro,
  NewsletterRegistro,
  PostBlogRegistro,
  RepositorioCanais,
  TvItemRegistro,
  TvLocalRegistro,
  TvProgramacaoRegistro,
} from './ports.js';

export const TAREFA_ENVIAR_NEWSLETTER = 'canais.enviar_newsletter';

const cargaEnvioNewsletterSchema = z.object({
  newsletter_id: z.number().int().positive(),
  destinatarios_ids: z.array(z.number().int().positive()).optional(),
});

const PADRAO_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const PADRAO_EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

function contemDadosPessoais(texto: string): boolean {
  return PADRAO_CPF.test(texto) || PADRAO_EMAIL.test(texto);
}

function sanitizarBlocos(
  blocos: SalvarHotsiteEntrada['blocos'],
): { tipo: TipoBlocoHotsite; ordem: number; configuracao: ConfiguracaoBlocoHotsite }[] {
  return blocos.map((b) => {
    if (b.configuracao.tipo === TipoBlocoHotsite.TEXTO) {
      return {
        tipo: b.configuracao.tipo,
        ordem: b.ordem,
        configuracao: {
          ...b.configuracao,
          html: sanitizarHtml(b.configuracao.html),
        },
      };
    }
    return {
      tipo: b.configuracao.tipo,
      ordem: b.ordem,
      configuracao: b.configuracao,
    };
  });
}

export interface DependenciasServicoCanais {
  uow: UnidadeTrabalho;
  repo: RepositorioCanais;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  fila: FilaTarefas;
  email: ServicoEmail;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  segredoAssinatura: string;
  urlPublicaApi?: string | undefined;
}

/** Canais editoriais: blogs, hotsites, newsletters e TV corporativa (RF-CAN-02..08, RN-CAN-01). */
export class ServicoCanais {
  constructor(private readonly d: DependenciasServicoCanais) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(
    ctx: ContextoTransacao,
    meta: MetadadosRequisicao,
    acao: string,
    entidade: string,
    id: Id,
  ): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private paraBlogDto(b: BlogRegistro): BlogDto {
    return {
      id: b.id,
      nome: b.nome,
      slug: b.slug,
      descricao: b.descricao,
      ativo: b.ativo,
      autores: b.autores,
      criado_em: iso(b.criadoEm),
    };
  }

  private paraPostDto(p: PostBlogRegistro): PostBlogDto {
    return {
      id: p.id,
      blog_id: p.blogId,
      titulo: p.titulo,
      resumo: p.resumo,
      corpo_html: p.corpoHtml,
      autor: p.autor,
      publicado_em: isoOpt(p.publicadoEm),
      criado_em: iso(p.criadoEm),
    };
  }

  private paraHotsiteDto(h: HotsiteRegistro): HotsiteDto {
    return {
      id: h.id,
      titulo: h.titulo,
      slug: h.slug,
      conteudo_id: h.conteudoId,
      publicado: h.publicado,
      publicado_em: isoOpt(h.publicadoEm),
      expira_em: isoOpt(h.expiraEm),
      criado_por_id: h.criadoPorId,
      blocos: h.blocos,
      criado_em: iso(h.criadoEm),
    };
  }

  private paraNewsletterDto(n: NewsletterRegistro): NewsletterDto {
    return {
      id: n.id,
      titulo: n.titulo,
      assunto: n.assunto,
      corpo_html: n.corpoHtml,
      status: n.status,
      agendada_em: isoOpt(n.agendadaEm),
      enviada_em: isoOpt(n.enviadaEm),
      criado_por_id: n.criadoPorId,
      metricas: n.metricas,
      criado_em: iso(n.criadoEm),
    };
  }

  private paraTvLocalDto(l: TvLocalRegistro): TvLocalDto {
    return {
      id: l.id,
      nome: l.nome,
      unidade_id: l.unidadeId,
      descricao: l.descricao,
      ativo: l.ativo,
      criado_em: iso(l.criadoEm),
    };
  }

  private paraTvItemDto(i: TvItemRegistro): TvItemDto {
    return {
      id: i.id,
      programacao_id: i.programacaoId,
      conteudo_id: i.conteudoId,
      anexo_id: i.anexoId,
      titulo: i.titulo,
      ordem: i.ordem,
      duracao_segundos: i.duracaoSegundos,
      inicio_em: isoOpt(i.inicioEm),
      termino_em: isoOpt(i.terminoEm),
      ativo: i.ativo,
    };
  }

  private paraTvProgramacaoDto(p: TvProgramacaoRegistro): TvProgramacaoDto {
    return {
      id: p.id,
      tv_local_id: p.tvLocalId,
      titulo: p.titulo,
      ativa: p.ativa,
      itens: p.itens.map((i) => this.paraTvItemDto(i)),
      criado_em: iso(p.criadoEm),
    };
  }

  // -------------------------------------------------------------------------
  // Blogs (RF-CAN-02)
  // -------------------------------------------------------------------------

  async criarBlog(ator: UsuarioAutenticado, entrada: SalvarBlogEntrada, meta: MetadadosRequisicao): Promise<BlogDto> {
    const b = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarBlog(ctx, {
        nome: entrada.nome,
        slug: entrada.slug,
        descricao: entrada.descricao ?? null,
        ativo: entrada.ativo,
        autoresIds: entrada.autores_ids,
      });
      await this.auditar(ctx, meta, 'canais.blog_criar', 'blogs', id);
      return (await this.d.repo.buscarBlog(ctx, id))!;
    });
    return this.paraBlogDto(b);
  }

  async atualizarBlog(ator: UsuarioAutenticado, id: Id, entrada: SalvarBlogEntrada, meta: MetadadosRequisicao): Promise<BlogDto> {
    const b = await this.executar(ator, async (ctx) => {
      const ok = await this.d.repo.atualizarBlog(ctx, id, {
        nome: entrada.nome,
        slug: entrada.slug,
        descricao: entrada.descricao ?? null,
        ativo: entrada.ativo,
        autoresIds: entrada.autores_ids,
      });
      if (!ok) throw new ErroNaoEncontrado('Blog não encontrado.');
      await this.auditar(ctx, meta, 'canais.blog_atualizar', 'blogs', id);
      return (await this.d.repo.buscarBlog(ctx, id))!;
    });
    return this.paraBlogDto(b);
  }

  async listarBlogs(ator: UsuarioAutenticado, query: ListarCanaisQuery): Promise<ResultadoPaginado<BlogDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarBlogs(ctx, query, query.termo));
    return { itens: r.itens.map((b) => this.paraBlogDto(b)), paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  async publicarPostBlog(ator: UsuarioAutenticado, blogId: Id, entrada: CriarPostBlogEntrada, meta: MetadadosRequisicao): Promise<PostBlogDto> {
    const agora = this.d.relogio.agora();
    const post = await this.executar(ator, async (ctx) => {
      const blog = await this.d.repo.buscarBlog(ctx, blogId);
      if (!blog || !blog.ativo) throw new ErroNaoEncontrado('Blog não encontrado.');
      const ehAutor = blog.autores.some((a) => a.id === ator.usuarioId);
      const ehGestor = this.d.verificador.podeNoModulo(ator, ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
      if (!ehAutor && !ehGestor) {
        throw new ErroProibido('Apenas autores cadastrados no blog ou gestores podem publicar.');
      }

      const id = await this.d.repo.criarPostBlog(ctx, {
        blogId,
        autorId: ator.usuarioId,
        titulo: entrada.titulo,
        resumo: entrada.resumo ?? null,
        corpoHtml: sanitizarHtml(entrada.corpo_html),
        categoriaId: entrada.categoria_id ?? null,
        regra: entrada.regra,
        agora,
      });
      await this.auditar(ctx, meta, 'canais.blog_post_criar', 'conteudos', id);
      return (await this.d.repo.buscarPostBlog(ctx, id))!;
    });
    return this.paraPostDto(post);
  }

  async listarPostsBlog(ator: UsuarioAutenticado, blogId: Id, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<PostBlogDto>> {
    const r = await this.executar(ator, async (ctx) => {
      const blog = await this.d.repo.buscarBlog(ctx, blogId);
      if (!blog) throw new ErroNaoEncontrado('Blog não encontrado.');
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      const pagina = await this.d.repo.listarPostsBlog(ctx, blogId, paginacao);
      const gestor = this.d.verificador.podeNoModulo(ator, ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
      const visiveis = gestor
        ? pagina.itens
        : pagina.itens.filter((p) => perfil && this.d.visibilidade.visivel(p.regra, perfil, { autorId: p.autor.id }));
      return { itens: visiveis, total: visiveis.length };
    });
    return { itens: r.itens.map((p) => this.paraPostDto(p)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  // -------------------------------------------------------------------------
  // Hotsites (RF-CAN-03)
  // -------------------------------------------------------------------------

  async criarHotsite(ator: UsuarioAutenticado, entrada: SalvarHotsiteEntrada, meta: MetadadosRequisicao): Promise<HotsiteDto> {
    const agora = this.d.relogio.agora();
    const h = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarHotsite(ctx, {
        titulo: entrada.titulo,
        slug: entrada.slug,
        publicado: entrada.publicado,
        publicadoEm: entrada.publicado ? agora : null,
        expiraEm: entrada.expira_em ? new Date(entrada.expira_em) : null,
        criadoPorId: ator.usuarioId,
        blocos: sanitizarBlocos(entrada.blocos),
      });
      await this.auditar(ctx, meta, 'canais.hotsite_criar', 'hotsites', id);
      return (await this.d.repo.buscarHotsite(ctx, id))!;
    });
    return this.paraHotsiteDto(h);
  }

  async atualizarHotsite(ator: UsuarioAutenticado, id: Id, entrada: SalvarHotsiteEntrada, meta: MetadadosRequisicao): Promise<HotsiteDto> {
    const agora = this.d.relogio.agora();
    const h = await this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarHotsite(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Hotsite não encontrado.');
      await this.d.repo.atualizarHotsite(ctx, id, {
        titulo: entrada.titulo,
        slug: entrada.slug,
        publicado: entrada.publicado,
        publicadoEm: entrada.publicado ? (atual.publicadoEm ?? agora) : null,
        expiraEm: entrada.expira_em ? new Date(entrada.expira_em) : null,
        blocos: sanitizarBlocos(entrada.blocos),
      });
      await this.auditar(ctx, meta, 'canais.hotsite_atualizar', 'hotsites', id);
      return (await this.d.repo.buscarHotsite(ctx, id))!;
    });
    return this.paraHotsiteDto(h);
  }

  async detalharHotsitePorSlug(ator: UsuarioAutenticado, slug: string): Promise<HotsiteDto> {
    const h = await this.executar(ator, async (ctx) => {
      const item = await this.d.repo.buscarHotsitePorSlug(ctx, slug);
      const gestor = this.d.verificador.podeNoModulo(ator, ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
      const agora = this.d.relogio.agora();
      const expirado = item?.expiraEm !== null && item?.expiraEm !== undefined && item.expiraEm.getTime() < agora.getTime();
      if (!item || (!gestor && (!item.publicado || expirado))) {
        throw new ErroNaoEncontrado('Hotsite não encontrado.');
      }
      return item;
    });
    return this.paraHotsiteDto(h);
  }

  async listarHotsites(ator: UsuarioAutenticado, query: ListarCanaisQuery): Promise<ResultadoPaginado<HotsiteDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarHotsites(ctx, query, query.termo));
    return { itens: r.itens.map((h) => this.paraHotsiteDto(h)), paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  // -------------------------------------------------------------------------
  // Newsletters (RF-CAN-04 / RF-CAN-05)
  // -------------------------------------------------------------------------

  async criarNewsletter(ator: UsuarioAutenticado, entrada: SalvarNewsletterEntrada, meta: MetadadosRequisicao): Promise<NewsletterDto> {
    const agendadaEm = entrada.agendada_em ? new Date(entrada.agendada_em) : null;
    const status = agendadaEm ? StatusNewsletter.AGENDADA : StatusNewsletter.RASCUNHO;
    const n = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarNewsletter(ctx, {
        titulo: entrada.titulo,
        assunto: entrada.assunto,
        corpoHtml: sanitizarHtml(entrada.corpo_html),
        status,
        agendadaEm,
        criadoPorId: ator.usuarioId,
      });
      if (agendadaEm) {
        await this.d.fila.enfileirar(ctx, {
          tipo: TAREFA_ENVIAR_NEWSLETTER,
          carga: {
            newsletter_id: id,
            ...(entrada.destinatarios_ids ? { destinatarios_ids: entrada.destinatarios_ids } : {}),
          },
          executarEm: agendadaEm,
        });
      }
      await this.auditar(ctx, meta, 'canais.newsletter_criar', 'newsletters', id);
      return (await this.d.repo.buscarNewsletter(ctx, id))!;
    });
    return this.paraNewsletterDto(n);
  }

  async enviarNewsletterAgora(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: EnviarNewsletterEntrada,
    meta: MetadadosRequisicao,
  ): Promise<NewsletterDto> {
    const n = await this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarNewsletter(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Newsletter não encontrada.');
      if (atual.status === StatusNewsletter.ENVIADA || atual.status === StatusNewsletter.CANCELADA) {
        throw new ErroConflito('Newsletter já foi encerrada.');
      }
      await this.d.repo.atualizarStatusNewsletter(ctx, id, StatusNewsletter.ENVIANDO);
      await this.d.fila.enfileirar(ctx, {
        tipo: TAREFA_ENVIAR_NEWSLETTER,
        carga: {
          newsletter_id: id,
          ...(entrada.destinatarios_ids ? { destinatarios_ids: entrada.destinatarios_ids } : {}),
        },
      });
      await this.auditar(ctx, meta, 'canais.newsletter_enviar', 'newsletters', id);
      return (await this.d.repo.buscarNewsletter(ctx, id))!;
    });
    return this.paraNewsletterDto(n);
  }

  async listarNewsletters(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<NewsletterDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarNewsletters(ctx, paginacao));
    return { itens: r.itens.map((n) => this.paraNewsletterDto(n)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async detalharNewsletter(ator: UsuarioAutenticado, id: Id): Promise<NewsletterDto> {
    const n = await this.executar(ator, async (ctx) => {
      const item = await this.d.repo.buscarNewsletter(ctx, id);
      if (!item) throw new ErroNaoEncontrado('Newsletter não encontrada.');
      return item;
    });
    return this.paraNewsletterDto(n);
  }

  /** Worker da fila: dispara os e-mails com pixel de abertura e links assinados. */
  async processarEnvioNewsletter(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    const parsed = cargaEnvioNewsletterSchema.safeParse(carga);
    if (!parsed.success) return;
    const { newsletter_id: id, destinatarios_ids: destinatariosIds } = parsed.data;
    const newsletter = await this.d.repo.buscarNewsletter(ctx, id);
    if (!newsletter || newsletter.status === StatusNewsletter.CANCELADA) return;

    await this.d.repo.atualizarStatusNewsletter(ctx, id, StatusNewsletter.ENVIANDO);
    const destinatarios = await this.d.repo.prepararEnviosNewsletter(ctx, id, destinatariosIds);
    const baseApi = (this.d.urlPublicaApi ?? '').replace(/\/+$/, '');

    for (const dest of destinatarios) {
      const tokenAbertura = assinarTokenNewsletter(
        { empresaId: ctx.empresaId, newsletterId: id, envioId: dest.envioId },
        this.d.segredoAssinatura,
      );
      const pixel = baseApi
        ? `<img src="${baseApi}/api/v1/publico/canais/newsletters/abertura?token=${encodeURIComponent(tokenAbertura)}" width="1" height="1" alt="" />`
        : '';
      const htmlComRastreio = this.reescreverLinksNewsletter(newsletter.corpoHtml, ctx.empresaId, id, dest.envioId, baseApi) + pixel;

      try {
        await this.d.email.enviar({
          para: [dest.email],
          assunto: newsletter.assunto,
          html: htmlComRastreio,
          texto: newsletter.assunto,
        });
        await this.d.repo.marcarEnvioNewsletter(ctx, dest.envioId, this.d.relogio.agora(), null);
      } catch (err) {
        const motivo = err instanceof Error ? err.message.slice(0, 280) : 'Falha no envio';
        await this.d.repo.marcarEnvioNewsletter(ctx, dest.envioId, null, motivo);
      }
    }

    await this.d.repo.atualizarStatusNewsletter(ctx, id, StatusNewsletter.ENVIADA, this.d.relogio.agora());
  }

  private reescreverLinksNewsletter(html: string, empresaId: Id, newsletterId: Id, envioId: Id, baseApi: string): string {
    if (!baseApi) return html;
    return html.replace(/href="(https?:\/\/[^"]+)"/gi, (_m, url: string) => {
      const token = assinarTokenNewsletter({ empresaId, newsletterId, envioId, urlDestino: url }, this.d.segredoAssinatura);
      return `href="${baseApi}/api/v1/publico/canais/newsletters/clique?token=${encodeURIComponent(token)}&url=${encodeURIComponent(url)}"`;
    });
  }

  async registrarAberturaPixel(token: string): Promise<boolean> {
    const dados = verificarTokenNewsletter(token, this.d.segredoAssinatura);
    if (!dados) return false;
    return this.d.uow.executar(dados.empresaId, (ctx) =>
      this.d.repo.registrarEventoNewsletter(ctx, dados.newsletterId, dados.envioId, TipoEventoNewsletter.ABERTURA, null, this.d.relogio.agora()),
    );
  }

  async resolverRedirectClique(token: string, urlDestino: string): Promise<string> {
    const dados = verificarTokenNewsletter(token, this.d.segredoAssinatura, urlDestino);
    if (!dados) throw new ErroValidacao('Link de rastreamento inválido ou expirado.');
    await this.d.uow.executar(dados.empresaId, (ctx) =>
      this.d.repo.registrarEventoNewsletter(
        ctx,
        dados.newsletterId,
        dados.envioId,
        TipoEventoNewsletter.CLIQUE,
        urlDestino,
        this.d.relogio.agora(),
      ),
    );
    return urlDestino;
  }

  // -------------------------------------------------------------------------
  // TV Corporativa (RF-CAN-06 / RF-CAN-07 / RF-CAN-08 / RN-CAN-01)
  // -------------------------------------------------------------------------

  async criarTvLocal(ator: UsuarioAutenticado, entrada: SalvarTvLocalEntrada, meta: MetadadosRequisicao): Promise<TvLocalDto> {
    const l = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarTvLocal(ctx, {
        nome: entrada.nome,
        unidadeId: entrada.unidade_id ?? null,
        descricao: entrada.descricao ?? null,
        ativo: entrada.ativo,
      });
      await this.auditar(ctx, meta, 'canais.tv_local_criar', 'tv_locais', id);
      return (await this.d.repo.buscarTvLocal(ctx, id))!;
    });
    return this.paraTvLocalDto(l);
  }

  async listarTvLocais(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<TvLocalDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarTvLocais(ctx, paginacao));
    return { itens: r.itens.map((l) => this.paraTvLocalDto(l)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async criarTvProgramacao(ator: UsuarioAutenticado, entrada: SalvarTvProgramacaoEntrada, meta: MetadadosRequisicao): Promise<TvProgramacaoDto> {
    const p = await this.executar(ator, async (ctx) => {
      const local = await this.d.repo.buscarTvLocal(ctx, entrada.tv_local_id);
      if (!local) throw new ErroNaoEncontrado('Local de TV não encontrado.');
      const id = await this.d.repo.criarTvProgramacao(ctx, {
        tvLocalId: entrada.tv_local_id,
        titulo: entrada.titulo,
        ativa: entrada.ativa,
      });
      await this.auditar(ctx, meta, 'canais.tv_programacao_criar', 'tv_programacoes', id);
      return (await this.d.repo.buscarTvProgramacao(ctx, id))!;
    });
    return this.paraTvProgramacaoDto(p);
  }

  async listarTvProgramacoes(ator: UsuarioAutenticado, tvLocalId: Id | undefined, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<TvProgramacaoDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarTvProgramacoes(ctx, tvLocalId, paginacao));
    return { itens: r.itens.map((p) => this.paraTvProgramacaoDto(p)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async adicionarTvItem(ator: UsuarioAutenticado, entrada: SalvarTvItemEntrada, meta: MetadadosRequisicao): Promise<TvItemDto> {
    if (contemDadosPessoais(entrada.titulo)) {
      throw new ErroProibido('RN-CAN-01: item com dados pessoais não pode ser exibido na TV corporativa.');
    }

    const item = await this.executar(ator, async (ctx) => {
      const prog = await this.d.repo.buscarTvProgramacao(ctx, entrada.programacao_id);
      if (!prog) throw new ErroNaoEncontrado('Programação de TV não encontrada.');

      if (entrada.conteudo_id) {
        const conteudo = await this.d.repo.buscarConteudoParaTv(ctx, entrada.conteudo_id);
        if (!conteudo) throw new ErroNaoEncontrado('Conteúdo não encontrado.');
        if (conteudo.visibilidade !== Visibilidade.PUBLICO) {
          throw new ErroProibido('RN-CAN-01: conteúdo privado ou segmentado não pode ser incluído na TV corporativa.');
        }
        const textoCompleto = [conteudo.titulo, conteudo.resumo ?? '', conteudo.corpoHtml ?? ''].join(' ');
        if (contemDadosPessoais(textoCompleto)) {
          throw new ErroProibido('RN-CAN-01: conteúdo com dados pessoais não pode ser incluído na TV corporativa.');
        }
      }

      const id = await this.d.repo.criarTvItem(ctx, {
        programacaoId: entrada.programacao_id,
        conteudoId: entrada.conteudo_id ?? null,
        anexoId: entrada.anexo_id ?? null,
        titulo: entrada.titulo,
        ordem: entrada.ordem,
        duracaoSegundos: entrada.duracao_segundos,
        inicioEm: entrada.inicio_em ? new Date(entrada.inicio_em) : null,
        terminoEm: entrada.termino_em ? new Date(entrada.termino_em) : null,
        ativo: entrada.ativo,
      });
      await this.auditar(ctx, meta, 'canais.tv_item_criar', 'tv_itens', id);
      const progAtualizada = (await this.d.repo.buscarTvProgramacao(ctx, entrada.programacao_id))!;
      return progAtualizada.itens.find((i) => i.id === id)!;
    });

    return this.paraTvItemDto(item);
  }

  async emitirTokenDispositivoTv(ator: UsuarioAutenticado, tvLocalId: Id): Promise<{ token: string }> {
    await this.executar(ator, async (ctx) => {
      const local = await this.d.repo.buscarTvLocal(ctx, tvLocalId);
      if (!local || !local.ativo) throw new ErroNaoEncontrado('Local de TV não encontrado.');
    });
    return { token: assinarTokenDispositivoTv(ator.empresaId, tvLocalId, this.d.segredoAssinatura) };
  }

  async obterPlaylistTvPorToken(token: string): Promise<TvPlaylistResposta> {
    const dados = verificarTokenDispositivoTv(token, this.d.segredoAssinatura);
    if (!dados) throw new ErroNaoEncontrado('Playlist não encontrada.');
    const agora = this.d.relogio.agora();

    return this.d.uow.executar(dados.empresaId, async (ctx) => {
      const local = await this.d.repo.buscarTvLocal(ctx, dados.tvLocalId);
      if (!local || !local.ativo) throw new ErroNaoEncontrado('Local de TV não encontrado.');
      const itens = await this.d.repo.listarItensAtivosPlaylist(ctx, dados.tvLocalId, agora);
      return {
        local: this.paraTvLocalDto(local),
        gerado_em: iso(agora),
        itens: itens.map((i) => this.paraTvItemDto(i)),
      };
    });
  }
}
