import {
  AlvoRemocaoImagem,
  OrdemIdeias,
  OrigemAgendaEvento,
  SituacaoCampanha,
  SituacaoConvite,
  SituacaoEvento,
  SituacaoIdeia,
  SituacaoParticipacaoEvento,
  StatusPedidoRemocao,
  StatusProcessamentoMidia,
  StatusPublicacao,
  StatusSorteio,
  TipoConteudo,
  type AnotacaoDto,
  type CategoriaGaleriaDto,
  type FeriadoDto,
  type Id,
  type ListarAnotacoesQuery,
  type ListarPedidosRemocaoQuery,
  type PaginacaoEntrada,
  type ReferenciaDto,
  type SalvarCategoriaGaleriaEntrada,
  type TipoMidiaGaleria,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import { ServicoVisibilidade, type PerfilVisibilidade } from '../compartilhado/visibilidade/servicoVisibilidade.js';
import type {
  CompromissoRegistro,
  DadosAnotacao,
  DadosCompromisso,
  DadosFeriado,
  RepositorioCompromissos,
  VinculoAgenda,
} from '../modulos/agenda/ports.js';
import type { ConteudoRegistro } from '../modulos/comum/conteudos.js';
import type { FotoProcessada, FotoRegistro, RepositorioFotos } from '../modulos/comum/fotos.js';
import type { ResumoPublicavel } from '../modulos/comum/servicoPublicavel.js';
import type {
  ApuracaoSorteio,
  DadosEvento,
  DadosPremio,
  DadosSorteio,
  EventoRegistro,
  FiltroEventos,
  FiltroSorteios,
  ParticipanteRegistro,
  PremioRegistro,
  RepositorioEventos,
  RepositorioSorteios,
  ResultadoRegistro,
  SorteioRegistro,
} from '../modulos/eventos/ports.js';
import type {
  AlbumRegistro,
  AlvoRemocao,
  DadosMidia,
  DadosVideo,
  FiltroGaleria,
  NovoPedido,
  PedidoRegistro,
  RepositorioGalerias,
  RepositorioRemocao,
  RespostaPedido,
  VideoRegistro,
} from '../modulos/galerias/ports.js';
import type {
  CampanhaRegistro,
  ComentarioRegistro,
  CriterioRegistro,
  DadosCampanha,
  DadosCriterio,
  FiltroCampanhas,
  FiltroIdeias,
  IdeiaRegistro,
  LeitorIdeias,
  NotaIdeia,
  NovaIdeia,
  RepositorioIdeias,
  RetornoRegistro,
} from '../modulos/ideias/ports.js';
import type { DadosWave05 } from './memoriaWave05.js';

type DoTenant<T> = T & { empresaId: Id };
type Conteudo = ConteudoRegistro & { excluidoEm: Date | null };
type FotoMemoria = DoTenant<FotoRegistro & { excluidaEm: Date | null }>;
type CompromissoMemoria = DoTenant<CompromissoRegistro & { vinculo: VinculoAgenda | null; excluidoEm: Date | null }>;
type IdeiaMemoria = DoTenant<NovaIdeia & { id: Id; campanhaId: Id; situacao: SituacaoIdeia; premio: string | null; tarefaId: Id | null; criadoEm: Date }>;

const visibilidade = new ServicoVisibilidade();
const contem = (texto: string, termo: string): boolean => texto.toLowerCase().includes(termo.toLowerCase());
const paginar = <T>(itens: readonly T[], f: PaginacaoEntrada): PaginaRegistros<T> => ({
  itens: itens.slice((f.pagina - 1) * f.por_pagina, f.pagina * f.por_pagina),
  total: itens.length,
});
const exigir = <T>(valor: T | undefined): T => {
  if (valor === undefined) throw new Error('registro inexistente no fake');
  return valor;
};

/** Estado compartilhado dos fakes de Eventos, Galerias, Agenda e Ideias (exposto para asserções). */
export class DadosFase2 {
  readonly eventos: DoTenant<DadosEvento & { eventoId: Id; conteudoId: Id }>[] = [];
  readonly participacoes: DoTenant<{ eventoId: Id; usuarioId: Id; situacao: SituacaoParticipacaoEvento; ordem: number | null; quando: Date }>[] = [];
  readonly sorteios: DoTenant<DadosSorteio & { sorteioId: Id; conteudoId: Id; status: StatusSorteio; premios: PremioRegistro[] }>[] = [];
  readonly inscricoes: DoTenant<{ sorteioId: Id; usuarioId: Id }>[] = [];
  readonly resultados: DoTenant<ApuracaoSorteio & { sorteioId: Id; executadoPorId: Id }>[] = [];
  readonly fotosEvento: FotoMemoria[] = [];
  readonly fotosAlbum: FotoMemoria[] = [];
  readonly categoriasGaleria: DoTenant<CategoriaGaleriaDto & { excluidaEm: Date | null }>[] = [];
  readonly albuns: DoTenant<DadosMidia & { albumId: Id; conteudoId: Id }>[] = [];
  readonly videos: DoTenant<DadosVideo & { videoId: Id; conteudoId: Id; ocultadoEm: Date | null }>[] = [];
  readonly pedidos: DoTenant<PedidoRegistro & { internoId: Id }>[] = [];
  readonly compromissos: CompromissoMemoria[] = [];
  readonly anotacoes: DoTenant<AnotacaoDto & { autorId: Id; excluidaEm: Date | null }>[] = [];
  readonly feriados: DoTenant<FeriadoDto>[] = [];
  readonly campanhas: DoTenant<DadosCampanha & { campanhaId: Id; conteudoId: Id; encerradaEm: Date | null; criterios: CriterioRegistro[] }>[] = [];
  readonly ideias: IdeiaMemoria[] = [];
  readonly votos: { ideiaId: Id; usuarioId: Id }[] = [];
  readonly comentarios: (ComentarioRegistro & { ideiaId: Id; excluidoEm: Date | null })[] = [];
  readonly avaliacoes: (NotaIdeia & { ideiaId: Id; avaliadorId: Id })[] = [];
  readonly retornos: (RetornoRegistro & { ideiaId: Id })[] = [];

  constructor(readonly w05: DadosWave05) {}

  id(): Id {
    return this.w05.w04.banco.proximoId();
  }
  agora(): Date {
    return this.w05.w04.relogio.agora();
  }
  pessoa(id: Id): ReferenciaDto {
    return { id, nome: this.w05.nome(id) };
  }
  conteudo(ctx: ContextoTransacao, id: Id, tipo: TipoConteudo): Conteudo | null {
    return this.w05.conteudos.find((c) => c.empresaId === ctx.empresaId && c.id === id && c.tipo === tipo && c.excluidoEm === null) ?? null;
  }
  resumo(c: Conteudo): ResumoPublicavel {
    return {
      id: c.id,
      titulo: c.titulo,
      autor: this.pessoa(c.autorId),
      categoria: c.categoriaId === null ? null : { id: c.categoriaId, nome: c.categoriaNome ?? '' },
      imagemChave: c.imagemChave,
      publicadoEm: c.publicadoEm,
    };
  }
  /** Mesmo critério de `condicoesPublicavel`. */
  lido(c: Conteudo, leitor: PerfilVisibilidade | null, agora: Date): boolean {
    if (!leitor) return true;
    const publicado = c.status === StatusPublicacao.PUBLICADO && c.arquivadoEm === null && c.publicadoEm !== null && c.publicadoEm <= agora;
    return publicado && visibilidade.visivel(c.regra, leitor, { autorId: c.autorId });
  }
}

// ---------------------------------------------------------------------------- eventos

export class RepositorioEventosMemoria implements RepositorioEventos {
  constructor(private readonly d: DadosFase2) {}

  private respostas(eventoId: Id) {
    return this.d.participacoes.filter((p) => p.eventoId === eventoId);
  }

  private registro(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): EventoRegistro | null {
    const c = this.d.conteudo(ctx, conteudoId, TipoConteudo.EVENTO);
    const e = this.d.eventos.find((x) => x.conteudoId === conteudoId);
    if (!c || !e) return null;
    const { empresaId: _e, conteudoId: _c, ...dados } = e;
    const espera = this.espera(e.eventoId);
    const posicao = espera.findIndex((p) => p.usuarioId === usuarioId);
    return {
      ...this.d.resumo(c),
      ...dados,
      confirmados: this.respostas(e.eventoId).filter((p) => p.situacao === SituacaoParticipacaoEvento.CONFIRMADO).length,
      emEspera: espera.length,
      minhaSituacao: this.respostas(e.eventoId).find((p) => p.usuarioId === usuarioId)?.situacao ?? null,
      minhaPosicaoEspera: posicao < 0 ? null : posicao + 1,
    };
  }

  private espera(eventoId: Id) {
    return this.respostas(eventoId)
      .filter((p) => p.situacao === SituacaoParticipacaoEvento.LISTA_ESPERA)
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  }

  async categoriaValida(ctx: ContextoTransacao, categoriaId: Id) {
    return this.d.w05.w04.categorias.some((c) => c.empresaId === ctx.empresaId && c.id === categoriaId && c.excluidoEm === null);
  }
  async criar(ctx: ContextoTransacao, conteudoId: Id, dados: DadosEvento) {
    const eventoId = this.d.id();
    this.d.eventos.push({ empresaId: ctx.empresaId, eventoId, conteudoId, ...dados });
    return eventoId;
  }
  async atualizar(_ctx: ContextoTransacao, eventoId: Id, dados: DadosEvento) {
    Object.assign(exigir(this.d.eventos.find((e) => e.eventoId === eventoId)), dados);
  }
  async buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id) {
    return this.registro(ctx, conteudoId, usuarioId);
  }
  async listar(ctx: ContextoTransacao, f: FiltroEventos) {
    const futuro = f.situacao === SituacaoEvento.PROXIMO || f.situacao === SituacaoEvento.EM_ANDAMENTO;
    const itens = this.d.eventos
      .flatMap((e) => {
        const c = this.d.conteudo(ctx, e.conteudoId, TipoConteudo.EVENTO);
        const r = c && this.d.lido(c, f.leitor, f.agora) ? this.registro(ctx, e.conteudoId, f.usuarioId) : null;
        return r ? [r] : [];
      })
      .filter((e) => {
        if (f.situacao === SituacaoEvento.PROXIMO && e.inicioEm <= f.agora) return false;
        if (f.situacao === SituacaoEvento.EM_ANDAMENTO && !(e.inicioEm <= f.agora && e.terminoEm > f.agora)) return false;
        if (f.situacao === SituacaoEvento.REALIZADO && e.terminoEm > f.agora) return false;
        if (f.intervalo && !(e.inicioEm < f.intervalo.ate && e.terminoEm >= f.intervalo.de)) return false;
        if (f.categoriaId !== undefined && e.categoria?.id !== f.categoriaId) return false;
        if (f.participacao === 'SEM_RESPOSTA' && e.minhaSituacao !== null) return false;
        if (f.participacao === 'RESPONDIDOS' && (e.minhaSituacao === null || e.minhaSituacao === SituacaoParticipacaoEvento.RECUSADO)) return false;
        return f.busca === undefined || contem(e.titulo, f.busca);
      })
      .sort((a, b) => (futuro ? 1 : -1) * (a.inicioEm.getTime() - b.inicioEm.getTime() || a.id - b.id));
    return paginar(itens, f);
  }
  async travar() {}
  async responder(ctx: ContextoTransacao, eventoId: Id, usuarioId: Id, situacao: SituacaoParticipacaoEvento, quando: Date) {
    const ordem = situacao === SituacaoParticipacaoEvento.LISTA_ESPERA ? Math.max(0, ...this.respostas(eventoId).map((p) => p.ordem ?? 0)) + 1 : null;
    const atual = this.respostas(eventoId).find((p) => p.usuarioId === usuarioId);
    if (atual) Object.assign(atual, { situacao, ordem, quando });
    else this.d.participacoes.push({ empresaId: ctx.empresaId, eventoId, usuarioId, situacao, ordem, quando });
  }
  async fila(_ctx: ContextoTransacao, eventoId: Id) {
    return this.espera(eventoId).map((p) => p.usuarioId);
  }
  async confirmados(_ctx: ContextoTransacao, eventoId: Id) {
    return this.respostas(eventoId).filter((p) => p.situacao === SituacaoParticipacaoEvento.CONFIRMADO).map((p) => p.usuarioId);
  }
  async participantes(_ctx: ContextoTransacao, eventoId: Id, situacao: SituacaoParticipacaoEvento, p: PaginacaoEntrada): Promise<PaginaRegistros<ParticipanteRegistro>> {
    const espera = situacao === SituacaoParticipacaoEvento.LISTA_ESPERA;
    const linhas = espera ? this.espera(eventoId) : this.respostas(eventoId).filter((x) => x.situacao === situacao);
    return paginar(linhas.map((x, i) => ({ usuario: this.d.pessoa(x.usuarioId), situacao, posicaoEspera: espera ? i + 1 : null, respondidoEm: x.quando })), p);
  }
  async iniciandoEntre(ctx: ContextoTransacao, de: Date, ate: Date) {
    return Promise.all(
      this.d.eventos.flatMap((e) => {
        const c = this.d.conteudo(ctx, e.conteudoId, TipoConteudo.EVENTO);
        if (!c || c.arquivadoEm !== null || e.inicioEm <= de || e.inicioEm > ate) return [];
        return [this.confirmados(ctx, e.eventoId).then((confirmados) => ({ id: c.id, titulo: c.titulo, inicioEm: e.inicioEm, confirmados }))];
      }),
    );
  }
}

