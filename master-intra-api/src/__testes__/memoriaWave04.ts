/**
 * Fakes em memória da Wave 04 (serviços comuns, notificações, início, LGPD e admin).
 * Todo registro carrega `empresaId` e os repositórios filtram por `ctx.empresaId` (simula a RLS).
 */
import {
  BaseLegalLgpd,
  MODULO_DO_CONTEUDO,
  ModuloCodigo,
  NOME_USUARIO_REMOVIDO,
  SituacaoUsuario,
  StatusIncidenteLgpd,
  StatusPublicacao,
  TipoConteudo,
  type AnexoDto,
  type ArmazenamentoModuloDto,
  type CategoriaDto,
  type ChaveParametro,
  type ComentarioDto,
  type ConsentimentoDto,
  type CriarIncidenteLgpdEntrada,
  type Id,
  type IncidenteLgpdDto,
  type JsonValor,
  type LogAuditoriaDto,
  type ModoEliminacaoLgpd,
  type ModuloMenuAdminDto,
  type NotificacaoDto,
  type OperacaoTratamentoDto,
  type RascunhoDto,
  type RegraVisibilidade,
  type ResultadoBuscaDto,
  type SalvarCategoriaEntrada,
  type SalvarIdentidadeEntrada,
  type SalvarMenuEntrada,
  type SalvarOperacaoTratamentoEntrada,
  type SalvarRascunhoEntrada,
  type StatusAntivirus,
  type TipoReacao,
  type VisualizacaoDto,
} from '@master-intra/contratos';
import type { RepositorioParametros } from '../compartilhado/parametros/index.js';
import type {
  ArmazenamentoArquivos,
  ArquivoArmazenado,
  CargaTarefa,
  ContextoTransacao,
  FilaTarefas,
  IsoladorTransacao,
  Relogio,
  TarefaFila,
} from '../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import {
  ServicoVisibilidade,
  type FontePerfilVisibilidade,
  type PerfilVisibilidade,
} from '../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ColunaOrdenacaoAuditoria, FiltroAuditoria, IdentidadeGravada, RepositorioAdmin } from '../modulos/admin/ports.js';
import { publicadoEm } from '../modulos/comum/acessoConteudo.js';
import type {
  AnexoInterno,
  ComentarioAcesso,
  ConteudoAcesso,
  FiltroBusca,
  NovoAnexo,
  NovoComentario,
  Pagina,
  RepositorioComum,
} from '../modulos/comum/ports.js';
import type { FonteContadoresInicio } from '../modulos/inicio/ports.js';
import type {
  AlteracaoIncidente,
  AlteracaoSolicitacao,
  ComentarioTitular,
  DadosTitular,
  FiltroSolicitacoes,
  NovaSolicitacao,
  PoliticaVigente,
  RepositorioLgpd,
  SolicitacaoRegistro,
} from '../modulos/lgpd/ports.js';
import type {
  ContatoEmail,
  FiltroNotificacoes,
  NovaNotificacao,
  PreferenciaGravada,
  RepositorioNotificacoes,
} from '../modulos/notificacoes/ports.js';
import type { AuditoriaMemoria, BancoMemoria } from './memoria.js';

type DoTenant<T> = T & { empresaId: Id };

