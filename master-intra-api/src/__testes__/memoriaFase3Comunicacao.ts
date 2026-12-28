import {
  calcularPaginacaoMeta,
  ModeracaoPublicacao,
  PapelComunidade,
  SituacaoUsuario,
  StatusAntivirus,
  StatusMembroComunidade,
  StatusNewsletter,
  TipoComunidade,
  TipoConteudo,
  TipoConversa,
  TipoEventoNewsletter,
  type ConfiguracaoBlocoHotsite,
  type Id,
  type PaginacaoEntrada,
  type RegraVisibilidade,
  type TipoBlocoHotsite,
  type Visibilidade,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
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
} from '../modulos/canais/ports.js';
import type {
  ConversaRegistro,
  MensagemRegistro,
  NovaConversa,
  NovaMensagem,
  NovaReuniaoOnline,
  RepositorioChat,
  ReuniaoOnlineRegistro,
} from '../modulos/chat/ports.js';
import type {
  ClassificadoRegistro,
  ComunidadeMembroRegistro,
  ComunidadeRegistro,
  PendenciaComunidade,
  ReconhecimentoRegistro,
  RepositorioEngajamento,
  SeloPerfilRegistro,
  StoryRegistro,
  TipoRecursoEngajamento,
} from '../modulos/engajamento/ports.js';
import type { BancoMemoria } from './memoria.js';
import type { DadosWave04 } from './memoriaWave04.js';

interface ConversaMem {
  id: Id;
  empresaId: Id;
  tipo: TipoConversa;
  titulo: string | null;
  criadoPorId: Id;
  participantes: { usuarioId: Id; admin: boolean; entrouEm: Date; saiuEm: Date | null }[];
  criadoEm: Date;
}

interface MensagemMem {
  id: Id;
  empresaId: Id;
  conversaId: Id;
  autorId: Id;
  conteudoTexto: string | null;
  respostaAId: Id | null;
  anexoId: Id | null;
  removidaEm: Date | null;
  recibos: { usuarioId: Id; entregueEm: Date | null; lidaEm: Date | null }[];
  criadoEm: Date;
}

interface ReuniaoMem {
  id: Id;
  empresaId: Id;
  conversaId: Id | null;
  agendaEventoId: Id | null;
  criadoPorId: Id;
  titulo: string;
  provedor: string;
  urlExterna: string;
  inicioEm: Date;
  terminoEm: Date | null;
  criadoEm: Date;
}

export class DadosFase3Comunicacao {
  seq = 1;
  conversas: ConversaMem[] = [];
  mensagens: MensagemMem[] = [];
  reunioes: ReuniaoMem[] = [];

  blogs: (BlogRegistro & { empresaId: Id; autoresIds: Id[] })[] = [];
  postsBlog: (PostBlogRegistro & { empresaId: Id })[] = [];
  hotsites: (HotsiteRegistro & { empresaId: Id })[] = [];
  newsletters: (NewsletterRegistro & { empresaId: Id })[] = [];
  newsletterEnvios: { id: Id; empresaId: Id; newsletterId: Id; usuarioId: Id; enviadoEm: Date | null; falha: string | null }[] = [];
  newsletterEventos: { id: Id; empresaId: Id; newsletterId: Id; envioId: Id; tipo: TipoEventoNewsletter; urlDestino: string | null }[] = [];
  tvLocais: (TvLocalRegistro & { empresaId: Id })[] = [];
  tvProgramacoes: (TvProgramacaoRegistro & { empresaId: Id })[] = [];
  tvItens: (TvItemRegistro & { empresaId: Id })[] = [];

  stories: (StoryRegistro & { empresaId: Id; excluidoEm: Date | null })[] = [];
  reconhecimentos: (ReconhecimentoRegistro & { empresaId: Id; excluidoEm: Date | null })[] = [];
  selos: (SeloPerfilRegistro & { empresaId: Id })[] = [];
  classificados: (ClassificadoRegistro & { empresaId: Id; excluidoEm: Date | null })[] = [];
  comunidades: {
    id: Id;
    empresaId: Id;
    nome: string;
    slug: string;
    descricao: string | null;
    tipo: TipoComunidade;
    criadoPorId: Id;
    moderacao: ModeracaoPublicacao;
    excluidoEm: Date | null;
    criadoEm: Date;
  }[] = [];
  comunidadeMembros: {
    empresaId: Id;
    comunidadeId: Id;
    usuarioId: Id;
    papel: PapelComunidade;
    status: StatusMembroComunidade;
    criadoEm: Date;
  }[] = [];
}

function refUsuario(banco: BancoMemoria, empresaId: Id, usuarioId: Id) {
  const u = banco.usuarios.find((x) => x.empresaId === empresaId && x.id === usuarioId);
  return { id: usuarioId, nome: u?.nome ?? `Usuário ${usuarioId}` };
}

function paginarLista<T>(lista: T[], p: PaginacaoEntrada): PaginaRegistros<T> {
  const inicio = (p.pagina - 1) * p.por_pagina;
  return {
    itens: lista.slice(inicio, inicio + p.por_pagina),
    total: lista.length,
  };
}

export class RepositorioChatMemoria implements RepositorioChat {
  constructor(
    private readonly dados: DadosFase3Comunicacao,
    private readonly banco: BancoMemoria,
    private readonly w04: DadosWave04,
  ) {}

