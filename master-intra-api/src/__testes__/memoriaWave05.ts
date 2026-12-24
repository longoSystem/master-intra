/**
 * Fakes em memória da Wave 05 (comunicados, avisos, notícias, institucional e banners).
 * Todo registro carrega `empresaId` e os repositórios filtram por `ctx.empresaId` (simula a RLS).
 * As transições condicionais (resposta, conclusão, publicação) reproduzem o UPDATE ... WHERE
 * do Prisma: só a primeira chamada concorrente vence.
 */
import {
  ModuloCodigo,
  PapelDestinatario,
  SituacaoDestinatario,
  SituacaoUsuario,
  StatusComunicado,
  TipoConteudo,
  type AnexoDto,
  type FinalidadeComunicadoDto,
  type Id,
  type MotivoConclusaoComunicado,
  type SalvarFinalidadeEntrada,
  type TipoEventoComunicado,
  type UnidadeInstitucionalDto,
} from '@master-intra/contratos';
import type { ContextoTransacao, ValorJson } from '../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import { ServicoVisibilidade } from '../compartilhado/visibilidade/servicoVisibilidade.js';
import type { RepositorioAvisos, VistoRegistro } from '../modulos/avisos/ports.js';
import type { BannerRegistro, DadosBanner, FiltroBanners, RepositorioBanners } from '../modulos/banners/ports.js';
import type { ConteudoRegistro, DadosConteudo, FiltroConteudos, RepositorioConteudos } from '../modulos/comum/conteudos.js';
import type { AnexoInterno } from '../modulos/comum/ports.js';
import type {
  ComunicadoListado,
  ComunicadoParaLembrete,
  ComunicadoRegistro,
  ContagemDestinatarios,
  DadosComunicado,
  DestinatarioRegistro,
  EventoRegistro,
  FiltroCaixa,
  FiltroEnviados,
  NovoComunicado,
  NovoDestinatario,
  NovoPosicionamento,
  PosicionamentoRegistro,
  RepositorioComunicados,
} from '../modulos/comunicados/ports.js';
import type { DadosEmpresaRegistro, NovosDadosEmpresa, PosicaoPagina, RepositorioInstitucional } from '../modulos/institucional/ports.js';
import type { CategoriaNoticia, DetalheNoticia, RepositorioNoticias, ResumoUtil, VersaoRegistro } from '../modulos/noticias/ports.js';
import type { DadosWave04 } from './memoriaWave04.js';

type DoTenant<T> = T & { empresaId: Id };

function paginar<T>(itens: readonly T[], p: { pagina: number; por_pagina: number }): PaginaRegistros<T> {
  const inicio = deslocamento(p);
  return { itens: itens.slice(inicio, inicio + p.por_pagina), total: itens.length };
}

function comparar(a: string | number | Date | null, b: string | number | Date | null, direcao: 'asc' | 'desc'): number {
  const va = a instanceof Date ? a.getTime() : a;
  const vb = b instanceof Date ? b.getTime() : b;
  if (va === vb) return 0;
  if (va === null) return 1;
  if (vb === null) return -1;
  const r = va < vb ? -1 : 1;
  return direcao === 'asc' ? r : -r;
}

const contem = (texto: string | null, termo: string | undefined): boolean =>
  termo === undefined || (texto ?? '').toLowerCase().includes(termo.toLowerCase());

function anexoDto(a: AnexoInterno): AnexoDto {
  const { enviadoPorId: _p, chave: _c, ...dto } = a;
  return dto;
}

/** Estado compartilhado dos fakes da Wave 05 (reaproveita usuários e anexos da Wave 04). */
export class DadosWave05 {
  readonly comunicados: DoTenant<ComunicadoRegistro & { criadoEm: Date; lembretes: number[] }>[] = [];
  readonly destinatarios: DoTenant<DestinatarioRegistro & { origemId: Id | null }>[] = [];
  readonly posicionamentos: DoTenant<PosicionamentoRegistro & { comunicadoId: Id }>[] = [];
  readonly eventos: DoTenant<EventoRegistro & { comunicadoId: Id }>[] = [];
  readonly finalidades: DoTenant<FinalidadeComunicadoDto>[] = [];
  readonly numeros = new Map<Id, number>();
  readonly conteudos: DoTenant<ConteudoRegistro & { excluidoEm: Date | null }>[] = [];
  readonly vistos: DoTenant<{ avisoId: Id; usuarioId: Id; vistoEm: Date }>[] = [];
  readonly detalhesNoticia = new Map<Id, DetalheNoticia>();
  readonly versoes: DoTenant<VersaoRegistro & { conteudoId: Id }>[] = [];
  readonly avaliacoes: DoTenant<{ conteudoId: Id; usuarioId: Id; util: boolean }>[] = [];
  readonly categoriasNoticia: DoTenant<CategoriaNoticia>[] = [];
  readonly aprovacoes: DoTenant<{ conteudoId: Id; aprovadorId: Id }>[] = [];
  readonly dadosEmpresa = new Map<Id, DadosEmpresaRegistro>();
  readonly posicoes = new Map<Id, PosicaoPagina>();
  readonly banners: DoTenant<BannerRegistro & { excluidoEm: Date | null }>[] = [];
  readonly categoriasBanner: DoTenant<{ id: Id }>[] = [];

