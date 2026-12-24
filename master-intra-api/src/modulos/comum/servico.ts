import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  MODULO_DO_CONTEUDO,
  TipoConteudo,
  type BuscaQuery,
  type CategoriaDto,
  type ComentarioDto,
  type CriarComentarioEntrada,
  type Id,
  type ModuloCodigo,
  type PaginacaoEntrada,
  type RascunhoDto,
  type ResultadoBuscaDto,
  type ResumoReacoesDto,
  type SalvarCategoriaEntrada,
  type SalvarRascunhoEntrada,
  type TipoReacao,
  type VisualizacaoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
  ValorJson,
} from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { TIPOS_CONTEUDO, type ControleAcessoConteudo } from './acessoConteudo.js';
import type { RepositorioComum } from './ports.js';

/** Casos de uso transversais de conteúdo (RF-GER-04, 10, 11, 12, 13). */
export class ServicoComum {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioComum,
    private readonly acesso: ControleAcessoConteudo,
    private readonly perfis: FontePerfilVisibilidade,
    private readonly verificador: VerificadorModulo,
    private readonly notificador: Notificador,
    private readonly auditoria: RegistradorAuditoria,
    private readonly relogio: Relogio,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(
    ctx: ContextoTransacao,
    meta: MetadadosRequisicao,
    acao: string,
    entidade: string,
    id: Id,
    antesDepois?: ValorJson,
  ): Promise<void> {
    return this.auditoria.registrar(ctx, {
      acao,
      entidade,
      entidadeId: id,
      ...(antesDepois === undefined ? {} : { antesDepois }),
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  // ------------------------------------------------------------------ busca global

  /** FTS restrita aos módulos visíveis ao ator e filtrada pela visibilidade (CA-04). */
  async buscar(ator: UsuarioAutenticado, query: BuscaQuery): Promise<ResultadoPaginado<ResultadoBuscaDto>> {
    const candidatos = TIPOS_CONTEUDO.filter((t) => query.modulo === undefined || MODULO_DO_CONTEUDO[t] === query.modulo);
    const tipos = candidatos.filter((t) => this.acesso.visualizaModulo(ator, t));
    const tiposGerenciados = tipos.filter((t) => this.acesso.gerencia(ator, t));
    if (tipos.length === 0) return { itens: [], paginacao: calcularPaginacaoMeta(query, 0) };
    const pagina = await this.executar(ator, async (ctx) => {
      const perfil = await this.perfis.perfil(ctx, ator.usuarioId);
      if (!perfil) return { itens: [], total: 0 };
      return this.repo.buscar(ctx, perfil, {
        termo: query.q,
        tipos,
        tiposGerenciados,
        agora: this.relogio.agora(),
        pagina: query.pagina,
        por_pagina: query.por_pagina,
      });
    });
    return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  // ------------------------------------------------------------------ comentários

  async listarComentarios(ator: UsuarioAutenticado, conteudoId: Id, query: PaginacaoEntrada): Promise<ResultadoPaginado<ComentarioDto>> {
    const pagina = await this.executar(ator, async (ctx) => {
      await this.acesso.exigirVisivel(ctx, ator, conteudoId);
      return this.repo.listarComentarios(ctx, conteudoId, query);
    });
    return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  /** Comenta e notifica autor do conteúdo e do comentário pai — nunca o próprio autor (RN-NOT-01). */
  comentar(ator: UsuarioAutenticado, conteudoId: Id, entrada: CriarComentarioEntrada, meta: MetadadosRequisicao): Promise<ComentarioDto> {
    return this.executar(ator, async (ctx) => {
      const conteudo = await this.acesso.exigirVisivel(ctx, ator, conteudoId);
      const paiId = entrada.comentario_pai_id ?? null;
      let autorPai: Id | null = null;
      if (paiId !== null) {
        const pai = await this.repo.buscarComentario(ctx, paiId);
        if (!pai || pai.conteudoId !== conteudoId) throw new ErroValidacao('Comentário pai inválido.');
        autorPai = pai.autorId;
      }
      const comentario = await this.repo.criarComentario(ctx, {
        conteudoId,
        autorId: ator.usuarioId,
        comentarioPaiId: paiId,
        texto: entrada.texto,
      });
      await this.auditar(ctx, meta, 'comentario.criar', 'comentarios', comentario.id, { conteudo_id: conteudoId });
      const candidatos = [conteudo.autorId, ...(autorPai === null ? [] : [autorPai])];
      const destinatarios = await this.acesso.destinatariosQueVeem(ctx, conteudo, candidatos);
      await this.notificador.notificar(ctx, {
        modulo: MODULO_DO_CONTEUDO[conteudo.tipo],
        tipo: 'COMENTARIO_NOVO',
        titulo: `Novo comentário em "${conteudo.titulo}"`,
        texto: entrada.texto.slice(0, 200),
        link: `/conteudos/${conteudoId}`,
        autorId: ator.usuarioId,
        destinatarios,
        chaveAgrupamento: `comentario:conteudo:${conteudoId}`,
      });
      return comentario;
    });
  }

  /** Exclui (lógico) o comentário: autor do comentário ou gestor do módulo. */
  excluirComentario(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const comentario = await this.repo.buscarComentario(ctx, id);
      if (!comentario) throw new ErroNaoEncontrado('Comentário não encontrado.');
      const conteudo = await this.acesso.exigirVisivel(ctx, ator, comentario.conteudoId);
      if (comentario.autorId !== ator.usuarioId && !conteudo.gerencia) throw new ErroProibido();
      await this.repo.excluirComentario(ctx, id, this.relogio.agora());
      await this.auditar(ctx, meta, 'comentario.excluir', 'comentarios', id, { conteudo_id: comentario.conteudoId });
    });
  }

  // ------------------------------------------------------------------ reações

  private async alvoVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, alvoTipo: 'CONTEUDO' | 'COMENTARIO', id: Id): Promise<TipoConteudo> {
    if (alvoTipo === 'CONTEUDO') return (await this.acesso.exigirVisivel(ctx, ator, id)).tipo;
    const comentario = await this.repo.buscarComentario(ctx, id);
    if (!comentario) throw new ErroNaoEncontrado('Comentário não encontrado.');
    await this.acesso.exigirVisivel(ctx, ator, comentario.conteudoId);
    return TipoConteudo.COMENTARIO;
  }

  reagir(ator: UsuarioAutenticado, alvo: 'CONTEUDO' | 'COMENTARIO', id: Id, tipo: TipoReacao): Promise<ResumoReacoesDto> {
    return this.executar(ator, async (ctx) => {
      const alvoTipo = await this.alvoVisivel(ctx, ator, alvo, id);
      await this.repo.reagir(ctx, ator.usuarioId, alvoTipo, id, tipo);
      return this.repo.resumoReacoes(ctx, alvoTipo, id, ator.usuarioId);
    });
  }

  removerReacao(ator: UsuarioAutenticado, alvo: 'CONTEUDO' | 'COMENTARIO', id: Id): Promise<ResumoReacoesDto> {
    return this.executar(ator, async (ctx) => {
      const alvoTipo = await this.alvoVisivel(ctx, ator, alvo, id);
      await this.repo.removerReacao(ctx, ator.usuarioId, alvoTipo, id);
      return this.repo.resumoReacoes(ctx, alvoTipo, id, ator.usuarioId);
    });
  }

  resumoReacoes(ator: UsuarioAutenticado, alvo: 'CONTEUDO' | 'COMENTARIO', id: Id): Promise<ResumoReacoesDto> {
    return this.executar(ator, async (ctx) => {
      const alvoTipo = await this.alvoVisivel(ctx, ator, alvo, id);
      return this.repo.resumoReacoes(ctx, alvoTipo, id, ator.usuarioId);
    });
  }

  // ------------------------------------------------------------------ visualizações

  registrarVisualizacao(ator: UsuarioAutenticado, conteudoId: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acesso.exigirVisivel(ctx, ator, conteudoId);
      await this.repo.registrarVisualizacao(ctx, conteudoId, ator.usuarioId, this.relogio.agora());
    });
  }