  private montarConversa(c: ConversaMem, usuarioId: Id): ConversaRegistro {
    const msgs = this.dados.mensagens.filter((m) => m.empresaId === c.empresaId && m.conversaId === c.id);
    const ultima = msgs[msgs.length - 1]?.criadoEm ?? null;
    const naoLidas = msgs.filter((m) => m.recibos.some((r) => r.usuarioId === usuarioId && r.lidaEm === null)).length;
    return {
      id: c.id,
      tipo: c.tipo,
      titulo: c.titulo,
      criadoPorId: c.criadoPorId,
      participantes: c.participantes.map((p) => ({
        usuario: refUsuario(this.banco, c.empresaId, p.usuarioId),
        admin: p.admin,
        entrouEm: p.entrouEm,
        saiuEm: p.saiuEm,
      })),
      ultimaMensagemEm: ultima,
      naoLidas,
      criadoEm: c.criadoEm,
    };
  }

  private montarMensagem(m: MensagemMem): MensagemRegistro {
    return {
      id: m.id,
      conversaId: m.conversaId,
      autor: refUsuario(this.banco, m.empresaId, m.autorId),
      conteudoTexto: m.conteudoTexto,
      respostaAId: m.respostaAId,
      anexoId: m.anexoId,
      removidaEm: m.removidaEm,
      recibos: m.recibos.map((r) => ({ ...r })),
      criadoEm: m.criadoEm,
    };
  }

  async criarConversa(ctx: ContextoTransacao, dados: NovaConversa): Promise<Id> {
    const id = this.dados.seq++;
    const agora = new Date();
    this.dados.conversas.push({
      id,
      empresaId: ctx.empresaId,
      tipo: dados.tipo,
      titulo: dados.titulo,
      criadoPorId: dados.criadoPorId,
      participantes: dados.participantes.map((p) => ({ usuarioId: p.usuarioId, admin: p.admin, entrouEm: agora, saiuEm: null })),
      criadoEm: agora,
    });
    return id;
  }

  async buscarConversa(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ConversaRegistro | null> {
    const c = this.dados.conversas.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return c ? this.montarConversa(c, usuarioId) : null;
  }

  async buscarConversaIndividual(ctx: ContextoTransacao, usuarioA: Id, usuarioB: Id): Promise<ConversaRegistro | null> {
    const c = this.dados.conversas.find(
      (x) =>
        x.empresaId === ctx.empresaId &&
        x.tipo === TipoConversa.INDIVIDUAL &&
        x.participantes.some((p) => p.usuarioId === usuarioA && p.saiuEm === null) &&
        x.participantes.some((p) => p.usuarioId === usuarioB && p.saiuEm === null),
    );
    return c ? this.montarConversa(c, usuarioA) : null;
  }

  async listarConversas(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ConversaRegistro>> {
    const lista = this.dados.conversas
      .filter((c) => c.empresaId === ctx.empresaId && c.participantes.some((p) => p.usuarioId === usuarioId && p.saiuEm === null))
      .map((c) => this.montarConversa(c, usuarioId));
    return paginarLista(lista, paginacao);
  }

  async atualizarTituloGrupo(ctx: ContextoTransacao, conversaId: Id, titulo: string): Promise<void> {
    const c = this.dados.conversas.find((x) => x.empresaId === ctx.empresaId && x.id === conversaId);
    if (c) c.titulo = titulo;
  }

  async adicionarParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean, agora: Date): Promise<void> {
    const c = this.dados.conversas.find((x) => x.empresaId === ctx.empresaId && x.id === conversaId);
    if (!c) return;
    const ex = c.participantes.find((p) => p.usuarioId === usuarioId);
    if (ex) {
      ex.admin = admin;
      ex.entrouEm = agora;
      ex.saiuEm = null;
    } else {
      c.participantes.push({ usuarioId, admin, entrouEm: agora, saiuEm: null });
    }
  }

  async atualizarAdminParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean): Promise<boolean> {
    const c = this.dados.conversas.find((x) => x.empresaId === ctx.empresaId && x.id === conversaId);
    const p = c?.participantes.find((x) => x.usuarioId === usuarioId && x.saiuEm === null);
    if (!p) return false;
    p.admin = admin;
    return true;
  }

  async sairConversa(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, agora: Date): Promise<boolean> {
    const c = this.dados.conversas.find((x) => x.empresaId === ctx.empresaId && x.id === conversaId);
    const p = c?.participantes.find((x) => x.usuarioId === usuarioId && x.saiuEm === null);
    if (!p) return false;
    p.saiuEm = agora;
    return true;
  }

  async ativosNaEmpresa(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]> {
    return this.banco.usuarios
      .filter((u) => u.empresaId === ctx.empresaId && ids.includes(u.id) && u.situacao === SituacaoUsuario.ATIVO)
      .map((u) => u.id);
  }