function paginar<T>(itens: readonly T[], pagina: Pagina): PaginaRegistros<T> {
  const inicio = deslocamento(pagina);
  return { itens: itens.slice(inicio, inicio + pagina.por_pagina), total: itens.length };
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export interface ConteudoMemoria extends DoTenant<ConteudoAcesso> {
  resumo: string | null;
  corpoHtml?: string | null;
  excluidoEm: Date | null;
}

export interface ComentarioMemoria extends DoTenant<ComentarioDto> {
  excluidoEm: Date | null;
}

export interface AnexoMemoria extends DoTenant<AnexoInterno> {
  excluidoEm: Date | null;
}

export interface NotificacaoMemoria extends DoTenant<NotificacaoDto> {
  usuarioId: Id;
  chaveAgrupamento: string | null;
}

/** Estado compartilhado dos fakes da Wave 04. */
export class DadosWave04 {
  readonly conteudos: ConteudoMemoria[] = [];
  readonly comentarios: ComentarioMemoria[] = [];
  readonly reacoes: DoTenant<{ usuarioId: Id; alvoTipo: TipoConteudo; alvoId: Id; tipo: TipoReacao }>[] = [];
  readonly visualizacoes: DoTenant<{ conteudoId: Id; usuarioId: Id; quando: Date }>[] = [];
  readonly avisosVistos: DoTenant<{ conteudoId: Id; usuarioId: Id }>[] = [];
  readonly categorias: (DoTenant<CategoriaDto> & { excluidoEm: Date | null })[] = [];
  readonly rascunhos: DoTenant<RascunhoDto & { usuarioId: Id }>[] = [];
  readonly anexos: AnexoMemoria[] = [];
  readonly notificacoes: NotificacaoMemoria[] = [];
  readonly preferencias: DoTenant<PreferenciaGravada>[] = [];
  /** Segmentos efetivos por usuário. */
  readonly segmentos = new Map<Id, Id[]>();

  constructor(
    readonly banco: BancoMemoria,
    readonly relogio: Relogio,
  ) {}

  /** Cria um conteúdo publicado (por padrão) com a regra informada. */
  criarConteudo(
    empresaId: Id,
    autorId: Id,
    titulo: string,
    regra: RegraVisibilidade,
    extra: Partial<Omit<ConteudoMemoria, 'id' | 'empresaId' | 'autorId' | 'titulo' | 'regra'>> = {},
  ): Id {
    const id = this.banco.proximoId();
    this.conteudos.push({
      id,
      empresaId,
      tipo: TipoConteudo.AVISO,
      autorId,
      titulo,
      status: StatusPublicacao.PUBLICADO,
      publicadoEm: new Date(this.relogio.agora().getTime() - 60_000),
      expiraEm: null,
      arquivadoEm: null,
      regra,
      resumo: null,
      excluidoEm: null,
      ...extra,
    });
    return id;
  }
}

// ------------------------------------------------------------------ visibilidade

export class FontePerfisMemoria implements FontePerfilVisibilidade {
  constructor(private readonly d: DadosWave04) {}

  private perfilDe(u: { id: Id; unidade_id: Id | null; departamento_id: Id | null; cargo_id: Id | null }): PerfilVisibilidade {
    return {
      usuarioId: u.id,
      unidadeId: u.unidade_id,
      departamentoId: u.departamento_id,
      cargoId: u.cargo_id,
      segmentoIds: this.d.segmentos.get(u.id) ?? [],
    };
  }

  perfil(ctx: ContextoTransacao, usuarioId: Id): Promise<PerfilVisibilidade | null> {
    const u = this.d.banco.usuarios.find((x) => x.id === usuarioId && x.empresaId === ctx.empresaId && x.situacao === SituacaoUsuario.ATIVO);
    return Promise.resolve(u ? this.perfilDe(u) : null);
  }

  perfis(ctx: ContextoTransacao, usuarioIds?: readonly Id[]): Promise<PerfilVisibilidade[]> {
    return Promise.resolve(
      this.d.banco.usuarios
        .filter((u) => u.empresaId === ctx.empresaId && u.situacao === SituacaoUsuario.ATIVO)
        .filter((u) => usuarioIds === undefined || usuarioIds.includes(u.id))
        .map((u) => this.perfilDe(u)),
    );
  }
}

// ------------------------------------------------------------------ comum

export class RepositorioComumMemoria implements RepositorioComum {
  private readonly visibilidade = new ServicoVisibilidade();
  constructor(private readonly d: DadosWave04) {}

  private nome(id: Id): string {
    return this.d.banco.usuarios.find((u) => u.id === id)?.nome ?? '';
  }

  private conteudo(ctx: ContextoTransacao, id: Id): ConteudoMemoria | undefined {
    return this.d.conteudos.find((c) => c.id === id && c.empresaId === ctx.empresaId && c.excluidoEm === null);
  }

  buscarConteudo(ctx: ContextoTransacao, id: Id): Promise<ConteudoAcesso | null> {
    const c = this.conteudo(ctx, id);
    if (!c) return Promise.resolve(null);
    const { empresaId: _e, resumo: _r, excluidoEm: _x, ...acesso } = c;
    return Promise.resolve(acesso);
  }

  buscar(ctx: ContextoTransacao, perfil: PerfilVisibilidade, filtro: FiltroBusca): Promise<PaginaRegistros<ResultadoBuscaDto>> {
    const termo = normalizar(filtro.termo);
    const itens = this.d.conteudos
      .filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null && filtro.tipos.includes(c.tipo))
      .filter((c) => normalizar(`${c.titulo} ${c.resumo ?? ''}`).includes(termo))
      .filter(
        (c) =>
          filtro.tiposGerenciados.includes(c.tipo) ||
          c.autorId === perfil.usuarioId ||
          (publicadoEm(c, filtro.agora) && this.visibilidade.visivel(c.regra, perfil)),
      )
      .map<ResultadoBuscaDto>((c) => ({
        id: c.id,
        tipo: c.tipo,
        modulo: MODULO_DO_CONTEUDO[c.tipo],
        titulo: c.titulo,
        resumo: c.resumo,
        publicado_em: c.publicadoEm?.toISOString() ?? null,
        relevancia: 1,
      }));
    return Promise.resolve(paginar(itens, filtro));
  }

  listarComentarios(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<ComentarioDto>> {
    const itens = this.d.comentarios
      .filter((c) => c.empresaId === ctx.empresaId && c.conteudo_id === conteudoId && c.excluidoEm === null)
      .map(({ empresaId: _e, excluidoEm: _x, ...dto }) => dto);
    return Promise.resolve(paginar(itens, pagina));
  }

  buscarComentario(ctx: ContextoTransacao, id: Id): Promise<ComentarioAcesso | null> {
    const c = this.d.comentarios.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    return Promise.resolve(c ? { id: c.id, conteudoId: c.conteudo_id, autorId: c.autor_id } : null);
  }

  criarComentario(ctx: ContextoTransacao, dados: NovoComentario): Promise<ComentarioDto> {
    const agora = this.d.relogio.agora().toISOString();
    const dto: ComentarioDto = {
      id: this.d.banco.proximoId(),
      conteudo_id: dados.conteudoId,
      comentario_pai_id: dados.comentarioPaiId,
      autor_id: dados.autorId,
      autor_nome: this.nome(dados.autorId),
      texto: dados.texto,
      criado_em: agora,
      atualizado_em: agora,
    };
    this.d.comentarios.push({ ...dto, empresaId: ctx.empresaId, excluidoEm: null });
    return Promise.resolve(dto);
  }

  excluirComentario(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.d.comentarios.find((x) => x.id === id && x.empresaId === ctx.empresaId);
    if (c) c.excluidoEm = quando;
    return Promise.resolve();
  }

  reagir(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id, tipo: TipoReacao): Promise<void> {
    const atual = this.d.reacoes.find((r) => r.empresaId === ctx.empresaId && r.usuarioId === usuarioId && r.alvoTipo === alvoTipo && r.alvoId === alvoId);
    if (atual) atual.tipo = tipo;
    else this.d.reacoes.push({ empresaId: ctx.empresaId, usuarioId, alvoTipo, alvoId, tipo });
    return Promise.resolve();
  }

  removerReacao(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id): Promise<void> {
    const i = this.d.reacoes.findIndex((r) => r.empresaId === ctx.empresaId && r.usuarioId === usuarioId && r.alvoTipo === alvoTipo && r.alvoId === alvoId);
    if (i >= 0) this.d.reacoes.splice(i, 1);
    return Promise.resolve();
  }

  resumoReacoes(ctx: ContextoTransacao, alvoTipo: TipoConteudo, alvoId: Id, usuarioId: Id) {
    const doAlvo = this.d.reacoes.filter((r) => r.empresaId === ctx.empresaId && r.alvoTipo === alvoTipo && r.alvoId === alvoId);
    const porTipo: Partial<Record<TipoReacao, number>> = {};
    for (const r of doAlvo) porTipo[r.tipo] = (porTipo[r.tipo] ?? 0) + 1;
    return Promise.resolve({ total: doAlvo.length, por_tipo: porTipo, minha: doAlvo.find((r) => r.usuarioId === usuarioId)?.tipo ?? null });
  }

  registrarVisualizacao(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, quando: Date): Promise<void> {
    if (!this.d.visualizacoes.some((v) => v.empresaId === ctx.empresaId && v.conteudoId === conteudoId && v.usuarioId === usuarioId)) {
      this.d.visualizacoes.push({ empresaId: ctx.empresaId, conteudoId, usuarioId, quando });
    }
    return Promise.resolve();
  }

  listarVisualizacoes(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<VisualizacaoDto>> {
    const itens = this.d.visualizacoes
      .filter((v) => v.empresaId === ctx.empresaId && v.conteudoId === conteudoId)
      .map((v) => ({ usuario_id: v.usuarioId, nome: this.nome(v.usuarioId), visualizado_em: v.quando.toISOString() }));
    return Promise.resolve(paginar(itens, pagina));
  }

  definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    const c = this.conteudo(ctx, id);
    if (c) c.arquivadoEm = quando;
    return Promise.resolve();
  }

  excluirConteudo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.conteudo(ctx, id);
    if (c) c.excluidoEm = quando;
    return Promise.resolve();
  }

  private categoriasAtivas(ctx: ContextoTransacao) {
    return this.d.categorias.filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null);
  }

  listarCategorias(ctx: ContextoTransacao, modulo: ModuloCodigo): Promise<CategoriaDto[]> {
    return Promise.resolve(this.categoriasAtivas(ctx).filter((c) => c.modulo === modulo).map(({ empresaId: _e, excluidoEm: _x, ...dto }) => dto));
  }

  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaDto | null> {
    const c = this.categoriasAtivas(ctx).find((x) => x.id === id);
    if (!c) return Promise.resolve(null);
    const { empresaId: _e, excluidoEm: _x, ...dto } = c;
    return Promise.resolve(dto);
  }

  criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaEntrada): Promise<CategoriaDto> {
    const dto: CategoriaDto = { id: this.d.banco.proximoId(), modulo: dados.modulo, nome: dados.nome, icone: dados.icone ?? null, ordem: dados.ordem };
    this.d.categorias.push({ ...dto, empresaId: ctx.empresaId, excluidoEm: null });
    return Promise.resolve(dto);
  }

  atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaEntrada): Promise<CategoriaDto> {
    const c = this.categoriasAtivas(ctx).find((x) => x.id === id);
    if (!c) throw new Error('categoria inexistente');
    Object.assign(c, { modulo: dados.modulo, nome: dados.nome, icone: dados.icone ?? null, ordem: dados.ordem });
    const { empresaId: _e, excluidoEm: _x, ...dto } = c;
    return Promise.resolve(dto);
  }

  excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.categoriasAtivas(ctx).find((x) => x.id === id);
    if (c) c.excluidoEm = quando;
    return Promise.resolve();
  }

  listarRascunhos(
    ctx: ContextoTransacao,
    usuarioId: Id,
    filtro: { modulo?: ModuloCodigo | undefined; recurso_tipo?: string | undefined; recurso_id?: Id | undefined },
  ): Promise<RascunhoDto[]> {
    return Promise.resolve(
      this.d.rascunhos
        .filter((r) => r.empresaId === ctx.empresaId && r.usuarioId === usuarioId)
        .filter((r) => filtro.modulo === undefined || r.modulo === filtro.modulo)
        .filter((r) => filtro.recurso_tipo === undefined || r.recurso_tipo === filtro.recurso_tipo)
        .filter((r) => filtro.recurso_id === undefined || r.recurso_id === filtro.recurso_id)
        .map(({ empresaId: _e, usuarioId: _u, ...dto }) => dto),
    );
  }

  salvarRascunho(ctx: ContextoTransacao, usuarioId: Id, dados: SalvarRascunhoEntrada): Promise<RascunhoDto> {
    const recursoId = dados.recurso_id ?? null;
    const atualizadoEm = this.d.relogio.agora().toISOString();
    let r = this.d.rascunhos.find(
      (x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId && x.modulo === dados.modulo && x.recurso_tipo === dados.recurso_tipo && x.recurso_id === recursoId,
    );
    if (r) Object.assign(r, { dados: dados.dados, atualizado_em: atualizadoEm });
    else {
      r = { id: this.d.banco.proximoId(), empresaId: ctx.empresaId, usuarioId, modulo: dados.modulo, recurso_tipo: dados.recurso_tipo, recurso_id: recursoId, dados: dados.dados, atualizado_em: atualizadoEm };
      this.d.rascunhos.push(r);
    }
    const { empresaId: _e, usuarioId: _u, ...dto } = r;
    return Promise.resolve(dto);
  }

  excluirRascunho(ctx: ContextoTransacao, usuarioId: Id, id: Id): Promise<boolean> {
    const i = this.d.rascunhos.findIndex((r) => r.empresaId === ctx.empresaId && r.usuarioId === usuarioId && r.id === id);
    if (i >= 0) this.d.rascunhos.splice(i, 1);
    return Promise.resolve(i >= 0);
  }

  criarAnexo(ctx: ContextoTransacao, dados: NovoAnexo): Promise<AnexoInterno> {
    const anexo: AnexoInterno = {
      id: this.d.banco.proximoId(),
      recurso_tipo: dados.recursoTipo,
      recurso_id: dados.recursoId,
      nome_original: dados.nomeOriginal,
      mime_real: dados.mimeReal,
      tamanho_bytes: dados.tamanhoBytes,
      sha256: dados.sha256,
      status_antivirus: dados.statusAntivirus,
      criado_em: this.d.relogio.agora().toISOString(),
      enviadoPorId: dados.enviadoPorId,
      chave: dados.chave,
    };
    this.d.anexos.push({ ...anexo, empresaId: ctx.empresaId, excluidoEm: null });
    return Promise.resolve(anexo);
  }

  buscarAnexo(ctx: ContextoTransacao, id: Id): Promise<AnexoInterno | null> {
    const a = this.d.anexos.find((x) => x.id === id && x.empresaId === ctx.empresaId && x.excluidoEm === null);
    if (!a) return Promise.resolve(null);
    const { empresaId: _e, excluidoEm: _x, ...anexo } = a;
    return Promise.resolve(anexo);
  }

  definirStatusAntivirus(ctx: ContextoTransacao, id: Id, status: StatusAntivirus): Promise<void> {
    const a = this.d.anexos.find((x) => x.id === id && x.empresaId === ctx.empresaId);
    if (a) a.status_antivirus = status;
    return Promise.resolve();
  }

  excluirAnexo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const a = this.d.anexos.find((x) => x.id === id && x.empresaId === ctx.empresaId);
    if (a) a.excluidoEm = quando;
    return Promise.resolve();
  }
}