// ---------------------------------------------------------------------------- sorteios

export class RepositorioSorteiosMemoria implements RepositorioSorteios {
  constructor(private readonly d: DadosFase2) {}

  private achar(sorteioId: Id) {
    return exigir(this.d.sorteios.find((s) => s.sorteioId === sorteioId));
  }
  private premios(premios: readonly DadosPremio[]): PremioRegistro[] {
    return premios.map((p, ordem) => ({ id: this.d.id(), ordem, ...p }));
  }
  private registro(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): SorteioRegistro | null {
    const c = this.d.conteudo(ctx, conteudoId, TipoConteudo.SORTEIO);
    const s = this.d.sorteios.find((x) => x.conteudoId === conteudoId);
    if (!c || !s) return null;
    const ganho = this.d.resultados.find((r) => r.sorteioId === s.sorteioId)?.registro.find((r) => r.usuario_id === usuarioId);
    const inscritos = this.d.inscricoes.filter((i) => i.sorteioId === s.sorteioId);
    return {
      ...this.d.resumo(c),
      sorteioId: s.sorteioId,
      eventoId: this.d.eventos.find((e) => e.eventoId === s.eventoId)?.conteudoId ?? null,
      inscricoesAte: s.inscricoesAte,
      sorteioEm: s.sorteioEm,
      status: s.status,
      premios: structuredClone(s.premios),
      totalInscritos: inscritos.length,
      inscrito: inscritos.some((i) => i.usuarioId === usuarioId),
      premioGanho: s.premios.find((p) => p.id === ganho?.premio_id)?.nome ?? null,
    };
  }