  constructor(readonly w04: DadosWave04) {}

  nome(id: Id): string {
    return this.w04.banco.usuarios.find((u) => u.id === id)?.nome ?? 'Usuário removido';
  }

  criarFinalidade(empresaId: Id, nome: string, ativo = true): Id {
    const id = this.w04.banco.proximoId();
    this.finalidades.push({ id, empresaId, nome, ativo });
    return id;
  }

  criarCategoriaNoticia(empresaId: Id, nome: string, exigeAprovacao = false): Id {
    const id = this.w04.banco.proximoId();
    this.categoriasNoticia.push({ id, empresaId, nome, modulo: ModuloCodigo.NTC, exigeAprovacao });
    return id;
  }

  /** Imagem livre enviada pelo usuário (para notícias/banners/institucional). */
  criarImagem(empresaId: Id, usuarioId: Id, chave = `img-${this.w04.banco.proximoId()}`): Id {
    const id = this.w04.banco.proximoId();
    this.w04.anexos.push({
      id,
      empresaId,
      recurso_tipo: null,
      recurso_id: null,
      nome_original: 'imagem.png',
      mime_real: 'image/png',
      tamanho_bytes: 10,
      sha256: 'a'.repeat(64),
      status_antivirus: 'LIMPO',
      criado_em: '2026-12-23T12:00:00.000Z',
      enviadoPorId: usuarioId,
      chave,
      excluidoEm: null,
    });
    return id;
  }
}

// ------------------------------------------------------------------ comunicados

export class RepositorioComunicadosMemoria implements RepositorioComunicados {
  constructor(private readonly d: DadosWave05) {}

  private doTenant(ctx: ContextoTransacao) {
    return this.d.comunicados.filter((c) => c.empresaId === ctx.empresaId);
  }

  private registro(ctx: ContextoTransacao, id: Id) {
    return this.doTenant(ctx).find((c) => c.id === id);
  }

  private sem<T extends { empresaId: Id }>(x: T): Omit<T, 'empresaId'> {
    const { empresaId: _e, ...resto } = x;
    return resto;
  }

  private comunicado(c: DoTenant<ComunicadoRegistro & { criadoEm: Date; lembretes: number[] }>): ComunicadoRegistro {
    const { empresaId: _e, criadoEm: _c, lembretes: _l, ...resto } = c;
    return { ...resto, finalidadeNome: this.d.finalidades.find((f) => f.id === c.finalidadeId)?.nome ?? '' };
  }

  private dests(ctx: ContextoTransacao, comunicadoId: Id) {
    return this.d.destinatarios.filter((x) => x.empresaId === ctx.empresaId && x.comunicadoId === comunicadoId);
  }

  proximoNumero(ctx: ContextoTransacao): Promise<number> {
    const n = (this.d.numeros.get(ctx.empresaId) ?? 0) + 1;
    this.d.numeros.set(ctx.empresaId, n);
    return Promise.resolve(n);
  }