  async criarMensagem(ctx: ContextoTransacao, dados: NovaMensagem): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.mensagens.push({
      id,
      empresaId: ctx.empresaId,
      conversaId: dados.conversaId,
      autorId: dados.autorId,
      conteudoTexto: dados.conteudoTexto,
      respostaAId: dados.respostaAId,
      anexoId: dados.anexoId,
      removidaEm: null,
      recibos: dados.destinatariosIds.map((usuarioId) => ({ usuarioId, entregueEm: null, lidaEm: null })),
      criadoEm: new Date(),
    });
    return id;
  }

  async buscarMensagem(ctx: ContextoTransacao, mensagemId: Id): Promise<MensagemRegistro | null> {
    const m = this.dados.mensagens.find((x) => x.empresaId === ctx.empresaId && x.id === mensagemId);
    return m ? this.montarMensagem(m) : null;
  }

  async listarMensagens(
    ctx: ContextoTransacao,
    conversaId: Id,
    paginacao: PaginacaoEntrada,
    aposId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>> {
    const lista = this.dados.mensagens
      .filter((m) => m.empresaId === ctx.empresaId && m.conversaId === conversaId && (aposId === undefined || m.id > aposId))
      .map((m) => this.montarMensagem(m));
    return paginarLista(lista, paginacao);
  }

  async buscarNoHistorico(
    ctx: ContextoTransacao,
    usuarioId: Id,
    termo: string,
    paginacao: PaginacaoEntrada,
    conversaId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>> {
    const q = termo.toLowerCase();
    const minhasConversas = new Set(
      this.dados.conversas
        .filter((c) => c.empresaId === ctx.empresaId && c.participantes.some((p) => p.usuarioId === usuarioId && p.saiuEm === null))
        .map((c) => c.id),
    );
    const lista = this.dados.mensagens
      .filter(
        (m) =>
          m.empresaId === ctx.empresaId &&
          minhasConversas.has(m.conversaId) &&
          (conversaId === undefined || m.conversaId === conversaId) &&
          m.removidaEm === null &&
          (m.conteudoTexto ?? '').toLowerCase().includes(q),
      )
      .map((m) => this.montarMensagem(m));
    return paginarLista(lista, paginacao);
  }

  async marcarMensagemRemovida(ctx: ContextoTransacao, mensagemId: Id, quando: Date): Promise<void> {
    const m = this.dados.mensagens.find((x) => x.empresaId === ctx.empresaId && x.id === mensagemId);
    if (m) {
      m.removidaEm = quando;
      m.conteudoTexto = null;
      m.anexoId = null;
    }
  }

  async marcarEntregue(ctx: ContextoTransacao, mensagemId: Id, usuarioId: Id, quando: Date): Promise<boolean> {
    const m = this.dados.mensagens.find((x) => x.empresaId === ctx.empresaId && x.id === mensagemId);
    const r = m?.recibos.find((x) => x.usuarioId === usuarioId && x.entregueEm === null);
    if (!r) return false;
    r.entregueEm = quando;
    return true;
  }

  async marcarLidaAte(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, ateMensagemId: Id, quando: Date): Promise<number> {
    let count = 0;
    for (const m of this.dados.mensagens) {
      if (m.empresaId === ctx.empresaId && m.conversaId === conversaId && m.id <= ateMensagemId) {
        const r = m.recibos.find((x) => x.usuarioId === usuarioId && x.lidaEm === null);
        if (r) {
          r.lidaEm = quando;
          if (!r.entregueEm) r.entregueEm = quando;
          count++;
        }
      }
    }
    return count;
  }

  async vincularAnexoMensagem(ctx: ContextoTransacao, anexoId: Id, mensagemId: Id, autorId: Id): Promise<boolean> {
    const a = this.w04.anexos.find(
      (x) =>
        x.empresaId === ctx.empresaId &&
        x.id === anexoId &&
        x.enviadoPorId === autorId &&
        x.recurso_id === null &&
        x.status_antivirus !== StatusAntivirus.INFECTADO &&
        x.status_antivirus !== StatusAntivirus.ERRO,
    );
    if (!a) return false;
    a.recurso_tipo = TipoConteudo.CONVERSA;
    a.recurso_id = mensagemId;
    return true;
  }

  async usuarioPodeAuditar(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    const u = this.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId && x.situacao === SituacaoUsuario.ATIVO);
    if (!u) return false;
    const perfis = this.banco.atribuicoes.filter((a) => a.empresaId === ctx.empresaId && a.usuarioId === usuarioId);
    return perfis.some((a) => a.codigo === 'ADMIN_GERAL' || a.codigo === 'AUDITOR');
  }

  async criarReuniao(ctx: ContextoTransacao, dados: NovaReuniaoOnline): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.reunioes.push({
      id,
      empresaId: ctx.empresaId,
      conversaId: dados.conversaId,
      agendaEventoId: dados.agendaEventoId,
      criadoPorId: dados.criadoPorId,
      titulo: dados.titulo,
      provedor: dados.provedor,
      urlExterna: dados.urlExterna,
      inicioEm: dados.inicioEm,
      terminoEm: dados.terminoEm,
      criadoEm: new Date(),
    });
    return id;
  }

  async buscarReuniao(ctx: ContextoTransacao, id: Id): Promise<ReuniaoOnlineRegistro | null> {
    return this.dados.reunioes.find((r) => r.empresaId === ctx.empresaId && r.id === id) ?? null;
  }

  async listarReunioes(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ReuniaoOnlineRegistro>> {
    const lista = this.dados.reunioes.filter((r) => r.empresaId === ctx.empresaId && r.criadoPorId === usuarioId);
    return paginarLista(lista, paginacao);
  }

  async agendaEventoAcessivel(): Promise<boolean> {
    return true;
  }
}

