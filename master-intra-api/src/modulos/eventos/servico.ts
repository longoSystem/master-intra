import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  PeriodoEventos,
  RespostaEvento,
  SituacaoEvento,
  SituacaoParticipacaoEvento,
  TipoConteudo,
  TipoPendencia,
  type EventoDetalheDto,
  type EventoResumoDto,
  type FotoDto,
  type Id,
  type ListarEventosQuery,
  type ListarParticipantesQuery,
  type PaginacaoEntrada,
  type ParticipanteEventoDto,
  type PendenciaDto,
  type ProgressoFotosDto,
  type RegraVisibilidade,
  type ResponderEventoEntrada,
  type SalvarEventoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { DIA_MS, diaLocal, inicioDoDiaLocal, intervaloDoMes } from '../../compartilhado/utilitarios/fuso.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import type { AgendaParticipante, EventoNaAgenda } from '../agenda/ports.js';
import type { ServicoFotos } from '../comum/fotos.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados, ServicoPublicavel, type AcessoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import type { DadosEvento, EventoRegistro, FiltroEventos, RepositorioEventos } from './ports.js';

export interface DependenciasEventos extends DependenciasPublicavel {
  repo: RepositorioEventos;
  fotos: ServicoFotos;
  agenda: AgendaParticipante;
}

interface AcessoEvento extends AcessoPublicavel {
  evento: EventoRegistro;
}

const MAXIMO_PENDENCIAS = 20;
const linkDe = (id: Id) => `/eventos/${id}`;

export function situacaoDe(e: Pick<EventoRegistro, 'inicioEm' | 'terminoEm'>, agora: Date): SituacaoEvento {
  if (agora < e.inicioEm) return SituacaoEvento.PROXIMO;
  return agora < e.terminoEm ? SituacaoEvento.EM_ANDAMENTO : SituacaoEvento.REALIZADO;
}

function intervaloDe(q: ListarEventosQuery, agora: Date): { de: Date; ate: Date } | undefined {
  const hoje = inicioDoDiaLocal(agora);
  const amanha = new Date(hoje.getTime() + DIA_MS);
  switch (q.periodo) {
    case PeriodoEventos.HOJE:
      return { de: hoje, ate: amanha };
    case PeriodoEventos.ULTIMOS_7_DIAS:
      return { de: new Date(hoje.getTime() - 6 * DIA_MS), ate: amanha };
    case PeriodoEventos.ESTE_MES:
      return intervaloDoMes(diaLocal(agora).slice(0, 7));
    case PeriodoEventos.MES:
      return q.mes === undefined ? undefined : intervaloDoMes(q.mes);
    default:
      return undefined;
  }
}

/** Eventos, confirmação de presença e lista de espera (RF-EVE-01..07). */
export class ServicoEventos extends ServicoPublicavel<DependenciasEventos> {
  constructor(d: DependenciasEventos) {
    super(d, ModuloCodigo.EVE, 'eventos');
  }

  listar(ator: UsuarioAutenticado, q: ListarEventosQuery): Promise<ResultadoPaginado<EventoResumoDto>> {
    return this.executar(ator, async (ctx) =>
      this.pagina(ctx, {
        ...q,
        leitor: await this.leitor(ctx, ator),
        usuarioId: ator.usuarioId,
        agora: this.d.relogio.agora(),
        intervalo: intervaloDe(q, this.d.relogio.agora()),
        categoriaId: q.categoria_id,
      }),
    );
  }

