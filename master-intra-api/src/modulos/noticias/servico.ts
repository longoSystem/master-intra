import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  StatusPublicacao,
  TipoConteudo,
  type Id,
  type ListarNoticiasQuery,
  type NoticiaDetalheDto,
  type NoticiaResumoDto,
  type ResultadoEnvioEmailDto,
  type SalvarNoticiaEntrada,
  type VersaoNoticiaDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import { destinatariosVisiveis, type FontePerfilVisibilidade, type ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import {
  exigirImagem,
  leitorPode,
  lerImagem,
  publicacaoDe,
  statusExibido,
  type ColunaOrdenacaoConteudo,
  type ConteudoRegistro,
  type DadosConteudo,
  type RepositorioConteudos,
} from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { DetalheNoticia, RepositorioNoticias } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoConteudo[] = ['publicado_em', 'titulo', 'criado_em'];
const ENTIDADE = 'noticias';
const TIPO = TipoConteudo.NOTICIA;
const MAX_SUGESTOES = 4;
const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

export interface DependenciasServicoNoticias {
  uow: UnidadeTrabalho;
  conteudos: RepositorioConteudos;
  repo: RepositorioNoticias;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

interface AcessoNoticia {
  noticia: ConteudoRegistro;
  detalhe: DetalheNoticia;
  gestor: boolean;
  autor: boolean;
}

const DETALHE_PADRAO: DetalheNoticia = { idioma: 'pt-BR', imagemAlt: null, aprovacaoPendente: false, editadoEm: null };

/**
 * Notícias (RF-NTC): aprovação opcional por categoria, versão anterior preservada ao
 * editar publicada (RN-NTC-01), "foi útil?", sugestões e envio por e-mail só a quem tem acesso.
 */
export class ServicoNoticias {
  constructor(private readonly d: DependenciasServicoNoticias) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private pode(ator: UsuarioAutenticado, acao: AcaoPermissao): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.NTC, acao);
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoNoticia> {
    const noticia = await this.d.conteudos.buscar(ctx, TIPO, id);
    if (!noticia) throw new ErroNaoEncontrado('Notícia não encontrada.');
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR) || this.pode(ator, AcaoPermissao.APROVAR);
    const autor = noticia.autorId === ator.usuarioId;
    if (!gestor && !autor) {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!leitorPode(noticia, perfil, this.d.visibilidade, this.d.relogio.agora(), false)) throw new ErroNaoEncontrado('Notícia não encontrada.');
    }
    const detalhe = (await this.d.repo.detalhes(ctx, [id])).get(id) ?? DETALHE_PADRAO;
    return { noticia, detalhe, gestor, autor };
  }

  private async exigirAutorOuGestor(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoNoticia> {
    const a = await this.acesso(ctx, ator, id);
    if (!a.autor && !this.pode(ator, AcaoPermissao.GERENCIAR)) throw new ErroProibido();
    return a;
  }

  private resumo(c: ConteudoRegistro, det: DetalheNoticia, comentarios: number): NoticiaResumoDto {
    return {
      id: c.id,
      titulo: c.titulo,
      resumo: c.resumo,
      autor: { id: c.autorId, nome: c.autorNome },
      categoria: c.categoriaId === null ? null : { id: c.categoriaId, nome: c.categoriaNome ?? '' },
      status: statusExibido(c, this.d.relogio.agora()),
      aprovacao_pendente: det.aprovacaoPendente,
      publicado_em: iso(c.publicadoEm),
      destaque: c.destaque,
      idioma: det.idioma,
      possui_imagem: c.imagemChave !== null,
      total_comentarios: comentarios,
    };
  }

  private async resumos(ctx: ContextoTransacao, itens: readonly ConteudoRegistro[]): Promise<NoticiaResumoDto[]> {
    const ids = itens.map((i) => i.id);
    const [detalhes, comentarios] = await Promise.all([this.d.repo.detalhes(ctx, ids), this.d.repo.totalComentarios(ctx, ids)]);
    return itens.map((c) => this.resumo(c, detalhes.get(c.id) ?? DETALHE_PADRAO, comentarios.get(c.id) ?? 0));
  }

  /** Notifica quem enxerga a notícia já liberada. */
  private async notificarPublicacao(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<void> {
    const n = await this.d.conteudos.buscar(ctx, TIPO, id);
    const agora = this.d.relogio.agora();
    if (!n || n.status !== StatusPublicacao.PUBLICADO || n.publicadoEm === null || n.publicadoEm.getTime() > agora.getTime()) return;
    const perfis = await this.d.perfis.perfis(ctx);
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.NTC,
      tipo: 'noticia.publicada',
      titulo: n.titulo,
      link: `/noticias/${id}`,
      autorId: ator.usuarioId,
      destinatarios: destinatariosVisiveis(this.d.visibilidade, n.regra, perfis),
      canalEmail: false,
    });
  }

  /** Valida categoria/imagem e resolve publicação (aprovação por categoria). */
  private async preparar(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    entrada: SalvarNoticiaEntrada,
  ): Promise<{ dados: DadosConteudo; pendente: boolean; imagemAnexoId: Id | null }> {
    const categoria = await this.d.repo.buscarCategoria(ctx, entrada.categoria_id);
    if (!categoria || categoria.modulo !== ModuloCodigo.NTC) throw new ErroValidacao(undefined, { categoria_id: ['Categoria inválida'] });
    const corpoHtml = sanitizarHtml(entrada.corpo_html);
    if (corpoHtml.trim() === '') throw new ErroValidacao(undefined, { corpo_html: ['Conteúdo vazio após sanitização'] });
    const pendente = entrada.publicar && categoria.exigeAprovacao && !this.pode(ator, AcaoPermissao.APROVAR);
    const pub = publicacaoDe(entrada.publicar && !pendente, entrada.publicado_em, this.d.relogio.agora());
    let imagemChave: string | undefined;
    if (entrada.imagem_anexo_id) imagemChave = (await exigirImagem(this.d.anexos, ctx, ator, entrada.imagem_anexo_id, 'imagem_anexo_id')).chave;
    return {
      dados: {
        titulo: entrada.titulo,
        resumo: entrada.resumo ?? null,
        corpoHtml,
        categoriaId: categoria.id,
        ...pub,
        expiraEm: entrada.expira_em ? new Date(entrada.expira_em) : null,
        destaque: entrada.destaque,
        ...(imagemChave === undefined ? {} : { imagemChave }),
        regra: entrada.regra,
      },
      pendente,
      imagemAnexoId: entrada.imagem_anexo_id ?? null,
    };
  }

  // ------------------------------------------------------------------ escrita

  async criar(ator: UsuarioAutenticado, entrada: SalvarNoticiaEntrada, meta: MetadadosRequisicao): Promise<NoticiaDetalheDto> {
    if (!this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    const id = await this.executar(ator, async (ctx) => {
      const p = await this.preparar(ctx, ator, entrada);
      const novo = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, p.dados);
      if (p.imagemAnexoId !== null) await this.d.conteudos.vincularAnexo(ctx, p.imagemAnexoId, TIPO, novo, ator.usuarioId);
      await this.d.repo.salvarDetalhe(ctx, novo, { idioma: entrada.idioma, imagemAlt: entrada.imagem_alt ?? null, aprovacaoPendente: p.pendente, editadoEm: null });
      await this.auditar(ctx, meta, 'noticia.criar', novo);
      await this.notificarPublicacao(ctx, ator, novo);
      return novo;
    });
    return this.detalhar(ator, id);
  }

  /** RN-NTC-01: editar publicada guarda a versão anterior e registra `editado_em`. */
  async atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarNoticiaEntrada, meta: MetadadosRequisicao): Promise<NoticiaDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const a = await this.exigirAutorOuGestor(ctx, ator, id);
      const agora = this.d.relogio.agora();
      const estavaPublicada = a.noticia.status === StatusPublicacao.PUBLICADO && a.noticia.publicadoEm !== null && a.noticia.publicadoEm.getTime() <= agora.getTime();
      const p = await this.preparar(ctx, ator, entrada);
      if (estavaPublicada) {
        await this.d.repo.criarVersao(ctx, id, {
          titulo: a.noticia.titulo,
          resumo: a.noticia.resumo,
          corpoHtml: a.noticia.corpoHtml ?? '',
          autorId: ator.usuarioId,
          versionadoEm: agora,
        });
      }
      // Mantém a data original de publicação de uma notícia já publicada.
      const dados = estavaPublicada && p.dados.status === StatusPublicacao.PUBLICADO && !entrada.publicado_em ? { ...p.dados, publicadoEm: a.noticia.publicadoEm } : p.dados;
      await this.d.conteudos.atualizar(ctx, id, dados);
      if (p.imagemAnexoId !== null) await this.d.conteudos.vincularAnexo(ctx, p.imagemAnexoId, TIPO, id, ator.usuarioId);
      await this.d.repo.salvarDetalhe(ctx, id, {
        idioma: entrada.idioma,
        imagemAlt: entrada.imagem_alt ?? (p.imagemAnexoId === null ? a.detalhe.imagemAlt : null),
        aprovacaoPendente: p.pendente,
        editadoEm: estavaPublicada ? agora : a.detalhe.editadoEm,
      });
      await this.auditar(ctx, meta, 'noticia.atualizar', id);
      if (!estavaPublicada) await this.notificarPublicacao(ctx, ator, id);
    });
    return this.detalhar(ator, id);
  }

  async despublicar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<NoticiaDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const { noticia } = await this.exigirAutorOuGestor(ctx, ator, id);
      if (noticia.status === StatusPublicacao.RASCUNHO) return;
      await this.d.conteudos.atualizar(ctx, id, { ...noticia, status: StatusPublicacao.RASCUNHO, imagemChave: undefined });
      await this.auditar(ctx, meta, 'noticia.despublicar', id);
    });
    return this.detalhar(ator, id);
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'noticia.excluir', id);
    });
  }

  /** Aprova (publica) ou reprova notícia pendente; aprovador ≠ autor. */
  async decidirAprovacao(ator: UsuarioAutenticado, id: Id, aprovar: boolean, meta: MetadadosRequisicao): Promise<NoticiaDetalheDto> {
    if (!this.pode(ator, AcaoPermissao.APROVAR)) throw new ErroProibido();
    await this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      if (a.autor) throw new ErroProibido('O autor não pode aprovar a própria notícia.');
      if (!a.detalhe.aprovacaoPendente) throw new ErroConflito('A notícia não aguarda aprovação.');
      const agora = this.d.relogio.agora();
      if (aprovar) {
        const publicadoEm = a.noticia.publicadoEm !== null && a.noticia.publicadoEm.getTime() > agora.getTime() ? a.noticia.publicadoEm : agora;
        await this.d.conteudos.atualizar(ctx, id, { ...a.noticia, status: StatusPublicacao.PUBLICADO, publicadoEm, imagemChave: undefined });
        await this.d.repo.registrarAprovacao(ctx, id, ator.usuarioId, agora);
      }
      await this.d.repo.salvarDetalhe(ctx, id, { ...a.detalhe, aprovacaoPendente: false });
      await this.auditar(ctx, meta, aprovar ? 'noticia.aprovar' : 'noticia.reprovar', id);
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.NTC,
        tipo: aprovar ? 'noticia.aprovada' : 'noticia.reprovada',
        titulo: a.noticia.titulo,
        link: `/noticias/${id}`,
        autorId: ator.usuarioId,
        destinatarios: [a.noticia.autorId],
      });
      if (aprovar) await this.notificarPublicacao(ctx, ator, id);
    });
    return this.detalhar(ator, id);
  }

  async definirExigeAprovacao(ator: UsuarioAutenticado, categoriaId: Id, exige: boolean, meta: MetadadosRequisicao): Promise<void> {
    if (!this.pode(ator, AcaoPermissao.GERENCIAR)) throw new ErroProibido();
    await this.executar(ator, async (ctx) => {
      const c = await this.d.repo.buscarCategoria(ctx, categoriaId);
      if (!c || c.modulo !== ModuloCodigo.NTC) throw new ErroNaoEncontrado('Categoria não encontrada.');
      await this.d.repo.definirExigeAprovacao(ctx, categoriaId, exige);
      await this.d.auditoria.registrar(ctx, { acao: 'noticia.categoria_aprovacao', entidade: 'categorias', entidadeId: categoriaId, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
    });
  }

  // ------------------------------------------------------------------ leitura

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<NoticiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const [comentarios, util] = await Promise.all([this.d.repo.totalComentarios(ctx, [id]), this.d.repo.resumoUtil(ctx, id, ator.usuarioId)]);
      return {
        ...this.resumo(a.noticia, a.detalhe, comentarios.get(id) ?? 0),
        corpo_html: a.noticia.corpoHtml ?? '',
        imagem_alt: a.detalhe.imagemAlt,
        expira_em: iso(a.noticia.expiraEm),
        regra: a.noticia.regra,
        editado_em: iso(a.detalhe.editadoEm),
        util,
        pode_gerenciar: a.autor || this.pode(ator, AcaoPermissao.GERENCIAR),
      };
    });
  }

  private filtroBase(query: ListarNoticiasQuery) {
    return {
      tipo: TIPO,
      agora: this.d.relogio.agora(),
      de: query.de ? new Date(query.de) : undefined,
      ate: query.ate ? new Date(query.ate) : undefined,
      termo: query.assunto,
      categoriaId: query.categoria_id,
      idioma: query.idioma,
      destaque: query.destaque,
      pagina: query.pagina,
      por_pagina: query.por_pagina,
      direcao: query.direcao,
    };
  }

  async listar(ator: UsuarioAutenticado, query: ListarNoticiasQuery): Promise<ResultadoPaginado<NoticiaResumoDto>> {
    const r = await this.executar(ator, async (ctx) => {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!perfil) return { itens: [], total: 0 };
      const pagina = await this.d.conteudos.listar(ctx, {
        ...this.filtroBase(query),
        leitor: { perfil, incluirExpirados: false },
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'publicado_em'),
      });
      return { itens: await this.resumos(ctx, pagina.itens), total: pagina.total };
    });
    return { itens: r.itens, paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  /** Gestão: gestor/aprovador vê todas (inclusive pendentes); quem só cria vê as próprias. */
  async gestao(ator: UsuarioAutenticado, query: ListarNoticiasQuery): Promise<ResultadoPaginado<NoticiaResumoDto>> {
    const todas = this.pode(ator, AcaoPermissao.GERENCIAR) || this.pode(ator, AcaoPermissao.APROVAR);
    if (!todas && !this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    const r = await this.executar(ator, async (ctx) => {
      const pagina = await this.d.conteudos.listar(ctx, {
        ...this.filtroBase(query),
        leitor: null,
        autorId: todas ? undefined : ator.usuarioId,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'criado_em'),
      });
      return { itens: await this.resumos(ctx, pagina.itens), total: pagina.total };
    });
    return { itens: r.itens, paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  /** Sugestões: outras notícias visíveis da mesma categoria. */
  sugestoes(ator: UsuarioAutenticado, id: Id): Promise<NoticiaResumoDto[]> {
    return this.executar(ator, async (ctx) => {
      const { noticia } = await this.acesso(ctx, ator, id);
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!perfil) return [];
      const pagina = await this.d.conteudos.listar(ctx, {
        tipo: TIPO,
        leitor: { perfil, incluirExpirados: false },
        agora: this.d.relogio.agora(),
        categoriaId: noticia.categoriaId ?? undefined,
        excetoId: id,
        pagina: 1,
        por_pagina: MAX_SUGESTOES,
        ordenarPor: 'publicado_em',
        direcao: 'desc',
      });
      return this.resumos(ctx, pagina.itens);
    });
  }

  versoes(ator: UsuarioAutenticado, id: Id): Promise<VersaoNoticiaDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      return (await this.d.repo.listarVersoes(ctx, id)).map((v) => ({
        id: v.id,
        titulo: v.titulo,
        resumo: v.resumo,
        corpo_html: v.corpoHtml,
        autor: { id: v.autorId, nome: v.autorNome },
        versionado_em: v.versionadoEm.toISOString(),
      }));
    });
  }

  /** "Foi útil?" — uma avaliação por usuário (regravável). */
  avaliar(ator: UsuarioAutenticado, id: Id, util: boolean): Promise<NoticiaDetalheDto['util']> {
    return this.executar(ator, async (ctx) => {
      await this.acesso(ctx, ator, id);
      await this.d.repo.avaliar(ctx, id, ator.usuarioId, util, this.d.relogio.agora());
      return this.d.repo.resumoUtil(ctx, id, ator.usuarioId);
    });
  }

  /** Envio por e-mail: só a destinatários que enxergam a notícia publicada. */
  enviarEmail(ator: UsuarioAutenticado, id: Id, usuarioIds: readonly Id[], meta: MetadadosRequisicao): Promise<ResultadoEnvioEmailDto> {
    return this.executar(ator, async (ctx) => {
      const { noticia } = await this.exigirAutorOuGestor(ctx, ator, id);
      const agora = this.d.relogio.agora();
      const unicos = [...new Set(usuarioIds)];
      const perfis = await this.d.perfis.perfis(ctx, unicos);
      const permitidos = perfis.filter((p) => leitorPode(noticia, p, this.d.visibilidade, agora, false)).map((p) => p.usuarioId);
      if (permitidos.length > 0) {
        await this.d.notificador.notificar(ctx, {
          modulo: ModuloCodigo.NTC,
          tipo: 'noticia.compartilhada',
          titulo: noticia.titulo,
          texto: noticia.resumo,
          link: `/noticias/${id}`,
          autorId: ator.usuarioId,
          destinatarios: permitidos,
          canalEmail: true,
        });
      }
      await this.auditar(ctx, meta, 'noticia.enviar_email', id);
      return { enviados: permitidos.length, ignorados: unicos.length - permitidos.length };
    });
  }

  async imagem(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const { noticia } = await this.acesso(ctx, ator, id);
      return noticia.imagemChave === null ? null : this.d.conteudos.anexoPorChave(ctx, noticia.imagemChave);
    });
    return lerImagem(anexo, this.d.armazenamento);
  }

  /** RF-NTC-10 / RN-EXT-02: ação explícita e registrada para tornar notícia externa. */
  definirExterna(ator: UsuarioAutenticado, id: Id, externa: boolean, meta: MetadadosRequisicao): Promise<{ id: Id; externa: boolean }> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      if (this.d.repo.definirExterna) {
        await this.d.repo.definirExterna(ctx, id, externa);
      }
      await this.auditar(ctx, meta, externa ? 'noticia.marcar_externa' : 'noticia.desmarcar_externa', id);
      return { id, externa };
    });
  }
}