export class RepositorioCanaisMemoria implements RepositorioCanais {
  constructor(
    private readonly dados: DadosFase3Comunicacao,
    private readonly banco: BancoMemoria,
    private readonly w04: DadosWave04,
  ) {}

  async criarBlog(ctx: ContextoTransacao, dados: DadosBlog): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.blogs.push({
      id,
      empresaId: ctx.empresaId,
      nome: dados.nome,
      slug: dados.slug,
      descricao: dados.descricao,
      ativo: dados.ativo,
      autoresIds: [...dados.autoresIds],
      autores: dados.autoresIds.map((uid) => refUsuario(this.banco, ctx.empresaId, uid)),
      criadoEm: new Date(),
    });
    return id;
  }

  async atualizarBlog(ctx: ContextoTransacao, id: Id, dados: DadosBlog): Promise<boolean> {
    const b = this.dados.blogs.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!b) return false;
    b.nome = dados.nome;
    b.slug = dados.slug;
    b.descricao = dados.descricao;
    b.ativo = dados.ativo;
    b.autoresIds = [...dados.autoresIds];
    b.autores = dados.autoresIds.map((uid) => refUsuario(this.banco, ctx.empresaId, uid));
    return true;
  }

  async buscarBlog(ctx: ContextoTransacao, id: Id): Promise<BlogRegistro | null> {
    return this.dados.blogs.find((x) => x.empresaId === ctx.empresaId && x.id === id) ?? null;
  }

  async listarBlogs(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<BlogRegistro>> {
    const lista = this.dados.blogs.filter(
      (b) => b.empresaId === ctx.empresaId && (!termo || b.nome.toLowerCase().includes(termo.toLowerCase())),
    );
    return paginarLista(lista, paginacao);
  }

  async criarPostBlog(ctx: ContextoTransacao, dados: DadosPostBlog): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.postsBlog.push({
      id,
      empresaId: ctx.empresaId,
      blogId: dados.blogId,
      titulo: dados.titulo,
      resumo: dados.resumo,
      corpoHtml: dados.corpoHtml,
      autor: refUsuario(this.banco, ctx.empresaId, dados.autorId),
      regra: dados.regra,
      publicadoEm: dados.agora,
      criadoEm: dados.agora,
    });
    return id;
  }

  async buscarPostBlog(ctx: ContextoTransacao, postId: Id): Promise<PostBlogRegistro | null> {
    return this.dados.postsBlog.find((x) => x.empresaId === ctx.empresaId && x.id === postId) ?? null;
  }

  async listarPostsBlog(ctx: ContextoTransacao, blogId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<PostBlogRegistro>> {
    const lista = this.dados.postsBlog.filter((p) => p.empresaId === ctx.empresaId && p.blogId === blogId);
    return paginarLista(lista, paginacao);
  }

  async criarHotsite(ctx: ContextoTransacao, dados: DadosHotsite): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.hotsites.push({
      id,
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      slug: dados.slug,
      conteudoId: null,
      publicado: dados.publicado,
      publicadoEm: dados.publicadoEm,
      expiraEm: dados.expiraEm,
      criadoPorId: dados.criadoPorId,
      blocos: dados.blocos.map((b, idx) => ({ id: idx + 1, tipo: b.tipo, ordem: b.ordem, configuracao: b.configuracao })),
      criadoEm: new Date(),
    });
    return id;
  }

  async atualizarHotsite(ctx: ContextoTransacao, id: Id, dados: Omit<DadosHotsite, 'criadoPorId'>): Promise<boolean> {
    const h = this.dados.hotsites.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!h) return false;
    h.titulo = dados.titulo;
    h.slug = dados.slug;
    h.publicado = dados.publicado;
    h.publicadoEm = dados.publicadoEm;
    h.expiraEm = dados.expiraEm;
    h.blocos = dados.blocos.map((b, idx) => ({ id: idx + 1, tipo: b.tipo, ordem: b.ordem, configuracao: b.configuracao }));
    return true;
  }

  async buscarHotsite(ctx: ContextoTransacao, id: Id): Promise<HotsiteRegistro | null> {
    return this.dados.hotsites.find((x) => x.empresaId === ctx.empresaId && x.id === id) ?? null;
  }

  async buscarHotsitePorSlug(ctx: ContextoTransacao, slug: string): Promise<HotsiteRegistro | null> {
    return this.dados.hotsites.find((x) => x.empresaId === ctx.empresaId && x.slug === slug) ?? null;
  }

  async listarHotsites(ctx: ContextoTransacao, paginacao: PaginacaoEntrada, termo?: string): Promise<PaginaRegistros<HotsiteRegistro>> {
    const lista = this.dados.hotsites.filter(
      (h) => h.empresaId === ctx.empresaId && (!termo || h.titulo.toLowerCase().includes(termo.toLowerCase())),
    );
    return paginarLista(lista, paginacao);
  }

  private montarNewsletter(n: NewsletterRegistro & { empresaId: Id }): NewsletterRegistro {
    const envios = this.dados.newsletterEnvios.filter((e) => e.empresaId === n.empresaId && e.newsletterId === n.id);
    const eventos = this.dados.newsletterEventos.filter((ev) => ev.empresaId === n.empresaId && ev.newsletterId === n.id);
    return {
      ...n,
      metricas: {
        total_envios: envios.length,
        enviados: envios.filter((e) => e.enviadoEm !== null).length,
        falhas: envios.filter((e) => e.falha !== null).length,
        aberturas: eventos.filter((ev) => ev.tipo === TipoEventoNewsletter.ABERTURA).length,
        cliques: eventos.filter((ev) => ev.tipo === TipoEventoNewsletter.CLIQUE).length,
      },
    };
  }

  async criarNewsletter(ctx: ContextoTransacao, dados: DadosNewsletter): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.newsletters.push({
      id,
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      assunto: dados.assunto,
      corpoHtml: dados.corpoHtml,
      status: dados.status,
      agendadaEm: dados.agendadaEm,
      enviadaEm: null,
      criadoPorId: dados.criadoPorId,
      metricas: { total_envios: 0, enviados: 0, falhas: 0, aberturas: 0, cliques: 0 },
      criadoEm: new Date(),
    });
    return id;
  }

  async atualizarNewsletter(ctx: ContextoTransacao, id: Id, dados: Omit<DadosNewsletter, 'criadoPorId'>): Promise<boolean> {
    const n = this.dados.newsletters.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!n) return false;
    n.titulo = dados.titulo;
    n.assunto = dados.assunto;
    n.corpoHtml = dados.corpoHtml;
    n.status = dados.status;
    n.agendadaEm = dados.agendadaEm;
    return true;
  }

  async buscarNewsletter(ctx: ContextoTransacao, id: Id): Promise<NewsletterRegistro | null> {
    const n = this.dados.newsletters.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return n ? this.montarNewsletter(n) : null;
  }

  async listarNewsletters(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<NewsletterRegistro>> {
    const lista = this.dados.newsletters.filter((n) => n.empresaId === ctx.empresaId).map((n) => this.montarNewsletter(n));
    return paginarLista(lista, paginacao);
  }

  async atualizarStatusNewsletter(ctx: ContextoTransacao, id: Id, status: StatusNewsletter, enviadaEm?: Date): Promise<void> {
    const n = this.dados.newsletters.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (n) {
      n.status = status;
      if (enviadaEm) n.enviadaEm = enviadaEm;
    }
  }

  async prepararEnviosNewsletter(ctx: ContextoTransacao, newsletterId: Id, usuariosIds?: readonly Id[]): Promise<NewsletterDestinatario[]> {
    const usuarios = this.banco.usuarios.filter(
      (u) =>
        u.empresaId === ctx.empresaId &&
        u.situacao === SituacaoUsuario.ATIVO &&
        (!usuariosIds || usuariosIds.length === 0 || usuariosIds.includes(u.id)),
    );
    return usuarios.map((u) => {
      let ex = this.dados.newsletterEnvios.find((e) => e.empresaId === ctx.empresaId && e.newsletterId === newsletterId && e.usuarioId === u.id);
      if (!ex) {
        ex = { id: this.dados.seq++, empresaId: ctx.empresaId, newsletterId, usuarioId: u.id, enviadoEm: null, falha: null };
        this.dados.newsletterEnvios.push(ex);
      }
      return { envioId: ex.id, usuarioId: u.id, email: u.email, nome: u.nome };
    });
  }

  async marcarEnvioNewsletter(ctx: ContextoTransacao, envioId: Id, enviadoEm: Date | null, falha: string | null): Promise<void> {
    const e = this.dados.newsletterEnvios.find((x) => x.empresaId === ctx.empresaId && x.id === envioId);
    if (e) {
      e.enviadoEm = enviadoEm;
      e.falha = falha;
    }
  }

  async registrarEventoNewsletter(
    ctx: ContextoTransacao,
    newsletterId: Id,
    envioId: Id,
    tipo: TipoEventoNewsletter,
    urlDestino: string | null,
  ): Promise<boolean> {
    const envio = this.dados.newsletterEnvios.find((e) => e.empresaId === ctx.empresaId && e.id === envioId && e.newsletterId === newsletterId);
    if (!envio) return false;
    this.dados.newsletterEventos.push({ id: this.dados.seq++, empresaId: ctx.empresaId, newsletterId, envioId, tipo, urlDestino });
    return true;
  }

  async criarTvLocal(ctx: ContextoTransacao, dados: { nome: string; unidadeId: Id | null; descricao: string | null; ativo: boolean }): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.tvLocais.push({ id, empresaId: ctx.empresaId, ...dados, criadoEm: new Date() });
    return id;
  }

  async buscarTvLocal(ctx: ContextoTransacao, id: Id): Promise<TvLocalRegistro | null> {
    return this.dados.tvLocais.find((l) => l.empresaId === ctx.empresaId && l.id === id) ?? null;
  }

  async listarTvLocais(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvLocalRegistro>> {
    return paginarLista(this.dados.tvLocais.filter((l) => l.empresaId === ctx.empresaId), paginacao);
  }

  async criarTvProgramacao(ctx: ContextoTransacao, dados: { tvLocalId: Id; titulo: string; ativa: boolean }): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.tvProgramacoes.push({ id, empresaId: ctx.empresaId, ...dados, itens: [], criadoEm: new Date() });
    return id;
  }

  async buscarTvProgramacao(ctx: ContextoTransacao, id: Id): Promise<TvProgramacaoRegistro | null> {
    const p = this.dados.tvProgramacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!p) return null;
    return {
      ...p,
      itens: this.dados.tvItens.filter((i) => i.empresaId === ctx.empresaId && i.programacaoId === id).sort((a, b) => a.ordem - b.ordem),
    };
  }

  async listarTvProgramacoes(ctx: ContextoTransacao, tvLocalId: Id | undefined, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<TvProgramacaoRegistro>> {
    const lista = this.dados.tvProgramacoes
      .filter((p) => p.empresaId === ctx.empresaId && (!tvLocalId || p.tvLocalId === tvLocalId))
      .map((p) => ({
        ...p,
        itens: this.dados.tvItens.filter((i) => i.empresaId === ctx.empresaId && i.programacaoId === p.id).sort((a, b) => a.ordem - b.ordem),
      }));
    return paginarLista(lista, paginacao);
  }

  async criarTvItem(ctx: ContextoTransacao, dados: DadosTvItem): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.tvItens.push({ id, empresaId: ctx.empresaId, ...dados });
    return id;
  }

  async buscarConteudoParaTv(ctx: ContextoTransacao, conteudoId: Id): Promise<ConteudoCandidatoTv | null> {
    const c = this.w04.conteudos.find((x) => x.empresaId === ctx.empresaId && x.id === conteudoId && x.excluidoEm === null);
    if (!c) return null;
    return { id: c.id, titulo: c.titulo, resumo: c.resumo, corpoHtml: c.corpoHtml ?? null, visibilidade: c.regra.visibilidade };
  }

  async listarItensAtivosPlaylist(ctx: ContextoTransacao, tvLocalId: Id, agora: Date): Promise<TvItemRegistro[]> {
    const progsAtivas = new Set(
      this.dados.tvProgramacoes.filter((p) => p.empresaId === ctx.empresaId && p.tvLocalId === tvLocalId && p.ativa).map((p) => p.id),
    );
    return this.dados.tvItens
      .filter(
        (i) =>
          i.empresaId === ctx.empresaId &&
          i.ativo &&
          progsAtivas.has(i.programacaoId) &&
          (!i.inicioEm || i.inicioEm.getTime() <= agora.getTime()) &&
          (!i.terminoEm || i.terminoEm.getTime() >= agora.getTime()),
      )
      .sort((a, b) => a.ordem - b.ordem);
  }
}