  /** RF-EVE-11. */
  minhasParticipacoes(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<EventoResumoDto>> {
    return this.executar(ator, async (ctx) =>
      this.pagina(ctx, { ...q, leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora(), participacao: 'RESPONDIDOS' }),
    );
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<EventoDetalheDto> {
    return this.executar(ator, (ctx) => this.detalhe(ctx, ator, id));
  }

  criar(ator: UsuarioAutenticado, e: SalvarEventoEntrada, meta: MetadadosRequisicao): Promise<EventoDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const dados = this.dados(e);
      if (dados.terminoEm <= agora) throw new ErroValidacao(undefined, { termino_em: ['O evento já teria terminado'] });
      const id = await this.d.conteudos.criar(ctx, TipoConteudo.EVENTO, ator.usuarioId, await this.conteudo(ctx, ator, e, agora));
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TipoConteudo.EVENTO, id);
      await this.d.repo.criar(ctx, id, dados);
      await this.notificarPublico(ctx, ator.usuarioId, 'evento.convite', `Convite: ${e.titulo}`, linkDe(id), e.regra);
      await this.auditar(ctx, meta, 'evento.criar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, e: SalvarEventoEntrada, meta: MetadadosRequisicao): Promise<EventoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicao(ctx, ator, TipoConteudo.EVENTO, id);
      await this.d.repo.travar(ctx, id);
      const { conteudo, evento } = await this.acesso(ctx, ator, id);
      const dados = this.dados(e);
      if (dados.vagas !== null && dados.vagas < evento.confirmados) throw new ErroConflito('Há mais participantes confirmados do que as vagas informadas.');
      await this.d.conteudos.atualizar(ctx, id, await this.conteudo(ctx, ator, e, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TipoConteudo.EVENTO, id);
      await this.d.repo.atualizar(ctx, evento.eventoId, dados);
      const atual: EventoRegistro = { ...evento, ...dados, titulo: e.titulo };
      await this.d.agenda.atualizar(ctx, this.naAgenda(atual));
      const remarcado = dados.inicioEm.getTime() !== evento.inicioEm.getTime() || dados.terminoEm.getTime() !== evento.terminoEm.getTime() || dados.local !== evento.local;
      if (remarcado) {
        await this.notificarPessoas(ctx, ator.usuarioId, await this.d.repo.confirmados(ctx, evento.eventoId), 'evento.alterado', `Evento alterado: ${e.titulo}`, linkDe(id));
      }
      await this.promover(ctx, atual, conteudo.autorId, e.regra);
      await this.auditar(ctx, meta, 'evento.atualizar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicao(ctx, ator, TipoConteudo.EVENTO, id);
      const { evento } = await this.acesso(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (situacaoDe(evento, agora) !== SituacaoEvento.REALIZADO) {
        await this.notificarPessoas(ctx, ator.usuarioId, await this.d.repo.confirmados(ctx, evento.eventoId), 'evento.cancelado', `Evento cancelado: ${evento.titulo}`, '/eventos');
      }
      await this.d.agenda.removerTodos(ctx, evento.eventoId);
      await this.d.fotos.excluirTodas(ctx, evento.eventoId);
      await this.d.conteudos.excluir(ctx, id, agora);
      await this.auditar(ctx, meta, 'evento.excluir', id);
    });
  }

  /** RF-EVE-03..07: confirma, entra na espera quando lotado ou recusa (abrindo vaga ao próximo). */
  responder(ator: UsuarioAutenticado, id: Id, e: ResponderEventoEntrada, meta: MetadadosRequisicao): Promise<EventoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.acessar(ctx, ator, TipoConteudo.EVENTO, id);
      await this.d.repo.travar(ctx, id);
      const { conteudo, evento } = await this.acesso(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (!(await this.noPublico(ctx, ator, conteudo))) throw new ErroProibido();
      if (situacaoDe(evento, agora) === SituacaoEvento.REALIZADO) throw new ErroConflito('O evento já foi encerrado.');
      const anterior = evento.minhaSituacao;
      const { CONFIRMADO, LISTA_ESPERA, RECUSADO } = SituacaoParticipacaoEvento;
      if (e.resposta === RespostaEvento.CONFIRMAR) {
        if (anterior !== CONFIRMADO && anterior !== LISTA_ESPERA) {
          const situacao = evento.vagas === null || (evento.emEspera === 0 && evento.confirmados < evento.vagas) ? CONFIRMADO : LISTA_ESPERA;
          await this.d.repo.responder(ctx, evento.eventoId, ator.usuarioId, situacao, agora);
          if (situacao === CONFIRMADO) await this.d.agenda.incluir(ctx, this.naAgenda(evento), ator.usuarioId);
          await this.auditar(ctx, meta, 'evento.confirmar', id);
        }
      } else if (anterior !== RECUSADO) {
        await this.d.repo.responder(ctx, evento.eventoId, ator.usuarioId, RECUSADO, agora);
        if (anterior === CONFIRMADO) {
          await this.d.agenda.remover(ctx, evento.eventoId, ator.usuarioId);
          await this.promover(ctx, { ...evento, confirmados: evento.confirmados - 1 }, conteudo.autorId, conteudo.regra);
        }
        await this.auditar(ctx, meta, 'evento.recusar', id);
      }
      return this.detalhe(ctx, ator, id);
    });
  }

