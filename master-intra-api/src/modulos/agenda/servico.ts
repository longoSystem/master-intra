import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  OrigemAgendaEvento,
  SituacaoConvite,
  TipoPendencia,
  type AnotacaoDto,
  type CompromissoDetalheDto,
  type DisponibilidadeDto,
  type FeriadoDto,
  type Id,
  type IntervaloAgendaQuery,
  type ListarAnotacoesQuery,
  type OcorrenciaDto,
  type RelatorioAgendaDto,
  type ResponderConviteEntrada,
  type SalvarAnotacaoEntrada,
  type SalvarCompromissoEntrada,
  type SalvarFeriadoEntrada,
  type SituacaoSincronizacaoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  CargaTarefa,
  ContextoTransacao,
  FilaTarefas,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { paraData } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { CompromissoRegistro, DadosCompromisso, RepositorioCompromissos, SincronizadorAgendaExterna } from './ports.js';
import { diaDaSemanaLocal, expandir, mesclar, ocorrencias, proximaNaoTerminada, type Periodo } from './recorrencia.js';

export const TAREFA_LEMBRETE_AGENDA = 'agenda.lembrete';
const HORA_MS = 3_600_000;
const PROXIMOS_DIAS = 30;
const ENTIDADE = 'agenda_eventos';

export interface DependenciasServicoAgenda {
  uow: UnidadeTrabalho;
  repo: RepositorioCompromissos;
  perfis: FontePerfilVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  fila: FilaTarefas;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  sincronizador: SincronizadorAgendaExterna;
}

const minhaSituacao = (c: CompromissoRegistro, usuarioId: Id): SituacaoConvite | null => c.convidados.find((v) => v.usuario.id === usuarioId)?.situacao ?? null;
const participa = (c: CompromissoRegistro, usuarioId: Id): boolean => c.organizador.id === usuarioId || minhaSituacao(c, usuarioId) !== null;
/** Convite pendente ou recusado não ocupa a agenda. */
const ocupa = (c: CompromissoRegistro, usuarioId: Id): boolean => c.organizador.id === usuarioId || minhaSituacao(c, usuarioId) === SituacaoConvite.ACEITO;

function horarioMudou(a: DadosCompromisso, b: DadosCompromisso): boolean {
  return (
    a.inicioEm.getTime() !== b.inicioEm.getTime() ||
    a.terminoEm.getTime() !== b.terminoEm.getTime() ||
    JSON.stringify(ordenada(a)) !== JSON.stringify(ordenada(b))
  );
}

/** JSONB não preserva a ordem das chaves: compara campo a campo. */
function ordenada({ recorrencia: r }: DadosCompromisso) {
  return r === null ? null : [r.frequencia, r.intervalo, r.dias_semana ?? null, r.ate ?? null, r.ocorrencias ?? null];
}