// ------------------------------------------------------------------ início

export class FonteContadoresInicioMemoria implements FonteContadoresInicio {
  private readonly visibilidade = new ServicoVisibilidade();
  constructor(private readonly d: DadosWave04) {}

  contarAvisosPendentes(ctx: ContextoTransacao, perfil: PerfilVisibilidade, agora: Date): Promise<number> {
    return Promise.resolve(
      this.d.conteudos.filter(
        (c) =>
          c.empresaId === ctx.empresaId &&
          c.tipo === TipoConteudo.AVISO &&
          c.excluidoEm === null &&
          c.autorId !== perfil.usuarioId &&
          publicadoEm(c, agora) &&
          this.visibilidade.visivel(c.regra, perfil) &&
          !this.d.avisosVistos.some((v) => v.empresaId === ctx.empresaId && v.conteudoId === c.id && v.usuarioId === perfil.usuarioId),
      ).length,
    );
  }
}

// ------------------------------------------------------------------ notificações

export class RepositorioNotificacoesMemoria implements RepositorioNotificacoes {
  /** Usuários cujo registro in-app deve falhar (teste de isolamento de canais). */
  readonly falharPara = new Set<Id>();
  constructor(private readonly d: DadosWave04) {}

  private doUsuario(ctx: ContextoTransacao, usuarioId: Id): NotificacaoMemoria[] {
    return this.d.notificacoes.filter((n) => n.empresaId === ctx.empresaId && n.usuarioId === usuarioId);
  }

