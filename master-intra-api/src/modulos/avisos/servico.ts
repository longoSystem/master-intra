import {
  AbaAvisos,
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  TipoConteudo,
  type AlcanceAvisoDto,
  type AvisoDetalheDto,
  type AvisoResumoDto,
  type Id,
  type ListarAvisosQuery,
  type SalvarAvisoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import {
  destinatariosVisiveis,
  type FontePerfilVisibilidade,
  type ServicoVisibilidade,
} from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import {
  expirado,
  leitorPode,
  publicacaoDe,
  statusExibido,
  type ColunaOrdenacaoConteudo,
  type ConteudoRegistro,
  type DadosConteudo,
  type RepositorioConteudos,
} from '../comum/conteudos.js';
import type { RepositorioAvisos } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoConteudo[] = ['publicado_em', 'titulo', 'criado_em'];
const ENTIDADE = 'avisos';
const TIPO = TipoConteudo.AVISO;
const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

export interface DependenciasServicoAvisos {
  uow: UnidadeTrabalho;
  conteudos: RepositorioConteudos;
  repo: RepositorioAvisos;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

interface AcessoAviso {
  aviso: ConteudoRegistro;
  gestor: boolean;
  autor: boolean;
}

/**
 * Avisos (RF-AVI): abrir o detalhe NÃO marca como visto — só `vistar`;
 * aviso expirado sai do contador/aba "não vistos" mas continua consultável.
 */
export class ServicoAvisos {
  constructor(private readonly d: DependenciasServicoAvisos) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private pode(ator: UsuarioAutenticado, acao: AcaoPermissao): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.AVI, acao);
  }

  /** Gestor, autor ou leitor com visibilidade (inclusive expirado); senão 404. */
  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoAviso> {
    const aviso = await this.d.conteudos.buscar(ctx, TIPO, id);
    if (!aviso) throw new ErroNaoEncontrado('Aviso não encontrado.');
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const autor = aviso.autorId === ator.usuarioId;
    if (!gestor && !autor) {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!leitorPode(aviso, perfil, this.d.visibilidade, this.d.relogio.agora(), true)) throw new ErroNaoEncontrado('Aviso não encontrado.');
    }
    return { aviso, gestor, autor };
  }

  private async exigirAutorOuGestor(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoAviso> {
    const a = await this.acesso(ctx, ator, id);
    if (!a.gestor && !a.autor) throw new ErroProibido();
    return a;
  }

  private resumo(c: ConteudoRegistro, vistoEm: Date | null): AvisoResumoDto {
    const agora = this.d.relogio.agora();
    return {
      id: c.id,
      titulo: c.titulo,
      autor: { id: c.autorId, nome: c.autorNome },
      status: statusExibido(c, agora),
      publicado_em: iso(c.publicadoEm),
      expira_em: iso(c.expiraEm),
      expirado: expirado(c, agora),
      visto_em: iso(vistoEm),
    };
  }

  private detalheDto(a: AcessoAviso, vistoEm: Date | null): AvisoDetalheDto {
    return { ...this.resumo(a.aviso, vistoEm), corpo_html: a.aviso.corpoHtml ?? '', regra: a.aviso.regra, pode_gerenciar: a.gestor || a.autor };
  }

  private dados(entrada: SalvarAvisoEntrada): DadosConteudo {
    const corpoHtml = sanitizarHtml(entrada.corpo_html);
    if (corpoHtml.trim() === '') throw new ErroValidacao(undefined, { corpo_html: ['Conteúdo vazio após sanitização'] });
    const agora = this.d.relogio.agora();
    const pub = publicacaoDe(true, entrada.publicado_em, agora);
    const expiraEm = entrada.expira_em ? new Date(entrada.expira_em) : null;
    if (expiraEm && expiraEm.getTime() <= agora.getTime()) throw new ErroValidacao(undefined, { expira_em: ['A expiração deve estar no futuro'] });
    return { titulo: entrada.titulo, resumo: null, corpoHtml, categoriaId: null, ...pub, expiraEm, destaque: false, regra: entrada.regra };
  }

  /** Notifica quem enxerga o aviso quando a publicação é imediata. */
  private async notificar(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<void> {
    const aviso = await this.d.conteudos.buscar(ctx, TIPO, id);
    if (!aviso || aviso.publicadoEm === null || aviso.publicadoEm.getTime() > this.d.relogio.agora().getTime()) return;
    const perfis = await this.d.perfis.perfis(ctx);
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.AVI,
      tipo: 'aviso.publicado',
      titulo: aviso.titulo,
      link: `/avisos/${id}`,
      autorId: ator.usuarioId,
      destinatarios: destinatariosVisiveis(this.d.visibilidade, aviso.regra, perfis),
    });
  }

  // ------------------------------------------------------------------ escrita

  async criar(ator: UsuarioAutenticado, entrada: SalvarAvisoEntrada, meta: MetadadosRequisicao): Promise<AvisoDetalheDto> {
    if (!this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    const dados = this.dados(entrada);
    const id = await this.executar(ator, async (ctx) => {
      const novo = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, dados);
      await this.auditar(ctx, meta, 'aviso.criar', novo);
      await this.notificar(ctx, ator, novo);
      return novo;
    });
    return this.detalhar(ator, id);
  }

  async atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarAvisoEntrada, meta: MetadadosRequisicao): Promise<AvisoDetalheDto> {
    const dados = this.dados(entrada);
    await this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      await this.d.conteudos.atualizar(ctx, id, dados);
      await this.auditar(ctx, meta, 'aviso.atualizar', id);
    });
    return this.detalhar(ator, id);
  }

  /** Encerramento antecipado: expira agora (sai do contador, segue consultável). */
  async encerrar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<AvisoDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const { aviso } = await this.exigirAutorOuGestor(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (expirado(aviso, agora)) return;
      await this.d.conteudos.atualizar(ctx, id, { ...aviso, expiraEm: agora, imagemChave: undefined });
      await this.auditar(ctx, meta, 'aviso.encerrar', id);
    });
    return this.detalhar(ator, id);
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'aviso.excluir', id);
    });
  }

  // ------------------------------------------------------------------ leitura

  /** Detalhe: NÃO marca como visto. */
  detalhar(ator: UsuarioAutenticado, id: Id): Promise<AvisoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const vistos = await this.d.repo.vistosDoUsuario(ctx, [id], ator.usuarioId);
      return this.detalheDto(a, vistos.get(id) ?? null);
    });
  }

  vistar(ator: UsuarioAutenticado, id: Id): Promise<{ visto_em: string }> {
    return this.executar(ator, async (ctx) => {
      await this.acesso(ctx, ator, id);
      const quando = await this.d.repo.marcarVisto(ctx, id, ator.usuarioId, this.d.relogio.agora());
      return { visto_em: quando.toISOString() };
    });
  }

  /** Abas Não vistos / Vistos / Todos com filtros (período, assunto, criador). */
  async listar(ator: UsuarioAutenticado, query: ListarAvisosQuery): Promise<ResultadoPaginado<AvisoResumoDto>> {
    const pagina = await this.executar(ator, async (ctx) => {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!perfil) return { itens: [], total: 0, vistos: new Map<Id, Date>() };
      const r = await this.d.conteudos.listar(ctx, {
        tipo: TIPO,
        leitor: { perfil, incluirExpirados: query.aba !== AbaAvisos.NAO_VISTOS },
        agora: this.d.relogio.agora(),
        de: query.de ? new Date(query.de) : undefined,
        ate: query.ate ? new Date(query.ate) : undefined,
        termo: query.assunto,
        autorId: query.autor_id,
        visto: query.aba === AbaAvisos.TODOS ? undefined : { usuarioId: ator.usuarioId, visto: query.aba === AbaAvisos.VISTOS },
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'publicado_em'),
        direcao: query.direcao,
      });
      const vistos = await this.d.repo.vistosDoUsuario(ctx, r.itens.map((i) => i.id), ator.usuarioId);
      return { ...r, vistos };
    });
    return { itens: pagina.itens.map((c) => this.resumo(c, pagina.vistos.get(c.id) ?? null)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  /** Gestão: gestor vê todos; quem só cria vê os próprios. */
  async gestao(ator: UsuarioAutenticado, query: ListarAvisosQuery): Promise<ResultadoPaginado<AvisoResumoDto>> {
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    if (!gestor && !this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    const pagina = await this.executar(ator, (ctx) =>
      this.d.conteudos.listar(ctx, {
        tipo: TIPO,
        leitor: null,
        agora: this.d.relogio.agora(),
        de: query.de ? new Date(query.de) : undefined,
        ate: query.ate ? new Date(query.ate) : undefined,
        termo: query.assunto,
        autorId: gestor ? query.autor_id : ator.usuarioId,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'criado_em'),
        direcao: query.direcao,
      }),
    );
    return { itens: pagina.itens.map((c) => this.resumo(c, null)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  /** Alcance: quem viu / não viu e percentual (autor ou gestor). */
  alcance(ator: UsuarioAutenticado, id: Id): Promise<AlcanceAvisoDto> {
    return this.executar(ator, async (ctx) => {
      const { aviso } = await this.exigirAutorOuGestor(ctx, ator, id);
      const perfis = await this.d.perfis.perfis(ctx);
      const publico = new Set(destinatariosVisiveis(this.d.visibilidade, aviso.regra, perfis).filter((u) => u !== aviso.autorId));
      const viram = (await this.d.repo.vistos(ctx, id)).filter((v) => publico.has(v.usuarioId));
      const quemViu = new Set(viram.map((v) => v.usuarioId));
      const faltam = [...publico].filter((u) => !quemViu.has(u));
      const nomes = await this.d.repo.nomes(ctx, faltam);
      const total = publico.size;
      return {
        total,
        vistos: viram.length,
        nao_vistos: faltam.length,
        percentual: total === 0 ? 0 : Math.round((viram.length / total) * 1000) / 10,
        viram: viram.map((v) => ({ usuario: { id: v.usuarioId, nome: v.nome }, visto_em: v.vistoEm.toISOString() })),
        nao_viram: faltam.map((u) => ({ id: u, nome: nomes.get(u) ?? '' })).sort((a, b) => a.nome.localeCompare(b.nome)),
      };
    });
  }
}