  participantes(ator: UsuarioAutenticado, id: Id, q: ListarParticipantesQuery): Promise<ResultadoPaginado<ParticipanteEventoDto>> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      if (!edita && q.situacao !== SituacaoParticipacaoEvento.CONFIRMADO) throw new ErroProibido();
      const { itens, total } = await this.d.repo.participantes(ctx, evento.eventoId, q.situacao, q);
      return {
        itens: itens.map((p) => ({ usuario: p.usuario, situacao: p.situacao, posicao_espera: p.posicaoEspera, respondido_em: p.respondidoEm.toISOString() })),
        paginacao: calcularPaginacaoMeta(q, total),
      };
    });
  }

  capa(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.capaDe(ator, TipoConteudo.EVENTO, id);
  }

  // ---------------------------------------------------------------- fotos dos participantes (RF-EVE-05)

  listarFotos(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<ResultadoPaginado<FotoDto>> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      return this.d.fotos.listar(ctx, evento.eventoId, edita ? null : ator.usuarioId, q);
    });
  }

  adicionarFotos(ator: UsuarioAutenticado, id: Id, anexoIds: readonly Id[], meta: MetadadosRequisicao): Promise<ProgressoFotosDto> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      if (!this.podeEnviarFotos(evento, edita)) throw new ErroProibido();
      await this.d.fotos.anexar(ctx, ator, id, evento.eventoId, anexoIds);
      await this.auditar(ctx, meta, 'evento.fotos.enviar', id);
      return this.d.fotos.progresso(ctx, evento.eventoId);
    });
  }

  reprocessarFotos(ator: UsuarioAutenticado, id: Id): Promise<ProgressoFotosDto> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      if (!edita) throw new ErroProibido();
      return this.d.fotos.reprocessar(ctx, evento.eventoId);
    });
  }

  lerFoto(ator: UsuarioAutenticado, id: Id, fotoId: Id, miniatura: boolean): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      return this.d.fotos.ler(ctx, evento.eventoId, fotoId, edita, miniatura);
    });
  }

  excluirFoto(ator: UsuarioAutenticado, id: Id, fotoId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { evento, edita } = await this.acesso(ctx, ator, id);
      const foto = await this.d.fotos.exigir(ctx, evento.eventoId, fotoId);
      if (!edita && foto.enviadaPor.id !== ator.usuarioId) throw new ErroProibido();
      await this.d.fotos.excluir(ctx, foto.id);
      await this.auditar(ctx, meta, 'evento.foto.excluir', fotoId, 'evento_fotos');
    });
  }

  // ---------------------------------------------------------------- pendências e lembretes

  /** RF-INI-11: convites ainda sem resposta. */
  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      const { itens } = await this.d.repo.listar(ctx, {
        pagina: 1,
        por_pagina: MAXIMO_PENDENCIAS,
        leitor: await this.perfil(ctx, ator),
        usuarioId: ator.usuarioId,
        agora: this.d.relogio.agora(),
        situacao: SituacaoEvento.PROXIMO,
        participacao: 'SEM_RESPOSTA',
      });
      return itens.map((e) => ({ tipo: TipoPendencia.EVENTO, id: e.id, titulo: e.titulo, prazo: e.inicioEm.toISOString(), link: linkDe(e.id) }));
    });
  }

  /** RF-NOT-08. */
  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    return (await this.d.repo.iniciandoEntre(ctx, agora, limite)).map((e) => ({
      modulo: ModuloCodigo.EVE,
      tipo: 'evento.lembrete',
      titulo: `Seu evento está próximo: ${e.titulo}`,
      link: linkDe(e.id),
      destinatarios: e.confirmados,
      chave: `evento:${e.id}:${e.inicioEm.getTime()}`,
    }));
  }

  // ---------------------------------------------------------------- internos

  private dados(e: SalvarEventoEntrada): DadosEvento {
    return { inicioEm: new Date(e.inicio_em), terminoEm: new Date(e.termino_em), local: e.local, online: e.online, vagas: e.vagas ?? null, permiteFotos: e.permite_fotos };
  }

  private async conteudo(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: SalvarEventoEntrada, publicadoEm: Date) {
    if (e.categoria_id && !(await this.d.repo.categoriaValida(ctx, e.categoria_id))) throw new ErroValidacao(undefined, { categoria_id: ['Categoria inválida'] });
    return dadosPublicados({
      titulo: e.titulo,
      corpoHtml: e.descricao_html ? sanitizarHtml(e.descricao_html) : null,
      categoriaId: e.categoria_id ?? null,
      publicadoEm,
      imagemChave: await this.chaveCapa(ctx, ator, e.capa_anexo_id),
      regra: e.regra,
    });
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoEvento> {
    const acesso = await this.acessar(ctx, ator, TipoConteudo.EVENTO, id);
    const evento = await this.d.repo.buscar(ctx, id, ator.usuarioId);
    if (!evento) throw new ErroNaoEncontrado();
    return { ...acesso, evento };
  }

  /** RF-EVE-06: preenche as vagas livres na ordem da fila; quem perdeu o acesso sai dela. */
  private async promover(ctx: ContextoTransacao, evento: EventoRegistro, autorId: Id, regra: RegraVisibilidade): Promise<void> {
    const agora = this.d.relogio.agora();
    if (situacaoDe(evento, agora) === SituacaoEvento.REALIZADO) return;
    let livres = evento.vagas === null ? Number.POSITIVE_INFINITY : evento.vagas - evento.confirmados;
    if (livres <= 0) return;
    const fila = await this.d.repo.fila(ctx, evento.eventoId);
    if (fila.length === 0) return;
    const perfis = new Map((await this.d.perfis.perfis(ctx, fila)).map((p) => [p.usuarioId, p]));
    const promovidos: Id[] = [];
    for (const usuarioId of fila) {
      if (livres <= 0) break;
      const perfil = perfis.get(usuarioId);
      if (!perfil || !this.d.visibilidade.visivel(regra, perfil, { autorId })) {
        await this.d.repo.responder(ctx, evento.eventoId, usuarioId, SituacaoParticipacaoEvento.RECUSADO, agora);
        continue;
      }
      await this.d.repo.responder(ctx, evento.eventoId, usuarioId, SituacaoParticipacaoEvento.CONFIRMADO, agora);
      await this.d.agenda.incluir(ctx, this.naAgenda(evento), usuarioId);
      promovidos.push(usuarioId);
      livres -= 1;
    }
    await this.notificarPessoas(ctx, null, promovidos, 'evento.promovido', `Vaga confirmada: ${evento.titulo}`, linkDe(evento.id), 'Uma vaga foi liberada e sua presença está confirmada.');
  }

  private naAgenda(e: EventoRegistro): EventoNaAgenda {
    return { eventoId: e.eventoId, titulo: e.titulo, local: e.local, inicioEm: e.inicioEm, terminoEm: e.terminoEm };
  }

  /** Quem gerencia envia a qualquer momento; participante confirmado, após o início. */
  private podeEnviarFotos(e: EventoRegistro, edita: boolean): boolean {
    return e.permiteFotos && (edita || (e.minhaSituacao === SituacaoParticipacaoEvento.CONFIRMADO && e.inicioEm <= this.d.relogio.agora()));
  }

  private async pagina(ctx: ContextoTransacao, filtro: FiltroEventos): Promise<ResultadoPaginado<EventoResumoDto>> {
    const { itens, total } = await this.d.repo.listar(ctx, filtro);
    return { itens: itens.map((e) => this.resumo(e)), paginacao: calcularPaginacaoMeta(filtro, total) };
  }

  private resumo(e: EventoRegistro): EventoResumoDto {
    return {
      id: e.id,
      titulo: e.titulo,
      local: e.local,
      online: e.online,
      inicio_em: e.inicioEm.toISOString(),
      termino_em: e.terminoEm.toISOString(),
      situacao: situacaoDe(e, this.d.relogio.agora()),
      categoria: e.categoria,
      autor: e.autor,
      possui_capa: e.imagemChave !== null,
      vagas: e.vagas,
      confirmados: e.confirmados,
      em_espera: e.emEspera,
      minha_situacao: e.minhaSituacao,
      minha_posicao_espera: e.minhaPosicaoEspera,
    };
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<EventoDetalheDto> {
    const { conteudo, evento, edita } = await this.acesso(ctx, ator, id);
    const resumo = this.resumo(evento);
    return {
      ...resumo,
      descricao_html: conteudo.corpoHtml,
      permite_fotos: evento.permiteFotos,
      regra: conteudo.regra,
      pode_gerenciar: edita,
      pode_responder: resumo.situacao !== SituacaoEvento.REALIZADO && (await this.noPublico(ctx, ator, conteudo)),
      pode_enviar_fotos: this.podeEnviarFotos(evento, edita),
    };
  }
}

export function provedorPendenciasEventos(servico: ServicoEventos): ProvedorPendencias {
  return { modulo: ModuloCodigo.EVE, listar: (ator) => servico.pendencias(ator) };
}