  async criar(ctx: ContextoTransacao, conteudoId: Id, dados: DadosSorteio, premios: readonly DadosPremio[]) {
    this.d.sorteios.push({ empresaId: ctx.empresaId, sorteioId: this.d.id(), conteudoId, status: StatusSorteio.ABERTO, ...dados, premios: this.premios(premios) });
  }
  async atualizar(_ctx: ContextoTransacao, sorteioId: Id, dados: DadosSorteio, premios: readonly DadosPremio[] | null) {
    Object.assign(this.achar(sorteioId), dados, premios ? { premios: this.premios(premios) } : {});
  }
  async buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id) {
    return this.registro(ctx, conteudoId, usuarioId);
  }
  async listar(ctx: ContextoTransacao, f: FiltroSorteios) {
    const itens = this.d.sorteios
      .flatMap((s) => {
        const c = this.d.conteudo(ctx, s.conteudoId, TipoConteudo.SORTEIO);
        const r = c && this.d.lido(c, f.leitor, f.agora) ? this.registro(ctx, s.conteudoId, f.usuarioId) : null;
        return r ? [r] : [];
      })
      .filter((s) => {
        const status = s.status === StatusSorteio.ABERTO && s.inscricoesAte <= f.agora ? StatusSorteio.ENCERRADO : s.status;
        if (f.status !== undefined && status !== f.status) return false;
        if (f.eventoId !== undefined && s.eventoId !== f.eventoId) return false;
        if (f.inscrito && !s.inscrito) return false;
        return f.busca === undefined || contem(s.titulo, f.busca);
      })
      .sort((a, b) => b.sorteioEm.getTime() - a.sorteioEm.getTime() || b.id - a.id);
    return paginar(itens, f);
  }
  async travar() {}
  async inscrever(ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id) {
    // Espelha a unique (sorteio_id, usuario_id).
    if (this.d.inscricoes.some((i) => i.sorteioId === sorteioId && i.usuarioId === usuarioId)) return false;
    this.d.inscricoes.push({ empresaId: ctx.empresaId, sorteioId, usuarioId });
    return true;
  }
  async cancelarInscricao(_ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id) {
    const i = this.d.inscricoes.findIndex((x) => x.sorteioId === sorteioId && x.usuarioId === usuarioId);
    if (i >= 0) this.d.inscricoes.splice(i, 1);
    return i >= 0;
  }
  async inscritos(_ctx: ContextoTransacao, sorteioId: Id) {
    return this.d.inscricoes.filter((i) => i.sorteioId === sorteioId).map((i) => i.usuarioId);
  }
  async definirStatus(_ctx: ContextoTransacao, sorteioId: Id, status: StatusSorteio) {
    this.achar(sorteioId).status = status;
  }
  async gravarResultado(ctx: ContextoTransacao, sorteioId: Id, executadoPorId: Id, apuracao: ApuracaoSorteio) {
    if (this.d.resultados.some((r) => r.sorteioId === sorteioId)) throw new Error('resultado é append-only');
    this.d.resultados.push(structuredClone({ empresaId: ctx.empresaId, sorteioId, executadoPorId, ...apuracao }));
  }
  async resultado(_ctx: ContextoTransacao, sorteioId: Id): Promise<ResultadoRegistro | null> {
    const r = this.d.resultados.find((x) => x.sorteioId === sorteioId);
    if (!r) return null;
    const { premios } = this.achar(sorteioId);
    return {
      executadoEm: r.executadoEm,
      algoritmo: r.algoritmo,
      inscritosHash: r.inscritosHash,
      inscritosCongelados: [...r.inscritosCongelados],
      registro: structuredClone(r.registro),
      executadoPor: this.d.pessoa(r.executadoPorId),
      ganhadores: r.registro.map((g) => ({
        premioId: g.premio_id,
        premioNome: exigir(premios.find((p) => p.id === g.premio_id)).nome,
        unidadePremio: g.unidade_premio,
        usuario: g.usuario_id === null ? null : this.d.pessoa(g.usuario_id),
      })),
    };
  }
  async aExecutar(ctx: ContextoTransacao, agora: Date) {
    return this.d.sorteios.flatMap((s) => {
      const c = this.d.conteudo(ctx, s.conteudoId, TipoConteudo.SORTEIO);
      return c && s.status === StatusSorteio.ABERTO && s.sorteioEm <= agora ? [{ id: c.id, titulo: c.titulo, autorId: c.autorId }] : [];
    });
  }
}