export class RepositorioEngajamentoMemoria implements RepositorioEngajamento {
  constructor(
    private readonly dados: DadosFase3Comunicacao,
    private readonly banco: BancoMemoria,
    private readonly w04: DadosWave04,
  ) {}

  async criarStory(ctx: ContextoTransacao, dados: { autorId: Id; anexoId: Id; legenda: string | null; expiraEm: Date }): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.stories.push({
      id,
      empresaId: ctx.empresaId,
      autor: refUsuario(this.banco, ctx.empresaId, dados.autorId),
      anexoId: dados.anexoId,
      legenda: dados.legenda,
      expiraEm: dados.expiraEm,
      moderacao: ModeracaoPublicacao.VISIVEL,
      criadoEm: new Date(),
      excluidoEm: null,
    });
    return id;
  }

  async buscarStory(ctx: ContextoTransacao, id: Id): Promise<StoryRegistro | null> {
    return this.dados.stories.find((s) => s.empresaId === ctx.empresaId && s.id === id && s.excluidoEm === null) ?? null;
  }

  async listarStoriesAtivos(ctx: ContextoTransacao, agora: Date, moderador: boolean, usuarioId: Id): Promise<StoryRegistro[]> {
    return this.dados.stories.filter(
      (s) =>
        s.empresaId === ctx.empresaId &&
        s.excluidoEm === null &&
        s.expiraEm.getTime() > agora.getTime() &&
        s.moderacao !== ModeracaoPublicacao.REMOVIDA &&
        (moderador || s.moderacao === ModeracaoPublicacao.VISIVEL || s.autor.id === usuarioId),
    );
  }

  async excluirStory(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const s = this.dados.stories.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (s) s.excluidoEm = quando;
  }

  async vincularAnexoMidiaStory(ctx: ContextoTransacao, anexoId: Id, storyId: Id, autorId: Id): Promise<boolean> {
    const a = this.w04.anexos.find(
      (x) =>
        x.empresaId === ctx.empresaId &&
        x.id === anexoId &&
        x.enviadoPorId === autorId &&
        x.recurso_id === null &&
        (x.mime_real.startsWith('image/') || x.mime_real.startsWith('video/')) &&
        x.status_antivirus !== StatusAntivirus.INFECTADO,
    );
    if (!a) return false;
    a.recurso_tipo = TipoConteudo.STORY;
    a.recurso_id = storyId;
    return true;
  }

  async contarReconhecimentosMes(ctx: ContextoTransacao, remetenteId: Id, competenciaInicio: Date): Promise<number> {
    return this.dados.reconhecimentos.filter(
      (r) =>
        r.empresaId === ctx.empresaId &&
        r.remetente.id === remetenteId &&
        r.competenciaReferencia.getTime() === competenciaInicio.getTime() &&
        r.excluidoEm === null &&
        r.moderacao !== ModeracaoPublicacao.REMOVIDA,
    ).length;
  }

  async usuarioAtivo(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    return this.banco.usuarios.some((u) => u.empresaId === ctx.empresaId && u.id === usuarioId && u.situacao === SituacaoUsuario.ATIVO);
  }

  async criarReconhecimento(
    ctx: ContextoTransacao,
    dados: {
      remetenteId: Id;
      destinatarioId: Id;
      valorEmpresa: string;
      mensagem: string;
      compartilharFeed: boolean;
      conteudoId: Id | null;
      competenciaReferencia: Date;
      agora: Date;
    },
  ): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.reconhecimentos.push({
      id,
      empresaId: ctx.empresaId,
      remetente: refUsuario(this.banco, ctx.empresaId, dados.remetenteId),
      destinatario: refUsuario(this.banco, ctx.empresaId, dados.destinatarioId),
      valorEmpresa: dados.valorEmpresa,
      mensagem: dados.mensagem,
      compartilharFeed: dados.compartilharFeed,
      conteudoId: dados.conteudoId,
      competenciaReferencia: dados.competenciaReferencia,
      moderacao: ModeracaoPublicacao.VISIVEL,
      criadoEm: dados.agora,
      excluidoEm: null,
    });
    this.dados.selos.push({
      id: this.dados.seq++,
      empresaId: ctx.empresaId,
      usuarioId: dados.destinatarioId,
      reconhecimentoId: id,
      valorEmpresa: dados.valorEmpresa,
      concedidoEm: dados.agora,
    });
    return id;
  }

  async buscarReconhecimento(ctx: ContextoTransacao, id: Id): Promise<ReconhecimentoRegistro | null> {
    return this.dados.reconhecimentos.find((r) => r.empresaId === ctx.empresaId && r.id === id && r.excluidoEm === null) ?? null;
  }

  async listarReconhecimentos(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ReconhecimentoRegistro>> {
    const lista = this.dados.reconhecimentos.filter(
      (r) =>
        r.empresaId === ctx.empresaId &&
        r.excluidoEm === null &&
        r.moderacao !== ModeracaoPublicacao.REMOVIDA &&
        (moderador || r.moderacao === ModeracaoPublicacao.VISIVEL || r.remetente.id === usuarioId || r.destinatario.id === usuarioId),
    );
    return paginarLista(lista, paginacao);
  }

  async listarSelosUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<SeloPerfilRegistro[]> {
    return this.dados.selos.filter((s) => s.empresaId === ctx.empresaId && s.usuarioId === usuarioId);
  }

  async criarClassificado(
    ctx: ContextoTransacao,
    dados: {
      autorId: Id;
      titulo: string;
      categoria: string;
      descricao: string;
      precoCentavos: number | null;
      contato: string;
      anexoId: Id | null;
      expiraEm: Date;
    },
  ): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.classificados.push({
      id,
      empresaId: ctx.empresaId,
      autor: refUsuario(this.banco, ctx.empresaId, dados.autorId),
      titulo: dados.titulo,
      categoria: dados.categoria,
      descricao: dados.descricao,
      precoCentavos: dados.precoCentavos,
      contato: dados.contato,
      anexoId: dados.anexoId,
      expiraEm: dados.expiraEm,
      moderacao: ModeracaoPublicacao.VISIVEL,
      criadoEm: new Date(),
      excluidoEm: null,
    });
    return id;
  }

  async atualizarClassificado(
    ctx: ContextoTransacao,
    id: Id,
    dados: { titulo: string; categoria: string; descricao: string; precoCentavos: number | null; contato: string },
  ): Promise<void> {
    const c = this.dados.classificados.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (c) Object.assign(c, dados);
  }

  async buscarClassificado(ctx: ContextoTransacao, id: Id): Promise<ClassificadoRegistro | null> {
    return this.dados.classificados.find((c) => c.empresaId === ctx.empresaId && c.id === id && c.excluidoEm === null) ?? null;
  }

  async listarClassificados(
    ctx: ContextoTransacao,
    agora: Date,
    moderador: boolean,
    usuarioId: Id,
    filtro: PaginacaoEntrada & { categoria?: string | undefined; termo?: string | undefined },
  ): Promise<PaginaRegistros<ClassificadoRegistro>> {
    const lista = this.dados.classificados.filter(
      (c) =>
        c.empresaId === ctx.empresaId &&
        c.excluidoEm === null &&
        c.expiraEm.getTime() > agora.getTime() &&
        c.moderacao !== ModeracaoPublicacao.REMOVIDA &&
        (moderador || c.moderacao === ModeracaoPublicacao.VISIVEL || c.autor.id === usuarioId) &&
        (!filtro.categoria || c.categoria === filtro.categoria) &&
        (!filtro.termo || c.titulo.toLowerCase().includes(filtro.termo.toLowerCase())),
    );
    return paginarLista(lista, filtro);
  }

  async excluirClassificado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.dados.classificados.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (c) c.excluidoEm = quando;
  }

  async criarComunidade(
    ctx: ContextoTransacao,
    dados: { nome: string; slug: string; descricao: string | null; tipo: TipoComunidade; criadoPorId: Id },
  ): Promise<Id> {
    const id = this.dados.seq++;
    this.dados.comunidades.push({
      id,
      empresaId: ctx.empresaId,
      nome: dados.nome,
      slug: dados.slug,
      descricao: dados.descricao,
      tipo: dados.tipo,
      criadoPorId: dados.criadoPorId,
      moderacao: ModeracaoPublicacao.VISIVEL,
      excluidoEm: null,
      criadoEm: new Date(),
    });
    return id;
  }

  async buscarComunidade(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ComunidadeRegistro | null> {
    const c = this.dados.comunidades.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidoEm === null);
    if (!c) return null;
    const membros = this.dados.comunidadeMembros.filter((m) => m.empresaId === ctx.empresaId && m.comunidadeId === id);
    const meu = membros.find((m) => m.usuarioId === usuarioId);
    return {
      id: c.id,
      nome: c.nome,
      slug: c.slug,
      descricao: c.descricao,
      tipo: c.tipo,
      criadoPorId: c.criadoPorId,
      moderacao: c.moderacao,
      totalMembrosAtivos: membros.filter((m) => m.status === StatusMembroComunidade.ATIVO).length,
      meuStatus: meu?.status ?? null,
      meuPapel: meu?.papel ?? null,
      criadoEm: c.criadoEm,
    };
  }

  async listarComunidades(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ComunidadeRegistro>> {
    const lista = this.dados.comunidades
      .filter(
        (c) =>
          c.empresaId === ctx.empresaId &&
          c.excluidoEm === null &&
          c.moderacao !== ModeracaoPublicacao.REMOVIDA &&
          (moderador || c.moderacao === ModeracaoPublicacao.VISIVEL || c.criadoPorId === usuarioId),
      )
      .map((c) => {
        const membros = this.dados.comunidadeMembros.filter((m) => m.empresaId === ctx.empresaId && m.comunidadeId === c.id);
        const meu = membros.find((m) => m.usuarioId === usuarioId);
        return {
          id: c.id,
          nome: c.nome,
          slug: c.slug,
          descricao: c.descricao,
          tipo: c.tipo,
          criadoPorId: c.criadoPorId,
          moderacao: c.moderacao,
          totalMembrosAtivos: membros.filter((m) => m.status === StatusMembroComunidade.ATIVO).length,
          meuStatus: meu?.status ?? null,
          meuPapel: meu?.papel ?? null,
          criadoEm: c.criadoEm,
        };
      });
    return paginarLista(lista, paginacao);
  }

  async upsertMembroComunidade(
    ctx: ContextoTransacao,
    comunidadeId: Id,
    usuarioId: Id,
    papel: PapelComunidade,
    status: StatusMembroComunidade,
  ): Promise<void> {
    const ex = this.dados.comunidadeMembros.find(
      (m) => m.empresaId === ctx.empresaId && m.comunidadeId === comunidadeId && m.usuarioId === usuarioId,
    );
    if (ex) {
      ex.papel = papel;
      ex.status = status;
      return;
    }
    this.dados.comunidadeMembros.push({
      empresaId: ctx.empresaId,
      comunidadeId,
      usuarioId,
      papel,
      status,
      criadoEm: new Date(),
    });
  }

  async listarMembrosComunidade(ctx: ContextoTransacao, comunidadeId: Id): Promise<ComunidadeMembroRegistro[]> {
    return this.dados.comunidadeMembros
      .filter((m) => m.empresaId === ctx.empresaId && m.comunidadeId === comunidadeId)
      .map((m) => ({
        usuario: refUsuario(this.banco, ctx.empresaId, m.usuarioId),
        papel: m.papel,
        status: m.status,
        criadoEm: m.criadoEm,
      }));
  }

  async buscarMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<ComunidadeMembroRegistro | null> {
    const m = this.dados.comunidadeMembros.find(
      (x) => x.empresaId === ctx.empresaId && x.comunidadeId === comunidadeId && x.usuarioId === usuarioId,
    );
    if (!m) return null;
    return {
      usuario: refUsuario(this.banco, ctx.empresaId, m.usuarioId),
      papel: m.papel,
      status: m.status,
      criadoEm: m.criadoEm,
    };
  }

  async removerMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<void> {
    this.dados.comunidadeMembros = this.dados.comunidadeMembros.filter(
      (m) => !(m.empresaId === ctx.empresaId && m.comunidadeId === comunidadeId && m.usuarioId === usuarioId),
    );
  }

  async listarConvitesPendentes(ctx: ContextoTransacao, usuarioId: Id): Promise<PendenciaComunidade[]> {
    return this.dados.comunidadeMembros
      .filter((m) => m.empresaId === ctx.empresaId && m.usuarioId === usuarioId && m.status === StatusMembroComunidade.PENDENTE)
      .map((m) => {
        const c = this.dados.comunidades.find((x) => x.empresaId === ctx.empresaId && x.id === m.comunidadeId);
        return { comunidadeId: m.comunidadeId, nome: c?.nome ?? 'Comunidade', criadoEm: m.criadoEm };
      });
  }

  async atualizarModeracao(
    ctx: ContextoTransacao,
    tipo: TipoRecursoEngajamento,
    id: Id,
    moderacao: ModeracaoPublicacao,
  ): Promise<boolean> {
    if (tipo === 'STORY') {
      const s = this.dados.stories.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidoEm === null);
      if (!s) return false;
      s.moderacao = moderacao;
      return true;
    }
    if (tipo === 'RECONHECIMENTO') {
      const r = this.dados.reconhecimentos.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidoEm === null);
      if (!r) return false;
      r.moderacao = moderacao;
      return true;
    }
    if (tipo === 'CLASSIFICADO') {
      const c = this.dados.classificados.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidoEm === null);
      if (!c) return false;
      c.moderacao = moderacao;
      return true;
    }
    const com = this.dados.comunidades.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidoEm === null);
    if (!com) return false;
    com.moderacao = moderacao;
    return true;
  }
}
