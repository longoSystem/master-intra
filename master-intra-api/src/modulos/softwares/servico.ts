import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  type AcessoSoftwareDto,
  type CategoriaSoftwareDto,
  type Id,
  type ListarSoftwaresQuery,
  type MaisAcessadosQuery,
  type SalvarCategoriaSoftwareEntrada,
  type SalvarSoftwareEntrada,
  type SoftwareDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { deslocamento, resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { PoliticaUrl } from './politicaUrl.js';
import type { DadosSoftware, RepositorioSoftwares, SoftwareRegistro, VerificadorLinks } from './ports.js';

const NAO_ENCONTRADO = 'Software não encontrado.';
const CATEGORIA_NAO_ENCONTRADA = 'Categoria não encontrada.';
const COLUNAS = ['nome', 'acessos'] as const;
/** Reverificação no máximo diária; lote pequeno por ciclo do worker. */
const INTERVALO_REVERIFICACAO_MS = 24 * 60 * 60 * 1000;
const LOTE_VERIFICACAO = 20;

export interface DependenciasServicoSoftwares {
  uow: UnidadeTrabalho;
  repo: RepositorioSoftwares;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  notificador: Notificador;
  relogio: Relogio;
  politicaUrl: PoliticaUrl;
  verificadorLinks: VerificadorLinks;
}

/** Softwares e links úteis (RF-SOF-01..08, RN-SOF-01/02). */
export class ServicoSoftwares {
  constructor(private readonly d: DependenciasServicoSoftwares) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private gestor(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.SOF, AcaoPermissao.GERENCIAR);
  }

  private exigirGestao(ator: UsuarioAutenticado): void {
    if (!this.gestor(ator)) throw new ErroProibido();
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  /** RN-GER-02: gestor vê o catálogo inteiro; demais só o que a regra de visibilidade permite. */
  private async visiveis(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<SoftwareRegistro[]> {
    const todos = await this.d.repo.todos(ctx);
    if (this.gestor(ator)) return todos;
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    return perfil ? this.d.visibilidade.filtrar(todos, (s) => s.regra, perfil) : [];
  }

  private async visivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<SoftwareRegistro> {
    const s = await this.d.repo.buscar(ctx, id);
    if (!s) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
    if (this.gestor(ator)) return s;
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    if (!perfil || !this.d.visibilidade.visivel(s.regra, perfil)) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
    return s;
  }

  private dto(s: SoftwareRegistro, favoritos: ReadonlySet<Id>, gestor: boolean): SoftwareDto {
    return {
      id: s.id,
      tipo: s.tipo,
      nome: s.nome,
      url: s.url,
      descricao: s.descricao,
      icone: s.icone,
      categoria: s.categoria,
      acessos: s.acessos,
      favorito: favoritos.has(s.id),
      regra: gestor ? s.regra : null,
      link_ok: gestor ? s.linkOk : null,
      link_verificado_em: gestor ? (s.linkVerificadoEm?.toISOString() ?? null) : null,
    };
  }

  private async dados(ctx: ContextoTransacao, e: SalvarSoftwareEntrada): Promise<DadosSoftware> {
    const url = this.d.politicaUrl.validar(e.url);
    if (url === null) throw new ErroValidacao(undefined, { url: ['URL deve usar HTTPS (ou um host interno autorizado) e não pode conter credenciais'] });
    const categoriaId = e.categoria_id ?? null;
    if (categoriaId !== null && !(await this.d.repo.buscarCategoria(ctx, categoriaId))) {
      throw new ErroValidacao(undefined, { categoria_id: [CATEGORIA_NAO_ENCONTRADA] });
    }
    return { tipo: e.tipo, nome: e.nome, url, descricao: e.descricao ?? null, icone: e.icone ?? null, categoriaId, regra: e.regra };
  }

  // ------------------------------------------------------------------ categorias

  /** RF-SOF-03: categorias com a contagem de itens visíveis ao usuário. */
  categorias(ator: UsuarioAutenticado): Promise<CategoriaSoftwareDto[]> {
    return this.executar(ator, async (ctx) => {
      const [categorias, itens] = await Promise.all([this.d.repo.categorias(ctx), this.visiveis(ctx, ator)]);
      return categorias.map((c) => ({ id: c.id, nome: c.nome, icone: c.icone, ordem: c.ordem, total: itens.filter((s) => s.categoriaId === c.id).length }));
    });
  }

  criarCategoria(ator: UsuarioAutenticado, e: SalvarCategoriaSoftwareEntrada, meta: MetadadosRequisicao): Promise<CategoriaSoftwareDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarCategoria(ctx, { nome: e.nome, icone: e.icone ?? null, ordem: e.ordem });
      await this.auditar(ctx, meta, 'software_categoria.criar', 'categorias', id);
      return { id, nome: e.nome, icone: e.icone ?? null, ordem: e.ordem, total: 0 };
    });
  }

  atualizarCategoria(ator: UsuarioAutenticado, id: Id, e: SalvarCategoriaSoftwareEntrada, meta: MetadadosRequisicao): Promise<CategoriaSoftwareDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscarCategoria(ctx, id))) throw new ErroNaoEncontrado(CATEGORIA_NAO_ENCONTRADA);
      await this.d.repo.atualizarCategoria(ctx, id, { nome: e.nome, icone: e.icone ?? null, ordem: e.ordem });
      await this.auditar(ctx, meta, 'software_categoria.atualizar', 'categorias', id);
      const total = (await this.d.repo.todos(ctx)).filter((s) => s.categoriaId === id).length;
      return { id, nome: e.nome, icone: e.icone ?? null, ordem: e.ordem, total };
    });
  }

  excluirCategoria(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscarCategoria(ctx, id))) throw new ErroNaoEncontrado(CATEGORIA_NAO_ENCONTRADA);
      if (!(await this.d.repo.excluirCategoria(ctx, id, this.d.relogio.agora()))) throw new ErroConflito('Categoria possui softwares vinculados.');
      await this.auditar(ctx, meta, 'software_categoria.excluir', 'categorias', id);
    });
  }

  // ------------------------------------------------------------------ catálogo

  /** RF-SOF-02/04/05/08: busca, filtro por categoria/tipo (links úteis) e favoritos. */
  listar(ator: UsuarioAutenticado, q: ListarSoftwaresQuery): Promise<ResultadoPaginado<SoftwareDto>> {
    return this.executar(ator, async (ctx) => {
      const [itens, favoritos] = await Promise.all([this.visiveis(ctx, ator), this.d.repo.favoritos(ctx, ator.usuarioId)]);
      const favs = new Set(favoritos);
      const termo = q.busca?.toLocaleLowerCase('pt-BR');
      const filtrados = itens.filter(
        (s) =>
          (q.tipo === undefined || s.tipo === q.tipo) &&
          (q.categoria_id === undefined || s.categoriaId === q.categoria_id) &&
          (q.favoritos !== true || favs.has(s.id)) &&
          (termo === undefined || `${s.nome} ${s.descricao ?? ''}`.toLocaleLowerCase('pt-BR').includes(termo)),
      );
      const coluna = resolverOrdenacao(q.ordenar_por, COLUNAS, 'nome');
      const sinal = q.direcao === 'desc' ? -1 : 1;
      filtrados.sort((a, b) => sinal * (coluna === 'acessos' ? a.acessos - b.acessos : a.nome.localeCompare(b.nome, 'pt-BR')) || a.id - b.id);
      const gestor = this.gestor(ator);
      const pagina = filtrados.slice(deslocamento(q), deslocamento(q) + q.por_pagina);
      return { itens: pagina.map((s) => this.dto(s, favs, gestor)), paginacao: calcularPaginacaoMeta(q, filtrados.length) };
    });
  }

  /** RF-SOF-06: mais acessados entre os visíveis. */
  maisAcessados(ator: UsuarioAutenticado, q: MaisAcessadosQuery): Promise<SoftwareDto[]> {
    return this.executar(ator, async (ctx) => {
      const [itens, favoritos] = await Promise.all([this.visiveis(ctx, ator), this.d.repo.favoritos(ctx, ator.usuarioId)]);
      const favs = new Set(favoritos);
      const gestor = this.gestor(ator);
      return itens
        .filter((s) => s.acessos > 0)
        .sort((a, b) => b.acessos - a.acessos || a.id - b.id)
        .slice(0, q.limite)
        .map((s) => this.dto(s, favs, gestor));
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<SoftwareDto> {
    return this.executar(ator, async (ctx) => {
      const s = await this.visivel(ctx, ator, id);
      const favs = new Set(await this.d.repo.favoritos(ctx, ator.usuarioId));
      return this.dto(s, favs, this.gestor(ator));
    });
  }

  criar(ator: UsuarioAutenticado, e: SalvarSoftwareEntrada, meta: MetadadosRequisicao): Promise<SoftwareDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criar(ctx, await this.dados(ctx, e));
      await this.auditar(ctx, meta, 'software.criar', 'softwares', id);
      const s = await this.d.repo.buscar(ctx, id);
      if (!s) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      return this.dto(s, new Set(), true);
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, e: SalvarSoftwareEntrada, meta: MetadadosRequisicao): Promise<SoftwareDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscar(ctx, id))) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      await this.d.repo.atualizar(ctx, id, await this.dados(ctx, e));
      await this.auditar(ctx, meta, 'software.atualizar', 'softwares', id);
      const s = await this.d.repo.buscar(ctx, id);
      if (!s) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      return this.dto(s, new Set(await this.d.repo.favoritos(ctx, ator.usuarioId)), true);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscar(ctx, id))) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'software.excluir', 'softwares', id);
    });
  }

  favoritar(ator: UsuarioAutenticado, id: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.visivel(ctx, ator, id);
      await this.d.repo.favoritar(ctx, id, ator.usuarioId);
    });
  }

  desfavoritar(ator: UsuarioAutenticado, id: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.visivel(ctx, ator, id);
      await this.d.repo.desfavoritar(ctx, id, ator.usuarioId);
    });
  }

  /** RF-SOF-06: contabiliza o acesso e devolve a URL a abrir. */
  acessar(ator: UsuarioAutenticado, id: Id): Promise<AcessoSoftwareDto> {
    return this.executar(ator, async (ctx) => {
      const s = await this.visivel(ctx, ator, id);
      return { url: s.url, acessos: await this.d.repo.registrarAcesso(ctx, id) };
    });
  }

  // ------------------------------------------------------------------ verificação periódica

  /** RF-SOF-07: verifica um lote de links; alerta os gestores apenas na transição para "quebrado". */
  async verificarLinks(ctx: ContextoTransacao, agora: Date): Promise<void> {
    const lote = await this.d.repo.paraVerificar(ctx, new Date(agora.getTime() - INTERVALO_REVERIFICACAO_MS), LOTE_VERIFICACAO);
    const quebrados: string[] = [];
    for (const item of lote) {
      const anterior = await this.d.repo.buscar(ctx, item.id);
      const resultado = await this.d.verificadorLinks.verificar(item.url);
      await this.d.repo.registrarVerificacao(ctx, item.id, resultado, agora);
      if (!resultado.ok && anterior?.linkOk !== false) quebrados.push(item.nome);
    }
    if (quebrados.length === 0) return;
    const gestores = await this.d.repo.gestores(ctx);
    if (gestores.length === 0) return;
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.SOF,
      tipo: 'software.link_indisponivel',
      titulo: 'Links de softwares indisponíveis',
      texto: quebrados.join(', ').slice(0, 500),
      link: '/softwares',
      autorId: null,
      destinatarios: gestores,
      chaveAgrupamento: 'software.link_indisponivel',
    });
  }
}