// ---------------------------------------------------------------------------- fotos

export class RepositorioFotosMemoria implements RepositorioFotos {
  constructor(
    private readonly d: DadosFase2,
    private readonly fotos: FotoMemoria[],
  ) {}

  private doDono(donoId: Id) {
    return this.fotos.filter((f) => f.donoId === donoId && f.excluidaEm === null);
  }
  private achar(id: Id) {
    return exigir(this.fotos.find((f) => f.id === id));
  }

  async adicionar(ctx: ContextoTransacao, donoId: Id, anexoId: Id, enviadaPorId: Id) {
    const id = this.d.id();
    this.fotos.push({
      id, empresaId: ctx.empresaId, donoId, anexoId, enviadaPor: this.d.pessoa(enviadaPorId), miniaturaChave: null, legenda: null,
      largura: null, altura: null, status: StatusProcessamentoMidia.PENDENTE, erro: null, ocultada: false, excluidaEm: null,
    });
    return id;
  }
  async buscar(ctx: ContextoTransacao, id: Id) {
    const f = this.fotos.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.excluidaEm === null);
    return f ? { ...f } : null;
  }
  async listar(_ctx: ContextoTransacao, donoId: Id, leitorId: Id | null, p: PaginacaoEntrada) {
    const visiveis = this.doDono(donoId).filter((f) => leitorId === null || (!f.ocultada && (f.status === StatusProcessamentoMidia.PROCESSADA || f.enviadaPor.id === leitorId)));
    return paginar(visiveis, p);
  }
  async progresso(_ctx: ContextoTransacao, donoId: Id) {
    const de = (s: StatusProcessamentoMidia) => this.doDono(donoId).filter((f) => f.status === s).length;
    return {
      total: this.doDono(donoId).length,
      processadas: de(StatusProcessamentoMidia.PROCESSADA),
      pendentes: de(StatusProcessamentoMidia.PENDENTE),
      falhas: de(StatusProcessamentoMidia.FALHOU),
    };
  }
  async naoProcessadas(_ctx: ContextoTransacao, donoId: Id) {
    return this.doDono(donoId).filter((f) => f.status !== StatusProcessamentoMidia.PROCESSADA).map((f) => f.id);
  }
  async idsDoDono(_ctx: ContextoTransacao, donoId: Id) {
    return this.doDono(donoId).map((f) => f.id);
  }
  async concluir(_ctx: ContextoTransacao, id: Id, f: FotoProcessada) {
    const anexo = exigir(this.d.w05.w04.anexos.find((a) => a.id === f.anexoId));
    Object.assign(anexo, { chave: f.chave, tamanho_bytes: f.tamanhoBytes, sha256: f.sha256 });
    Object.assign(this.achar(id), { status: StatusProcessamentoMidia.PROCESSADA, erro: null, miniaturaChave: f.miniaturaChave, largura: f.largura, altura: f.altura });
  }
  async definirStatus(_ctx: ContextoTransacao, id: Id, status: StatusProcessamentoMidia, erro: string | null) {
    Object.assign(this.achar(id), { status, erro });
  }
  async legendar(_ctx: ContextoTransacao, id: Id, legenda: string | null) {
    this.achar(id).legenda = legenda;
  }
  async excluir(_ctx: ContextoTransacao, id: Id, quando: Date) {
    this.achar(id).excluidaEm = quando;
  }
}

// ---------------------------------------------------------------------------- galerias

export class RepositorioGaleriasMemoria implements RepositorioGalerias {
  constructor(private readonly d: DadosFase2) {}

  private categorias(ctx: ContextoTransacao) {
    return this.d.categoriasGaleria.filter((c) => c.empresaId === ctx.empresaId && c.excluidaEm === null);
  }
  private categoriaDto({ empresaId: _e, excluidaEm: _x, ...c }: DadosFase2['categoriasGaleria'][number]): CategoriaGaleriaDto {
    return { ...c };
  }
  private midia(c: Conteudo, m: DadosMidia) {
    return {
      ...this.d.resumo(c),
      categoria: { id: m.categoriaId, nome: this.d.categoriasGaleria.find((x) => x.id === m.categoriaId)?.nome ?? '' },
      descricao: c.resumo,
      baseLegal: m.baseLegal,
      finalidade: m.finalidade,
      visualizacoes: this.d.w05.w04.visualizacoes.filter((v) => v.conteudoId === c.id).length,
    };
  }
  private filtrar<T extends DadosMidia & { conteudoId: Id }>(ctx: ContextoTransacao, tipo: TipoConteudo, linhas: readonly T[], f: FiltroGaleria): T[] {
    return linhas
      .filter((m) => {
        const c = this.d.conteudo(ctx, m.conteudoId, tipo);
        if (!c || !this.d.lido(c, f.leitor, f.agora)) return false;
        if (f.autorId !== undefined && c.autorId !== f.autorId) return false;
        if (f.categoriaId !== undefined && m.categoriaId !== f.categoriaId) return false;
        return f.busca === undefined || contem(c.titulo, f.busca);
      })
      .sort((a, b) => b.conteudoId - a.conteudoId);
  }

