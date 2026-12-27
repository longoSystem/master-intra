import { randomUUID } from 'node:crypto';
import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  EscopoListaReserva,
  ModuloCodigo,
  MotivoConflitoReserva,
  StatusReserva,
  TipoConteudo,
  TipoPendencia,
  type CalendarioRecursoQuery,
  type CancelarReservaEntrada,
  type ConflitoReservaDto,
  type CriarReservaEntrada,
  type DecidirReservaEntrada,
  type DiaRecursoDto,
  type FormatoExportacao,
  type HorarioRecursoDto,
  type Id,
  type ListarRecursosQuery,
  type ListarReservasQuery,
  type PainelReservasDto,
  type PainelReservasQuery,
  type RecursoDto,
  type RegistrarRetiradaEntrada,
  type ReservaDto,
  type ReservasCriadasDto,
  type RetiradaDto,
  type RevisaoReservaDto,
  type SalvarRecursoEntrada,
  type SalvarTipoRecursoEntrada,
  type TipoRecursoDto,
  type TotaisReservasDto,
  type UsoRecursoDto,
  type VerificarReservaEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  ContextoTransacao,
  FilaTarefas,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { TAREFA_RESERVA_CANCELADA, TAREFA_RESERVA_CONFIRMADA } from '../agenda/integracoes.js';