  criar(ctx: ContextoTransacao, dados: NovoComunicado): Promise<Id> {
    const id = this.d.w04.banco.proximoId();
    this.d.comunicados.push({
      ...dados,
      id,
      empresaId: ctx.empresaId,
      finalidadeNome: '',
      emissorNome: this.d.nome(dados.emissorId),
      status: StatusComunicado.AGENDADO,
      enviadoEm: null,
      concluidoEm: null,
      motivoConclusao: null,
      concluidoPorId: null,
      arquivadoEm: null,
      canceladoEm: null,
      criadoEm: this.d.w04.relogio.agora(),
      lembretes: [],
    });
    return Promise.resolve(id);
  }

  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosComunicado): Promise<void> {
    const c = this.registro(ctx, id);
    if (c) Object.assign(c, dados);
    return Promise.resolve();
  }

  buscar(ctx: ContextoTransacao, id: Id): Promise<ComunicadoRegistro | null> {
    const c = this.registro(ctx, id);
    return Promise.resolve(c ? this.comunicado(c) : null);
  }

  private filtrarBase(lista: ComunicadoRegistro[], f: FiltroCaixa | FiltroEnviados): ComunicadoRegistro[] {
    return lista
      .filter((c) => contem(c.assunto, f.busca) && (f.finalidadeId === undefined || c.finalidadeId === f.finalidadeId))
      .sort((a, b) => {
        const coluna = { numero: 'numero', assunto: 'assunto', enviado_em: 'enviadoEm', limite_retorno: 'limiteRetorno', criado_em: 'numero' } as const;
        const k = coluna[f.ordenarPor];
        return comparar(a[k], b[k], f.direcao) || a.id - b.id;
      });
  }

  listarCaixa(ctx: ContextoTransacao, f: FiltroCaixa): Promise<PaginaRegistros<ComunicadoListado>> {
    const meus = new Map(this.d.destinatarios.filter((x) => x.empresaId === ctx.empresaId && x.usuarioId === f.usuarioId).map((x) => [x.comunicadoId, x]));
    const lista = this.doTenant(ctx)
      .filter((c) => meus.has(c.id) && c.status !== StatusComunicado.AGENDADO && c.status !== StatusComunicado.CANCELADO)
      .map((c) => this.comunicado(c))
      .filter((c) => {
        const situacao = meus.get(c.id)?.situacao;
        if (f.filtro === 'NAO_RESPONDIDOS') return situacao === SituacaoDestinatario.PENDENTE;
        if (f.filtro === 'RESPONDIDOS') return situacao === SituacaoDestinatario.RESPONDIDO || situacao === SituacaoDestinatario.RESPONDIDO_FORA_PRAZO;
        return true;
      });
    const pagina = paginar(this.filtrarBase(lista, f), f);
    return Promise.resolve({ total: pagina.total, itens: pagina.itens.map((c) => ({ comunicado: c, minhaSituacao: meus.get(c.id)?.situacao ?? null })) });
  }

  listarEnviados(ctx: ContextoTransacao, f: FiltroEnviados): Promise<PaginaRegistros<ComunicadoListado>> {
    const lista = this.doTenant(ctx)
      .filter((c) => (f.emissorId === null || c.emissorId === f.emissorId) && (f.status === undefined || c.status === f.status))
      .filter((c) => (c.arquivadoEm !== null) === f.arquivados)
      .map((c) => this.comunicado(c));
    const pagina = paginar(this.filtrarBase(lista, f), f);
    return Promise.resolve({ total: pagina.total, itens: pagina.itens.map((c) => ({ comunicado: c, minhaSituacao: null })) });
  }

  pendentesDoUsuario(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<ComunicadoListado[]> {
    const pend = this.d.destinatarios.filter(
      (x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId && x.papel === PapelDestinatario.RESPONSAVEL && x.situacao === SituacaoDestinatario.PENDENTE,
    );
    return Promise.resolve(
      this.doTenant(ctx)
        .filter((c) => c.status === StatusComunicado.EM_ANDAMENTO && pend.some((p) => p.comunicadoId === c.id))
        .filter((c) => c.limiteRetorno === null || c.limiteRetorno.getTime() > agora.getTime())
        .map((c) => ({ comunicado: this.comunicado(c), minhaSituacao: SituacaoDestinatario.PENDENTE })),
    );
  }

  inserirDestinatarios(ctx: ContextoTransacao, comunicadoId: Id, lote: readonly NovoDestinatario[]): Promise<number> {
    let n = 0;
    for (const x of lote) {
      if (this.dests(ctx, comunicadoId).some((y) => y.usuarioId === x.usuarioId)) continue;
      this.d.destinatarios.push({
        id: this.d.w04.banco.proximoId(),
        empresaId: ctx.empresaId,
        comunicadoId,
        usuarioId: x.usuarioId,
        usuarioNome: this.d.nome(x.usuarioId),
        papel: x.papel,
        oculto: x.oculto,
        situacao: SituacaoDestinatario.PENDENTE,
        lidoEm: null,
        respondidoEm: null,
        dispensadoEm: null,
        origemId: x.origemId,
      });
      n += 1;
    }
    return Promise.resolve(n);
  }

  listarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id): Promise<DestinatarioRegistro[]> {
    return Promise.resolve(this.dests(ctx, comunicadoId).map(({ empresaId: _e, origemId: _o, ...x }) => x));
  }

  buscarDestinatario(ctx: ContextoTransacao, comunicadoId: Id, usuarioId: Id): Promise<DestinatarioRegistro | null> {
    const x = this.dests(ctx, comunicadoId).find((y) => y.usuarioId === usuarioId);
    if (!x) return Promise.resolve(null);
    const { empresaId: _e, origemId: _o, ...dest } = x;
    return Promise.resolve(dest);
  }

  contarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id): Promise<ContagemDestinatarios> {
    const todos = this.dests(ctx, comunicadoId);
    const resp = todos.filter((x) => x.papel === PapelDestinatario.RESPONSAVEL);
    return Promise.resolve({
      total: todos.length,
      lidos: todos.filter((x) => x.lidoEm !== null).length,
      respondidos: resp.filter((x) => x.situacao === SituacaoDestinatario.RESPONDIDO || x.situacao === SituacaoDestinatario.RESPONDIDO_FORA_PRAZO).length,
      pendentes: resp.filter((x) => x.situacao === SituacaoDestinatario.PENDENTE).length,
      dispensados: resp.filter((x) => x.situacao === SituacaoDestinatario.DISPENSADO).length,
    });
  }

  contarResponsaveisPendentes(ctx: ContextoTransacao, comunicadoId: Id): Promise<number> {
    return Promise.resolve(
      this.dests(ctx, comunicadoId).filter((x) => x.papel === PapelDestinatario.RESPONSAVEL && x.situacao === SituacaoDestinatario.PENDENTE).length,
    );
  }

  marcarLido(ctx: ContextoTransacao, destinatarioId: Id, quando: Date): Promise<boolean> {
    const x = this.d.destinatarios.find((y) => y.empresaId === ctx.empresaId && y.id === destinatarioId && y.lidoEm === null);
    if (x) x.lidoEm = quando;
    return Promise.resolve(x !== undefined);
  }

  registrarResposta(ctx: ContextoTransacao, destinatarioId: Id, situacao: SituacaoDestinatario, quando: Date): Promise<boolean> {
    const x = this.d.destinatarios.find((y) => y.empresaId === ctx.empresaId && y.id === destinatarioId && y.situacao === SituacaoDestinatario.PENDENTE);
    if (x) {
      x.situacao = situacao;
      x.respondidoEm = quando;
    }
    return Promise.resolve(x !== undefined);
  }

  dispensarInativos(ctx: ContextoTransacao, quando: Date): Promise<{ comunicadoId: Id; usuarioId: Id }[]> {
    const ativos = new Set(this.d.w04.banco.usuarios.filter((u) => u.empresaId === ctx.empresaId && u.situacao === SituacaoUsuario.ATIVO).map((u) => u.id));
    const emAndamento = new Set(this.doTenant(ctx).filter((c) => c.status === StatusComunicado.EM_ANDAMENTO).map((c) => c.id));
    const afetados: { comunicadoId: Id; usuarioId: Id }[] = [];
    for (const x of this.d.destinatarios) {
      if (x.empresaId !== ctx.empresaId || !emAndamento.has(x.comunicadoId) || ativos.has(x.usuarioId)) continue;
      if (x.papel !== PapelDestinatario.RESPONSAVEL || x.situacao !== SituacaoDestinatario.PENDENTE) continue;
      x.situacao = SituacaoDestinatario.DISPENSADO;
      x.dispensadoEm = quando;
      afetados.push({ comunicadoId: x.comunicadoId, usuarioId: x.usuarioId });
    }
    return Promise.resolve(afetados);
  }

  private transicao(ctx: ContextoTransacao, id: Id, de: StatusComunicado, aplicar: (c: DoTenant<ComunicadoRegistro>) => void): Promise<boolean> {
    const c = this.registro(ctx, id);
    if (!c || c.status !== de) return Promise.resolve(false);
    aplicar(c);
    return Promise.resolve(true);
  }

  marcarPublicado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    return this.transicao(ctx, id, StatusComunicado.AGENDADO, (c) => {
      c.status = StatusComunicado.EM_ANDAMENTO;
      c.enviadoEm = quando;
    });
  }

  concluir(ctx: ContextoTransacao, id: Id, motivo: MotivoConclusaoComunicado, quando: Date, porId: Id | null): Promise<boolean> {
    return this.transicao(ctx, id, StatusComunicado.EM_ANDAMENTO, (c) => {
      c.status = StatusComunicado.CONCLUIDO;
      c.motivoConclusao = motivo;
      c.concluidoEm = quando;
      c.concluidoPorId = porId;
    });
  }

  cancelar(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    return this.transicao(ctx, id, StatusComunicado.AGENDADO, (c) => {
      c.status = StatusComunicado.CANCELADO;
      c.canceladoEm = quando;
    });
  }

  definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    const c = this.registro(ctx, id);
    if (c) c.arquivadoEm = quando;
    return Promise.resolve();
  }

  listarExpirados(ctx: ContextoTransacao, agora: Date): Promise<Id[]> {
    return Promise.resolve(
      this.doTenant(ctx)
        .filter((c) => c.status === StatusComunicado.EM_ANDAMENTO && c.limiteRetorno !== null && c.limiteRetorno.getTime() <= agora.getTime())
        .map((c) => c.id),
    );
  }

  listarParaLembrete(ctx: ContextoTransacao, agora: Date, dias: 1 | 3): Promise<ComunicadoParaLembrete[]> {
    const janela = agora.getTime() + dias * 86_400_000;
    return Promise.resolve(
      this.doTenant(ctx)
        .filter((c) => c.status === StatusComunicado.EM_ANDAMENTO && c.limiteRetorno !== null && !c.lembretes.includes(dias))
        .filter((c) => c.limiteRetorno !== null && c.limiteRetorno.getTime() > agora.getTime() && c.limiteRetorno.getTime() <= janela)
        .map((c) => ({
          id: c.id,
          numero: c.numero,
          assunto: c.assunto,
          emissorId: c.emissorId,
          pendentes: this.dests(ctx, c.id)
            .filter((x) => x.papel === PapelDestinatario.RESPONSAVEL && x.situacao === SituacaoDestinatario.PENDENTE)
            .map((x) => x.usuarioId),
        }))
        .filter((c) => c.pendentes.length > 0),
    );
  }

  marcarLembrete(ctx: ContextoTransacao, id: Id, dias: 1 | 3): Promise<void> {
    this.registro(ctx, id)?.lembretes.push(dias);
    return Promise.resolve();
  }

  criarPosicionamento(ctx: ContextoTransacao, dados: NovoPosicionamento): Promise<PosicionamentoRegistro> {
    const p = {
      id: this.d.w04.banco.proximoId(),
      empresaId: ctx.empresaId,
      comunicadoId: dados.comunicadoId,
      destinatarioId: dados.destinatarioId,
      autorId: dados.autorId,
      autorNome: this.d.nome(dados.autorId),
      tipo: dados.tipo,
      respostaRapida: dados.respostaRapida,
      texto: dados.texto,
      foraDoPrazo: dados.foraDoPrazo,
      criadoEm: this.d.w04.relogio.agora(),
    };
    this.d.posicionamentos.push(p);
    const { empresaId: _e, comunicadoId: _c, ...registro } = p;
    return Promise.resolve(registro);
  }

  listarPosicionamentos(ctx: ContextoTransacao, comunicadoId: Id, autorId?: Id): Promise<PosicionamentoRegistro[]> {
    return Promise.resolve(
      this.d.posicionamentos
        .filter((p) => p.empresaId === ctx.empresaId && p.comunicadoId === comunicadoId && (autorId === undefined || p.autorId === autorId))
        .map(({ empresaId: _e, comunicadoId: _c, ...p }) => p),
    );
  }

  registrarEvento(ctx: ContextoTransacao, comunicadoId: Id, tipo: TipoEventoComunicado, atorId: Id | null, detalhes: ValorJson | null): Promise<void> {
    this.d.eventos.push({
      id: this.d.w04.banco.proximoId(),
      empresaId: ctx.empresaId,
      comunicadoId,
      tipo,
      atorId,
      atorNome: atorId === null ? null : this.d.nome(atorId),
      detalhes,
      ocorridoEm: this.d.w04.relogio.agora(),
    });
    return Promise.resolve();
  }

  listarEventos(ctx: ContextoTransacao, comunicadoId: Id): Promise<EventoRegistro[]> {
    return Promise.resolve(
      this.d.eventos.filter((e) => e.empresaId === ctx.empresaId && e.comunicadoId === comunicadoId).map(({ empresaId: _e, comunicadoId: _c, ...e }) => e),
    );
  }

  vincularAnexos(ctx: ContextoTransacao, comunicadoId: Id, anexoIds: readonly Id[], enviadoPorId: Id): Promise<number> {
    let n = 0;
    for (const id of new Set(anexoIds)) {
      const a = this.d.w04.anexos.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.recurso_id === null && x.enviadoPorId === enviadoPorId && x.excluidoEm === null);
      if (!a) continue;
      a.recurso_tipo = TipoConteudo.COMUNICADO;
      a.recurso_id = comunicadoId;
      n += 1;
    }
    return Promise.resolve(n);
  }

  listarAnexos(ctx: ContextoTransacao, comunicadoId: Id): Promise<AnexoDto[]> {
    return Promise.resolve(
      this.d.w04.anexos
        .filter((a) => a.empresaId === ctx.empresaId && a.recurso_tipo === TipoConteudo.COMUNICADO && a.recurso_id === comunicadoId && a.excluidoEm === null)
        .map(({ empresaId: _e, excluidoEm: _x, ...a }) => anexoDto(a)),
    );
  }

  listarFinalidades(ctx: ContextoTransacao, incluirInativas: boolean): Promise<FinalidadeComunicadoDto[]> {
    return Promise.resolve(this.d.finalidades.filter((f) => f.empresaId === ctx.empresaId && (incluirInativas || f.ativo)).map((f) => this.sem(f)));
  }

  buscarFinalidade(ctx: ContextoTransacao, id: Id): Promise<FinalidadeComunicadoDto | null> {
    const f = this.d.finalidades.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return Promise.resolve(f ? this.sem(f) : null);
  }

  criarFinalidade(ctx: ContextoTransacao, dados: SalvarFinalidadeEntrada): Promise<FinalidadeComunicadoDto> {
    const id = this.d.criarFinalidade(ctx.empresaId, dados.nome, dados.ativo);
    return Promise.resolve({ id, nome: dados.nome, ativo: dados.ativo });
  }

  atualizarFinalidade(ctx: ContextoTransacao, id: Id, dados: SalvarFinalidadeEntrada): Promise<FinalidadeComunicadoDto> {
    const f = this.d.finalidades.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (f) Object.assign(f, dados);
    return Promise.resolve({ id, ...dados });
  }
}