  async listarCategorias(ctx: ContextoTransacao, tipo?: TipoMidiaGaleria) {
    return this.categorias(ctx).filter((c) => tipo === undefined || c.tipo === tipo).map((c) => this.categoriaDto(c));
  }
  async buscarCategoria(ctx: ContextoTransacao, id: Id) {
    const c = this.categorias(ctx).find((x) => x.id === id);
    return c ? this.categoriaDto(c) : null;
  }
  async criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaGaleriaEntrada) {
    const c = { id: this.d.id(), empresaId: ctx.empresaId, excluidaEm: null, ...dados };
    this.d.categoriasGaleria.push(c);
    return this.categoriaDto(c);
  }
  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaGaleriaEntrada) {
    return this.categoriaDto(Object.assign(exigir(this.categorias(ctx).find((c) => c.id === id)), dados));
  }
  async categoriaEmUso(ctx: ContextoTransacao, id: Id) {
    return (
      this.d.albuns.some((a) => a.categoriaId === id && this.d.conteudo(ctx, a.conteudoId, TipoConteudo.ALBUM)) ||
      this.d.videos.some((v) => v.categoriaId === id && this.d.conteudo(ctx, v.conteudoId, TipoConteudo.VIDEO))
    );
  }
  async excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.categorias(ctx).find((c) => c.id === id)).excluidaEm = quando;
  }

  async criarAlbum(ctx: ContextoTransacao, conteudoId: Id, dados: DadosMidia) {
    const albumId = this.d.id();
    this.d.albuns.push({ empresaId: ctx.empresaId, albumId, conteudoId, ...dados });
    return albumId;
  }
  async atualizarAlbum(_ctx: ContextoTransacao, albumId: Id, dados: DadosMidia) {
    Object.assign(exigir(this.d.albuns.find((a) => a.albumId === albumId)), dados);
  }
  async buscarAlbum(ctx: ContextoTransacao, conteudoId: Id): Promise<AlbumRegistro | null> {
    const c = this.d.conteudo(ctx, conteudoId, TipoConteudo.ALBUM);
    const a = this.d.albuns.find((x) => x.conteudoId === conteudoId);
    if (!c || !a) return null;
    const fotos = this.d.fotosAlbum.filter((f) => f.donoId === a.albumId && f.excluidaEm === null && !f.ocultada && f.status === StatusProcessamentoMidia.PROCESSADA);
    return { ...this.midia(c, a), albumId: a.albumId, quantidadeFotos: fotos.length, capaFotoId: fotos[0]?.id ?? null };
  }
  async listarAlbuns(ctx: ContextoTransacao, f: FiltroGaleria) {
    const { itens, total } = paginar(this.filtrar(ctx, TipoConteudo.ALBUM, this.d.albuns, f), f);
    return { itens: (await Promise.all(itens.map((a) => this.buscarAlbum(ctx, a.conteudoId)))).flatMap((a) => a ?? []), total };
  }

  async criarVideo(ctx: ContextoTransacao, conteudoId: Id, dados: DadosVideo) {
    const videoId = this.d.id();
    this.d.videos.push({ empresaId: ctx.empresaId, videoId, conteudoId, ocultadoEm: null, ...dados });
    return videoId;
  }
  async atualizarVideo(_ctx: ContextoTransacao, videoId: Id, dados: DadosVideo) {
    Object.assign(exigir(this.d.videos.find((v) => v.videoId === videoId)), dados);
  }
  async buscarVideo(ctx: ContextoTransacao, conteudoId: Id): Promise<VideoRegistro | null> {
    const c = this.d.conteudo(ctx, conteudoId, TipoConteudo.VIDEO);
    const v = this.d.videos.find((x) => x.conteudoId === conteudoId);
    if (!c || !v) return null;
    return { ...this.midia(c, v), videoId: v.videoId, origem: v.origem, anexoId: v.anexoId, url: v.url, duracaoSegundos: v.duracaoSegundos, ocultado: v.ocultadoEm !== null };
  }
  async listarVideos(ctx: ContextoTransacao, f: FiltroGaleria) {
    const visiveis = this.d.videos.filter((v) => f.leitor === null || v.ocultadoEm === null);
    const { itens, total } = paginar(this.filtrar(ctx, TipoConteudo.VIDEO, visiveis, f), f);
    return { itens: (await Promise.all(itens.map((v) => this.buscarVideo(ctx, v.conteudoId)))).flatMap((v) => v ?? []), total };
  }
}

export class RepositorioRemocaoMemoria implements RepositorioRemocao {
  constructor(private readonly d: DadosFase2) {}

  async buscarAlvo(ctx: ContextoTransacao, alvo: AlvoRemocaoImagem, alvoId: Id): Promise<AlvoRemocao | null> {
    if (alvo === AlvoRemocaoImagem.VIDEO) {
      const v = this.d.videos.find((x) => x.conteudoId === alvoId);
      if (!v || !this.d.conteudo(ctx, alvoId, TipoConteudo.VIDEO)) return null;
      return { alvo, alvoId, internoId: v.videoId, tipo: TipoConteudo.VIDEO, conteudoId: alvoId, anexoId: v.anexoId, baseLegal: v.baseLegal, disponivel: true, ocultado: v.ocultadoEm !== null };
    }
    const deAlbum = alvo === AlvoRemocaoImagem.FOTO_ALBUM;
    const f = (deAlbum ? this.d.fotosAlbum : this.d.fotosEvento).find((x) => x.empresaId === ctx.empresaId && x.id === alvoId && x.excluidaEm === null);
    if (!f) return null;
    const album = this.d.albuns.find((a) => a.albumId === f.donoId);
    const conteudoId = exigir(deAlbum ? album?.conteudoId : this.d.eventos.find((e) => e.eventoId === f.donoId)?.conteudoId);
    const tipo = deAlbum ? TipoConteudo.ALBUM : TipoConteudo.EVENTO;
    if (!this.d.conteudo(ctx, conteudoId, tipo)) return null;
    const disponivel = f.status === StatusProcessamentoMidia.PROCESSADA;
    return { alvo, alvoId, internoId: f.id, tipo, conteudoId, anexoId: f.anexoId, baseLegal: deAlbum ? (album?.baseLegal ?? null) : null, disponivel, ocultado: f.ocultada };
  }
  async definirOcultacao(_ctx: ContextoTransacao, a: AlvoRemocao, quando: Date | null) {
    if (a.alvo === AlvoRemocaoImagem.VIDEO) exigir(this.d.videos.find((v) => v.videoId === a.internoId)).ocultadoEm = quando;
    else exigir((a.alvo === AlvoRemocaoImagem.FOTO_ALBUM ? this.d.fotosAlbum : this.d.fotosEvento).find((f) => f.id === a.internoId)).ocultada = quando !== null;
  }
  async criar(ctx: ContextoTransacao, a: AlvoRemocao, p: NovoPedido) {
    const id = this.d.id();
    this.d.pedidos.push({
      id, empresaId: ctx.empresaId, internoId: a.internoId, alvo: a.alvo, alvoId: a.alvoId, conteudoId: a.conteudoId,
      conteudoTitulo: this.d.conteudo(ctx, a.conteudoId, a.tipo)?.titulo ?? '', solicitante: this.d.pessoa(p.solicitanteId), motivo: p.motivo,
      baseLegal: a.baseLegal, status: StatusPedidoRemocao.PENDENTE, solicitacaoLgpdId: p.solicitacaoLgpdId, resposta: null, analisadoEm: null, criadoEm: this.d.agora(),
    });
    return id;
  }
  async buscar(ctx: ContextoTransacao, id: Id) {
    const p = this.d.pedidos.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return p ? { ...p } : null;
  }
  async listar(ctx: ContextoTransacao, f: ListarPedidosRemocaoQuery) {
    return paginar(this.d.pedidos.filter((p) => p.empresaId === ctx.empresaId && (f.status === undefined || p.status === f.status)).reverse(), f);
  }
  async pendentes(_ctx: ContextoTransacao, a: AlvoRemocao) {
    return this.d.pedidos
      .filter((p) => p.alvo === a.alvo && p.internoId === a.internoId && (p.status === StatusPedidoRemocao.PENDENTE || p.status === StatusPedidoRemocao.EM_ANALISE))
      .map((p) => ({ id: p.id, solicitanteId: p.solicitante.id, solicitacaoLgpdId: p.solicitacaoLgpdId }));
  }
  async responder(_ctx: ContextoTransacao, id: Id, r: RespostaPedido) {
    Object.assign(exigir(this.d.pedidos.find((p) => p.id === id)), { status: r.status, resposta: r.resposta, analisadoEm: r.quando });
  }
}