import { exigirAnexos, vincularAnexos } from '../comum/anexosConteudo.js';
import { exigirImagem, lerImagem, type RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import { criarCalendario, somarHorasUteis } from '../requisicoes/calendario.js';
import type { FonteFeriados } from '../requisicoes/ports.js';
import type { PeriodoReserva, RecursoRegistro, RepositorioReservas, ReservaRegistro, TipoRecursoRegistro } from './ports.js';
import {
  conflitoNaData,
  datasDaReserva,
  FUSO_PADRAO,
  horariosDoDia,
  inicioDoDia,
  MAXIMO_DATAS_SERIE,
  periodoDoHorario,
  situacaoDoDia,
} from './regras.js';

/** RN-RES-04: o pedido sem decisão bloqueia o horário por até 24 horas úteis. */
const HORAS_UTEIS_PARA_DECIDIR = 24;
const LOTE = 200;
const LIMITE_RELATORIO = 20_000;

export interface DependenciasServicoReservas {
  uow: UnidadeTrabalho;
  repo: RepositorioReservas;
  anexos: RepositorioComum;
  conteudos: RepositorioConteudos;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  feriados: FonteFeriados;
  verificador: VerificadorModulo;
  notificador: Notificador;
  fila: FilaTarefas;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

const primeiro = (r: ReservaRegistro): Date => r.horarios[0]?.inicioEm ?? r.criadoEm;
const ultimo = (r: ReservaRegistro): Date => r.horarios.at(-1)?.fimEm ?? r.criadoEm;
const minutosDe = (r: ReservaRegistro): number => r.horarios.reduce((t, h) => t + (h.fimEm.getTime() - h.inicioEm.getTime()) / 60_000, 0);
const tipoDto = (t: TipoRecursoRegistro): TipoRecursoDto => ({ id: t.id, nome: t.nome, icone: t.icone, ordem: t.ordem, controla_retirada: t.controla_retirada });
/** Um dia de folga de cada lado cobre qualquer fuso. */
const janela = (datas: readonly string[]): [Date, Date] => {
  const tempos = datas.map((d) => Date.parse(d));
  return [new Date(Math.min(...tempos) - DIA_MS), new Date(Math.max(...tempos) + 2 * DIA_MS)];
};

export class ServicoReservas {
  constructor(private readonly d: DependenciasServicoReservas) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private gerencia(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.RES, AcaoPermissao.GERENCIAR);
  }

  private exigirGestao(ator: UsuarioAutenticado): void {
    if (!this.gerencia(ator)) throw new ErroProibido();
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, entidadeId: Id, antesDepois?: Record<string, string | number | boolean | null>): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId, ...(antesDepois ? { antesDepois } : {}), idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  // ---------------------------------------------------------------- tipos e recursos
  tipos(ator: UsuarioAutenticado): Promise<TipoRecursoDto[]> {
    return this.executar(ator, async (ctx) => (await this.d.repo.listarTipos(ctx)).map(tipoDto));
  }

  salvarTipo(ator: UsuarioAutenticado, id: Id | null, entrada: SalvarTipoRecursoEntrada, meta: MetadadosRequisicao): Promise<TipoRecursoDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const salvo = await this.d.repo.salvarTipo(ctx, id, entrada);
      if (salvo === null) throw new ErroNaoEncontrado('Tipo de recurso não encontrado.');
      await this.auditar(ctx, meta, id === null ? 'tipo_recurso.criar' : 'tipo_recurso.editar', 'tipos_recurso', salvo, { ...entrada });
      return { id: salvo, ...entrada };
    });
  }

  excluirTipo(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if ((await this.d.repo.listarRecursos(ctx, { tipoId: id, incluirInativos: true })).length > 0) throw new ErroConflito('Há recursos cadastrados neste tipo.');
      if (!(await this.d.repo.excluirTipo(ctx, id, this.d.relogio.agora()))) throw new ErroNaoEncontrado('Tipo de recurso não encontrado.');
      await this.auditar(ctx, meta, 'tipo_recurso.excluir', 'tipos_recurso', id);
    });
  }

  private recursoDto(r: RecursoRegistro, ator: UsuarioAutenticado): RecursoDto {
    return {
      id: r.id,
      tipo: tipoDto(r.tipo),
      unidade: r.unidade,
      nome: r.nome,
      descricao: r.descricao,
      regras_uso: r.regrasUso,
      tem_foto: r.fotoChave !== null,
      abertura_minutos: r.aberturaMinutos,
      fechamento_minutos: r.fechamentoMinutos,
      intervalo_minutos: r.intervaloMinutos,
      dias_semana: r.diasSemana,
      antecedencia_minima_minutos: r.antecedenciaMinimaMinutos,
      antecedencia_maxima_dias: r.antecedenciaMaximaDias,
      ativo: r.ativo,
      responsaveis: r.responsaveis,
      exige_aprovacao: r.responsaveis.length > 0,
      responsavel: this.gerencia(ator) || r.responsaveis.some((p) => p.id === ator.usuarioId),
    };
  }

  /** Recurso inativo só existe para a gestão (404 para os demais). */
  private async exigirRecurso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<RecursoRegistro> {
    const r = await this.d.repo.buscarRecurso(ctx, id);
    if (!r || (!r.ativo && !this.gerencia(ator))) throw new ErroNaoEncontrado('Recurso não encontrado.');
    return r;
  }

  listarRecursos(ator: UsuarioAutenticado, q: ListarRecursosQuery): Promise<ResultadoPaginado<RecursoDto>> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      let recursos = await this.d.repo.listarRecursos(ctx, { tipoId: q.tipo_id, unidadeId: q.unidade_id, busca: q.busca, incluirInativos: q.incluir_inativos && this.gerencia(ator) });
      const { data, inicio_minutos: inicio, fim_minutos: fim } = q;
      if (data !== undefined) {
        const ocupacoes = await this.d.repo.ocupacoes(ctx, recursos.map((r) => r.id), ...janela([data]));
        recursos = recursos.filter((r) => {
          const horarios = horariosDoDia(r, data, ocupacoes.filter((o) => o.recursoId === r.id), agora);
          if (inicio === undefined || fim === undefined) return horarios.some((h) => h.disponivel);
          const pedidos = horarios.filter((h) => h.inicio_minutos < fim && h.fim_minutos > inicio);
          const primeiroPedido = pedidos[0];
          const ultimoPedido = pedidos.at(-1);
          if (!primeiroPedido || !ultimoPedido) return false;
          return primeiroPedido.inicio_minutos <= inicio && ultimoPedido.fim_minutos >= fim && pedidos.every((h) => h.disponivel);
        });
      }
      const de = (q.pagina - 1) * q.por_pagina;
      return { itens: recursos.slice(de, de + q.por_pagina).map((r) => this.recursoDto(r, ator)), paginacao: calcularPaginacaoMeta(q, recursos.length) };
    });
  }

  recurso(ator: UsuarioAutenticado, id: Id): Promise<RecursoDto> {
    return this.executar(ator, async (ctx) => this.recursoDto(await this.exigirRecurso(ctx, ator, id), ator));
  }

  async fotoRecurso(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const { fotoChave } = await this.exigirRecurso(ctx, ator, id);
      return fotoChave === null ? null : this.d.conteudos.anexoPorChave(ctx, fotoChave);
    });
    return lerImagem(anexo, this.d.armazenamento);
  }

  salvarRecurso(ator: UsuarioAutenticado, id: Id | null, e: SalvarRecursoEntrada, meta: MetadadosRequisicao): Promise<RecursoDto> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const atual = id === null ? null : await this.exigirRecurso(ctx, ator, id);
      if (!(await this.d.repo.listarTipos(ctx)).some((t) => t.id === e.tipo_id)) throw new ErroValidacao(undefined, { tipo_id: ['Tipo de recurso inválido'] });
      const responsaveisIds = [...new Set(e.responsaveis_ids)];
      if ((await this.d.perfis.perfis(ctx, responsaveisIds)).length !== responsaveisIds.length) throw new ErroValidacao(undefined, { responsaveis_ids: ['Há responsáveis inválidos ou inativos'] });
      const foto = e.foto_anexo_id ? await exigirImagem(this.d.anexos, ctx, ator, e.foto_anexo_id, 'foto_anexo_id') : null;
      const fotoAtual = atual?.fotoChave ?? null;
      const salvo = await this.d.repo.salvarRecurso(ctx, id, {
        tipoId: e.tipo_id,
        unidadeId: e.unidade_id,
        nome: e.nome,
        descricao: e.descricao,
        regrasUso: e.regras_uso,
        fotoChave: e.foto_anexo_id === undefined ? fotoAtual : (foto?.chave ?? null),
        aberturaMinutos: e.abertura_minutos,
        fechamentoMinutos: e.fechamento_minutos,
        intervaloMinutos: e.intervalo_minutos,
        diasSemana: [...new Set(e.dias_semana)].sort((a, b) => a - b),
        antecedenciaMinimaMinutos: e.antecedencia_minima_minutos,
        antecedenciaMaximaDias: e.antecedencia_maxima_dias,
        ativo: e.ativo,
        responsaveisIds,
      });
      if (foto) await vincularAnexos(this.d.conteudos, ctx, ator, [foto], TipoConteudo.RECURSO, salvo);
      if (fotoAtual !== null && e.foto_anexo_id !== undefined) {
        const antiga = await this.d.conteudos.anexoPorChave(ctx, fotoAtual);
        if (antiga) await this.d.anexos.excluirAnexo(ctx, antiga.id, this.d.relogio.agora());
      }
      await this.auditar(ctx, meta, id === null ? 'recurso.criar' : 'recurso.editar', 'recursos', salvo, { nome_antes: atual?.nome ?? null, nome: e.nome, ativo: e.ativo, responsaveis: responsaveisIds.length });
      return this.recursoDto(await this.exigirRecurso(ctx, ator, salvo), ator);
    });
  }

  excluirRecurso(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirRecurso(ctx, ator, id);
      const agora = this.d.relogio.agora();
      const futuras = await this.d.repo.ocupacoes(ctx, [id], agora, new Date(agora.getTime() + 3 * 366 * DIA_MS));
      if (futuras.length > 0) throw new ErroConflito('O recurso tem reservas futuras. Cancele-as antes de excluir.');
      await this.d.repo.excluirRecurso(ctx, id, agora);
      await this.auditar(ctx, meta, 'recurso.excluir', 'recursos', id, { nome: r.nome });
    });
  }

  // ---------------------------------------------------------------- calendário
  calendario(ator: UsuarioAutenticado, id: Id, { mes }: CalendarioRecursoQuery): Promise<DiaRecursoDto[]> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirRecurso(ctx, ator, id);
      const [ano = 0, numero = 1] = mes.split('-').map(Number);
      const total = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
      const datas = Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
      const ocupacoes = await this.d.repo.ocupacoes(ctx, [id], ...janela(datas));
      const agora = this.d.relogio.agora();
      return datas.map((data) => ({ data, situacao: situacaoDoDia(horariosDoDia(r, data, ocupacoes, agora)) }));
    });
  }

  horarios(ator: UsuarioAutenticado, id: Id, data: string): Promise<HorarioRecursoDto[]> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirRecurso(ctx, ator, id);
      return horariosDoDia(r, data, await this.d.repo.ocupacoes(ctx, [id], ...janela([data])), this.d.relogio.agora());
    });
  }

  // ---------------------------------------------------------------- reservar
  private async analisar(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: VerificarReservaEntrada): Promise<{ recurso: RecursoRegistro; livres: { data: string; horarios: PeriodoReserva[] }[]; conflitos: ConflitoReservaDto[] }> {
    const recurso = await this.exigirRecurso(ctx, ator, e.recurso_id);
    if (!recurso.ativo) throw new ErroConflito('O recurso está inativo.');
    const datas = datasDaReserva(e);
    if (datas.length === 0) throw new ErroValidacao(undefined, { repeticao: ['A repetição não gera nenhuma data'] });
    if (datas.length > MAXIMO_DATAS_SERIE) throw new ErroValidacao(undefined, { repeticao: [`A repetição passa de ${MAXIMO_DATAS_SERIE} datas`] });
    const minutos = [...new Set(e.horarios)].sort((a, b) => a - b);
    const ocupacoes = await this.d.repo.ocupacoes(ctx, [recurso.id], ...janela(datas));
    const agora = this.d.relogio.agora();
    const livres: { data: string; horarios: PeriodoReserva[] }[] = [];
    const conflitos: ConflitoReservaDto[] = [];
    for (const data of datas) {
      const motivo = conflitoNaData(recurso, data, minutos, ocupacoes, agora);
      if (motivo === null) livres.push({ data, horarios: minutos.map((m) => periodoDoHorario(recurso, data, m)) });
      else conflitos.push({ data, motivo });
    }
    return { recurso, livres, conflitos };
  }

  /** RF-RES-09 e RN-RES-05: revisão com a lista de conflitos, sem gravar nada. */
  verificar(ator: UsuarioAutenticado, e: VerificarReservaEntrada): Promise<RevisaoReservaDto> {
    return this.executar(ator, async (ctx) => {
      const { recurso, livres, conflitos } = await this.analisar(ctx, ator, e);
      return {
        recurso: { id: recurso.id, nome: recurso.nome },
        exige_aprovacao: recurso.responsaveis.length > 0,
        regras_uso: recurso.regrasUso,
        datas_livres: livres.map((l) => l.data),
        conflitos,
      };
    });
  }

  reservar(ator: UsuarioAutenticado, e: CriarReservaEntrada, meta: MetadadosRequisicao): Promise<ReservasCriadasDto> {
    return this.executar(ator, async (ctx) => {
      const { recurso, livres, conflitos } = await this.analisar(ctx, ator, e);
      if (livres.length === 0 || (conflitos.length > 0 && !e.somente_livres)) {
        if (conflitos.every((c) => c.motivo !== MotivoConflitoReserva.OCUPADO) && e.repeticao === null) throw new ErroValidacao(undefined, { horarios: ['Horário fora do funcionamento ou da antecedência do recurso'] });
        throw new ErroConflito('Há datas indisponíveis para os horários escolhidos.', { conflitos: conflitos.map((c) => `${c.data}: ${c.motivo}`) });
      }
      const anexos = e.anexo_id === null ? [] : await exigirAnexos(this.d.anexos, ctx, ator, [e.anexo_id], { tipo: TipoConteudo.RESERVA, conteudoId: null, campo: 'anexo_id' });
      const agora = this.d.relogio.agora();
      const aprovar = recurso.responsaveis.length > 0;
      const prazo = aprovar ? await this.prazoDecisao(ctx, recurso, agora) : null;
      const serieId = e.repeticao === null ? null : randomUUID();
      const reservas: ReservaRegistro[] = [];
      for (const { horarios } of livres) {
        const inicio = horarios[0]?.inicioEm ?? agora;
        const id = await this.d.repo.criarReserva(ctx, {
          recursoId: recurso.id,
          solicitanteId: ator.usuarioId,
          finalidade: e.finalidade,
          observacoes: e.observacoes,
          anexoId: e.anexo_id,
          status: aprovar ? StatusReserva.AGUARDANDO : StatusReserva.APROVADA,
          // Nunca bloqueia além do próprio horário.
          expiraEm: prazo && (prazo < inicio ? prazo : inicio),
          serieId,
          recorrencia: e.repeticao && { ...e.repeticao },
          horarios,
        });
        await this.auditar(ctx, meta, 'reserva.criar', 'reservas', id, { recurso_id: recurso.id, status: aprovar ? StatusReserva.AGUARDANDO : StatusReserva.APROVADA });
        reservas.push(await this.exigirReserva(ctx, id));
      }
      const primeira = reservas[0];
      if (primeira) {
        await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TipoConteudo.RESERVA, primeira.id);
        if (aprovar) await this.avisar(ctx, primeira, 'reserva.solicitada', `Pedido de reserva: ${recurso.nome}`, ator.usuarioId, recurso.responsaveis.map((r) => r.id));
      }
      if (!aprovar) for (const r of reservas) await this.levarParaAgenda(ctx, r);
      return { reservas: reservas.map((r) => this.dto(r, ator)), conflitos };
    });
  }

  private async prazoDecisao(ctx: ContextoTransacao, recurso: RecursoRegistro, agora: Date): Promise<Date> {
    const feriados = await this.d.feriados.listarFeriados(ctx, recurso.unidade?.id ?? null);
    return somarHorasUteis(agora, HORAS_UTEIS_PARA_DECIDIR, criarCalendario(recurso.fuso || FUSO_PADRAO, feriados, agora));
  }

  /** RN-AGE-03: a agenda recebe a reserva aprovada pela fila. */
  private levarParaAgenda(ctx: ContextoTransacao, r: ReservaRegistro): Promise<void> {
    return this.d.fila.enfileirar(ctx, {
      tipo: TAREFA_RESERVA_CONFIRMADA,
      carga: {
        reserva_id: r.id,
        titulo: `Reserva: ${r.recurso.nome}`,
        local: r.local,
        inicio_em: primeiro(r).toISOString(),
        termino_em: ultimo(r).toISOString(),
        participantes_ids: [r.solicitante.id],
      },
    });
  }

  private async avisar(ctx: ContextoTransacao, r: ReservaRegistro, tipo: string, titulo: string, autorId: Id | null, destinatarios: readonly Id[], texto: string | null = null): Promise<void> {
    await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.RES, tipo, titulo, texto, link: `/reservas/${r.id}`, autorId, destinatarios });
  }

  // ---------------------------------------------------------------- consulta
  private async exigirReserva(ctx: ContextoTransacao, id: Id): Promise<ReservaRegistro> {
    const r = await this.d.repo.buscarReserva(ctx, id);
    if (!r) throw new ErroNaoEncontrado('Reserva não encontrada.');
    return r;
  }

  private decide(r: ReservaRegistro, ator: UsuarioAutenticado): boolean {
    return r.responsaveisIds.includes(ator.usuarioId) || this.gerencia(ator);
  }

  private async exigirVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ReservaRegistro> {
    const r = await this.exigirReserva(ctx, id);
    if (r.solicitante.id !== ator.usuarioId && !this.decide(r, ator)) throw new ErroNaoEncontrado('Reserva não encontrada.');
    return r;
  }

  private cancelavel(r: ReservaRegistro): boolean {
    return (r.status === StatusReserva.AGUARDANDO || r.status === StatusReserva.APROVADA) && r.retirada === null && primeiro(r) > this.d.relogio.agora();
  }

  private dto(r: ReservaRegistro, ator: UsuarioAutenticado): ReservaDto {
    const iso = (d: Date | null): string | null => d?.toISOString() ?? null;
    const t = r.retirada;
    const retirada: RetiradaDto | null = t && {
      retirado_por: t.retiradoPor,
      retirado_em: t.retiradoEm.toISOString(),
      estado_retirada: t.estadoRetirada,
      quilometragem_retirada: t.quilometragemRetirada,
      recebido_por: t.recebidoPor,
      devolvido_em: iso(t.devolvidoEm),
      estado_devolucao: t.estadoDevolucao,
      quilometragem_devolucao: t.quilometragemDevolucao,
    };
    return {
      id: r.id,
      recurso: r.recurso,
      tipo: r.tipo,
      solicitante: r.solicitante,
      finalidade: r.finalidade,
      observacoes: r.observacoes,
      tem_anexo: r.anexoId !== null,
      status: r.status,
      expira_em: iso(r.expiraEm),
      serie_id: r.serieId,
      horarios: r.horarios.map((h) => ({ inicio_em: h.inicioEm.toISOString(), fim_em: h.fimEm.toISOString() })),
      decidido_por: r.decididoPor,
      decidido_em: iso(r.decididoEm),
      motivo_decisao: r.motivoDecisao,
      cancelada_em: iso(r.canceladaEm),
      controla_retirada: r.controlaRetirada,
      retirada,
      criado_em: r.criadoEm.toISOString(),
      pode_cancelar: this.cancelavel(r) && (r.solicitante.id === ator.usuarioId || this.decide(r, ator)),
      pode_decidir: r.status === StatusReserva.AGUARDANDO && this.decide(r, ator),
    };
  }

  /** RF-RES-11; `A_DECIDIR` e `RESPONSAVEL` cobrem os recursos sob responsabilidade do ator (a gestão vê todos). */
  listar(ator: UsuarioAutenticado, q: ListarReservasQuery): Promise<ResultadoPaginado<ReservaDto>> {
    return this.executar(ator, async (ctx) => {
      const minhas = q.escopo === EscopoListaReserva.MINHAS;
      const { itens, total } = await this.d.repo.listarReservas(ctx, {
        pagina: q.pagina,
        por_pagina: q.por_pagina,
        direcao: q.direcao,
        solicitanteId: minhas ? ator.usuarioId : undefined,
        responsavelId: minhas || this.gerencia(ator) ? undefined : ator.usuarioId,
        status: q.escopo === EscopoListaReserva.A_DECIDIR ? StatusReserva.AGUARDANDO : q.status,
        recursoId: q.recurso_id,
        de: q.de === undefined ? undefined : inicioDoDia(q.de, FUSO_PADRAO),
        ate: q.ate === undefined ? undefined : new Date(inicioDoDia(q.ate, FUSO_PADRAO).getTime() + DIA_MS),
      });
      return { itens: itens.map((r) => this.dto(r, ator)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  totais(ator: UsuarioAutenticado): Promise<TotaisReservasDto> {
    return this.executar(ator, async (ctx) => ({
      vigentes: await this.d.repo.contarVigentes(ctx, ator.usuarioId, this.d.relogio.agora()),
      por_status: await this.d.repo.totaisPorStatus(ctx, ator.usuarioId),
    }));
  }

  obter(ator: UsuarioAutenticado, id: Id): Promise<ReservaDto> {
    return this.executar(ator, async (ctx) => this.dto(await this.exigirVisivel(ctx, ator, id), ator));
  }

  async baixarAnexo(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const { anexoId } = await this.exigirVisivel(ctx, ator, id);
      return anexoId === null ? null : this.d.anexos.buscarAnexo(ctx, anexoId);
    });
    if (!anexo) throw new ErroNaoEncontrado('Anexo não encontrado.');
    return lerImagem(anexo, this.d.armazenamento);
  }

  // ---------------------------------------------------------------- decisão, cancelamento e retirada
  decidir(ator: UsuarioAutenticado, id: Id, e: DecidirReservaEntrada, meta: MetadadosRequisicao): Promise<ReservaDto> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirVisivel(ctx, ator, id);
      if (!this.decide(r, ator)) throw new ErroProibido();
      const agora = this.d.relogio.agora();
      if (r.status === StatusReserva.AGUARDANDO && r.expiraEm !== null && r.expiraEm <= agora) throw new ErroConflito('O prazo para decidir este pedido terminou.');
      const status = e.aprovar ? StatusReserva.APROVADA : StatusReserva.REJEITADA;
      const mudou = await this.d.repo.mudarStatus(ctx, id, StatusReserva.AGUARDANDO, { status, decididoPorId: ator.usuarioId, decididoEm: agora, motivoDecisao: e.motivo });
      if (!mudou) throw new ErroConflito('Este pedido já foi decidido, cancelado ou expirou.');
      await this.auditar(ctx, meta, e.aprovar ? 'reserva.aprovar' : 'reserva.rejeitar', 'reservas', id, { status_antes: r.status, status });
      await this.avisar(ctx, r, e.aprovar ? 'reserva.aprovada' : 'reserva.rejeitada', `Reserva ${e.aprovar ? 'aprovada' : 'rejeitada'}: ${r.recurso.nome}`, ator.usuarioId, [r.solicitante.id], e.motivo);
      if (e.aprovar) await this.levarParaAgenda(ctx, r);
      return this.dto(await this.exigirReserva(ctx, id), ator);
    });
  }

  /** RF-RES-12: só reservas que ainda não começaram. */
  cancelar(ator: UsuarioAutenticado, id: Id, e: CancelarReservaEntrada, meta: MetadadosRequisicao): Promise<ReservaDto> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirVisivel(ctx, ator, id);
      if (!this.cancelavel(r)) throw new ErroConflito('Só é possível cancelar reservas futuras em aberto.');
      const outras = e.toda_serie && r.serieId !== null ? (await this.d.repo.daSerie(ctx, r.serieId)).filter((x) => x.id !== id && this.cancelavel(x)) : [];
      for (const alvo of [r, ...outras]) {
        if (!(await this.d.repo.mudarStatus(ctx, alvo.id, alvo.status, { status: StatusReserva.CANCELADA, canceladaEm: this.d.relogio.agora() }))) {
          throw new ErroConflito('A reserva mudou de situação. Atualize a página.');
        }
        await this.auditar(ctx, meta, 'reserva.cancelar', 'reservas', alvo.id, { status_antes: alvo.status, status: StatusReserva.CANCELADA });
        if (alvo.status === StatusReserva.APROVADA) await this.d.fila.enfileirar(ctx, { tipo: TAREFA_RESERVA_CANCELADA, carga: { reserva_id: alvo.id } });
      }
      await this.avisar(ctx, r, 'reserva.cancelada', `Reserva cancelada: ${r.recurso.nome}`, ator.usuarioId, [r.solicitante.id, ...r.responsaveisIds]);
      return this.dto(await this.exigirReserva(ctx, id), ator);
    });
  }

  /** RF-RES-15: registrada pelo responsável do recurso ou por quem reservou. */
  retirar(ator: UsuarioAutenticado, id: Id, e: RegistrarRetiradaEntrada, meta: MetadadosRequisicao): Promise<ReservaDto> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirVisivel(ctx, ator, id);
      if (!r.controlaRetirada) throw new ErroConflito('Este recurso não controla retirada.');
      if (r.status !== StatusReserva.APROVADA || r.retirada !== null) throw new ErroConflito('A retirada só vale para reservas aprovadas e ainda não retiradas.');
      const agora = this.d.relogio.agora();
      if (ultimo(r) <= agora) throw new ErroConflito('O período da reserva já terminou.');
      await this.d.repo.registrarRetirada(ctx, id, { usuarioId: r.solicitante.id, quando: agora, estado: e.estado, quilometragem: e.quilometragem });
      await this.auditar(ctx, meta, 'reserva.retirar', 'reservas', id, { quilometragem: e.quilometragem });
      return this.dto(await this.exigirReserva(ctx, id), ator);
    });
  }

  devolver(ator: UsuarioAutenticado, id: Id, e: RegistrarRetiradaEntrada, meta: MetadadosRequisicao): Promise<ReservaDto> {
    return this.executar(ator, async (ctx) => {
      const r = await this.exigirVisivel(ctx, ator, id);
      if (r.retirada === null || r.retirada.devolvidoEm !== null) throw new ErroConflito('Não há retirada em aberto nesta reserva.');
      const saida = r.retirada.quilometragemRetirada;
      if (e.quilometragem !== null && saida !== null && e.quilometragem < saida) throw new ErroValidacao(undefined, { quilometragem: ['Menor que a registrada na retirada'] });
      if (!(await this.d.repo.mudarStatus(ctx, id, StatusReserva.APROVADA, { status: StatusReserva.UTILIZADA }))) throw new ErroConflito('A reserva mudou de situação. Atualize a página.');
      await this.d.repo.registrarDevolucao(ctx, id, { usuarioId: ator.usuarioId, quando: this.d.relogio.agora(), estado: e.estado, quilometragem: e.quilometragem });
      await this.auditar(ctx, meta, 'reserva.devolver', 'reservas', id, { quilometragem: e.quilometragem });
      return this.dto(await this.exigirReserva(ctx, id), ator);
    });
  }

  // ---------------------------------------------------------------- painel e relatório (RF-RES-13)
  private async doPeriodo(ctx: ContextoTransacao, ator: UsuarioAutenticado, q: PainelReservasQuery): Promise<ReservaRegistro[]> {
    const gestao = this.gerencia(ator);
    if (!gestao && !(await this.d.repo.listarRecursos(ctx, { incluirInativos: true })).some((r) => r.responsaveis.some((p) => p.id === ator.usuarioId))) throw new ErroProibido();
    const { itens } = await this.d.repo.listarReservas(ctx, {
      pagina: 1,
      por_pagina: LIMITE_RELATORIO,
      direcao: 'asc',
      responsavelId: gestao ? undefined : ator.usuarioId,
      recursoId: q.recurso_id,
      tipoId: q.tipo_id,
      de: inicioDoDia(q.de, FUSO_PADRAO),
      ate: new Date(inicioDoDia(q.ate, FUSO_PADRAO).getTime() + DIA_MS),
    });
    return itens;
  }

  painel(ator: UsuarioAutenticado, q: PainelReservasQuery): Promise<PainelReservasDto> {
    return this.executar(ator, async (ctx) => {
      const reservas = await this.doPeriodo(ctx, ator, q);
      const usos = new Map<Id, UsoRecursoDto>();
      for (const r of reservas) {
        const uso = usos.get(r.recurso.id) ?? { recurso: r.recurso, tipo: r.tipo.nome, reservas: 0, minutos_reservados: 0, canceladas: 0, rejeitadas: 0, expiradas: 0 };
        uso.reservas += 1;
        if (r.status === StatusReserva.APROVADA || r.status === StatusReserva.UTILIZADA) uso.minutos_reservados += minutosDe(r);
        if (r.status === StatusReserva.CANCELADA) uso.canceladas += 1;
        if (r.status === StatusReserva.REJEITADA) uso.rejeitadas += 1;
        if (r.status === StatusReserva.EXPIRADA) uso.expiradas += 1;
        usos.set(r.recurso.id, uso);
      }
      const recursos = [...usos.values()].sort((a, b) => b.minutos_reservados - a.minutos_reservados || a.recurso.nome.localeCompare(b.recurso.nome));
      const contar = (s: StatusReserva): number => reservas.filter((r) => r.status === s).length;
      return {
        aguardando: contar(StatusReserva.AGUARDANDO),
        aprovadas: contar(StatusReserva.APROVADA),
        utilizadas: contar(StatusReserva.UTILIZADA),
        minutos_reservados: recursos.reduce((t, u) => t + u.minutos_reservados, 0),
        recursos,
      };
    });
  }

  exportar(ator: UsuarioAutenticado, q: PainelReservasQuery, formato: FormatoExportacao, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    return this.executar(ator, async (ctx) => {
      const reservas = await this.doPeriodo(ctx, ator, q);
      await this.d.auditoria.registrar(ctx, { acao: 'reserva.exportar', entidade: 'reservas', antesDepois: { de: q.de, ate: q.ate, linhas: reservas.length }, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
      return exportarPlanilha<ReservaRegistro>(
        formato,
        'Reservas',
        [
          { titulo: 'recurso', valor: (r) => r.recurso.nome },
          { titulo: 'tipo', valor: (r) => r.tipo.nome },
          { titulo: 'solicitante', valor: (r) => r.solicitante.nome },
          { titulo: 'status', valor: (r) => r.status },
          { titulo: 'inicio_em', valor: (r) => primeiro(r).toISOString() },
          { titulo: 'fim_em', valor: (r) => ultimo(r).toISOString() },
          { titulo: 'minutos', valor: minutosDe },
          { titulo: 'finalidade', valor: (r) => r.finalidade },
        ],
        reservas,
      );
    });
  }

  // ---------------------------------------------------------------- rotina e pendências
  /** RN-RES-04: libera pedidos sem decisão e encerra reservas já utilizadas. */
  async virar(ctx: ContextoTransacao, agora: Date): Promise<void> {
    for (const r of await this.d.repo.aExpirar(ctx, agora, LOTE)) {
      if (!(await this.d.repo.mudarStatus(ctx, r.id, StatusReserva.AGUARDANDO, { status: StatusReserva.EXPIRADA }))) continue;
      await this.d.auditoria.registrar(ctx, { acao: 'reserva.expirar', entidade: 'reservas', entidadeId: r.id });
      await this.avisar(ctx, r, 'reserva.expirada', `Pedido de reserva expirou sem resposta: ${r.recurso.nome}`, null, [r.solicitante.id]);
    }
    for (const id of await this.d.repo.aConcluir(ctx, agora, LOTE)) await this.d.repo.mudarStatus(ctx, id, StatusReserva.APROVADA, { status: StatusReserva.UTILIZADA });
  }

  /** Pedidos perto de expirar, com quem decide. */
  perdendoPrazo(ctx: ContextoTransacao, limite: Date): Promise<ReservaRegistro[]> {
    return this.d.repo.aExpirar(ctx, limite, LOTE);
  }

  aDecidir(ator: UsuarioAutenticado): Promise<ReservaRegistro[]> {
    return this.executar(ator, async (ctx) => (await this.d.repo.listarReservas(ctx, { pagina: 1, por_pagina: 50, direcao: 'asc', responsavelId: ator.usuarioId, status: StatusReserva.AGUARDANDO })).itens);
  }
}

/** RF-INI-11: pedidos aguardando a decisão do usuário. */
export function provedorPendenciasReservas(servico: ServicoReservas): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.RES,
    listar: async (ator) =>
      (await servico.aDecidir(ator)).map((r) => ({
        tipo: TipoPendencia.RESERVA,
        id: r.id,
        titulo: `${r.recurso.nome} — ${r.solicitante.nome}`,
        prazo: r.expiraEm?.toISOString() ?? null,
        link: `/reservas/${r.id}`,
      })),
  };
}