  private dto(n: NotificacaoMemoria): NotificacaoDto {
    const { empresaId: _e, usuarioId: _u, chaveAgrupamento: _c, ...dto } = n;
    return dto;
  }

  listar(ctx: ContextoTransacao, usuarioId: Id, filtro: FiltroNotificacoes): Promise<PaginaRegistros<NotificacaoDto>> {
    const itens = this.doUsuario(ctx, usuarioId)
      .filter((n) => filtro.modulo === undefined || n.modulo === filtro.modulo)
      .filter((n) => !filtro.naoLidas || !n.lida)
      .map((n) => this.dto(n));
    return Promise.resolve(paginar(itens, filtro));
  }

  contarNaoLidas(ctx: ContextoTransacao, usuarioId: Id, modulo?: ModuloCodigo): Promise<number> {
    return Promise.resolve(this.doUsuario(ctx, usuarioId).filter((n) => !n.lida && (modulo === undefined || n.modulo === modulo)).length);
  }

  marcarLida(ctx: ContextoTransacao, usuarioId: Id, id: Id, quando: Date): Promise<boolean> {
    const n = this.doUsuario(ctx, usuarioId).find((x) => x.id === id);
    if (!n) return Promise.resolve(false);
    if (!n.lida) Object.assign(n, { lida: true, lida_em: quando.toISOString() });
    return Promise.resolve(true);
  }

  marcarTodas(ctx: ContextoTransacao, usuarioId: Id, modulo: ModuloCodigo | undefined, quando: Date): Promise<number> {
    const alvo = this.doUsuario(ctx, usuarioId).filter((n) => !n.lida && (modulo === undefined || n.modulo === modulo));
    for (const n of alvo) Object.assign(n, { lida: true, lida_em: quando.toISOString() });
    return Promise.resolve(alvo.length);
  }

  listarPreferencias(ctx: ContextoTransacao, usuarioIds: readonly Id[], modulo?: ModuloCodigo): Promise<PreferenciaGravada[]> {
    return Promise.resolve(
      this.d.preferencias
        .filter((p) => p.empresaId === ctx.empresaId && (usuarioIds.length === 0 || usuarioIds.includes(p.usuarioId)))
        .filter((p) => modulo === undefined || p.modulo === modulo)
        .map(({ empresaId: _e, ...p }) => p),
    );
  }