// ---------------------------------------------------------------------------- agenda

const mesmoVinculo = (a: VinculoAgenda | null, b: VinculoAgenda): boolean => JSON.stringify(a) === JSON.stringify(b);

export class RepositorioCompromissosMemoria implements RepositorioCompromissos {
  constructor(private readonly d: DadosFase2) {}

  private ativos(ctx: ContextoTransacao) {
    return this.d.compromissos.filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null).sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime() || a.id - b.id);
  }
  private achar(id: Id) {
    return exigir(this.d.compromissos.find((c) => c.id === id));
  }
  private vinculados(ctx: ContextoTransacao, v: VinculoAgenda) {
    return this.d.compromissos.filter((c) => c.empresaId === ctx.empresaId && mesmoVinculo(c.vinculo, v));
  }
  private incluir(ctx: ContextoTransacao, organizadorId: Id, dados: DadosCompromisso, origem: OrigemAgendaEvento, vinculo: VinculoAgenda | null) {
    const id = this.d.id();
    this.d.compromissos.push({ id, empresaId: ctx.empresaId, organizador: this.d.pessoa(organizadorId), origem, vinculo, convidados: [], excluidoEm: null, ...dados });
    return id;
  }

  async criar(ctx: ContextoTransacao, organizadorId: Id, dados: DadosCompromisso, convidadosIds: readonly Id[]) {
    const id = this.incluir(ctx, organizadorId, dados, OrigemAgendaEvento.MANUAL, null);
    await this.convidar(ctx, id, convidadosIds);
    return id;
  }
  async atualizar(_ctx: ContextoTransacao, id: Id, dados: DadosCompromisso) {
    Object.assign(this.achar(id), dados);
  }
  async buscar(ctx: ContextoTransacao, id: Id) {
    const c = this.ativos(ctx).find((x) => x.id === id);
    return c ? structuredClone(c) : null;
  }
  async excluir(_ctx: ContextoTransacao, id: Id, quando: Date) {
    this.achar(id).excluidoEm = quando;
  }
  async convidar(_ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]) {
    const c = this.achar(id);
    for (const u of usuariosIds)
      if (!c.convidados.some((v) => v.usuario.id === u)) c.convidados.push({ usuario: this.d.pessoa(u), situacao: SituacaoConvite.PENDENTE, respondidoEm: null });
  }
  async removerConvidados(_ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]) {
    const c = this.achar(id);
    c.convidados = c.convidados.filter((v) => !usuariosIds.includes(v.usuario.id));
  }
  async reiniciarConvites(_ctx: ContextoTransacao, id: Id) {
    for (const v of this.achar(id).convidados) Object.assign(v, { situacao: SituacaoConvite.PENDENTE, respondidoEm: null });
  }
  async responder(_ctx: ContextoTransacao, id: Id, usuarioId: Id, situacao: SituacaoConvite, quando: Date) {
    Object.assign(exigir(this.achar(id).convidados.find((v) => v.usuario.id === usuarioId)), { situacao, respondidoEm: quando });
  }
  async doUsuario(ctx: ContextoTransacao, usuarioId: Id, de: Date, ate: Date) {
    return structuredClone(
      this.ativos(ctx).filter(
        (c) =>
          c.inicioEm < ate &&
          (c.organizador.id === usuarioId || c.convidados.some((v) => v.usuario.id === usuarioId && v.situacao !== SituacaoConvite.RECUSADO)) &&
          (c.terminoEm > de || c.inicioEm >= de || c.recorrencia !== null),
      ),
    );
  }
  async convitesPendentes(ctx: ContextoTransacao, usuarioId: Id, agora: Date) {
    return structuredClone(
      this.ativos(ctx).filter(
        (c) => c.convidados.some((v) => v.usuario.id === usuarioId && v.situacao === SituacaoConvite.PENDENTE) && (c.terminoEm > agora || c.recorrencia !== null),
      ),
    );
  }

  async salvarVinculado(ctx: ContextoTransacao, vinculo: VinculoAgenda, usuarioId: Id, dados: DadosCompromisso) {
    const atual = this.vinculados(ctx, vinculo).find((c) => c.organizador.id === usuarioId);
    if (atual) Object.assign(atual, dados, { excluidoEm: null });
    else this.incluir(ctx, usuarioId, dados, 'eventoId' in vinculo ? OrigemAgendaEvento.EVENTO : OrigemAgendaEvento.RESERVA, vinculo);
  }
  async atualizarVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, dados: DadosCompromisso) {
    for (const c of this.vinculados(ctx, vinculo)) if (c.excluidoEm === null) Object.assign(c, dados);
  }
  async excluirVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, quando: Date, f: { usuarioId?: Id; exceto?: readonly Id[] } = {}) {
    for (const c of this.vinculados(ctx, vinculo)) {
      const alvo = (f.usuarioId === undefined || c.organizador.id === f.usuarioId) && !f.exceto?.includes(c.organizador.id);
      if (c.excluidoEm === null && alvo) c.excluidoEm = quando;
    }
  }

  private anotacao(ctx: ContextoTransacao, autorId: Id, id: Id) {
    return this.d.anotacoes.find((a) => a.empresaId === ctx.empresaId && a.autorId === autorId && a.id === id && a.excluidaEm === null);
  }
  async listarAnotacoes(ctx: ContextoTransacao, autorId: Id, f: ListarAnotacoesQuery) {
    const itens = this.d.anotacoes.filter(
      (a) =>
        a.empresaId === ctx.empresaId && a.autorId === autorId && a.excluidaEm === null &&
        (f.etiqueta === undefined || a.etiquetas.includes(f.etiqueta)) && (f.busca === undefined || contem(a.titulo, f.busca)),
    );
    return paginar(itens, f);
  }
  async buscarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id) {
    const a = this.anotacao(ctx, autorId, id);
    if (!a) return null;
    const { empresaId: _e, autorId: _a, excluidaEm: _x, ...dto } = a;
    return structuredClone(dto);
  }
  async criarAnotacao(ctx: ContextoTransacao, autorId: Id, d: DadosAnotacao) {
    const id = this.d.id();
    const quando = this.d.agora().toISOString();
    this.d.anotacoes.push({ id, empresaId: ctx.empresaId, autorId, titulo: d.titulo, corpo_html: d.corpoHtml, etiquetas: d.etiquetas, criado_em: quando, atualizado_em: quando, excluidaEm: null });
    return id;
  }
  async atualizarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, d: DadosAnotacao) {
    Object.assign(exigir(this.anotacao(ctx, autorId, id)), { titulo: d.titulo, corpo_html: d.corpoHtml, etiquetas: d.etiquetas });
  }
  async excluirAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, quando: Date) {
    exigir(this.anotacao(ctx, autorId, id)).excluidaEm = quando;
  }

  private feriadoDe(d: DadosFeriado) {
    return { nome: d.nome, data: d.data.toISOString().slice(0, 10), recorrente_anual: d.recorrenteAnual, unidade: d.unidadeId === null ? null : { id: d.unidadeId, nome: `Unidade ${d.unidadeId}` } };
  }
  async listarFeriados(ctx: ContextoTransacao, unidadeId: Id | null | undefined) {
    return this.d.feriados.filter((f) => f.empresaId === ctx.empresaId && (unidadeId === undefined || f.unidade === null || f.unidade.id === unidadeId));
  }
  async buscarFeriado(ctx: ContextoTransacao, id: Id) {
    return this.d.feriados.find((f) => f.empresaId === ctx.empresaId && f.id === id) ?? null;
  }
  async unidadeExiste(ctx: ContextoTransacao, id: Id) {
    return this.d.w05.w04.banco.usuarios.some((u) => u.empresaId === ctx.empresaId && u.unidade_id === id);
  }
  async criarFeriado(ctx: ContextoTransacao, dados: DadosFeriado) {
    const id = this.d.id();
    this.d.feriados.push({ id, empresaId: ctx.empresaId, ...this.feriadoDe(dados) });
    return id;
  }
  async atualizarFeriado(_ctx: ContextoTransacao, id: Id, dados: DadosFeriado) {
    Object.assign(exigir(this.d.feriados.find((f) => f.id === id)), this.feriadoDe(dados));
  }
  async excluirFeriado(_ctx: ContextoTransacao, id: Id) {
    this.d.feriados.splice(this.d.feriados.findIndex((f) => f.id === id), 1);
  }
}