// ------------------------------------------------------------------ conteúdos (avisos, notícias, páginas)

export class RepositorioConteudosMemoria implements RepositorioConteudos {
  private readonly visibilidade = new ServicoVisibilidade();
  constructor(private readonly d: DadosWave05) {}

  private registro(ctx: ContextoTransacao, id: Id) {
    return this.d.conteudos.find((c) => c.empresaId === ctx.empresaId && c.id === id && c.excluidoEm === null);
  }

  private aplicar(ctx: ContextoTransacao, dados: DadosConteudo) {
    const { imagemChave, ...resto } = dados;
    const categoria = this.d.categoriasNoticia.find((c) => c.empresaId === ctx.empresaId && c.id === dados.categoriaId);
    return { ...resto, categoriaNome: categoria?.nome ?? null, ...(imagemChave === undefined ? {} : { imagemChave }) };
  }

  criar(ctx: ContextoTransacao, tipo: TipoConteudo, autorId: Id, dados: DadosConteudo): Promise<Id> {
    const id = this.d.w04.banco.proximoId();
    const agora = this.d.w04.relogio.agora();
    this.d.conteudos.push({
      id,
      empresaId: ctx.empresaId,
      tipo,
      autorId,
      autorNome: this.d.nome(autorId),
      arquivadoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
      excluidoEm: null,
      imagemChave: null,
      ...this.aplicar(ctx, dados),
    });
    return Promise.resolve(id);
  }

  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosConteudo): Promise<void> {
    const c = this.registro(ctx, id);
    if (c) Object.assign(c, this.aplicar(ctx, dados), { atualizadoEm: this.d.w04.relogio.agora() });
    return Promise.resolve();
  }

  buscar(ctx: ContextoTransacao, tipo: TipoConteudo, id: Id): Promise<ConteudoRegistro | null> {
    const c = this.registro(ctx, id);
    if (!c || c.tipo !== tipo) return Promise.resolve(null);
    const { empresaId: _e, excluidoEm: _x, ...registro } = c;
    return Promise.resolve(registro);
  }

  listar(ctx: ContextoTransacao, f: FiltroConteudos): Promise<PaginaRegistros<ConteudoRegistro>> {
    const agora = f.agora.getTime();
    const lista = this.d.conteudos
      .filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null && c.tipo === f.tipo)
      .filter((c) => {
        if (f.leitor === null) return true;
        if (c.status !== 'PUBLICADO' || c.arquivadoEm !== null || c.publicadoEm === null || c.publicadoEm.getTime() > agora) return false;
        if (!f.leitor.incluirExpirados && c.expiraEm !== null && c.expiraEm.getTime() <= agora) return false;
        return this.visibilidade.visivel(c.regra, f.leitor.perfil, { autorId: c.autorId });
      })
      .filter((c) => f.de === undefined || (c.publicadoEm ?? c.criadoEm).getTime() >= (f.de?.getTime() ?? 0))
      .filter((c) => f.ate === undefined || (c.publicadoEm ?? c.criadoEm).getTime() <= (f.ate?.getTime() ?? 0))
      .filter((c) => f.termo === undefined || contem(c.titulo, f.termo) || contem(c.resumo, f.termo))
      .filter((c) => (f.autorId === undefined || c.autorId === f.autorId) && (f.categoriaId === undefined || c.categoriaId === f.categoriaId))
      .filter((c) => f.destaque === undefined || c.destaque === f.destaque)
      .filter((c) => f.idioma === undefined || this.d.detalhesNoticia.get(c.id)?.idioma === f.idioma)
      .filter((c) => f.secao === undefined || this.d.posicoes.get(c.id)?.secao === f.secao)
      .filter((c) => f.excetoId === undefined || c.id !== f.excetoId)
      .filter((c) => {
        if (f.visto === undefined) return true;
        const { usuarioId, visto } = f.visto;
        return this.d.vistos.some((v) => v.empresaId === ctx.empresaId && v.avisoId === c.id && v.usuarioId === usuarioId) === visto;
      })
      .sort((a, b) => {
        if (f.secao !== undefined) {
          const r = (this.d.posicoes.get(a.id)?.ordem ?? 0) - (this.d.posicoes.get(b.id)?.ordem ?? 0);
          if (r !== 0) return r;
        }
        const k = ({ publicado_em: 'publicadoEm', titulo: 'titulo', criado_em: 'criadoEm' } as const)[f.ordenarPor];
        return comparar(a[k], b[k], f.direcao) || b.id - a.id;
      })
      .map(({ empresaId: _e, excluidoEm: _x, ...c }) => c);
    return Promise.resolve(paginar(lista, f));
  }

  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.registro(ctx, id);
    if (c) c.excluidoEm = quando;
    return Promise.resolve();
  }

  vincularAnexo(ctx: ContextoTransacao, anexoId: Id, tipo: TipoConteudo, recursoId: Id, enviadoPorId: Id): Promise<boolean> {
    const a = this.d.w04.anexos.find(
      (x) => x.empresaId === ctx.empresaId && x.id === anexoId && x.recurso_id === null && x.enviadoPorId === enviadoPorId && x.excluidoEm === null,
    );
    if (a) {
      a.recurso_tipo = tipo;
      a.recurso_id = recursoId;
    }
    return Promise.resolve(a !== undefined);
  }

  anexoPorChave(ctx: ContextoTransacao, chave: string): Promise<AnexoInterno | null> {
    const a = this.d.w04.anexos.find((x) => x.empresaId === ctx.empresaId && x.chave === chave && x.excluidoEm === null);
    if (!a) return Promise.resolve(null);
    const { empresaId: _e, excluidoEm: _x, ...anexo } = a;
    return Promise.resolve(anexo);
  }
}