  salvarPreferencias(ctx: ContextoTransacao, usuarioId: Id, itens: readonly Omit<PreferenciaGravada, 'usuarioId'>[]): Promise<void> {
    for (const item of itens) {
      const atual = this.d.preferencias.find((p) => p.empresaId === ctx.empresaId && p.usuarioId === usuarioId && p.modulo === item.modulo && p.canal === item.canal);
      if (atual) atual.ativo = item.ativo;
      else this.d.preferencias.push({ empresaId: ctx.empresaId, usuarioId, ...item });
    }
    return Promise.resolve();
  }

  contatosEmail(ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<ContatoEmail[]> {
    return Promise.resolve(
      this.d.banco.usuarios
        .filter((u) => u.empresaId === ctx.empresaId && usuarioIds.includes(u.id) && u.situacao === SituacaoUsuario.ATIVO)
        .map((u) => ({ usuarioId: u.id, nome: u.nome, email: u.email })),
    );
  }

  registrarComoDestinatario(ctx: ContextoTransacao, nova: NovaNotificacao): Promise<void> {
    if (this.falharPara.has(nova.usuarioId)) return Promise.reject(new Error('falha simulada'));
    const agora = this.d.relogio.agora().toISOString();
    const existente =
      nova.chaveAgrupamento === null
        ? undefined
        : this.doUsuario(ctx, nova.usuarioId).find((n) => !n.lida && n.chaveAgrupamento === nova.chaveAgrupamento);
    if (existente) {
      Object.assign(existente, { quantidade: existente.quantidade + 1, titulo: nova.titulo, texto: nova.texto, atualizado_em: agora });
      return Promise.resolve();
    }
    this.d.notificacoes.push({
      id: this.d.banco.proximoId(),
      empresaId: ctx.empresaId,
      usuarioId: nova.usuarioId,
      modulo: nova.modulo,
      tipo: nova.tipo,
      titulo: nova.titulo,
      texto: nova.texto,
      link: nova.link,
      quantidade: 1,
      lida: false,
      lida_em: null,
      criado_em: agora,
      atualizado_em: agora,
      chaveAgrupamento: nova.chaveAgrupamento,
    });
    return Promise.resolve();
  }

  contarNaoLidasDesde(ctx: ContextoTransacao, usuarioId: Id, desde: Date): Promise<number> {
    return Promise.resolve(this.doUsuario(ctx, usuarioId).filter((n) => !n.lida && new Date(n.atualizado_em) >= desde).length);
  }

  usuariosDaEmpresa(ctx: ContextoTransacao): Promise<Id[]> {
    return Promise.resolve(this.d.banco.usuarios.filter((u) => u.empresaId === ctx.empresaId).map((u) => u.id));
  }

  expurgarComoUsuario(ctx: ContextoTransacao, usuarioId: Id, antesDe: Date): Promise<number> {
    const antes = this.d.notificacoes.length;
    const manter = this.d.notificacoes.filter((n) => !(n.empresaId === ctx.empresaId && n.usuarioId === usuarioId && new Date(n.criado_em) < antesDe));
    this.d.notificacoes.splice(0, this.d.notificacoes.length, ...manter);
    return Promise.resolve(antes - manter.length);
  }
}

// ------------------------------------------------------------------ parâmetros, fila, armazenamento

export class RepositorioParametrosMemoria implements RepositorioParametros {
  readonly valores = new Map<string, { [chave: string]: JsonValor }>();
  obter(ctx: ContextoTransacao, chave: ChaveParametro): Promise<JsonValor | null> {
    return Promise.resolve(this.valores.get(`${ctx.empresaId}:${chave}`) ?? null);
  }
  salvar(ctx: ContextoTransacao, chave: ChaveParametro, valor: { [chave: string]: JsonValor }): Promise<void> {
    this.valores.set(`${ctx.empresaId}:${chave}`, valor);
    return Promise.resolve();
  }
}

export class FilaMemoria implements FilaTarefas, IsoladorTransacao {
  readonly tarefas: (TarefaFila<CargaTarefa> & { empresaId: Id })[] = [];
  enfileirar<TCarga extends CargaTarefa>(ctx: ContextoTransacao, tarefa: TarefaFila<TCarga>): Promise<void> {
    this.tarefas.push({ ...tarefa, empresaId: ctx.empresaId });
    return Promise.resolve();
  }
  isolar<T>(_ctx: ContextoTransacao, fn: () => Promise<T>): Promise<T> {
    return fn();
  }
}

export class ArmazenamentoMemoria implements ArmazenamentoArquivos {
  readonly arquivos = new Map<string, { conteudo: Buffer; tipoMime: string }>();
  salvar(chave: string, conteudo: Buffer, tipoMime: string): Promise<ArquivoArmazenado> {
    this.arquivos.set(chave, { conteudo, tipoMime });
    return Promise.resolve({ chave, tamanhoBytes: conteudo.length, tipoMime });
  }
  ler(chave: string): Promise<Buffer> {
    const a = this.arquivos.get(chave);
    return a ? Promise.resolve(a.conteudo) : Promise.reject(new Error('arquivo inexistente'));
  }
  remover(chave: string): Promise<void> {
    this.arquivos.delete(chave);
    return Promise.resolve();
  }
}

// ------------------------------------------------------------------ LGPD

interface BaseLegalMemoria {
  id: Id;
  empresaId: Id;
  tratamento: string;
  finalidade: string;
  base: BaseLegalLgpd;
  ativo: boolean;
}

export class RepositorioLgpdMemoria implements RepositorioLgpd {
  readonly politicas: DoTenant<PoliticaVigente>[] = [];
  readonly operacoes: DoTenant<OperacaoTratamentoDto>[] = [];
  readonly solicitacoes: DoTenant<SolicitacaoRegistro>[] = [];
  readonly basesLegais: BaseLegalMemoria[] = [];
  readonly consentimentos: DoTenant<{ usuarioId: Id; baseLegalId: Id; concedido: boolean; versaoTexto: string | null; em: Date }>[] = [];
  readonly incidentes: DoTenant<IncidenteLgpdDto>[] = [];
  private readonly contadores = new Map<string, number>();