// ---------------------------------------------------------------------------- ideias

const SEM_DECISAO: readonly SituacaoIdeia[] = [SituacaoIdeia.ENVIADA, SituacaoIdeia.EM_AVALIACAO];

export class RepositorioIdeiasMemoria implements RepositorioIdeias {
  constructor(private readonly d: DadosFase2) {}

  private campanha(campanhaId: Id) {
    return exigir(this.d.campanhas.find((c) => c.campanhaId === campanhaId));
  }
  private ideia(id: Id) {
    return exigir(this.d.ideias.find((i) => i.id === id));
  }
  private criterios(criterios: readonly DadosCriterio[]): CriterioRegistro[] {
    return criterios.map((c, ordem) => ({ id: this.d.id(), ordem, nome: c.nome, descricao: c.descricao, peso: c.peso }));
  }
  private visivel(ctx: ContextoTransacao, campanhaId: Id, f: LeitorIdeias): boolean {
    const cp = this.campanha(campanhaId);
    const c = this.d.conteudo(ctx, cp.conteudoId, TipoConteudo.CAMPANHA_IDEIA);
    return c !== null && (this.d.lido(c, f.leitor, f.agora) || cp.responsavelId === f.usuarioId || c.autorId === f.usuarioId);
  }
  private registro(ctx: ContextoTransacao, i: IdeiaMemoria, usuarioId: Id | null): IdeiaRegistro {
    const { conteudoId } = this.campanha(i.campanhaId);
    return {
      id: i.id,
      campanha: { id: conteudoId, titulo: this.d.conteudo(ctx, conteudoId, TipoConteudo.CAMPANHA_IDEIA)?.titulo ?? '' },
      titulo: i.titulo,
      descricaoHtml: i.descricaoHtml,
      autor: i.autorId === null ? null : this.d.pessoa(i.autorId),
      anonima: i.autorId === null,
      situacao: i.situacao,
      anexoId: i.anexoId,
      premio: i.premio,
      tarefaId: i.tarefaId,
      criadoEm: i.criadoEm,
      totalVotos: this.d.votos.filter((v) => v.ideiaId === i.id).length,
      totalComentarios: this.d.comentarios.filter((c) => c.ideiaId === i.id && c.excluidoEm === null).length,
      votei: this.d.votos.some((v) => v.ideiaId === i.id && v.usuarioId === usuarioId),
    };
  }

  async criarCampanha(ctx: ContextoTransacao, conteudoId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[]) {
    const campanhaId = this.d.id();
    this.d.campanhas.push({ empresaId: ctx.empresaId, campanhaId, conteudoId, encerradaEm: null, ...dados, criterios: this.criterios(criterios) });
    return campanhaId;
  }
  async atualizarCampanha(_ctx: ContextoTransacao, campanhaId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[] | null) {
    Object.assign(this.campanha(campanhaId), dados, criterios ? { criterios: this.criterios(criterios) } : {});
  }
  async encerrarCampanha(_ctx: ContextoTransacao, campanhaId: Id, quando: Date) {
    this.campanha(campanhaId).encerradaEm = quando;
  }
  async buscarCampanha(ctx: ContextoTransacao, conteudoId: Id): Promise<CampanhaRegistro | null> {
    const c = this.d.conteudo(ctx, conteudoId, TipoConteudo.CAMPANHA_IDEIA);
    const cp = this.d.campanhas.find((x) => x.conteudoId === conteudoId);
    if (!c || !cp) return null;
    const { empresaId: _e, conteudoId: _c, responsavelId, ...dados } = cp;
    return {
      ...this.d.resumo(c),
      ...structuredClone(dados),
      descricaoHtml: c.corpoHtml,
      responsavel: this.d.pessoa(responsavelId),
      totalIdeias: this.d.ideias.filter((i) => i.campanhaId === cp.campanhaId).length,
    };
  }
  async listarCampanhas(ctx: ContextoTransacao, f: FiltroCampanhas) {
    const linhas = this.d.campanhas.filter((c) => {
      if (c.empresaId !== ctx.empresaId || !this.visivel(ctx, c.campanhaId, f)) return false;
      const encerrada = c.encerradaEm !== null || c.terminoEm <= f.agora;
      const situacao = encerrada ? SituacaoCampanha.ENCERRADA : c.inicioEm > f.agora ? SituacaoCampanha.AGENDADA : SituacaoCampanha.ABERTA;
      return f.situacao === undefined || situacao === f.situacao;
    });
    const itens = (await Promise.all(linhas.map((c) => this.buscarCampanha(ctx, c.conteudoId)))).flatMap((c) => c ?? []);
    return paginar(itens.filter((c) => f.busca === undefined || contem(c.titulo, f.busca)), f);
  }
  async temAvaliacoes(_ctx: ContextoTransacao, campanhaId: Id) {
    return this.d.avaliacoes.some((a) => this.ideia(a.ideiaId).campanhaId === campanhaId);
  }