// ------------------------------------------------------------------ avisos

export class RepositorioAvisosMemoria implements RepositorioAvisos {
  constructor(private readonly d: DadosWave05) {}

  marcarVisto(ctx: ContextoTransacao, avisoId: Id, usuarioId: Id, quando: Date): Promise<Date> {
    const v = this.d.vistos.find((x) => x.empresaId === ctx.empresaId && x.avisoId === avisoId && x.usuarioId === usuarioId);
    if (v) return Promise.resolve(v.vistoEm);
    this.d.vistos.push({ empresaId: ctx.empresaId, avisoId, usuarioId, vistoEm: quando });
    return Promise.resolve(quando);
  }

  vistosDoUsuario(ctx: ContextoTransacao, avisoIds: readonly Id[], usuarioId: Id): Promise<Map<Id, Date>> {
    return Promise.resolve(
      new Map(
        this.d.vistos.filter((x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId && avisoIds.includes(x.avisoId)).map((x) => [x.avisoId, x.vistoEm]),
      ),
    );
  }

  vistos(ctx: ContextoTransacao, avisoId: Id): Promise<VistoRegistro[]> {
    return Promise.resolve(
      this.d.vistos
        .filter((x) => x.empresaId === ctx.empresaId && x.avisoId === avisoId)
        .map((x) => ({ usuarioId: x.usuarioId, nome: this.d.nome(x.usuarioId), vistoEm: x.vistoEm })),
    );
  }

  nomes(_ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<Map<Id, string>> {
    return Promise.resolve(new Map(usuarioIds.map((id) => [id, this.d.nome(id)])));
  }
}

// ------------------------------------------------------------------ notícias

export class RepositorioNoticiasMemoria implements RepositorioNoticias {
  constructor(private readonly d: DadosWave05) {}

  salvarDetalhe(_ctx: ContextoTransacao, conteudoId: Id, dados: DetalheNoticia): Promise<void> {
    this.d.detalhesNoticia.set(conteudoId, dados);
    return Promise.resolve();
  }

  detalhes(_ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, DetalheNoticia>> {
    const mapa = new Map<Id, DetalheNoticia>();
    for (const id of conteudoIds) {
      const d = this.d.detalhesNoticia.get(id);
      if (d) mapa.set(id, d);
    }
    return Promise.resolve(mapa);
  }

  registrarAprovacao(ctx: ContextoTransacao, conteudoId: Id, aprovadorId: Id): Promise<void> {
    this.d.aprovacoes.push({ empresaId: ctx.empresaId, conteudoId, aprovadorId });
    return Promise.resolve();
  }

  criarVersao(ctx: ContextoTransacao, conteudoId: Id, versao: Omit<VersaoRegistro, 'id' | 'autorNome'>): Promise<void> {
    this.d.versoes.push({ ...versao, id: this.d.w04.banco.proximoId(), empresaId: ctx.empresaId, conteudoId, autorNome: this.d.nome(versao.autorId) });
    return Promise.resolve();
  }

  listarVersoes(ctx: ContextoTransacao, conteudoId: Id): Promise<VersaoRegistro[]> {
    return Promise.resolve(
      this.d.versoes
        .filter((v) => v.empresaId === ctx.empresaId && v.conteudoId === conteudoId)
        .reverse()
        .map(({ empresaId: _e, conteudoId: _c, ...v }) => v),
    );
  }

  avaliar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, util: boolean): Promise<void> {
    const a = this.d.avaliacoes.find((x) => x.empresaId === ctx.empresaId && x.conteudoId === conteudoId && x.usuarioId === usuarioId);
    if (a) a.util = util;
    else this.d.avaliacoes.push({ empresaId: ctx.empresaId, conteudoId, usuarioId, util });
    return Promise.resolve();
  }

  resumoUtil(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<ResumoUtil> {
    const todas = this.d.avaliacoes.filter((x) => x.empresaId === ctx.empresaId && x.conteudoId === conteudoId);
    return Promise.resolve({
      sim: todas.filter((x) => x.util).length,
      nao: todas.filter((x) => !x.util).length,
      minha: todas.find((x) => x.usuarioId === usuarioId)?.util ?? null,
    });
  }

  totalComentarios(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>> {
    return Promise.resolve(
      new Map(conteudoIds.map((id) => [id, this.d.w04.comentarios.filter((c) => c.empresaId === ctx.empresaId && c.conteudo_id === id && c.excluidoEm === null).length])),
    );
  }

  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaNoticia | null> {
    const c = this.d.categoriasNoticia.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!c) return Promise.resolve(null);
    const { empresaId: _e, ...categoria } = c;
    return Promise.resolve(categoria);
  }

  definirExigeAprovacao(ctx: ContextoTransacao, id: Id, exige: boolean): Promise<void> {
    const c = this.d.categoriasNoticia.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (c) c.exigeAprovacao = exige;
    return Promise.resolve();
  }
}

// ------------------------------------------------------------------ institucional

export class RepositorioInstitucionalMemoria implements RepositorioInstitucional {
  constructor(private readonly d: DadosWave05) {}

  dados(ctx: ContextoTransacao): Promise<DadosEmpresaRegistro | null> {
    return Promise.resolve(this.d.dadosEmpresa.get(ctx.empresaId) ?? null);
  }

  salvarDados(ctx: ContextoTransacao, dados: NovosDadosEmpresa): Promise<DadosEmpresaRegistro> {
    const atual = this.d.dadosEmpresa.get(ctx.empresaId);
    const registro: DadosEmpresaRegistro = {
      id: atual?.id ?? this.d.w04.banco.proximoId(),
      capaChave: atual?.capaChave ?? null,
      logotipoChave: atual?.logotipoChave ?? null,
      ...dados,
      atualizadoEm: this.d.w04.relogio.agora(),
    };
    this.d.dadosEmpresa.set(ctx.empresaId, registro);
    return Promise.resolve(registro);
  }

  salvarPosicao(_ctx: ContextoTransacao, conteudoId: Id, posicao: PosicaoPagina): Promise<void> {
    this.d.posicoes.set(conteudoId, posicao);
    return Promise.resolve();
  }

  posicoes(_ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, PosicaoPagina>> {
    const mapa = new Map<Id, PosicaoPagina>();
    for (const id of conteudoIds) {
      const p = this.d.posicoes.get(id);
      if (p) mapa.set(id, p);
    }
    return Promise.resolve(mapa);
  }

  unidades(ctx: ContextoTransacao): Promise<UnidadeInstitucionalDto[]> {
    return Promise.resolve(
      this.d.w04.banco.unidades
        .filter((u) => u.empresaId === ctx.empresaId)
        .map((u) => ({
          id: u.id,
          tipo: u.tipo,
          nome: u.nome,
          logradouro: u.logradouro,
          numero: u.numero,
          complemento: u.complemento,
          bairro: u.bairro,
          cidade: u.cidade,
          uf: u.uf,
          cep: u.cep,
        })),
    );
  }
}

// ------------------------------------------------------------------ banners

export class RepositorioBannersMemoria implements RepositorioBanners {
  constructor(private readonly d: DadosWave05) {}

  private registro(ctx: ContextoTransacao, id: Id) {
    return this.d.banners.find((b) => b.empresaId === ctx.empresaId && b.id === id && b.excluidoEm === null);
  }

  private limpo(b: DoTenant<BannerRegistro & { excluidoEm: Date | null }>): BannerRegistro {
    const { empresaId: _e, excluidoEm: _x, ...banner } = b;
    return banner;
  }

  criar(ctx: ContextoTransacao, dados: DadosBanner): Promise<BannerRegistro> {
    const b = { ...dados, id: this.d.w04.banco.proximoId(), empresaId: ctx.empresaId, excluidoEm: null };
    this.d.banners.push(b);
    return Promise.resolve(this.limpo(b));
  }

  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosBanner): Promise<BannerRegistro> {
    const b = this.registro(ctx, id);
    if (!b) return Promise.reject(new Error('banner inexistente'));
    Object.assign(b, dados);
    return Promise.resolve(this.limpo(b));
  }

  buscar(ctx: ContextoTransacao, id: Id): Promise<BannerRegistro | null> {
    const b = this.registro(ctx, id);
    return Promise.resolve(b ? this.limpo(b) : null);
  }

  listar(ctx: ContextoTransacao, f: FiltroBanners): Promise<PaginaRegistros<BannerRegistro>> {
    const agora = f.vigentesEm?.getTime();
    const lista = this.d.banners
      .filter((b) => b.empresaId === ctx.empresaId && b.excluidoEm === null)
      .filter((b) => contem(b.titulo, f.busca) && (f.categoriaId === undefined || b.categoriaId === f.categoriaId))
      .filter((b) => f.somenteLogin !== true || b.exibirNoLogin)
      .filter(
        (b) =>
          agora === undefined ||
          (b.ativo && (b.inicioEm === null || b.inicioEm.getTime() <= agora) && (b.fimEm === null || b.fimEm.getTime() > agora)),
      )
      .sort((a, b) => {
        const k = ({ ordem: 'ordem', titulo: 'titulo', inicio_em: 'inicioEm' } as const)[f.ordenarPor];
        return comparar(a[k], b[k], f.direcao) || a.id - b.id;
      })
      .map((b) => this.limpo(b));
    return Promise.resolve(paginar(lista, f));
  }

  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const b = this.registro(ctx, id);
    if (b) b.excluidoEm = quando;
    return Promise.resolve();
  }

  categoriaValida(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return Promise.resolve(this.d.categoriasBanner.some((c) => c.empresaId === ctx.empresaId && c.id === id));
  }
}