  constructor(private readonly d: DadosWave04) {}

  politicaVigente(ctx: ContextoTransacao): Promise<PoliticaVigente | null> {
    const p = this.politicas.filter((x) => x.empresaId === ctx.empresaId).at(-1);
    if (!p) return Promise.resolve(null);
    const { empresaId: _e, ...politica } = p;
    return Promise.resolve(politica);
  }

  listarOperacoes(ctx: ContextoTransacao, apenasAtivas: boolean): Promise<OperacaoTratamentoDto[]> {
    return Promise.resolve(
      this.operacoes.filter((o) => o.empresaId === ctx.empresaId && (!apenasAtivas || o.ativo)).map(({ empresaId: _e, ...o }) => o),
    );
  }

  criarOperacao(ctx: ContextoTransacao, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto> {
    const o: OperacaoTratamentoDto = { id: this.d.banco.proximoId(), ...dados, modulo: dados.modulo ?? null };
    this.operacoes.push({ ...o, empresaId: ctx.empresaId });
    return Promise.resolve(o);
  }

  atualizarOperacao(ctx: ContextoTransacao, id: Id, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto | null> {
    const o = this.operacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!o) return Promise.resolve(null);
    Object.assign(o, dados, { modulo: dados.modulo ?? null });
    const { empresaId: _e, ...dto } = o;
    return Promise.resolve(dto);
  }

  existeTratamento(ctx: ContextoTransacao, tratamento: string, excetoId?: Id): Promise<boolean> {
    return Promise.resolve(this.operacoes.some((o) => o.empresaId === ctx.empresaId && o.tratamento === tratamento && o.id !== excetoId));
  }

  proximoSequencialProtocolo(ctx: ContextoTransacao, ano: number): Promise<number> {
    const chave = `${ctx.empresaId}:${ano}`;
    const proximo = (this.contadores.get(chave) ?? 0) + 1;
    this.contadores.set(chave, proximo);
    return Promise.resolve(proximo);
  }

  criarSolicitacao(ctx: ContextoTransacao, dados: NovaSolicitacao): Promise<SolicitacaoRegistro> {
    if (this.solicitacoes.some((s) => s.protocolo === dados.protocolo)) return Promise.reject(new Error('uq_solicitacoes_lgpd_protocolo'));
    const s: SolicitacaoRegistro = {
      id: this.d.banco.proximoId(),
      ...dados,
      status: 'ABERTA',
      respondidaEm: null,
      resposta: null,
      responsavelId: null,
      criadoEm: this.d.relogio.agora(),
    };
    this.solicitacoes.push({ ...s, empresaId: ctx.empresaId });
    return Promise.resolve(s);
  }

  private daEmpresa(ctx: ContextoTransacao): SolicitacaoRegistro[] {
    return this.solicitacoes.filter((s) => s.empresaId === ctx.empresaId).map(({ empresaId: _e, ...s }) => s);
  }

  listarSolicitacoes(ctx: ContextoTransacao, filtro: FiltroSolicitacoes): Promise<PaginaRegistros<SolicitacaoRegistro>> {
    const itens = this.daEmpresa(ctx)
      .filter((s) => filtro.titularId === undefined || s.titularId === filtro.titularId)
      .filter((s) => filtro.status === undefined || s.status === filtro.status)
      .filter((s) => filtro.tipo === undefined || s.tipo === filtro.tipo)
      .filter((s) => filtro.vencidasAntesDe === undefined || ((s.status === 'ABERTA' || s.status === 'EM_ANALISE') && s.prazoEm < filtro.vencidasAntesDe));
    return Promise.resolve(paginar(itens, filtro));
  }

  todasSolicitacoesDoTitular(ctx: ContextoTransacao, titularId: Id): Promise<SolicitacaoRegistro[]> {
    return Promise.resolve(this.daEmpresa(ctx).filter((s) => s.titularId === titularId));
  }

  buscarSolicitacao(ctx: ContextoTransacao, id: Id): Promise<SolicitacaoRegistro | null> {
    return Promise.resolve(this.daEmpresa(ctx).find((s) => s.id === id) ?? null);
  }

  atualizarSolicitacao(ctx: ContextoTransacao, id: Id, dados: AlteracaoSolicitacao): Promise<SolicitacaoRegistro> {
    const s = this.solicitacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!s) return Promise.reject(new Error('solicitação inexistente'));
    Object.assign(s, dados);
    const { empresaId: _e, ...registro } = s;
    return Promise.resolve(registro);
  }

  listarConsentimentos(ctx: ContextoTransacao, usuarioId: Id): Promise<ConsentimentoDto[]> {
    const bases = this.basesLegais.filter((b) => b.empresaId === ctx.empresaId && b.ativo && b.base === BaseLegalLgpd.CONSENTIMENTO);
    return Promise.resolve(
      bases.map((b) => {
        const ultimo = this.consentimentos.filter((c) => c.empresaId === ctx.empresaId && c.usuarioId === usuarioId && c.baseLegalId === b.id).at(-1);
        return {
          base_legal_id: b.id,
          tratamento: b.tratamento,
          finalidade: b.finalidade,
          concedido: ultimo?.concedido ?? false,
          versao_texto: ultimo?.versaoTexto ?? null,
          concedido_em: ultimo?.concedido ? ultimo.em.toISOString() : null,
          revogado_em: ultimo && !ultimo.concedido ? ultimo.em.toISOString() : null,
        };
      }),
    );
  }