/** Agenda pessoal, convites, disponibilidade, feriados e anotações (RF-AGE-01..11). */
export class ServicoAgenda {
  constructor(private readonly d: DependenciasServicoAgenda) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id, entidade = ENTIDADE): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private async exigirParticipante(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<CompromissoRegistro> {
    const c = await this.d.repo.buscar(ctx, id);
    if (!c || !participa(c, ator.usuarioId)) throw new ErroNaoEncontrado('Compromisso não encontrado.');
    return c;
  }

  private async exigirOrganizador(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<CompromissoRegistro> {
    const c = await this.exigirParticipante(ctx, ator, id);
    if (c.organizador.id !== ator.usuarioId) throw new ErroProibido();
    if (c.origem !== OrigemAgendaEvento.MANUAL) throw new ErroConflito('Este compromisso é mantido pelo módulo de origem.');
    return c;
  }

  private dados(e: SalvarCompromissoEntrada): DadosCompromisso {
    const inicioEm = new Date(e.inicio_em);
    const recorrencia = e.recorrencia ?? null;
    if (recorrencia?.dias_semana && !recorrencia.dias_semana.includes(diaDaSemanaLocal(inicioEm)))
      throw new ErroValidacao(undefined, { recorrencia: ['O início deve cair em um dos dias da semana escolhidos'] });
    if (recorrencia?.ate && recorrencia.ate < diaLocal(inicioEm)) throw new ErroValidacao(undefined, { recorrencia: ['A repetição não pode terminar antes do início'] });
    return {
      titulo: e.titulo,
      descricaoHtml: e.descricao_html ? sanitizarHtml(e.descricao_html) : null,
      local: e.local ?? null,
      inicioEm,
      terminoEm: e.termino_em ? new Date(e.termino_em) : new Date(inicioEm.getTime() + HORA_MS),
      diaInteiro: e.dia_inteiro,
      recorrencia,
      lembreteMinutos: e.lembrete_minutos ?? null,
    };
  }

  private async convidadosValidos(ctx: ContextoTransacao, organizadorId: Id, ids: readonly Id[]): Promise<Id[]> {
    const unicos = [...new Set(ids)].filter((id) => id !== organizadorId);
    if (unicos.length === 0) return [];
    const ativos = await this.d.perfis.perfis(ctx, unicos);
    if (ativos.length !== unicos.length) throw new ErroValidacao(undefined, { convidados_ids: ['Há convidados inexistentes ou inativos'] });
    return unicos;
  }

  private detalhe(c: CompromissoRegistro, usuarioId: Id): CompromissoDetalheDto {
    return {
      id: c.id,
      titulo: c.titulo,
      descricao_html: c.descricaoHtml,
      local: c.local,
      inicio_em: c.inicioEm.toISOString(),
      termino_em: c.terminoEm.toISOString(),
      dia_inteiro: c.diaInteiro,
      recorrencia: c.recorrencia,
      lembrete_minutos: c.lembreteMinutos,
      origem: c.origem,
      organizador: c.organizador,
      minha_situacao: minhaSituacao(c, usuarioId),
      convidados: c.convidados.map((v) => ({ usuario: v.usuario, situacao: v.situacao, respondido_em: v.respondidoEm?.toISOString() ?? null })),
      pode_editar: c.organizador.id === usuarioId && c.origem === OrigemAgendaEvento.MANUAL,
    };
  }

  private ocorrencia(c: CompromissoRegistro, p: Periodo, usuarioId: Id): OcorrenciaDto {
    return {
      id: c.id,
      titulo: c.titulo,
      local: c.local,
      inicio_em: p.inicio.toISOString(),
      termino_em: p.termino.toISOString(),
      dia_inteiro: c.diaInteiro,
      origem: c.origem,
      organizador: c.organizador,
      minha_situacao: minhaSituacao(c, usuarioId),
      recorrente: c.recorrencia !== null,
    };
  }

  private async avisar(ctx: ContextoTransacao, autorId: Id, destinatarios: readonly Id[], tipo: string, titulo: string, link: string): Promise<void> {
    if (destinatarios.length === 0) return;
    await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.AGE, tipo, titulo, link, autorId, destinatarios });
  }

  // ------------------------------------------------------------------ calendário

  listar(ator: UsuarioAutenticado, q: IntervaloAgendaQuery): Promise<OcorrenciaDto[]> {
    return this.noIntervalo(ator, new Date(q.de), new Date(q.ate));
  }

  /** RF-AGE-04: compromissos dos próximos 30 dias. */
  proximos(ator: UsuarioAutenticado): Promise<OcorrenciaDto[]> {
    const agora = this.d.relogio.agora();
    return this.noIntervalo(ator, agora, new Date(agora.getTime() + PROXIMOS_DIAS * DIA_MS));
  }

  private noIntervalo(ator: UsuarioAutenticado, de: Date, ate: Date): Promise<OcorrenciaDto[]> {
    return this.executar(ator, async (ctx) =>
      (await this.d.repo.doUsuario(ctx, ator.usuarioId, de, ate))
        .flatMap((c) => expandir(c, de, ate).map((p) => this.ocorrencia(c, p, ator.usuarioId)))
        .sort((a, b) => a.inicio_em.localeCompare(b.inicio_em) || a.id - b.id),
    );
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<CompromissoDetalheDto> {
    return this.executar(ator, async (ctx) => this.detalhe(await this.exigirParticipante(ctx, ator, id), ator.usuarioId));
  }

  async criar(ator: UsuarioAutenticado, entrada: SalvarCompromissoEntrada, meta: MetadadosRequisicao): Promise<CompromissoDetalheDto> {
    const dados = this.dados(entrada);
    const id = await this.executar(ator, async (ctx) => {
      const convidados = await this.convidadosValidos(ctx, ator.usuarioId, entrada.convidados_ids);
      const novo = await this.d.repo.criar(ctx, ator.usuarioId, dados, convidados);
      await this.avisar(ctx, ator.usuarioId, convidados, 'agenda.convite', `Convite: ${dados.titulo}`, `/agenda/${novo}`);
      await this.agendarLembrete(ctx, novo, dados, this.d.relogio.agora());
      await this.d.sincronizador.propagar(ctx, { compromissoId: novo, operacao: 'SALVAR' });
      await this.auditar(ctx, meta, 'agenda.criar', novo);
      return novo;
    });
    return this.detalhar(ator, id);
  }

  async atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarCompromissoEntrada, meta: MetadadosRequisicao): Promise<CompromissoDetalheDto> {
    const dados = this.dados(entrada);
    await this.executar(ator, async (ctx) => {
      const atual = await this.exigirOrganizador(ctx, ator, id);
      const jaConvidados = atual.convidados.map((c) => c.usuario.id);
      // Quem já estava na lista pode ter sido inativado depois: só os novos são validados.
      const novos = await this.convidadosValidos(ctx, ator.usuarioId, entrada.convidados_ids.filter((c) => !jaConvidados.includes(c)));
      const removidos = jaConvidados.filter((c) => !entrada.convidados_ids.includes(c));
      const mantidos = jaConvidados.filter((c) => entrada.convidados_ids.includes(c));
      const mudou = horarioMudou(atual, dados);
      await this.d.repo.atualizar(ctx, id, dados);
      await this.d.repo.removerConvidados(ctx, id, removidos);
      if (mudou) await this.d.repo.reiniciarConvites(ctx, id);
      await this.d.repo.convidar(ctx, id, novos);
      const link = `/agenda/${id}`;
      await this.avisar(ctx, ator.usuarioId, novos, 'agenda.convite', `Convite: ${dados.titulo}`, link);
      if (mudou) await this.avisar(ctx, ator.usuarioId, mantidos, 'agenda.alterado', `Horário alterado: ${dados.titulo}`, link);
      await this.avisar(ctx, ator.usuarioId, removidos, 'agenda.cancelado', `Convite cancelado: ${atual.titulo}`, '/agenda');
      if (mudou || atual.lembreteMinutos !== dados.lembreteMinutos) await this.agendarLembrete(ctx, id, dados, this.d.relogio.agora());
      await this.d.sincronizador.propagar(ctx, { compromissoId: id, operacao: 'SALVAR' });
      await this.auditar(ctx, meta, 'agenda.atualizar', id);
    });
    return this.detalhar(ator, id);
  }

  async excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    await this.executar(ator, async (ctx) => {
      const c = await this.exigirOrganizador(ctx, ator, id);
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      const avisados = c.convidados.filter((v) => v.situacao !== SituacaoConvite.RECUSADO).map((v) => v.usuario.id);
      await this.avisar(ctx, ator.usuarioId, avisados, 'agenda.cancelado', `Compromisso cancelado: ${c.titulo}`, '/agenda');
      await this.d.sincronizador.propagar(ctx, { compromissoId: id, operacao: 'EXCLUIR' });
      await this.auditar(ctx, meta, 'agenda.excluir', id);
    });
  }

  // ------------------------------------------------------------------ convites (RF-AGE-03)

  convites(ator: UsuarioAutenticado): Promise<CompromissoDetalheDto[]> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const pendentes = await this.d.repo.convitesPendentes(ctx, ator.usuarioId, agora);
      return pendentes.filter((c) => proximaNaoTerminada(c, agora) !== null).map((c) => this.detalhe(c, ator.usuarioId));
    });
  }

  async responder(ator: UsuarioAutenticado, id: Id, entrada: ResponderConviteEntrada, meta: MetadadosRequisicao): Promise<CompromissoDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const c = await this.exigirParticipante(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (minhaSituacao(c, ator.usuarioId) === null) throw new ErroConflito('O organizador não responde ao próprio convite.');
      if (proximaNaoTerminada(c, agora) === null) throw new ErroConflito('O compromisso já terminou.');
      await this.d.repo.responder(ctx, id, ator.usuarioId, entrada.situacao, agora);
      const verbo = entrada.situacao === SituacaoConvite.ACEITO ? 'aceito' : 'recusado';
      await this.avisar(ctx, ator.usuarioId, [c.organizador.id], 'agenda.resposta', `Convite ${verbo}: ${c.titulo}`, `/agenda/${id}`);
      await this.auditar(ctx, meta, 'agenda.responder_convite', id);
    });
    return this.detalhar(ator, id);
  }

  // ------------------------------------------------------------------ disponibilidade e relatório

  /** RF-AGE-06 / RN-AGE-01: apenas livre/ocupado. */
  disponibilidade(ator: UsuarioAutenticado, usuarioId: Id, q: IntervaloAgendaQuery): Promise<DisponibilidadeDto> {
    const de = new Date(q.de);
    const ate = new Date(q.ate);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.perfis.perfil(ctx, usuarioId))) throw new ErroNaoEncontrado('Usuário não encontrado.');
      const periodos = await this.ocupados(ctx, usuarioId, de, ate);
      return { usuario_id: usuarioId, ocupado: periodos.map((p) => ({ inicio_em: p.inicio.toISOString(), termino_em: p.termino.toISOString() })) };
    });
  }

  private async ocupados(ctx: ContextoTransacao, usuarioId: Id, de: Date, ate: Date): Promise<Periodo[]> {
    const series = (await this.d.repo.doUsuario(ctx, usuarioId, de, ate)).filter((c) => ocupa(c, usuarioId));
    return mesclar(series.flatMap((c) => expandir(c, de, ate)), de, ate);
  }

  relatorio(ator: UsuarioAutenticado, q: IntervaloAgendaQuery): Promise<RelatorioAgendaDto> {
    const de = new Date(q.de);
    const ate = new Date(q.ate);
    return this.executar(ator, async (ctx) => {
      const r: RelatorioAgendaDto = {
        total_ocorrencias: 0,
        minutos_ocupados: 0,
        por_origem: { MANUAL: 0, RESERVA: 0, EVENTO: 0 },
        como_organizador: 0,
        como_convidado: 0,
        convites_pendentes: 0,
      };
      for (const c of await this.d.repo.doUsuario(ctx, ator.usuarioId, de, ate)) {
        const n = expandir(c, de, ate).length;
        if (n === 0) continue;
        if (!ocupa(c, ator.usuarioId)) {
          r.convites_pendentes += 1;
          continue;
        }
        r.total_ocorrencias += n;
        r.por_origem[c.origem] += n;
        if (c.organizador.id === ator.usuarioId) r.como_organizador += n;
        else r.como_convidado += n;
      }
      const ocupado = await this.ocupados(ctx, ator.usuarioId, de, ate);
      r.minutos_ocupados = Math.round(ocupado.reduce((soma, p) => soma + p.termino.getTime() - p.inicio.getTime(), 0) / 60_000);
      return r;
    });
  }

  situacaoSincronizacao(): SituacaoSincronizacaoDto {
    return this.d.sincronizador.situacao();
  }

  // ------------------------------------------------------------------ lembretes (RF-AGE-02)

  private async agendarLembrete(ctx: ContextoTransacao, id: Id, dados: DadosCompromisso, depoisDe: Date): Promise<void> {
    if (dados.lembreteMinutos === null) return;
    const antecedencia = dados.lembreteMinutos * 60_000;
    for (const o of ocorrencias(dados)) {
      const executarEm = new Date(o.inicio.getTime() - antecedencia);
      if (executarEm <= depoisDe) continue;
      await this.d.fila.enfileirar(ctx, {
        tipo: TAREFA_LEMBRETE_AGENDA,
        carga: { compromisso_id: id, inicio_em: o.inicio.toISOString(), lembrete_minutos: dados.lembreteMinutos },
        executarEm,
      });
      return;
    }
  }

  /** Tarefa obsoleta (compromisso excluído, remarcado ou lembrete alterado) é descartada. */
  async enviarLembrete(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    const { compromisso_id: id, inicio_em: inicioEm, lembrete_minutos: minutos } = carga;
    if (typeof id !== 'number' || typeof inicioEm !== 'string' || typeof minutos !== 'number') throw new Error('carga inválida: agenda.lembrete');
    const c = await this.d.repo.buscar(ctx, id);
    if (!c || c.lembreteMinutos !== minutos) return;
    const inicio = new Date(inicioEm);
    if (!expandir(c, inicio, new Date(inicio.getTime() + 1)).some((o) => o.inicio.getTime() === inicio.getTime())) return;
    const destinatarios = [c.organizador.id, ...c.convidados.filter((v) => v.situacao === SituacaoConvite.ACEITO).map((v) => v.usuario.id)];
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.AGE,
      tipo: 'agenda.lembrete',
      titulo: `Lembrete: ${c.titulo}`,
      link: `/agenda/${id}`,
      autorId: null,
      destinatarios,
      chaveAgrupamento: `lembrete:agenda:${id}:${inicioEm}`,
    });
    if (c.recorrencia) await this.agendarLembrete(ctx, id, c, new Date(inicio.getTime() - minutos * 60_000));
  }

  // ------------------------------------------------------------------ anotações (RF-AGE-07, RN-AGE-02)

  async listarAnotacoes(ator: UsuarioAutenticado, q: ListarAnotacoesQuery): Promise<ResultadoPaginado<AnotacaoDto>> {
    const { itens, total } = await this.executar(ator, (ctx) => this.d.repo.listarAnotacoes(ctx, ator.usuarioId, q));
    return { itens, paginacao: calcularPaginacaoMeta(q, total) };
  }

  detalharAnotacao(ator: UsuarioAutenticado, id: Id): Promise<AnotacaoDto> {
    return this.executar(ator, (ctx) => this.exigirAnotacao(ctx, ator, id));
  }

  private async exigirAnotacao(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AnotacaoDto> {
    const a = await this.d.repo.buscarAnotacao(ctx, ator.usuarioId, id);
    if (!a) throw new ErroNaoEncontrado('Anotação não encontrada.');
    return a;
  }

  salvarAnotacao(ator: UsuarioAutenticado, id: Id | null, e: SalvarAnotacaoEntrada, meta: MetadadosRequisicao): Promise<AnotacaoDto> {
    const dados = { titulo: e.titulo, corpoHtml: e.corpo_html ? sanitizarHtml(e.corpo_html) : null, etiquetas: e.etiquetas };
    return this.executar(ator, async (ctx) => {
      if (id !== null) await this.exigirAnotacao(ctx, ator, id);
      const salvo = id ?? (await this.d.repo.criarAnotacao(ctx, ator.usuarioId, dados));
      if (id !== null) await this.d.repo.atualizarAnotacao(ctx, ator.usuarioId, id, dados);
      await this.auditar(ctx, meta, id === null ? 'agenda.criar_anotacao' : 'agenda.atualizar_anotacao', salvo, 'agenda_anotacoes');
      return this.exigirAnotacao(ctx, ator, salvo);
    });
  }

  async excluirAnotacao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    await this.executar(ator, async (ctx) => {
      await this.exigirAnotacao(ctx, ator, id);
      await this.d.repo.excluirAnotacao(ctx, ator.usuarioId, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'agenda.excluir_anotacao', id, 'agenda_anotacoes');
    });
  }

  // ------------------------------------------------------------------ feriados (RF-AGE-08)

  private gerenciaFeriados(ator: UsuarioAutenticado): boolean {
    return [ModuloCodigo.ADM, ModuloCodigo.AGE].some((m) => this.d.verificador.podeNoModulo(ator, m, AcaoPermissao.GERENCIAR));
  }

  /** Feriados da unidade do usuário (e gerais) no período; os anuais são projetados em cada ano. */
  feriados(ator: UsuarioAutenticado, q: IntervaloAgendaQuery): Promise<FeriadoDto[]> {
    const de = diaLocal(new Date(q.de));
    const ate = diaLocal(new Date(new Date(q.ate).getTime() - 1));
    return this.executar(ator, async (ctx) => {
      const unidade = (await this.d.perfis.perfil(ctx, ator.usuarioId))?.unidadeId ?? null;
      const lista = await this.d.repo.listarFeriados(ctx, unidade);
      const anos: number[] = [];
      for (let ano = Number(de.slice(0, 4)); ano <= Number(ate.slice(0, 4)); ano += 1) anos.push(ano);
      return lista
        .flatMap((f) => (f.recorrente_anual ? anos.map((ano) => ({ ...f, data: `${ano}${f.data.slice(4)}` })) : [f]))
        // 29/02 só existe em ano bissexto.
        .filter((f) => f.data >= de && f.data <= ate && new Date(`${f.data}T00:00:00.000Z`).toISOString().startsWith(f.data))
        .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
    });
  }

  /** Cadastro completo, para gestão. */
  cadastroFeriados(ator: UsuarioAutenticado): Promise<FeriadoDto[]> {
    if (!this.gerenciaFeriados(ator)) return Promise.reject(new ErroProibido());
    return this.executar(ator, (ctx) => this.d.repo.listarFeriados(ctx, undefined));
  }

  async salvarFeriado(ator: UsuarioAutenticado, id: Id | null, e: SalvarFeriadoEntrada, meta: MetadadosRequisicao): Promise<FeriadoDto> {
    if (!this.gerenciaFeriados(ator)) throw new ErroProibido();
    return this.executar(ator, async (ctx) => {
      if (id !== null) await this.exigirFeriado(ctx, id);
      if (e.unidade_id !== null && !(await this.d.repo.unidadeExiste(ctx, e.unidade_id))) throw new ErroValidacao(undefined, { unidade_id: ['Unidade não encontrada'] });
      const dados = { nome: e.nome, data: paraData(e.data), recorrenteAnual: e.recorrente_anual, unidadeId: e.unidade_id };
      const salvo = id ?? (await this.d.repo.criarFeriado(ctx, dados));
      if (id !== null) await this.d.repo.atualizarFeriado(ctx, id, dados);
      await this.auditar(ctx, meta, id === null ? 'agenda.criar_feriado' : 'agenda.atualizar_feriado', salvo, 'feriados');
      return this.exigirFeriado(ctx, salvo);
    });
  }

  async excluirFeriado(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    if (!this.gerenciaFeriados(ator)) throw new ErroProibido();
    await this.executar(ator, async (ctx) => {
      await this.exigirFeriado(ctx, id);
      await this.d.repo.excluirFeriado(ctx, id);
      await this.auditar(ctx, meta, 'agenda.excluir_feriado', id, 'feriados');
    });
  }

  private async exigirFeriado(ctx: ContextoTransacao, id: Id): Promise<FeriadoDto> {
    const f = await this.d.repo.buscarFeriado(ctx, id);
    if (!f) throw new ErroNaoEncontrado('Feriado não encontrado.');
    return f;
  }
}

/** Convites sem resposta em "Minhas pendências" (RF-INI-11). */
export function provedorPendenciasAgenda(servico: ServicoAgenda): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.AGE,
    listar: async (ator) =>
      (await servico.convites(ator)).map((c) => ({ tipo: TipoPendencia.CONVITE_AGENDA, id: c.id, titulo: c.titulo, prazo: c.recorrencia ? null : c.inicio_em, link: `/agenda/${c.id}` })),
  };
}
