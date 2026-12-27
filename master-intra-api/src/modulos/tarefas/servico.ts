import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  CaixaTarefa,
  EscopoPermissao,
  ModuloCodigo,
  PerfilAcessoCodigo,
  PrioridadeTarefa,
  SituacaoTarefa,
  StatusAreaTarefa,
  TipoAtividadeArea,
  TipoConteudo,
  TipoPendencia,
  valoresEnum,
  type AreaTarefaDto,
  type AtividadeAreaDto,
  type ComentarioTarefaDto,
  type CriarTarefaEntrada,
  type EditarTarefaEntrada,
  type ExportarTarefasQuery,
  type Id,
  type ListarAreasTarefaQuery,
  type ListarTarefasQuery,
  type MoverTarefaEntrada,
  type PaginacaoEntrada,
  type QuadroTarefasDto,
  type RegistrarHorasEntrada,
  type RegistroHorasDto,
  type ResumoTarefasDto,
  type SalvarAreaTarefaEntrada,
  type SalvarChecklistEntrada,
  type SalvarSubtarefaEntrada,
  type TarefaDetalheDto,
  type TarefaDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { exigirAnexos, vincularAnexos } from '../comum/anexosConteudo.js';
import { lerImagem, type RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { CriadorTarefas, NovaTarefaDeIdeia } from '../ideias/ports.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import type { AreaRegistro, ColunaTarefa, DadosTarefa, FiltroTarefas, RepositorioTarefas, TarefaCompleta, TarefaRegistro, TotaisArea } from './ports.js';
import { diaAnterior, EM_ABERTO, intervaloDoPeriodo, NAO_ARQUIVADAS, proximaOcorrencia, transicao, vencida } from './regras.js';

const COLUNAS: readonly ColunaTarefa[] = ['criado_em', 'entrega_em', 'titulo', 'prioridade', 'situacao', 'ordem'];
const LIMITE_EXPORTACAO = 20_000;
const LIMITE_QUADRO = 1000;
const LIMITE_LEMBRETES = 1000;
const SEM_TOTAIS: TotaisArea = { a_fazer: 0, em_andamento: 0, concluidas: 0, vencidas: 0, nao_atribuidas: 0, arquivadas: 0, minutosExecutados: 0 };

export interface DependenciasServicoTarefas {
  uow: UnidadeTrabalho;
  repo: RepositorioTarefas;
  anexos: RepositorioComum;
  conteudos: RepositorioConteudos;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

type Resumo = Record<string, string | number | boolean | null>;

export class ServicoTarefas implements CriadorTarefas {
  constructor(private readonly d: DependenciasServicoTarefas) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  /** O GERENCIAR do gestor (escopo AREA) permite criar áreas, mas não ver as que não participa. */
  private gestaoTotal(ator: UsuarioAutenticado): boolean {
    return (
      ator.permissoes.some((p) => p.modulo === ModuloCodigo.TAR && p.acao === AcaoPermissao.GERENCIAR && p.escopo === EscopoPermissao.TODOS) ||
      ator.perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_MODULO && p.modulo === ModuloCodigo.TAR)
    );
  }

  private visivelPara(ator: UsuarioAutenticado): Id | null {
    return this.gestaoTotal(ator) ? null : ator.usuarioId;
  }

  private hoje(): string {
    return diaLocal(this.d.relogio.agora());
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, entidadeId: Id, antesDepois?: Resumo): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId, ...(antesDepois ? { antesDepois } : {}), idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private async avisar(ctx: ContextoTransacao, t: { id: Id }, tipo: string, titulo: string, autorId: Id, destinatarios: readonly Id[], texto: string | null = null): Promise<void> {
    if (destinatarios.length === 0) return;
    await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.TAR, tipo, titulo, texto, link: `/tarefas/${t.id}`, autorId, destinatarios });
  }

  private async atividade(ctx: ContextoTransacao, t: { id: Id; area: { id: Id } | null }, atorId: Id, tipo: TipoAtividadeArea, detalhe: string | null = null): Promise<void> {
    if (t.area) await this.d.repo.registrarAtividade(ctx, { areaId: t.area.id, tarefaId: t.id, atorId, tipo, detalhe });
  }

  // ---------------------------------------------------------------- áreas e projetos
  private async exigirArea(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AreaRegistro> {
    const a = await this.d.repo.buscarArea(ctx, id);
    if (!a || !(this.gestaoTotal(ator) || a.participantes.some((p) => p.id === ator.usuarioId))) throw new ErroNaoEncontrado('Área não encontrada.');
    return a;
  }

  private gerenciaArea(ator: UsuarioAutenticado, a: AreaRegistro | null): boolean {
    return a?.responsavel.id === ator.usuarioId || this.gestaoTotal(ator);
  }

  private areaDto(ator: UsuarioAutenticado, a: AreaRegistro, t: TotaisArea = SEM_TOTAIS): AreaTarefaDto {
    const { minutosExecutados, ...totais } = t;
    return {
      id: a.id,
      tipo: a.tipo,
      nome: a.nome,
      descricao: a.descricao,
      responsavel: a.responsavel,
      status: a.status,
      inicio_em: a.inicioEm,
      termino_em: a.terminoEm,
      horas_estimadas: a.horasEstimadas,
      minutos_executados: minutosExecutados,
      participantes: a.participantes,
      totais,
      pode_gerenciar: this.gerenciaArea(ator, a),
    };
  }

  listarAreas(ator: UsuarioAutenticado, q: ListarAreasTarefaQuery): Promise<ResultadoPaginado<AreaTarefaDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarAreas(ctx, { ...q, participanteId: this.visivelPara(ator) });
      const totais = await this.d.repo.totaisAreas(ctx, itens.map((a) => a.id), this.hoje());
      return { itens: itens.map((a) => this.areaDto(ator, a, totais.get(a.id))), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  area(ator: UsuarioAutenticado, id: Id): Promise<AreaTarefaDto> {
    return this.executar(ator, async (ctx) => this.areaDto(ator, await this.exigirArea(ctx, ator, id), (await this.d.repo.totaisAreas(ctx, [id], this.hoje())).get(id)));
  }

  salvarArea(ator: UsuarioAutenticado, id: Id | null, e: SalvarAreaTarefaEntrada, meta: MetadadosRequisicao): Promise<AreaTarefaDto> {
    return this.executar(ator, async (ctx) => {
      const atual = id === null ? null : await this.exigirArea(ctx, ator, id);
      if (atual ? !this.gerenciaArea(ator, atual) : !this.d.verificador.podeNoModulo(ator, ModuloCodigo.TAR, AcaoPermissao.GERENCIAR)) throw new ErroProibido();
      const participantes = [...new Set([e.responsavel_id, ...e.participantes_ids])];
      const antigos = new Set(atual?.participantes.map((p) => p.id));
      const novos = participantes.filter((p) => !antigos.has(p));
      if (novos.length > 0 && (await this.d.perfis.perfis(ctx, novos)).length !== novos.length) throw new ErroValidacao(undefined, { participantes_ids: ['Há pessoas inválidas ou inativas'] });
      const removidos = [...antigos].filter((p) => !participantes.includes(p));
      if (id !== null) {
        for (const responsavelId of removidos) {
          if ((await this.d.repo.contar(ctx, { visivelPara: null, areaId: id, responsavelId, situacoes: EM_ABERTO })) > 0) throw new ErroConflito('Redistribua as tarefas em aberto antes de remover o participante.');
        }
      }
      const salvo = await this.d.repo.salvarArea(
        ctx,
        id,
        { tipo: e.tipo, nome: e.nome, descricao: e.descricao, responsavelId: e.responsavel_id, status: e.status, inicioEm: e.inicio_em, terminoEm: e.termino_em, horasEstimadas: e.horas_estimadas },
        participantes,
      );
      if (atual && novos.length + removidos.length > 0) {
        await this.d.repo.registrarAtividade(ctx, { areaId: salvo, tarefaId: null, atorId: ator.usuarioId, tipo: TipoAtividadeArea.PARTICIPANTE_ALTERADO, detalhe: `+${novos.length} −${removidos.length}` });
      }
      await this.auditar(ctx, meta, id === null ? 'area_tarefa.criar' : 'area_tarefa.editar', 'areas_tarefa', salvo, { nome: e.nome, status_antes: atual?.status ?? null, status: e.status, participantes: participantes.length });
      if (novos.length > 0) {
        await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.TAR, tipo: 'area_tarefa.participante', titulo: `Você participa de: ${e.nome}`, link: `/tarefas/areas/${salvo}`, autorId: ator.usuarioId, destinatarios: novos });
      }
      const area = await this.d.repo.buscarArea(ctx, salvo);
      if (!area) throw new ErroNaoEncontrado('Área não encontrada.');
      return this.areaDto(ator, area, (await this.d.repo.totaisAreas(ctx, [salvo], this.hoje())).get(salvo));
    });
  }

  atividades(ator: UsuarioAutenticado, areaId: Id, q: PaginacaoEntrada): Promise<ResultadoPaginado<AtividadeAreaDto>> {
    return this.executar(ator, async (ctx) => {
      await this.exigirArea(ctx, ator, areaId);
      const { itens, total } = await this.d.repo.atividades(ctx, areaId, q);
      return { itens, paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  // ---------------------------------------------------------------- consulta de tarefas
  private dto(t: TarefaRegistro): TarefaDto {
    return {
      id: t.id,
      titulo: t.titulo,
      area: t.area,
      criador: t.criador,
      responsavel: t.responsavel,
      prioridade: t.prioridade,
      situacao: t.situacao,
      vencida: vencida(t, this.hoje()),
      estimativa_minutos: t.estimativaMinutos,
      minutos_executados: t.minutosExecutados,
      entrega_em: t.entregaEm,
      etiquetas: t.etiquetas,
      recorrente: t.recorrencia !== null,
      ordem: t.ordem,
      concluida_em: t.concluidaEm?.toISOString() ?? null,
      criado_em: t.criadoEm.toISOString(),
    };
  }

  private podeEditar(ator: UsuarioAutenticado, t: TarefaCompleta): boolean {
    return t.criador.id === ator.usuarioId || this.gerenciaArea(ator, t.areaCompleta);
  }

  private podeExecutar(ator: UsuarioAutenticado, t: TarefaCompleta): boolean {
    return t.responsavel?.id === ator.usuarioId || this.podeEditar(ator, t);
  }

  private podeAssumir(t: TarefaCompleta): boolean {
    return t.responsavel === null && EM_ABERTO.includes(t.situacao);
  }

  private colabora(ator: UsuarioAutenticado, t: TarefaCompleta): boolean {
    return this.podeExecutar(ator, t) || t.subtarefas.some((s) => s.responsavel?.id === ator.usuarioId);
  }

  /** RN-TAR-02: tarefa de área só para participantes; sem área, só para os envolvidos. */
  private async exigirTarefa(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<TarefaCompleta> {
    const t = await this.d.repo.buscar(ctx, id);
    const visivel = t !== null && (this.gestaoTotal(ator) || (t.areaCompleta ? t.areaCompleta.participantes.some((p) => p.id === ator.usuarioId) : this.colabora(ator, t)));
    if (!visivel) throw new ErroNaoEncontrado('Tarefa não encontrada.');
    return t;
  }

  private async exigirEditavel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<TarefaCompleta> {
    const t = await this.exigirTarefa(ctx, ator, id);
    if (!this.podeEditar(ator, t)) throw new ErroProibido();
    this.exigirNaoArquivada(t);
    return t;
  }

  private async exigirExecutavel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<TarefaCompleta> {
    const t = await this.exigirTarefa(ctx, ator, id);
    if (!this.podeExecutar(ator, t)) throw new ErroProibido();
    this.exigirNaoArquivada(t);
    return t;
  }

  private exigirNaoArquivada(t: TarefaCompleta): void {
    if (t.situacao === SituacaoTarefa.ARQUIVADA) throw new ErroConflito('A tarefa está arquivada.');
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<TarefaDetalheDto> {
    const t = await this.d.repo.buscar(ctx, id);
    if (!t) throw new ErroNaoEncontrado('Tarefa não encontrada.');
    return {
      ...this.dto(t),
      descricao_html: t.descricaoHtml,
      bloquear_anexos: t.bloquearAnexos,
      recorrencia: t.recorrencia,
      subtarefas: t.subtarefas.map((s) => ({ id: s.id, titulo: s.titulo, responsavel: s.responsavel, concluida_em: s.concluidaEm?.toISOString() ?? null, ordem: s.ordem })),
      checklists: t.checklists,
      anexos: (await this.d.repo.anexos(ctx, id)).map((a) => ({ id: a.id, nome: a.nome_original, mime: a.mime_real, tamanho_bytes: a.tamanho_bytes, status_antivirus: a.status_antivirus })),
      pode_editar: this.podeEditar(ator, t),
      pode_executar: this.podeExecutar(ator, t),
      pode_assumir: this.podeAssumir(t),
    };
  }

  private filtroDaCaixa(ator: UsuarioAutenticado, caixa: CaixaTarefa): FiltroTarefas {
    const base = { visivelPara: this.visivelPara(ator), situacoes: NAO_ARQUIVADAS };
    if (caixa === CaixaTarefa.ENTRADA) return { ...base, responsavelId: ator.usuarioId };
    if (caixa === CaixaTarefa.SAIDA) return { ...base, criadorId: ator.usuarioId, foraDe: ator.usuarioId };
    if (caixa === CaixaTarefa.VENCIDAS) return { ...base, envolvidoId: ator.usuarioId, situacoes: EM_ABERTO, entregaAte: diaAnterior(this.hoje()) };
    return base;
  }

  private filtro(ator: UsuarioAutenticado, q: Omit<ExportarTarefasQuery, 'formato'>): FiltroTarefas | null {
    const caixa = this.filtroDaCaixa(ator, q.caixa);
    const periodo = intervaloDoPeriodo(q.periodo, this.d.relogio.agora());
    const soVencidas = q.vencidas || q.caixa === CaixaTarefa.VENCIDAS;
    if (soVencidas && q.situacao !== undefined && !EM_ABERTO.includes(q.situacao)) return null;
    // Caixa de entrada é sempre do ator: outro responsável não combina.
    if (caixa.responsavelId !== undefined && q.responsavel_id !== undefined && q.responsavel_id !== caixa.responsavelId) return null;
    const ontem = diaAnterior(this.hoje());
    const ate = soVencidas && (periodo.entregaAte === undefined || periodo.entregaAte > ontem) ? ontem : periodo.entregaAte;
    return {
      ...caixa,
      situacoes: q.situacao === undefined ? (soVencidas ? EM_ABERTO : caixa.situacoes) : [q.situacao],
      responsavelId: q.responsavel_id ?? caixa.responsavelId,
      semResponsavel: q.nao_atribuidas,
      areaId: q.area_id,
      prioridade: q.prioridade,
      etiqueta: q.etiqueta,
      busca: q.busca,
      entregaDe: periodo.entregaDe,
      entregaAte: ate,
    };
  }

  listar(ator: UsuarioAutenticado, q: ListarTarefasQuery): Promise<ResultadoPaginado<TarefaDto>> {
    const coluna = resolverOrdenacao(q.ordenar_por, COLUNAS, 'criado_em');
    const filtro = this.filtro(ator, q);
    if (filtro === null) return Promise.resolve({ itens: [], paginacao: calcularPaginacaoMeta(q, 0) });
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listar(ctx, filtro, { coluna, direcao: q.direcao }, q);
      return { itens: itens.map((t) => this.dto(t)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  /** RF-TAR-14. */
  exportar(ator: UsuarioAutenticado, q: ExportarTarefasQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    const filtro = this.filtro(ator, q);
    return this.executar(ator, async (ctx) => {
      const tarefas = filtro === null ? [] : (await this.d.repo.listar(ctx, filtro, { coluna: 'criado_em', direcao: 'asc' }, { pagina: 1, por_pagina: LIMITE_EXPORTACAO })).itens;
      await this.d.auditoria.registrar(ctx, { acao: 'tarefa.exportar', entidade: 'tarefas', antesDepois: { linhas: tarefas.length }, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
      return exportarPlanilha<TarefaDto>(
        q.formato,
        'Tarefas',
        [
          { titulo: 'id', valor: (t) => t.id },
          { titulo: 'titulo', valor: (t) => t.titulo },
          { titulo: 'area', valor: (t) => t.area?.nome ?? null },
          { titulo: 'criador', valor: (t) => t.criador.nome },
          { titulo: 'responsavel', valor: (t) => t.responsavel?.nome ?? null },
          { titulo: 'prioridade', valor: (t) => t.prioridade },
          { titulo: 'situacao', valor: (t) => t.situacao },
          { titulo: 'vencida', valor: (t) => (t.vencida ? 'SIM' : 'NAO') },
          { titulo: 'entrega_em', valor: (t) => t.entrega_em },
          { titulo: 'estimativa_minutos', valor: (t) => t.estimativa_minutos },
          { titulo: 'minutos_executados', valor: (t) => t.minutos_executados },
          { titulo: 'etiquetas', valor: (t) => t.etiquetas.join(', ') },
        ],
        tarefas.map((t) => this.dto(t)),
      );
    });
  }

  resumo(ator: UsuarioAutenticado): Promise<ResumoTarefasDto> {
    return this.executar(ator, async (ctx) => {
      const contar = (c: CaixaTarefa): Promise<number> => this.d.repo.contar(ctx, this.filtroDaCaixa(ator, c));
      const todas = this.filtroDaCaixa(ator, CaixaTarefa.TODAS);
      const situacoes = await this.d.repo.porSituacao(ctx, { ...todas, situacoes: undefined });
      const prioridades = await this.d.repo.porPrioridade(ctx, todas);
      return {
        entrada: await contar(CaixaTarefa.ENTRADA),
        saida: await contar(CaixaTarefa.SAIDA),
        vencidas: await contar(CaixaTarefa.VENCIDAS),
        todas: await contar(CaixaTarefa.TODAS),
        por_situacao: valoresEnum(SituacaoTarefa).map((situacao) => ({ situacao, total: situacoes.get(situacao) ?? 0 })),
        por_prioridade: valoresEnum(PrioridadeTarefa).map((prioridade) => ({ prioridade, total: prioridades.get(prioridade) ?? 0 })),
      };
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirTarefa(ctx, ator, id);
      return this.detalhe(ctx, ator, id);
    });
  }

  // ---------------------------------------------------------------- quadro (RF-TAR-11)
  private filtroQuadro(ator: UsuarioAutenticado, areaId: Id | null): FiltroTarefas {
    return { visivelPara: this.visivelPara(ator), areaId, ...(areaId === null ? { envolvidoId: ator.usuarioId } : {}) };
  }

  /** Quadro da área; sem área, o quadro pessoal com as tarefas avulsas do ator. */
  quadro(ator: UsuarioAutenticado, areaId: Id | null): Promise<QuadroTarefasDto> {
    return this.executar(ator, async (ctx) => {
      if (areaId !== null) await this.exigirArea(ctx, ator, areaId);
      const { itens } = await this.d.repo.listar(ctx, { ...this.filtroQuadro(ator, areaId), situacoes: NAO_ARQUIVADAS }, { coluna: 'ordem', direcao: 'asc' }, { pagina: 1, por_pagina: LIMITE_QUADRO });
      return NAO_ARQUIVADAS.map((situacao) => ({ situacao, tarefas: itens.filter((t) => t.situacao === situacao).map((t) => this.dto(t)) }));
    });
  }

  mover(ator: UsuarioAutenticado, id: Id, e: MoverTarefaEntrada, meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      if (!this.podeExecutar(ator, t)) throw new ErroProibido();
      if (e.situacao !== t.situacao) await this.mudarSituacao(ctx, ator, t, e.situacao, meta);
      if (e.posicao !== undefined && e.situacao !== SituacaoTarefa.ARQUIVADA) {
        const coluna = await this.d.repo.listar(ctx, { ...this.filtroQuadro(ator, t.area?.id ?? null), situacoes: [e.situacao] }, { coluna: 'ordem', direcao: 'asc' }, { pagina: 1, por_pagina: LIMITE_QUADRO });
        const ids = coluna.itens.map((x) => x.id).filter((x) => x !== id);
        ids.splice(e.posicao, 0, id);
        await this.d.repo.reordenar(ctx, ids);
      }
      return this.detalhe(ctx, ator, id);
    });
  }

  private async mudarSituacao(ctx: ContextoTransacao, ator: UsuarioAutenticado, t: TarefaCompleta, para: SituacaoTarefa, meta: MetadadosRequisicao): Promise<void> {
    const exigencia = transicao(t.situacao, para);
    if (exigencia === null) throw new ErroConflito('Mudança de situação não permitida.');
    if (exigencia === 'ACEITE' && !this.podeEditar(ator, t)) throw new ErroProibido('Só quem pediu a tarefa pode reabrir ou aceitar a conclusão.');
    if (!(await this.d.repo.mudarSituacao(ctx, t.id, t.situacao, para, this.d.relogio.agora()))) throw new ErroConflito('A tarefa mudou de situação. Atualize a página.');
    await this.auditar(ctx, meta, 'tarefa.mudar_situacao', 'tarefas', t.id, { situacao_antes: t.situacao, situacao: para });
    await this.atividade(ctx, t, ator.usuarioId, TipoAtividadeArea.SITUACAO_ALTERADA, para);
    if (para === SituacaoTarefa.CONCLUIDA) {
      await this.avisar(ctx, t, 'tarefa.concluida', `Tarefa concluída: ${t.titulo}`, ator.usuarioId, [t.criador.id], 'Aceite a conclusão ou reabra a tarefa.');
      await this.criarSeguinte(ctx, t);
    } else if (exigencia === 'ACEITE' && t.responsavel) {
      const reaberta = para === SituacaoTarefa.EM_ANDAMENTO;
      await this.avisar(ctx, t, reaberta ? 'tarefa.reaberta' : 'tarefa.aceita', `${reaberta ? 'Tarefa reaberta' : 'Conclusão aceita'}: ${t.titulo}`, ator.usuarioId, [t.responsavel.id]);
    }
  }

  /** RF-TAR-13: concluir gera a próxima ocorrência, uma única vez. */
  private async criarSeguinte(ctx: ContextoTransacao, t: TarefaCompleta): Promise<void> {
    if (t.recorrencia === null || t.entregaEm === null || (t.areaCompleta && t.areaCompleta.status !== StatusAreaTarefa.ATIVA)) return;
    const proxima = proximaOcorrencia(t.entregaEm, t.recorrencia);
    if (proxima === null || (await this.d.repo.temSeguinte(ctx, t.id))) return;
    const id = await this.d.repo.criar(
      ctx,
      {
        titulo: t.titulo,
        descricaoHtml: t.descricaoHtml,
        areaId: t.area?.id ?? null,
        responsavelId: t.responsavel?.id ?? null,
        prioridade: t.prioridade,
        estimativaMinutos: t.estimativaMinutos,
        entregaEm: proxima.entregaEm,
        etiquetas: t.etiquetas,
        bloquearAnexos: t.bloquearAnexos,
        recorrencia: proxima.recorrencia,
      },
      t.criador.id,
      t.id,
    );
    for (const s of t.subtarefas) await this.d.repo.salvarSubtarefa(ctx, id, null, { titulo: s.titulo, responsavelId: s.responsavel?.id ?? null, concluidaEm: null });
    for (const c of t.checklists) await this.d.repo.salvarChecklist(ctx, id, null, { titulo: c.titulo, itens: c.itens.map((i) => ({ id: null, texto: i.texto, concluidoEm: null })) });
    await this.d.auditoria.registrar(ctx, { acao: 'tarefa.gerar_recorrencia', entidade: 'tarefas', entidadeId: id, antesDepois: { tarefa_origem_id: t.id } });
  }

  // ---------------------------------------------------------------- criação e edição
  /** Tarefa nova só em área ATIVA, e o responsável precisa participar dela. */
  private async areaParaTarefa(ctx: ContextoTransacao, ator: UsuarioAutenticado, areaId: Id | null, mudou: boolean): Promise<AreaRegistro | null> {
    if (areaId === null) return null;
    const area = await this.d.repo.buscarArea(ctx, areaId);
    if (!area || !(this.gestaoTotal(ator) || area.participantes.some((p) => p.id === ator.usuarioId))) throw new ErroValidacao(undefined, { area_id: ['Área não encontrada'] });
    if (mudou && area.status !== StatusAreaTarefa.ATIVA) throw new ErroConflito('A área não está ativa e não recebe novas tarefas.');
    return area;
  }

  private async exigirPessoa(ctx: ContextoTransacao, id: Id | null, area: AreaRegistro | null): Promise<void> {
    if (id === null) return;
    if (area && !area.participantes.some((p) => p.id === id)) throw new ErroValidacao(undefined, { responsavel_id: ['A pessoa não participa da área'] });
    if ((await this.d.perfis.perfis(ctx, [id])).length === 0) throw new ErroValidacao(undefined, { responsavel_id: ['Pessoa inválida ou inativa'] });
  }

  private dados(e: EditarTarefaEntrada): DadosTarefa {
    return {
      titulo: e.titulo,
      descricaoHtml: e.descricao_html === null ? null : sanitizarHtml(e.descricao_html),
      areaId: e.area_id,
      responsavelId: e.responsavel_id,
      prioridade: e.prioridade,
      estimativaMinutos: e.estimativa_minutos,
      entregaEm: e.entrega_em,
      etiquetas: [...new Set(e.etiquetas)],
      bloquearAnexos: e.bloquear_anexos,
      recorrencia: e.recorrencia,
    };
  }

  private async avisarAtribuicao(ctx: ContextoTransacao, t: { id: Id; titulo: string; area: { id: Id } | null }, atorId: Id, responsavelId: Id): Promise<void> {
    await this.atividade(ctx, t, atorId, TipoAtividadeArea.TAREFA_ATRIBUIDA);
    await this.avisar(ctx, t, 'tarefa.atribuida', `Nova tarefa para você: ${t.titulo}`, atorId, [responsavelId]);
  }

  criar(ator: UsuarioAutenticado, e: CriarTarefaEntrada, meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const area = await this.areaParaTarefa(ctx, ator, e.area_id, true);
      await this.exigirPessoa(ctx, e.responsavel_id, area);
      const anexos = await exigirAnexos(this.d.anexos, ctx, ator, e.anexos_ids, { tipo: TipoConteudo.TAREFA, conteudoId: null, campo: 'anexos_ids' });
      const id = await this.d.repo.criar(ctx, this.dados(e), ator.usuarioId, null);
      await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TipoConteudo.TAREFA, id);
      const t = { id, titulo: e.titulo, area };
      await this.auditar(ctx, meta, 'tarefa.criar', 'tarefas', id, { area_id: e.area_id, responsavel_id: e.responsavel_id, prioridade: e.prioridade });
      await this.atividade(ctx, t, ator.usuarioId, TipoAtividadeArea.TAREFA_CRIADA);
      if (e.responsavel_id !== null) await this.avisarAtribuicao(ctx, t, ator.usuarioId, e.responsavel_id);
      return this.detalhe(ctx, ator, id);
    });
  }

  editar(ator: UsuarioAutenticado, id: Id, e: EditarTarefaEntrada, meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirEditavel(ctx, ator, id);
      const mudouArea = e.area_id !== (t.area?.id ?? null);
      const area = await this.areaParaTarefa(ctx, ator, e.area_id, mudouArea);
      const antigo = t.responsavel?.id ?? null;
      if (mudouArea || e.responsavel_id !== antigo) await this.exigirPessoa(ctx, e.responsavel_id, area);
      await this.d.repo.atualizar(ctx, id, this.dados(e));
      await this.auditar(ctx, meta, 'tarefa.editar', 'tarefas', id, { area_antes: t.area?.id ?? null, area_id: e.area_id, responsavel_antes: antigo, responsavel_id: e.responsavel_id, entrega_antes: t.entregaEm, entrega_em: e.entrega_em });
      if (e.responsavel_id !== null && e.responsavel_id !== antigo) await this.avisarAtribuicao(ctx, { id, titulo: e.titulo, area }, ator.usuarioId, e.responsavel_id);
      return this.detalhe(ctx, ator, id);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      if (!this.podeEditar(ator, t)) throw new ErroProibido();
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'tarefa.excluir', 'tarefas', id, { titulo: t.titulo });
    });
  }

  atribuir(ator: UsuarioAutenticado, id: Id, responsavelId: Id | null, meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirEditavel(ctx, ator, id);
      await this.exigirPessoa(ctx, responsavelId, t.areaCompleta);
      await this.trocarResponsavel(ctx, ator, t, responsavelId, meta);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** Tarefa sem responsável: quem a vê pode assumir; o primeiro vence. */
  assumir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      if (!this.podeAssumir(t)) throw new ErroConflito('A tarefa já tem responsável ou não está em aberto.');
      await this.exigirPessoa(ctx, ator.usuarioId, t.areaCompleta);
      await this.trocarResponsavel(ctx, ator, t, ator.usuarioId, meta);
      return this.detalhe(ctx, ator, id);
    });
  }

  private async trocarResponsavel(ctx: ContextoTransacao, ator: UsuarioAutenticado, t: TarefaCompleta, para: Id | null, meta: MetadadosRequisicao): Promise<void> {
    const de = t.responsavel?.id ?? null;
    if (de === para) return;
    if (!(await this.d.repo.atribuir(ctx, t.id, de, para))) throw new ErroConflito('Outra pessoa já assumiu ou redistribuiu a tarefa.');
    await this.auditar(ctx, meta, 'tarefa.atribuir', 'tarefas', t.id, { responsavel_antes: de, responsavel_id: para });
    if (para !== null) await this.avisarAtribuicao(ctx, t, ator.usuarioId, para);
  }

  /** RF-IDE-08: roda na transação do módulo de ideias, que registra a auditoria da conversão. */
  async criarDeIdeia(ctx: ContextoTransacao, i: NovaTarefaDeIdeia): Promise<Id> {
    await this.exigirPessoa(ctx, i.responsavelId, null);
    const id = await this.d.repo.criar(
      ctx,
      {
        titulo: i.titulo,
        descricaoHtml: sanitizarHtml(i.descricaoHtml),
        areaId: null,
        responsavelId: i.responsavelId,
        prioridade: PrioridadeTarefa.MEDIA,
        estimativaMinutos: null,
        entregaEm: i.prazoEm && diaLocal(i.prazoEm),
        etiquetas: [],
        bloquearAnexos: false,
        recorrencia: null,
      },
      i.criadorId,
      null,
    );
    await this.avisarAtribuicao(ctx, { id, titulo: i.titulo, area: null }, i.criadorId, i.responsavelId);
    return id;
  }

  // ---------------------------------------------------------------- subtarefas e checklists (RF-TAR-12)
  salvarSubtarefa(ator: UsuarioAutenticado, id: Id, subtarefaId: Id | null, e: SalvarSubtarefaEntrada): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      this.exigirNaoArquivada(t);
      const atual = subtarefaId === null ? null : t.subtarefas.find((s) => s.id === subtarefaId);
      if (atual === undefined) throw new ErroNaoEncontrado('Subtarefa não encontrada.');
      const antigo = atual?.responsavel?.id ?? null;
      // O responsável da subtarefa só marca a conclusão.
      const soConclusao = atual !== null && antigo === ator.usuarioId && e.titulo === atual.titulo && e.responsavel_id === antigo;
      if (!this.podeExecutar(ator, t) && !soConclusao) throw new ErroProibido();
      if (e.responsavel_id !== antigo) await this.exigirPessoa(ctx, e.responsavel_id, t.areaCompleta);
      await this.d.repo.salvarSubtarefa(ctx, id, subtarefaId, { titulo: e.titulo, responsavelId: e.responsavel_id, concluidaEm: e.concluida ? (atual?.concluidaEm ?? this.d.relogio.agora()) : null });
      if (e.responsavel_id !== null && e.responsavel_id !== antigo) await this.avisar(ctx, t, 'tarefa.subtarefa_atribuida', `Nova subtarefa para você: ${e.titulo}`, ator.usuarioId, [e.responsavel_id]);
      return this.detalhe(ctx, ator, id);
    });
  }

  excluirSubtarefa(ator: UsuarioAutenticado, id: Id, subtarefaId: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirExecutavel(ctx, ator, id);
      if (!(await this.d.repo.excluirSubtarefa(ctx, id, subtarefaId))) throw new ErroNaoEncontrado('Subtarefa não encontrada.');
    });
  }

  salvarChecklist(ator: UsuarioAutenticado, id: Id, checklistId: Id | null, e: SalvarChecklistEntrada): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirExecutavel(ctx, ator, id);
      const atual = checklistId === null ? null : t.checklists.find((c) => c.id === checklistId);
      if (atual === undefined) throw new ErroNaoEncontrado('Checklist não encontrado.');
      const itens = e.itens.map((i) => {
        const antigo = i.id === undefined ? null : atual?.itens.find((x) => x.id === i.id);
        if (antigo === undefined) throw new ErroValidacao(undefined, { itens: ['Há itens que não pertencem ao checklist'] });
        const quando = antigo?.concluido_em ? new Date(antigo.concluido_em) : this.d.relogio.agora();
        return { id: antigo?.id ?? null, texto: i.texto, concluidoEm: i.concluido ? quando : null };
      });
      await this.d.repo.salvarChecklist(ctx, id, checklistId, { titulo: e.titulo, itens });
      return this.detalhe(ctx, ator, id);
    });
  }

  excluirChecklist(ator: UsuarioAutenticado, id: Id, checklistId: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirExecutavel(ctx, ator, id);
      if (!(await this.d.repo.excluirChecklist(ctx, id, checklistId))) throw new ErroNaoEncontrado('Checklist não encontrado.');
    });
  }

  // ---------------------------------------------------------------- comentários, horas e anexos
  comentarios(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<ResultadoPaginado<ComentarioTarefaDto>> {
    return this.executar(ator, async (ctx) => {
      await this.exigirTarefa(ctx, ator, id);
      const { itens, total } = await this.d.repo.comentarios(ctx, id, q);
      return { itens, paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  comentar(ator: UsuarioAutenticado, id: Id, texto: string): Promise<ComentarioTarefaDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      const c = await this.d.repo.comentar(ctx, id, ator.usuarioId, texto);
      await this.atividade(ctx, t, ator.usuarioId, TipoAtividadeArea.COMENTARIO);
      await this.avisar(ctx, t, 'tarefa.comentario', `Novo comentário: ${t.titulo}`, ator.usuarioId, [...new Set([t.criador.id, ...(t.responsavel ? [t.responsavel.id] : [])])]);
      return c;
    });
  }

  horas(ator: UsuarioAutenticado, id: Id): Promise<RegistroHorasDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirTarefa(ctx, ator, id);
      return this.d.repo.horas(ctx, id);
    });
  }

  registrarHoras(ator: UsuarioAutenticado, id: Id, e: RegistrarHorasEntrada): Promise<RegistroHorasDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      if (!this.colabora(ator, t)) throw new ErroProibido();
      this.exigirNaoArquivada(t);
      if (e.data > this.hoje()) throw new ErroValidacao(undefined, { data: ['Não é possível registrar horas em data futura'] });
      const h = await this.d.repo.registrarHoras(ctx, id, ator.usuarioId, e);
      await this.atividade(ctx, t, ator.usuarioId, TipoAtividadeArea.HORAS_REGISTRADAS, String(e.minutos));
      return h;
    });
  }

  excluirHoras(ator: UsuarioAutenticado, id: Id, registroId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      const h = (await this.d.repo.horas(ctx, id)).find((x) => x.id === registroId);
      if (!h) throw new ErroNaoEncontrado('Registro de horas não encontrado.');
      if (h.usuario.id !== ator.usuarioId && !this.podeEditar(ator, t)) throw new ErroProibido();
      await this.d.repo.excluirHoras(ctx, id, registroId);
      await this.auditar(ctx, meta, 'tarefa.excluir_horas', 'registros_horas', registroId, { tarefa_id: id, minutos: h.minutos });
    });
  }

  anexar(ator: UsuarioAutenticado, id: Id, ids: readonly Id[], meta: MetadadosRequisicao): Promise<TarefaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirExecutavel(ctx, ator, id);
      if (t.bloquearAnexos) throw new ErroConflito('Esta tarefa não aceita novos anexos.');
      const anexos = await exigirAnexos(this.d.anexos, ctx, ator, ids, { tipo: TipoConteudo.TAREFA, conteudoId: id, campo: 'anexos_ids' });
      await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TipoConteudo.TAREFA, id);
      await this.auditar(ctx, meta, 'tarefa.anexar', 'tarefas', id, { anexos: anexos.length });
      await this.atividade(ctx, t, ator.usuarioId, TipoAtividadeArea.ANEXO);
      return this.detalhe(ctx, ator, id);
    });
  }

  async baixarAnexo(ator: UsuarioAutenticado, id: Id, anexoId: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      await this.exigirTarefa(ctx, ator, id);
      return (await this.d.repo.anexos(ctx, id)).find((a) => a.id === anexoId);
    });
    if (!anexo) throw new ErroNaoEncontrado('Anexo não encontrado.');
    return lerImagem(anexo, this.d.armazenamento);
  }

  removerAnexo(ator: UsuarioAutenticado, id: Id, anexoId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const t = await this.exigirTarefa(ctx, ator, id);
      const anexo = (await this.d.repo.anexos(ctx, id)).find((a) => a.id === anexoId);
      if (!anexo) throw new ErroNaoEncontrado('Anexo não encontrado.');
      if (anexo.enviadoPorId !== ator.usuarioId && !this.podeEditar(ator, t)) throw new ErroProibido();
      this.exigirNaoArquivada(t);
      await this.d.anexos.excluirAnexo(ctx, anexoId, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'tarefa.remover_anexo', 'tarefas', id, { anexo_id: anexoId });
    });
  }

  // ---------------------------------------------------------------- lembretes e pendências
  /** RF-NOT-08: em aberto, com responsável e entrega até o limite. */
  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    const { itens } = await this.d.repo.listar(ctx, { visivelPara: null, situacoes: EM_ABERTO, entregaAte: diaLocal(limite) }, { coluna: 'entrega_em', direcao: 'desc' }, { pagina: 1, por_pagina: LIMITE_LEMBRETES });
    const hoje = diaLocal(agora);
    return itens.flatMap((t) => {
      if (!t.responsavel) return [];
      const atrasada = vencida(t, hoje);
      return [{ modulo: ModuloCodigo.TAR, tipo: atrasada ? 'tarefa.vencida' : 'tarefa.prazo', titulo: `${atrasada ? 'Tarefa vencida' : 'Tarefa perto do prazo'}: ${t.titulo}`, link: `/tarefas/${t.id}`, destinatarios: [t.responsavel.id], chave: `tarefa:${t.id}` }];
    });
  }

  pendentes(ator: UsuarioAutenticado): Promise<TarefaRegistro[]> {
    return this.executar(
      ator,
      async (ctx) => (await this.d.repo.listar(ctx, { visivelPara: ator.usuarioId, responsavelId: ator.usuarioId, situacoes: EM_ABERTO }, { coluna: 'entrega_em', direcao: 'asc' }, { pagina: 1, por_pagina: 50 })).itens,
    );
  }
}

/** RF-INI-11: tarefas em aberto do usuário; o prazo é o fim do dia da entrega (Brasília). */
export function provedorPendenciasTarefas(servico: ServicoTarefas): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.TAR,
    listar: async (ator) =>
      (await servico.pendentes(ator)).map((t) => ({
        tipo: TipoPendencia.TAREFA,
        id: t.id,
        titulo: t.titulo,
        prazo: t.entregaEm === null ? null : new Date(Date.parse(`${t.entregaEm}T03:00:00.000Z`) + DIA_MS).toISOString(),
        link: `/tarefas/${t.id}`,
      })),
  };
}