  registrarConsentimento(
    ctx: ContextoTransacao,
    usuarioId: Id,
    entrada: { baseLegalId: Id; concedido: boolean; versaoTexto: string | null; agora: Date },
  ): Promise<boolean> {
    const base = this.basesLegais.find((b) => b.empresaId === ctx.empresaId && b.id === entrada.baseLegalId && b.ativo && b.base === BaseLegalLgpd.CONSENTIMENTO);
    if (!base) return Promise.resolve(false);
    this.consentimentos.push({ empresaId: ctx.empresaId, usuarioId, baseLegalId: base.id, concedido: entrada.concedido, versaoTexto: entrada.versaoTexto, em: entrada.agora });
    return Promise.resolve(true);
  }

  dadosTitular(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosTitular | null> {
    const u = this.d.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId);
    if (!u) return Promise.resolve(null);
    return Promise.resolve({
      id: u.id,
      nome: u.nome,
      email: u.email,
      telefone: u.telefone,
      ramal: u.ramal,
      matricula: u.matricula,
      nascimento: u.nascimento,
      admissao: u.admissao,
    });
  }

  comentariosDoTitular(ctx: ContextoTransacao, usuarioId: Id): Promise<ComentarioTitular[]> {
    return Promise.resolve(
      this.d.comentarios
        .filter((c) => c.empresaId === ctx.empresaId && c.autor_id === usuarioId && c.excluidoEm === null)
        .map((c) => ({ id: c.id, conteudo_id: c.conteudo_id, texto: c.texto, criado_em: c.criado_em })),
    );
  }

  contarNotificacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<number> {
    return Promise.resolve(this.d.notificacoes.filter((n) => n.empresaId === ctx.empresaId && n.usuarioId === usuarioId).length);
  }

  eliminarTitular(ctx: ContextoTransacao, usuarioId: Id, modo: ModoEliminacaoLgpd, agora: Date): Promise<string[]> {
    const u = this.d.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId);
    if (u) {
      Object.assign(u, {
        nome: NOME_USUARIO_REMOVIDO,
        email: `removido-${u.id}@anonimizado.invalid`,
        telefone: null,
        ramal: null,
        matricula: null,
        nascimento: null,
        situacao: SituacaoUsuario.INATIVO,
        anonimizadoEm: agora,
      });
    }
    const manter = this.d.notificacoes.filter((n) => !(n.empresaId === ctx.empresaId && n.usuarioId === usuarioId));
    this.d.notificacoes.splice(0, this.d.notificacoes.length, ...manter);
    if (modo === 'EXCLUIR') {
      for (const c of this.d.comentarios) if (c.empresaId === ctx.empresaId && c.autor_id === usuarioId) c.excluidoEm = agora;
    }
    return Promise.resolve(['logs_auditoria', 'solicitacoes_lgpd']);
  }

  listarIncidentes(ctx: ContextoTransacao, filtro: { status?: StatusIncidenteLgpd; pagina: number; por_pagina: number }): Promise<PaginaRegistros<IncidenteLgpdDto>> {
    const itens = this.incidentes
      .filter((i) => i.empresaId === ctx.empresaId && (filtro.status === undefined || i.status === filtro.status))
      .map(({ empresaId: _e, ...i }) => i);
    return Promise.resolve(paginar(itens, filtro));
  }

  criarIncidente(ctx: ContextoTransacao, dados: CriarIncidenteLgpdEntrada, registradoPorId: Id): Promise<IncidenteLgpdDto> {
    const i: IncidenteLgpdDto = {
      id: this.d.banco.proximoId(),
      titulo: dados.titulo,
      descricao: dados.descricao,
      gravidade: dados.gravidade,
      status: StatusIncidenteLgpd.ABERTO,
      detectado_em: dados.detectado_em,
      comunicado_anpd_em: null,
      encerrado_em: null,
      registrado_por_id: registradoPorId,
      criado_em: this.d.relogio.agora().toISOString(),
    };
    this.incidentes.push({ ...i, empresaId: ctx.empresaId });
    return Promise.resolve(i);
  }

  buscarIncidente(ctx: ContextoTransacao, id: Id): Promise<IncidenteLgpdDto | null> {
    const i = this.incidentes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!i) return Promise.resolve(null);
    const { empresaId: _e, ...dto } = i;
    return Promise.resolve(dto);
  }

  atualizarIncidente(ctx: ContextoTransacao, id: Id, dados: AlteracaoIncidente): Promise<IncidenteLgpdDto> {
    const i = this.incidentes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!i) return Promise.reject(new Error('incidente inexistente'));
    if (dados.status !== undefined) i.status = dados.status;
    if (dados.gravidade !== undefined) i.gravidade = dados.gravidade;
    if (dados.descricao !== undefined) i.descricao = dados.descricao;
    if (dados.comunicadoAnpdEm !== undefined) i.comunicado_anpd_em = dados.comunicadoAnpdEm?.toISOString() ?? null;
    if (dados.encerradoEm !== undefined) i.encerrado_em = dados.encerradoEm?.toISOString() ?? null;
    const { empresaId: _e, ...dto } = i;
    return Promise.resolve(dto);
  }

  descartarRascunhosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<number> {
    const manter = this.d.rascunhos.filter((r) => !(r.empresaId === ctx.empresaId && new Date(r.atualizado_em) < antesDe));
    const removidos = this.d.rascunhos.length - manter.length;
    this.d.rascunhos.splice(0, this.d.rascunhos.length, ...manter);
    return Promise.resolve(removidos);
  }

  descartarAnexosExcluidosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<string[]> {
    const alvo = this.d.anexos.filter((a) => a.empresaId === ctx.empresaId && a.excluidoEm !== null && a.excluidoEm < antesDe);
    const manter = this.d.anexos.filter((a) => !alvo.includes(a));
    this.d.anexos.splice(0, this.d.anexos.length, ...manter);
    return Promise.resolve(alvo.map((a) => a.chave));
  }
}

