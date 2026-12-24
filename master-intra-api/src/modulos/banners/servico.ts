import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  TipoConteudo,
  type BannerDto,
  type Id,
  type ListarBannersQuery,
  type SalvarBannerEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { ResolvedorEmpresa } from '../auth/ports.js';
import { exigirImagem, lerImagem, type RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { BannerRegistro, ColunaOrdenacaoBanner, RepositorioBanners } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoBanner[] = ['ordem', 'titulo', 'inicio_em'];
const ENTIDADE = 'banners';
const MAX_LOGIN = 10;
const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

export interface DependenciasServicoBanners {
  uow: UnidadeTrabalho;
  repo: RepositorioBanners;
  conteudos: RepositorioConteudos;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  empresas: ResolvedorEmpresa;
}

/** RN-CAN-02: ativo e dentro do período. */
export function bannerVigente(b: Pick<BannerRegistro, 'ativo' | 'inicioEm' | 'fimEm'>, agora: Date): boolean {
  return b.ativo && (b.inicioEm === null || b.inicioEm.getTime() <= agora.getTime()) && (b.fimEm === null || b.fimEm.getTime() > agora.getTime());
}

/** Banners (RF-CAN-01): fora do período somem automaticamente; flag de exibição na tela de login. */
export class ServicoBanners {
  constructor(private readonly d: DependenciasServicoBanners) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private gestor(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
  }

  private exigirGestor(ator: UsuarioAutenticado): void {
    if (!this.gestor(ator)) throw new ErroProibido();
  }

  private dto(b: BannerRegistro): BannerDto {
    return {
      id: b.id,
      titulo: b.titulo,
      categoria_id: b.categoriaId,
      link: b.link,
      ordem: b.ordem,
      inicio_em: iso(b.inicioEm),
      fim_em: iso(b.fimEm),
      exibir_no_login: b.exibirNoLogin,
      ativo: b.ativo,
      vigente: bannerVigente(b, this.d.relogio.agora()),
    };
  }

  private async buscarVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<BannerRegistro> {
    const b = await this.d.repo.buscar(ctx, id);
    if (!b || (!this.gestor(ator) && !bannerVigente(b, this.d.relogio.agora()))) throw new ErroNaoEncontrado('Banner não encontrado.');
    return b;
  }

  private filtro(query: ListarBannersQuery) {
    return {
      busca: query.busca,
      categoriaId: query.categoria_id,
      pagina: query.pagina,
      por_pagina: query.por_pagina,
      ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'ordem'),
      direcao: query.ordenar_por === undefined ? ('asc' as const) : query.direcao,
    };
  }

  /** Carrossel: somente vigentes. */
  async vigentes(ator: UsuarioAutenticado, query: ListarBannersQuery): Promise<ResultadoPaginado<BannerDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listar(ctx, { ...this.filtro(query), vigentesEm: this.d.relogio.agora() }));
    return { itens: r.itens.map((b) => this.dto(b)), paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  async gestao(ator: UsuarioAutenticado, query: ListarBannersQuery): Promise<ResultadoPaginado<BannerDto>> {
    this.exigirGestor(ator);
    const r = await this.executar(ator, (ctx) => this.d.repo.listar(ctx, this.filtro(query)));
    return { itens: r.itens.map((b) => this.dto(b)), paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<BannerDto> {
    return this.executar(ator, async (ctx) => this.dto(await this.buscarVisivel(ctx, ator, id)));
  }

  private async gravar(ctx: ContextoTransacao, ator: UsuarioAutenticado, atual: BannerRegistro | null, entrada: SalvarBannerEntrada): Promise<BannerRegistro> {
    if (entrada.categoria_id && !(await this.d.repo.categoriaValida(ctx, entrada.categoria_id))) {
      throw new ErroValidacao(undefined, { categoria_id: ['Categoria inválida'] });
    }
    const imagem = entrada.imagem_anexo_id ? await exigirImagem(this.d.anexos, ctx, ator, entrada.imagem_anexo_id, 'imagem_anexo_id') : null;
    const imagemChave = imagem?.chave ?? atual?.imagemChave;
    if (imagemChave === undefined) throw new ErroValidacao(undefined, { imagem_anexo_id: ['Informe a imagem do banner'] });
    const dados = {
      titulo: entrada.titulo,
      categoriaId: entrada.categoria_id ?? null,
      imagemChave,
      link: entrada.link ?? null,
      ordem: entrada.ordem,
      inicioEm: entrada.inicio_em ? new Date(entrada.inicio_em) : null,
      fimEm: entrada.fim_em ? new Date(entrada.fim_em) : null,
      exibirNoLogin: entrada.exibir_no_login,
      ativo: entrada.ativo,
    };
    const b = atual ? await this.d.repo.atualizar(ctx, atual.id, dados) : await this.d.repo.criar(ctx, dados);
    if (imagem) await this.d.conteudos.vincularAnexo(ctx, imagem.id, TipoConteudo.BANNER, b.id, ator.usuarioId);
    return b;
  }

  criar(ator: UsuarioAutenticado, entrada: SalvarBannerEntrada, meta: MetadadosRequisicao): Promise<BannerDto> {
    this.exigirGestor(ator);
    return this.executar(ator, async (ctx) => {
      const b = await this.gravar(ctx, ator, null, entrada);
      await this.d.auditoria.registrar(ctx, { acao: 'banner.criar', entidade: ENTIDADE, entidadeId: b.id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
      return this.dto(b);
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarBannerEntrada, meta: MetadadosRequisicao): Promise<BannerDto> {
    this.exigirGestor(ator);
    return this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscar(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Banner não encontrado.');
      const b = await this.gravar(ctx, ator, atual, entrada);
      await this.d.auditoria.registrar(ctx, { acao: 'banner.atualizar', entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
      return this.dto(b);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestor(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.repo.buscar(ctx, id))) throw new ErroNaoEncontrado('Banner não encontrado.');
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      await this.d.auditoria.registrar(ctx, { acao: 'banner.excluir', entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
    });
  }

  async imagem(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => this.d.conteudos.anexoPorChave(ctx, (await this.buscarVisivel(ctx, ator, id)).imagemChave));
    return lerImagem(anexo, this.d.armazenamento);
  }

  // ------------------------------------------------------------------ público (tela de login)

  private async comEmpresa<T>(slug: string, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    const empresaId = await this.d.empresas.resolverSlug(slug);
    if (empresaId === null) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return this.d.uow.executar(empresaId, op);
  }

  /** Banners vigentes marcados para a tela de login (sem sessão). */
  async login(slug: string): Promise<BannerDto[]> {
    const r = await this.comEmpresa(slug, (ctx) =>
      this.d.repo.listar(ctx, { vigentesEm: this.d.relogio.agora(), somenteLogin: true, pagina: 1, por_pagina: MAX_LOGIN, ordenarPor: 'ordem', direcao: 'asc' }),
    );
    return r.itens.map((b) => this.dto(b));
  }

  async imagemLogin(slug: string, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.comEmpresa(slug, async (ctx) => {
      const b = await this.d.repo.buscar(ctx, id);
      if (!b || !b.exibirNoLogin || !bannerVigente(b, this.d.relogio.agora())) return null;
      return this.d.conteudos.anexoPorChave(ctx, b.imagemChave);
    });
    return lerImagem(anexo, this.d.armazenamento);
  }
}