  /** "Quem viu": somente autor ou gestor do módulo. */
  async listarVisualizacoes(ator: UsuarioAutenticado, conteudoId: Id, query: PaginacaoEntrada): Promise<ResultadoPaginado<VisualizacaoDto>> {
    const pagina = await this.executar(ator, async (ctx) => {
      await this.acesso.exigirAutorOuGestor(ctx, ator, conteudoId);
      return this.repo.listarVisualizacoes(ctx, conteudoId, query);
    });
    return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  // ------------------------------------------------------------------ arquivar / excluir

  definirArquivado(ator: UsuarioAutenticado, conteudoId: Id, arquivar: boolean, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const conteudo = await this.acesso.exigirAutorOuGestor(ctx, ator, conteudoId);
      const quando = arquivar ? this.relogio.agora() : null;
      await this.repo.definirArquivado(ctx, conteudoId, quando);
      await this.auditar(ctx, meta, arquivar ? 'conteudo.arquivar' : 'conteudo.desarquivar', 'conteudos', conteudoId, {
        tipo: conteudo.tipo,
      });
    });
  }

  /** Exclusão lógica com confirmação (validada na rota) e auditoria (RF-GER-11). */
  excluirConteudo(ator: UsuarioAutenticado, conteudoId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const conteudo = await this.acesso.exigirAutorOuGestor(ctx, ator, conteudoId);
      await this.repo.excluirConteudo(ctx, conteudoId, this.relogio.agora());
      await this.auditar(ctx, meta, 'conteudo.excluir', 'conteudos', conteudoId, { tipo: conteudo.tipo, titulo: conteudo.titulo });
    });
  }

  // ------------------------------------------------------------------ categorias

  private exigirModulo(ator: UsuarioAutenticado, modulo: ModuloCodigo, acao: AcaoPermissao): void {
    if (!this.verificador.podeNoModulo(ator, modulo, acao)) throw new ErroProibido();
  }

  listarCategorias(ator: UsuarioAutenticado, modulo: ModuloCodigo): Promise<CategoriaDto[]> {
    this.exigirModulo(ator, modulo, AcaoPermissao.VISUALIZAR);
    return this.executar(ator, (ctx) => this.repo.listarCategorias(ctx, modulo));
  }

  criarCategoria(ator: UsuarioAutenticado, entrada: SalvarCategoriaEntrada, meta: MetadadosRequisicao): Promise<CategoriaDto> {
    this.exigirModulo(ator, entrada.modulo, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const categoria = await this.repo.criarCategoria(ctx, entrada);
      await this.auditar(ctx, meta, 'categoria.criar', 'categorias', categoria.id, { depois: paraJson(categoria) });
      return categoria;
    });
  }

  atualizarCategoria(ator: UsuarioAutenticado, id: Id, entrada: SalvarCategoriaEntrada, meta: MetadadosRequisicao): Promise<CategoriaDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.repo.buscarCategoria(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Categoria não encontrada.');
      this.exigirModulo(ator, atual.modulo, AcaoPermissao.GERENCIAR);
      if (entrada.modulo !== atual.modulo) throw new ErroValidacao('O módulo da categoria não pode ser alterado.');
      const categoria = await this.repo.atualizarCategoria(ctx, id, entrada);
      await this.auditar(ctx, meta, 'categoria.atualizar', 'categorias', id, { antes: paraJson(atual), depois: paraJson(categoria) });
      return categoria;
    });
  }

  excluirCategoria(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.repo.buscarCategoria(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Categoria não encontrada.');
      this.exigirModulo(ator, atual.modulo, AcaoPermissao.GERENCIAR);
      await this.repo.excluirCategoria(ctx, id, this.relogio.agora());
      await this.auditar(ctx, meta, 'categoria.excluir', 'categorias', id, { antes: paraJson(atual) });
    });
  }

  // ------------------------------------------------------------------ rascunhos (próprios)

  listarRascunhos(
    ator: UsuarioAutenticado,
    filtro: { modulo?: ModuloCodigo | undefined; recurso_tipo?: string | undefined; recurso_id?: Id | undefined },
  ): Promise<RascunhoDto[]> {
    return this.executar(ator, (ctx) => this.repo.listarRascunhos(ctx, ator.usuarioId, filtro));
  }

  /** Salvamento automático: idempotente por (usuário, módulo, recurso). */
  salvarRascunho(ator: UsuarioAutenticado, entrada: SalvarRascunhoEntrada): Promise<RascunhoDto> {
    return this.executar(ator, (ctx) => this.repo.salvarRascunho(ctx, ator.usuarioId, entrada));
  }

  excluirRascunho(ator: UsuarioAutenticado, id: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      if (!(await this.repo.excluirRascunho(ctx, ator.usuarioId, id))) throw new ErroNaoEncontrado('Rascunho não encontrado.');
    });
  }
}