// ------------------------------------------------------------------ admin

const MODULOS_MENU_TESTE: readonly Pick<ModuloMenuAdminDto, 'codigo' | 'nome_padrao' | 'area' | 'fase'>[] = [
  { codigo: ModuloCodigo.AVI, nome_padrao: 'Avisos', area: 'COMUNICACAO', fase: 1 },
  { codigo: ModuloCodigo.NTC, nome_padrao: 'Notícias', area: 'COMUNICACAO', fase: 1 },
  { codigo: ModuloCodigo.ADM, nome_padrao: 'Administração', area: 'ADMINISTRACAO', fase: 1 },
];

export class RepositorioAdminMemoria implements RepositorioAdmin {
  private readonly menus = new Map<Id, SalvarMenuEntrada['modulos']>();
  private readonly identidades = new Map<Id, IdentidadeGravada>();

  constructor(
    private readonly d: DadosWave04,
    private readonly auditoria: AuditoriaMemoria,
  ) {}

  listarMenu(ctx: ContextoTransacao): Promise<ModuloMenuAdminDto[]> {
    const salvos = this.menus.get(ctx.empresaId) ?? [];
    return Promise.resolve(
      MODULOS_MENU_TESTE.map((m) => {
        const s = salvos.find((x) => x.codigo === m.codigo);
        return { ...m, ativo: s?.ativo ?? true, rotulo: s?.rotulo ?? m.nome_padrao, icone: s?.icone ?? 'circle', cor: s?.cor ?? '#4338CA', ordem: s?.ordem ?? 999, grupo: s?.grupo ?? null };
      }),
    );
  }

  salvarMenu(ctx: ContextoTransacao, modulos: SalvarMenuEntrada['modulos']): Promise<void> {
    this.menus.set(ctx.empresaId, [...modulos]);
    return Promise.resolve();
  }

  identidade(ctx: ContextoTransacao): Promise<IdentidadeGravada | null> {
    return Promise.resolve(this.identidades.get(ctx.empresaId) ?? null);
  }

  salvarIdentidade(ctx: ContextoTransacao, dados: SalvarIdentidadeEntrada): Promise<void> {
    this.identidades.set(ctx.empresaId, { ...dados, logoChave: this.identidades.get(ctx.empresaId)?.logoChave ?? null });
    return Promise.resolve();
  }

  definirLogo(ctx: ContextoTransacao, chave: string | null): Promise<string | null> {
    const atual = this.identidades.get(ctx.empresaId) ?? { nome_exibicao: 'Empresa', cor_primaria: '#4338CA', cor_destaque: '#0EA5E9', logoChave: null };
    this.identidades.set(ctx.empresaId, { ...atual, logoChave: chave });
    return Promise.resolve(atual.logoChave);
  }

  armazenamentoPorModulo(ctx: ContextoTransacao): Promise<ArmazenamentoModuloDto[]> {
    const porModulo = new Map<ModuloCodigo, ArmazenamentoModuloDto>();
    for (const a of this.d.anexos.filter((x) => x.empresaId === ctx.empresaId)) {
      const modulo = a.recurso_tipo === null ? ModuloCodigo.GER : MODULO_DO_CONTEUDO[a.recurso_tipo];
      const atual = porModulo.get(modulo) ?? { modulo, arquivos: 0, bytes: 0 };
      porModulo.set(modulo, { modulo, arquivos: atual.arquivos + 1, bytes: atual.bytes + a.tamanho_bytes });
    }
    return Promise.resolve([...porModulo.values()]);
  }

  private logs(ctx: ContextoTransacao, filtro: FiltroAuditoria): LogAuditoriaDto[] {
    const ocorrido = this.d.relogio.agora().toISOString();
    return this.auditoria.registros
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.empresaId === ctx.empresaId)
      .filter(({ r }) => filtro.acao === undefined || r.acao.startsWith(filtro.acao))
      .filter(({ r }) => filtro.entidade === undefined || r.entidade === filtro.entidade)
      .filter(({ r }) => filtro.atorId === undefined || r.atorId === filtro.atorId)
      .map(({ r, i }) => ({
        id: String(i + 1),
        ocorrido_em: ocorrido,
        ator_id: r.atorId ?? null,
        acao: r.acao,
        entidade: r.entidade,
        entidade_id: r.entidadeId === undefined || r.entidadeId === null ? null : String(r.entidadeId),
        antes_depois: r.antesDepois ?? null,
        id_requisicao: r.idRequisicao ?? null,
      }));
  }

  listarAuditoria(
    ctx: ContextoTransacao,
    filtro: FiltroAuditoria & { pagina: number; por_pagina: number; ordenarPor: ColunaOrdenacaoAuditoria; direcao: 'asc' | 'desc' },
  ): Promise<PaginaRegistros<LogAuditoriaDto>> {
    return Promise.resolve(paginar(this.logs(ctx, filtro), filtro));
  }

  auditoriaParaExportar(ctx: ContextoTransacao, filtro: FiltroAuditoria, limite: number): Promise<LogAuditoriaDto[]> {
    return Promise.resolve(this.logs(ctx, filtro).slice(0, limite));
  }
}

/** Helper de teste: regra PRIVADA restrita a um departamento. */
export function regraDepartamento(departamentoId: Id): RegraVisibilidade {
  return { visibilidade: 'PRIVADO', criterios: [{ criterio: 'DEPARTAMENTO', ids: [departamentoId] }] };
}

export const REGRA_PUBLICA: RegraVisibilidade = { visibilidade: 'PUBLICO', criterios: [] };
