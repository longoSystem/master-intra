import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  SecaoInstitucional,
  TipoConteudo,
  type DadosInstitucionaisDto,
  type Id,
  type ListarPaginasInstitucionaisQuery,
  type PaginaInstitucionalDto,
  type SalvarDadosInstitucionaisEntrada,
  type SalvarPaginaInstitucionalEntrada,
  type UnidadeInstitucionalDto,
  type VisaoInstitucionalDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { dataIso, paraData } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade, PerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { exigirImagem, leitorPode, lerImagem, publicacaoDe, type ConteudoRegistro, type RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { DadosEmpresaRegistro, PosicaoPagina, RepositorioInstitucional } from './ports.js';

const TIPO = TipoConteudo.PAGINA_INSTITUCIONAL;
const ENTIDADE = 'institucional';

export interface DependenciasServicoInstitucional {
  uow: UnidadeTrabalho;
  conteudos: RepositorioConteudos;
  repo: RepositorioInstitucional;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export type ImagemInstitucional = 'capa' | 'logotipo';

/** Institucional (RF-INS): leitura para quem visualiza INS; edição só para quem gerencia. */
export class ServicoInstitucional {
  constructor(private readonly d: DependenciasServicoInstitucional) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private gestor(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.INS, AcaoPermissao.GERENCIAR);
  }

  private exigirGestor(ator: UsuarioAutenticado): void {
    if (!this.gestor(ator)) throw new ErroProibido();
  }

  private dadosDto(r: DadosEmpresaRegistro | null): DadosInstitucionaisDto {
    return {
      razao_social: r?.razaoSocial ?? null,
      nome_fantasia: r?.nomeFantasia ?? null,
      cnpj: r?.cnpj ?? null,
      ramo_atividade: r?.ramoAtividade ?? null,
      data_fundacao: r ? dataIso(r.dataFundacao) : null,
      endereco: r?.endereco ?? null,
      site_url: r?.siteUrl ?? null,
      possui_capa: (r?.capaChave ?? null) !== null,
      possui_logotipo: (r?.logotipoChave ?? null) !== null,
      atualizado_em: r ? r.atualizadoEm.toISOString() : null,
    };
  }

  private paginaDto(c: ConteudoRegistro, p: PosicaoPagina | undefined): PaginaInstitucionalDto {
    return {
      id: c.id,
      secao: p?.secao ?? SecaoInstitucional.SOBRE,
      titulo: c.titulo,
      corpo_html: c.corpoHtml,
      ordem: p?.ordem ?? 0,
      possui_imagem: c.imagemChave !== null,
      regra: c.regra,
      atualizado_em: c.atualizadoEm.toISOString(),
    };
  }

  private async paginasDto(ctx: ContextoTransacao, itens: readonly ConteudoRegistro[]): Promise<PaginaInstitucionalDto[]> {
    const posicoes = await this.d.repo.posicoes(ctx, itens.map((i) => i.id));
    return itens.map((c) => this.paginaDto(c, posicoes.get(c.id)));
  }

  /** Leitor: só páginas publicadas e visíveis; gestor: todas. */
  private async leitor(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<{ perfil: PerfilVisibilidade; incluirExpirados: boolean } | null | 'sem-perfil'> {
    if (this.gestor(ator)) return null;
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    return perfil ? { perfil, incluirExpirados: false } : 'sem-perfil';
  }

  private async pagina(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ConteudoRegistro> {
    const c = await this.d.conteudos.buscar(ctx, TIPO, id);
    if (!c) throw new ErroNaoEncontrado('Página não encontrada.');
    if (!this.gestor(ator)) {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!leitorPode(c, perfil, this.d.visibilidade, this.d.relogio.agora(), false)) throw new ErroNaoEncontrado('Página não encontrada.');
    }
    return c;
  }

  // ------------------------------------------------------------------ leitura

  visao(ator: UsuarioAutenticado): Promise<VisaoInstitucionalDto> {
    return this.executar(ator, async (ctx) => {
      const leitor = await this.leitor(ctx, ator);
      const primeira = async (secao: SecaoInstitucional): Promise<PaginaInstitucionalDto | null> => {
        if (leitor === 'sem-perfil') return null;
        const r = await this.d.conteudos.listar(ctx, {
          tipo: TIPO,
          leitor: leitor ?? null,
          agora: this.d.relogio.agora(),
          secao,
          pagina: 1,
          por_pagina: 1,
          ordenarPor: 'criado_em',
          direcao: 'asc',
        });
        const [c] = r.itens;
        return c ? ((await this.paginasDto(ctx, [c]))[0] ?? null) : null;
      };
      return {
        dados: this.dadosDto(await this.d.repo.dados(ctx)),
        missao: await primeira(SecaoInstitucional.MISSAO),
        visao: await primeira(SecaoInstitucional.VISAO),
        valores: await primeira(SecaoInstitucional.VALORES),
        sobre: await primeira(SecaoInstitucional.SOBRE),
      };
    });
  }

  dados(ator: UsuarioAutenticado): Promise<DadosInstitucionaisDto> {
    return this.executar(ator, async (ctx) => this.dadosDto(await this.d.repo.dados(ctx)));
  }

  /** Páginas por seção (fotos paginadas, políticas, documentos...). */
  async paginas(ator: UsuarioAutenticado, query: ListarPaginasInstitucionaisQuery): Promise<ResultadoPaginado<PaginaInstitucionalDto>> {
    const r = await this.executar(ator, async (ctx) => {
      const leitor = await this.leitor(ctx, ator);
      if (leitor === 'sem-perfil') return { itens: [], total: 0 };
      const pagina = await this.d.conteudos.listar(ctx, {
        tipo: TIPO,
        leitor,
        agora: this.d.relogio.agora(),
        secao: query.secao,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: query.ordenar_por === 'titulo' ? 'titulo' : 'criado_em',
        direcao: query.direcao,
      });
      return { itens: await this.paginasDto(ctx, pagina.itens), total: pagina.total };
    });
    return { itens: r.itens, paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  detalharPagina(ator: UsuarioAutenticado, id: Id): Promise<PaginaInstitucionalDto> {
    return this.executar(ator, async (ctx) => {
      const c = await this.pagina(ctx, ator, id);
      return this.paginaDto(c, (await this.d.repo.posicoes(ctx, [id])).get(id));
    });
  }

  unidades(ator: UsuarioAutenticado): Promise<UnidadeInstitucionalDto[]> {
    return this.executar(ator, (ctx) => this.d.repo.unidades(ctx));
  }

  async imagemPagina(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const c = await this.pagina(ctx, ator, id);
      return c.imagemChave === null ? null : this.d.conteudos.anexoPorChave(ctx, c.imagemChave);
    });
    return lerImagem(anexo, this.d.armazenamento);
  }

  async imagemEmpresa(ator: UsuarioAutenticado, qual: ImagemInstitucional): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const r = await this.d.repo.dados(ctx);
      const chave = qual === 'capa' ? r?.capaChave : r?.logotipoChave;
      return chave ? this.d.conteudos.anexoPorChave(ctx, chave) : null;
    });
    return lerImagem(anexo, this.d.armazenamento);
  }

  // ------------------------------------------------------------------ edição (GERENCIAR)

  async salvarDados(ator: UsuarioAutenticado, entrada: SalvarDadosInstitucionaisEntrada, meta: MetadadosRequisicao): Promise<DadosInstitucionaisDto> {
    this.exigirGestor(ator);
    return this.executar(ator, async (ctx) => {
      const capa = entrada.capa_anexo_id ? await exigirImagem(this.d.anexos, ctx, ator, entrada.capa_anexo_id, 'capa_anexo_id') : null;
      const logo = entrada.logotipo_anexo_id ? await exigirImagem(this.d.anexos, ctx, ator, entrada.logotipo_anexo_id, 'logotipo_anexo_id') : null;
      const r = await this.d.repo.salvarDados(ctx, {
        razaoSocial: entrada.razao_social,
        nomeFantasia: entrada.nome_fantasia ?? null,
        cnpj: entrada.cnpj ?? null,
        ramoAtividade: entrada.ramo_atividade ?? null,
        dataFundacao: entrada.data_fundacao ? paraData(entrada.data_fundacao) : null,
        endereco: entrada.endereco ?? null,
        siteUrl: entrada.site_url ?? null,
        ...(capa ? { capaChave: capa.chave } : {}),
        ...(logo ? { logotipoChave: logo.chave } : {}),
      });
      for (const a of [capa, logo]) if (a) await this.d.conteudos.vincularAnexo(ctx, a.id, TIPO, r.id, ator.usuarioId);
      await this.auditar(ctx, meta, 'institucional.dados', r.id);
      return this.dadosDto(r);
    });
  }

  private async gravarPagina(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id | null, entrada: SalvarPaginaInstitucionalEntrada): Promise<Id> {
    const imagem = entrada.imagem_anexo_id ? await exigirImagem(this.d.anexos, ctx, ator, entrada.imagem_anexo_id, 'imagem_anexo_id') : null;
    const corpo = entrada.corpo_html ? sanitizarHtml(entrada.corpo_html) : null;
    const dados = {
      titulo: entrada.titulo,
      resumo: null,
      corpoHtml: corpo,
      categoriaId: null,
      ...publicacaoDe(true, null, this.d.relogio.agora()),
      expiraEm: null,
      destaque: false,
      ...(imagem ? { imagemChave: imagem.chave } : {}),
      regra: entrada.regra,
    };
    let alvo: Id;
    if (id === null) {
      alvo = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, dados);
    } else {
      const atual = await this.pagina(ctx, ator, id);
      // Preserva a data de publicação original.
      await this.d.conteudos.atualizar(ctx, id, { ...dados, publicadoEm: atual.publicadoEm ?? dados.publicadoEm });
      alvo = id;
    }
    if (imagem) await this.d.conteudos.vincularAnexo(ctx, imagem.id, TIPO, alvo, ator.usuarioId);
    await this.d.repo.salvarPosicao(ctx, alvo, { secao: entrada.secao, ordem: entrada.ordem });
    return alvo;
  }

  async criarPagina(ator: UsuarioAutenticado, entrada: SalvarPaginaInstitucionalEntrada, meta: MetadadosRequisicao): Promise<PaginaInstitucionalDto> {
    this.exigirGestor(ator);
    const id = await this.executar(ator, async (ctx) => {
      const novo = await this.gravarPagina(ctx, ator, null, entrada);
      await this.auditar(ctx, meta, 'institucional.pagina.criar', novo);
      return novo;
    });
    return this.detalharPagina(ator, id);
  }

  async atualizarPagina(ator: UsuarioAutenticado, id: Id, entrada: SalvarPaginaInstitucionalEntrada, meta: MetadadosRequisicao): Promise<PaginaInstitucionalDto> {
    this.exigirGestor(ator);
    await this.executar(ator, async (ctx) => {
      await this.gravarPagina(ctx, ator, id, entrada);
      await this.auditar(ctx, meta, 'institucional.pagina.atualizar', id);
    });
    return this.detalharPagina(ator, id);
  }

  excluirPagina(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestor(ator);
    return this.executar(ator, async (ctx) => {
      await this.pagina(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'institucional.pagina.excluir', id);
    });
  }
}