  async enviar(ctx: ContextoTransacao, campanhaId: Id, ideia: NovaIdeia) {
    const id = this.d.id();
    this.d.ideias.push({ id, empresaId: ctx.empresaId, campanhaId, situacao: SituacaoIdeia.ENVIADA, premio: null, tarefaId: null, criadoEm: this.d.agora(), ...ideia });
    return id;
  }
  async buscar(ctx: ContextoTransacao, id: Id, usuarioId: Id | null) {
    const i = this.d.ideias.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return i ? this.registro(ctx, i, usuarioId) : null;
  }
  async buscarPorCodigo(ctx: ContextoTransacao, codigoHash: string) {
    const i = this.d.ideias.find((x) => x.empresaId === ctx.empresaId && x.codigoHash === codigoHash);
    return i ? this.registro(ctx, i, null) : null;
  }
  async listar(ctx: ContextoTransacao, f: FiltroIdeias) {
    const itens = this.d.ideias
      .filter((i) => i.empresaId === ctx.empresaId && (f.minhas ? i.autorId === f.usuarioId : this.visivel(ctx, i.campanhaId, f)))
      .map((i) => this.registro(ctx, i, f.usuarioId))
      .filter((i) => (f.campanha_id === undefined || i.campanha.id === f.campanha_id) && (!f.situacao || i.situacao === f.situacao) && (!f.busca || contem(i.titulo, f.busca)))
      .sort((a, b) => (f.ordem === OrdemIdeias.MAIS_VOTADAS ? b.totalVotos - a.totalVotos : 0) || b.id - a.id);
    return paginar(itens, f);
  }
  async travar() {}

  async votar(_ctx: ContextoTransacao, ideiaId: Id, usuarioId: Id) {
    if (!this.d.votos.some((v) => v.ideiaId === ideiaId && v.usuarioId === usuarioId)) this.d.votos.push({ ideiaId, usuarioId });
  }
  async removerVoto(_ctx: ContextoTransacao, ideiaId: Id, usuarioId: Id) {
    const i = this.d.votos.findIndex((v) => v.ideiaId === ideiaId && v.usuarioId === usuarioId);
    if (i >= 0) this.d.votos.splice(i, 1);
  }
  async comentar(_ctx: ContextoTransacao, ideiaId: Id, autorId: Id, texto: string) {
    const c = { id: this.d.id(), autor: this.d.pessoa(autorId), texto, criadoEm: this.d.agora() };
    this.d.comentarios.push({ ...c, ideiaId, excluidoEm: null });
    return c;
  }
  async comentarios(_ctx: ContextoTransacao, ideiaId: Id, p: PaginacaoEntrada) {
    return paginar(this.d.comentarios.filter((c) => c.ideiaId === ideiaId && c.excluidoEm === null), p);
  }
  async buscarComentario(_ctx: ContextoTransacao, ideiaId: Id, id: Id) {
    return this.d.comentarios.find((c) => c.ideiaId === ideiaId && c.id === id && c.excluidoEm === null) ?? null;
  }
  async excluirComentario(_ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.d.comentarios.find((c) => c.id === id)).excluidoEm = quando;
  }

  async avaliacoes(_ctx: ContextoTransacao, ideiaId: Id) {
    return this.d.avaliacoes.filter((a) => a.ideiaId === ideiaId).map(({ ideiaId: _i, ...a }) => a);
  }
  async salvarAvaliacao(_ctx: ContextoTransacao, ideiaId: Id, avaliadorId: Id, notas: readonly NotaIdeia[]) {
    for (const n of notas) {
      const atual = this.d.avaliacoes.find((a) => a.ideiaId === ideiaId && a.avaliadorId === avaliadorId && a.criterioId === n.criterioId);
      if (atual) Object.assign(atual, n);
      else this.d.avaliacoes.push({ ideiaId, avaliadorId, ...n });
    }
  }
  async definirSituacao(_ctx: ContextoTransacao, id: Id, situacao: SituacaoIdeia, premio?: { premio: string; quando: Date }) {
    Object.assign(this.ideia(id), { situacao }, premio ? { premio: premio.premio } : {});
  }
  async registrarRetorno(_ctx: ContextoTransacao, ideiaId: Id, _responsavelId: Id, situacao: SituacaoIdeia, mensagem: string) {
    this.d.retornos.push({ ideiaId, situacao, mensagem, criadoEm: this.d.agora() });
  }
  async retornos(_ctx: ContextoTransacao, ideiaId: Id) {
    return this.d.retornos.filter((r) => r.ideiaId === ideiaId).map(({ ideiaId: _i, ...r }) => r);
  }
  async vincularTarefa(_ctx: ContextoTransacao, id: Id, tarefaId: Id) {
    this.ideia(id).tarefaId = tarefaId;
  }
  async aguardandoRetorno(ctx: ContextoTransacao, responsavelId: Id, limite: number) {
    return this.d.ideias
      .filter((i) => i.empresaId === ctx.empresaId && SEM_DECISAO.includes(i.situacao) && this.campanha(i.campanhaId).responsavelId === responsavelId)
      .slice(0, limite)
      .map((i) => ({ id: i.id, titulo: i.titulo }));
  }
  async campanhasSemRetorno(ctx: ContextoTransacao, agora: Date) {
    return this.d.campanhas.flatMap((c) => {
      const conteudo = this.d.conteudo(ctx, c.conteudoId, TipoConteudo.CAMPANHA_IDEIA);
      const encerrada = c.encerradaEm !== null || c.terminoEm <= agora;
      const semDecisao = this.d.ideias.some((i) => i.campanhaId === c.campanhaId && SEM_DECISAO.includes(i.situacao));
      return conteudo && encerrada && semDecisao ? [{ id: conteudo.id, titulo: conteudo.titulo, responsavelId: c.responsavelId }] : [];
    });
  }
}
