import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  MotivoConclusaoComunicado,
  PapelDestinatario,
  SituacaoDestinatario,
  StatusAntivirus,
  StatusComunicado,
  TipoEventoComunicado,
  TipoPosicionamento,
  type AlcanceComunicadoDto,
  type ComunicadoDetalheDto,
  type ComunicadoResumoDto,
  type DestinatarioComunicadoDto,
  type EventoComunicadoDto,
  type FinalidadeComunicadoDto,
  type Id,
  type ListarCaixaEntradaQuery,
  type ListarComunicadosQuery,
  type PendentesLoginDto,
  type PosicionamentoDto,
  type PosicionarEntrada,
  type ResultadoPosicionamentoDto,
  type SalvarComunicadoEntrada,
  type SalvarFinalidadeEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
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
  ValorJson,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { gerarPdfComunicado } from './pdf.js';
import type {
  ColunaOrdenacaoComunicado,
  ComunicadoListado,
  ComunicadoRegistro,
  ContagemDestinatarios,
  DadosComunicado,
  DestinatarioRegistro,
  RepositorioComunicados,
} from './ports.js';
import { emLotes, foraDoPrazo, LOTE_INSERCAO_DESTINATARIOS, LOTE_NOTIFICACAO, resolverDestinatarios, statusExibicao } from './regras.js';

export const TAREFA_PUBLICAR_COMUNICADO = 'comunicados.publicar';
export const TAREFA_NOTIFICAR_LOTE_COMUNICADO = 'comunicados.notificar_lote';

const COLUNAS: readonly ColunaOrdenacaoComunicado[] = ['numero', 'assunto', 'enviado_em', 'limite_retorno', 'criado_em'];
const ENTIDADE = 'comunicados';

const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());
const percentual = (parte: number, total: number): number => (total === 0 ? 0 : Math.round((parte / total) * 1000) / 10);

export interface DependenciasServicoComunicados {
  uow: UnidadeTrabalho;
  repo: RepositorioComunicados;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  verificador: VerificadorModulo;
  fila: FilaTarefas;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** Acesso do ator a um comunicado: emissor, destinatário ou gestor do módulo (senão 404). */
interface Acesso {
  comunicado: ComunicadoRegistro;
  destinatario: DestinatarioRegistro | null;
  gestor: boolean;
  emissor: boolean;
}

/**
 * Comunicados oficiais (RF-COM-01..20, RN-COM-01..06, decisão 13.6).
 * Status do comunicado e situação de cada destinatário são controles independentes;
 * a transição para CONCLUIDO é condicional (só uma chamada concorrente vence).
 */
export class ServicoComunicados {
  constructor(private readonly d: DependenciasServicoComunicados) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id, antesDepois?: ValorJson): Promise<void> {
    return this.d.auditoria.registrar(ctx, {
      acao,
      entidade: ENTIDADE,
      entidadeId: id,
      ...(antesDepois === undefined ? {} : { antesDepois }),
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  private pode(ator: UsuarioAutenticado, acao: AcaoPermissao): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.COM, acao);
  }

  private exigir(ator: UsuarioAutenticado, acao: AcaoPermissao): void {
    if (!this.pode(ator, acao)) throw new ErroProibido();
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, bloquear = false): Promise<Acesso> {
    const comunicado = await this.d.repo.buscar(ctx, id, { bloquear });
    if (!comunicado) throw new ErroNaoEncontrado('Comunicado não encontrado.');
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const emissor = comunicado.emissorId === ator.usuarioId;
    const destinatario = await this.d.repo.buscarDestinatario(ctx, id, ator.usuarioId);
    if (!gestor && !emissor && !destinatario) throw new ErroNaoEncontrado('Comunicado não encontrado.');
    return { comunicado, destinatario, gestor, emissor };
  }

  private exigirEmissorOuGestor(a: Acesso): void {
    if (!a.emissor && !a.gestor) throw new ErroProibido();
  }

  // ------------------------------------------------------------------ DTOs

  private resumo(c: ComunicadoRegistro, minhaSituacao: SituacaoDestinatario | null): ComunicadoResumoDto {
    return {
      id: c.id,
      numero: c.numero,
      assunto: c.assunto,
      status: c.status,
      status_exibicao: statusExibicao(c, this.d.relogio.agora()),
      finalidade: { id: c.finalidadeId, nome: c.finalidadeNome },
      emissor: { id: c.emissorId, nome: c.emissorNome },
      agendado_para: iso(c.agendadoPara),
      enviado_em: iso(c.enviadoEm),
      limite_retorno: iso(c.limiteRetorno),
      concluido_em: iso(c.concluidoEm),
      motivo_conclusao: c.motivoConclusao,
      minha_situacao: minhaSituacao,
    };
  }

  private listado = (l: ComunicadoListado): ComunicadoResumoDto => this.resumo(l.comunicado, l.minhaSituacao);

  private destinatarioDto(d: DestinatarioRegistro): DestinatarioComunicadoDto {
    return {
      id: d.id,
      usuario: { id: d.usuarioId, nome: d.usuarioNome },
      papel: d.papel,
      situacao: d.situacao,
      lido_em: iso(d.lidoEm),
      respondido_em: iso(d.respondidoEm),
      pendente: d.papel === PapelDestinatario.RESPONSAVEL && d.situacao === SituacaoDestinatario.PENDENTE,
    };
  }

  private alcanceDto(c: ContagemDestinatarios): AlcanceComunicadoDto {
    return {
      ...c,
      percentual_leitura: percentual(c.lidos, c.total),
      percentual_resposta: percentual(c.respondidos, c.respondidos + c.pendentes),
    };
  }

  /** Aceita resposta: em andamento, ou concluído por prazo (resposta tardia marcada fora do prazo — 13.6). */
  private aceitaResposta(c: ComunicadoRegistro): boolean {
    return (
      c.status === StatusComunicado.EM_ANDAMENTO ||
      (c.status === StatusComunicado.CONCLUIDO && c.motivoConclusao === MotivoConclusaoComunicado.PRAZO_EXPIRADO)
    );
  }

  // ------------------------------------------------------------------ criação / edição

  private async validarDados(ctx: ContextoTransacao, entrada: SalvarComunicadoEntrada): Promise<DadosComunicado> {
    const finalidade = await this.d.repo.buscarFinalidade(ctx, entrada.finalidade_id);
    if (!finalidade || !finalidade.ativo) throw new ErroValidacao(undefined, { finalidade_id: ['Finalidade inválida ou inativa'] });
    const agora = this.d.relogio.agora();
    const agendadoPara = entrada.agendado_para ? new Date(entrada.agendado_para) : null;
    const limiteRetorno = entrada.limite_retorno ? new Date(entrada.limite_retorno) : null;
    if (limiteRetorno && limiteRetorno.getTime() <= agora.getTime()) {
      throw new ErroValidacao(undefined, { limite_retorno: ['O limite de retorno deve estar no futuro'] });
    }
    const corpoHtml = sanitizarHtml(entrada.corpo_html);
    if (corpoHtml.trim() === '') throw new ErroValidacao(undefined, { corpo_html: ['Conteúdo vazio após sanitização'] });
    return {
      assunto: entrada.assunto,
      corpoHtml,
      finalidadeId: entrada.finalidade_id,
      agendadoPara: agendadoPara && agendadoPara.getTime() > agora.getTime() ? agendadoPara : null,
      limiteRetorno,
      exigePosicionamento: entrada.exige_posicionamento,
      bloquearComentarios: entrada.bloquear_comentarios,
      concluirSoComComentario: entrada.concluir_so_com_comentario,
      respostasRapidas: entrada.respostas_rapidas,
      avisarEmail: entrada.avisar_email,
      selecao: entrada.destinatarios,
    };
  }

  private enfileirarPublicacao(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    return this.d.fila.enfileirar(ctx, {
      tipo: TAREFA_PUBLICAR_COMUNICADO,
      carga: { comunicado_id: id },
      executarEm: quando ?? this.d.relogio.agora(),
    });
  }

  /** RF-COM-01..07: cria e agenda o envio (imediato = fila agora). Correção cria NOVO comunicado vinculado (RN-COM-04). */
  criar(ator: UsuarioAutenticado, entrada: SalvarComunicadoEntrada, meta: MetadadosRequisicao): Promise<ComunicadoDetalheDto> {
    this.exigir(ator, AcaoPermissao.CRIAR);
    const id = this.executar(ator, async (ctx) => {
      const dados = await this.validarDados(ctx, entrada);
      const origemId = entrada.comunicado_origem_id ?? null;
      if (origemId !== null) {
        const origem = await this.acesso(ctx, ator, origemId);
        this.exigirEmissorOuGestor(origem);
        if (origem.comunicado.status !== StatusComunicado.EM_ANDAMENTO && origem.comunicado.status !== StatusComunicado.CONCLUIDO) {
          throw new ErroConflito('Só é possível corrigir um comunicado já enviado.');
        }
      }
      const numero = await this.d.repo.proximoNumero(ctx);
      const novoId = await this.d.repo.criar(ctx, { ...dados, numero, emissorId: ator.usuarioId, comunicadoOrigemId: origemId });
      if (entrada.anexo_ids.length > 0) {
        const vinculados = await this.d.repo.vincularAnexos(ctx, novoId, entrada.anexo_ids, ator.usuarioId);
        if (vinculados !== new Set(entrada.anexo_ids).size) throw new ErroValidacao(undefined, { anexo_ids: ['Anexo inválido'] });
      }
      await this.d.repo.registrarEvento(ctx, novoId, TipoEventoComunicado.CRIADO, ator.usuarioId, origemId === null ? null : { comunicado_origem_id: origemId });
      await this.enfileirarPublicacao(ctx, novoId, dados.agendadoPara);
      await this.auditar(ctx, meta, 'comunicado.criar', novoId, { numero, assunto: dados.assunto, comunicado_origem_id: origemId });
      return novoId;
    });
    return id.then((novoId) => this.detalhar(ator, novoId));
  }

  /** Edição só enquanto AGENDADO: após o envio o texto é imutável (RN-COM-04). */
  async atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarComunicadoEntrada, meta: MetadadosRequisicao): Promise<ComunicadoDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id, true);
      this.exigirEmissorOuGestor(a);
      if (a.comunicado.status !== StatusComunicado.AGENDADO) {
        throw new ErroConflito('Comunicado enviado não pode ser alterado; crie uma correção vinculada.');
      }
      const dados = await this.validarDados(ctx, entrada);
      await this.d.repo.atualizar(ctx, id, dados);
      if (entrada.anexo_ids.length > 0) await this.d.repo.vincularAnexos(ctx, id, entrada.anexo_ids, ator.usuarioId);
      if ((a.comunicado.agendadoPara?.getTime() ?? null) !== (dados.agendadoPara?.getTime() ?? null)) {
        await this.enfileirarPublicacao(ctx, id, dados.agendadoPara);
      }
      await this.d.repo.registrarEvento(ctx, id, TipoEventoComunicado.EDITADO, ator.usuarioId, null);
      await this.auditar(ctx, meta, 'comunicado.atualizar', id, { antes: { assunto: a.comunicado.assunto }, depois: { assunto: dados.assunto } });
    });
    return this.detalhar(ator, id);
  }

  cancelar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id, true);
      this.exigirEmissorOuGestor(a);
      if (!(await this.d.repo.cancelar(ctx, id, this.d.relogio.agora()))) throw new ErroConflito('Somente comunicados agendados podem ser cancelados.');
      await this.d.repo.registrarEvento(ctx, id, TipoEventoComunicado.CANCELADO, ator.usuarioId, null);
      await this.auditar(ctx, meta, 'comunicado.cancelar', id);
    });
  }

  // ------------------------------------------------------------------ envio em massa (fila)

  /**
   * Manipulador da tarefa `comunicados.publicar`: expande destinatários no ENVIO (snapshot),
   * insere em lotes e enfileira notificações em lotes (meta 10 mil em ≤ 10 min).
   */
  async publicar(ctx: ContextoTransacao, id: Id): Promise<void> {
    const agora = this.d.relogio.agora();
    const c = await this.d.repo.buscar(ctx, id, { bloquear: true });
    if (!c || c.status !== StatusComunicado.AGENDADO) return;
    if (c.agendadoPara && c.agendadoPara.getTime() > agora.getTime()) return;
    const perfis = await this.d.perfis.perfis(ctx);
    const destinatarios = resolverDestinatarios(c.selecao, perfis).filter((x) => x.usuarioId !== c.emissorId || x.papel === PapelDestinatario.RESPONSAVEL);
    for (const lote of emLotes(destinatarios, LOTE_INSERCAO_DESTINATARIOS)) await this.d.repo.inserirDestinatarios(ctx, id, lote);
    if (!(await this.d.repo.marcarPublicado(ctx, id, agora))) return;
    await this.d.repo.registrarEvento(ctx, id, TipoEventoComunicado.PUBLICADO, null, { destinatarios: destinatarios.length });
    for (const lote of emLotes(destinatarios.map((x) => x.usuarioId), LOTE_NOTIFICACAO)) {
      await this.d.fila.enfileirar(ctx, { tipo: TAREFA_NOTIFICAR_LOTE_COMUNICADO, carga: { comunicado_id: id, usuario_ids: lote } });
    }
  }

  /** Manipulador de `comunicados.notificar_lote`: in-app sempre; e-mail só se "avisar por e-mail". */
  async notificarLote(ctx: ContextoTransacao, id: Id, usuarioIds: readonly Id[]): Promise<void> {
    const c = await this.d.repo.buscar(ctx, id);
    if (!c || c.status === StatusComunicado.CANCELADO) return;
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.COM,
      tipo: 'COMUNICADO_NOVO',
      titulo: `Comunicado nº ${c.numero}: ${c.assunto}`,
      texto: c.limiteRetorno ? `Responda até ${c.limiteRetorno.toISOString()}` : null,
      link: `/comunicados/${id}`,
      autorId: c.emissorId,
      destinatarios: usuarioIds,
      canalEmail: c.avisarEmail,
    });
  }

  // ------------------------------------------------------------------ conclusão (13.6)

  /** Transição atômica: só quem vence o UPDATE condicional registra evento e notifica. */
  private async concluir(ctx: ContextoTransacao, c: ComunicadoRegistro, motivo: MotivoConclusaoComunicado, porId: Id | null): Promise<boolean> {
    const venceu = await this.d.repo.concluir(ctx, c.id, motivo, this.d.relogio.agora(), porId);
    if (!venceu) return false;
    await this.d.repo.registrarEvento(ctx, c.id, TipoEventoComunicado.CONCLUIDO, porId, { motivo });
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.COM,
      tipo: 'COMUNICADO_CONCLUIDO',
      titulo: `Comunicado nº ${c.numero} concluído`,
      texto: c.assunto,
      link: `/comunicados/${c.id}`,
      autorId: porId,
      destinatarios: [c.emissorId],
    });
    return true;
  }

  private async reavaliar(ctx: ContextoTransacao, c: ComunicadoRegistro, porId: Id | null): Promise<void> {
    if (c.status !== StatusComunicado.EM_ANDAMENTO) return;
    if ((await this.d.repo.contarResponsaveisPendentes(ctx, c.id)) === 0) {
      await this.concluir(ctx, c, MotivoConclusaoComunicado.TODOS_RESPONDERAM, porId);
    }
  }

  /** Agendamento: conclui por PRAZO_EXPIRADO os comunicados com limite vencido. */
  async concluirExpirados(ctx: ContextoTransacao): Promise<number> {
    let total = 0;
    for (const id of await this.d.repo.listarExpirados(ctx, this.d.relogio.agora())) {
      const c = await this.d.repo.buscar(ctx, id, { bloquear: true });
      if (c && c.status === StatusComunicado.EM_ANDAMENTO && (await this.concluir(ctx, c, MotivoConclusaoComunicado.PRAZO_EXPIRADO, null))) total += 1;
    }
    return total;
  }

  /** Agendamento: responsável inativado/desligado após o envio vira DISPENSADO e a conclusão é reavaliada. */
  async dispensarInativos(ctx: ContextoTransacao): Promise<number> {
    const afetados = await this.d.repo.dispensarInativos(ctx, this.d.relogio.agora());
    const porComunicado = new Map<Id, Id[]>();
    for (const { comunicadoId, usuarioId } of afetados) porComunicado.set(comunicadoId, [...(porComunicado.get(comunicadoId) ?? []), usuarioId]);
    for (const [comunicadoId, usuarios] of porComunicado) {
      await this.d.repo.registrarEvento(ctx, comunicadoId, TipoEventoComunicado.DISPENSADO, null, { usuario_ids: usuarios });
      const c = await this.d.repo.buscar(ctx, comunicadoId, { bloquear: true });
      if (c) await this.reavaliar(ctx, c, null);
    }
    return afetados.length;
  }

  /** Agendamento: lembretes 3 dias e 1 dia antes do limite para responsáveis pendentes (RF-COM-09). */
  async enviarLembretes(ctx: ContextoTransacao): Promise<number> {
    const agora = this.d.relogio.agora();
    let total = 0;
    for (const dias of [3, 1] as const) {
      for (const item of await this.d.repo.listarParaLembrete(ctx, agora, dias)) {
        await this.d.notificador.notificar(ctx, {
          modulo: ModuloCodigo.COM,
          tipo: 'COMUNICADO_LEMBRETE',
          titulo: `Lembrete: comunicado nº ${item.numero} aguarda sua resposta`,
          texto: item.assunto,
          link: `/comunicados/${item.id}`,
          autorId: item.emissorId,
          destinatarios: item.pendentes,
          chaveAgrupamento: `comunicado:lembrete:${item.id}`,
        });
        await this.d.repo.marcarLembrete(ctx, item.id, dias, agora);
        total += 1;
      }
    }
    return total;
  }

  /** RF-COM-20: encerramento manual só quando não há limite de retorno. */
  encerrar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ComunicadoResumoDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id, true);
      this.exigirEmissorOuGestor(a);
      if (a.comunicado.limiteRetorno !== null) throw new ErroConflito('Comunicado com limite de retorno é concluído automaticamente.');
      if (a.comunicado.status !== StatusComunicado.EM_ANDAMENTO) throw new ErroConflito('Somente comunicados em andamento podem ser encerrados.');
      if (!(await this.concluir(ctx, a.comunicado, MotivoConclusaoComunicado.MANUAL, ator.usuarioId))) throw new ErroConflito('Comunicado já concluído.');
      await this.auditar(ctx, meta, 'comunicado.encerrar', id, { motivo: MotivoConclusaoComunicado.MANUAL });
      const atual = await this.d.repo.buscar(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Comunicado não encontrado.');
      return this.resumo(atual, a.destinatario?.situacao ?? null);
    });
  }

  // ------------------------------------------------------------------ posicionamento

  /**
   * RF-COM-12/15/16: idempotente (segunda resposta não muda o estado), resposta tardia fora do prazo
   * e conclusão por TODOS_RESPONDERAM na mesma transação (UPDATE condicional — uma transição só).
   */
  posicionar(ator: UsuarioAutenticado, id: Id, entrada: PosicionarEntrada, meta: MetadadosRequisicao): Promise<ResultadoPosicionamentoDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id, true);
      const c = a.comunicado;
      const dest = a.destinatario;
      if (!dest) throw new ErroProibido('Apenas destinatários podem se posicionar.');
      if (dest.papel !== PapelDestinatario.RESPONSAVEL) throw new ErroProibido('Cópias não precisam se posicionar.');
      if (dest.situacao === SituacaoDestinatario.DISPENSADO) throw new ErroConflito('Destinatário dispensado.');
      if (!this.aceitaResposta(c)) throw new ErroConflito('Comunicado não aceita posicionamentos.');
      if (entrada.tipo === TipoPosicionamento.COMENTARIO && c.bloquearComentarios) throw new ErroValidacao('Comentários bloqueados neste comunicado.');
      if (entrada.tipo === TipoPosicionamento.RESPOSTA_RAPIDA && !c.respostasRapidas.includes(entrada.resposta_rapida ?? '')) {
        throw new ErroValidacao(undefined, { resposta_rapida: ['Resposta rápida não configurada'] });
      }
      const agora = this.d.relogio.agora();
      const tardio = foraDoPrazo(c, agora);
      const jaRespondeu = dest.situacao !== SituacaoDestinatario.PENDENTE;
      const resultado = (situacao: SituacaoDestinatario, respondidoEm: Date | null, status: StatusComunicado): ResultadoPosicionamentoDto => ({
        situacao,
        respondido_em: iso(respondidoEm),
        status_comunicado: status,
      });

      if (jaRespondeu) {
        // Idempotência: só comentários adicionais são gravados; a situação não muda.
        if (entrada.tipo === TipoPosicionamento.COMENTARIO) {
          await this.d.repo.criarPosicionamento(ctx, {
            comunicadoId: id, destinatarioId: dest.id, autorId: ator.usuarioId,
            tipo: entrada.tipo, respostaRapida: null, texto: entrada.texto ?? null, foraDoPrazo: tardio,
          });
          await this.auditar(ctx, meta, 'comunicado.comentar', id);
        }
        return resultado(dest.situacao, dest.respondidoEm, c.status);
      }

      if (c.concluirSoComComentario && !entrada.texto) {
        throw new ErroValidacao(undefined, { texto: ['Este comunicado exige um comentário para concluir'] });
      }
      const situacao = tardio ? SituacaoDestinatario.RESPONDIDO_FORA_PRAZO : SituacaoDestinatario.RESPONDIDO;
      if (!(await this.d.repo.registrarResposta(ctx, dest.id, situacao, agora))) {
        const atual = await this.d.repo.buscarDestinatario(ctx, id, ator.usuarioId);
        return resultado(atual?.situacao ?? situacao, atual?.respondidoEm ?? agora, c.status);
      }
      await this.d.repo.marcarLido(ctx, dest.id, agora);
      await this.d.repo.criarPosicionamento(ctx, {
        comunicadoId: id, destinatarioId: dest.id, autorId: ator.usuarioId, tipo: entrada.tipo,
        respostaRapida: entrada.tipo === TipoPosicionamento.RESPOSTA_RAPIDA ? (entrada.resposta_rapida ?? null) : null,
        texto: entrada.texto ?? null, foraDoPrazo: tardio,
      });
      await this.d.repo.registrarEvento(ctx, id, TipoEventoComunicado.RESPONDIDO, ator.usuarioId, { tipo: entrada.tipo, fora_do_prazo: tardio });
      await this.auditar(ctx, meta, 'comunicado.responder', id, { situacao, fora_do_prazo: tardio });
      await this.reavaliar(ctx, c, ator.usuarioId);
      const final = await this.d.repo.buscar(ctx, id);
      return resultado(situacao, agora, final?.status ?? c.status);
    });
  }

  // ------------------------------------------------------------------ leitura

  /** Detalhe: marca a leitura do destinatário; cópias ocultas só para emissor/gestor (CA-01). */
  detalhar(ator: UsuarioAutenticado, id: Id): Promise<ComunicadoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const c = a.comunicado;
      const agora = this.d.relogio.agora();
      let dest = a.destinatario;
      if (dest && dest.lidoEm === null && c.status !== StatusComunicado.AGENDADO && c.status !== StatusComunicado.CANCELADO) {
        if (await this.d.repo.marcarLido(ctx, dest.id, agora)) {
          await this.d.repo.registrarEvento(ctx, id, TipoEventoComunicado.LIDO, ator.usuarioId, null);
          dest = { ...dest, lidoEm: agora };
        }
      }
      const privilegiado = a.emissor || a.gestor;
      const todos = await this.d.repo.listarDestinatarios(ctx, id);
      const visiveis = privilegiado ? todos : todos.filter((x) => x.papel !== PapelDestinatario.COPIA_OCULTA);
      const anexos = await this.d.repo.listarAnexos(ctx, id);
      const abertoSemLimite = c.status === StatusComunicado.EM_ANDAMENTO && c.limiteRetorno === null;
      return {
        ...this.resumo(c, dest?.situacao ?? null),
        corpo_html: c.corpoHtml,
        exige_posicionamento: c.exigePosicionamento,
        bloquear_comentarios: c.bloquearComentarios,
        concluir_so_com_comentario: c.concluirSoComComentario,
        respostas_rapidas: c.respostasRapidas,
        avisar_email: c.avisarEmail,
        comunicado_origem_id: c.comunicadoOrigemId,
        anexos,
        destinatarios: visiveis.map((x) => this.destinatarioDto(x)),
        alcance: privilegiado ? this.alcanceDto(await this.d.repo.contarDestinatarios(ctx, id)) : null,
        meu_papel: dest?.papel ?? null,
        pode_responder:
          dest !== null && dest.papel === PapelDestinatario.RESPONSAVEL && dest.situacao === SituacaoDestinatario.PENDENTE && this.aceitaResposta(c),
        pode_encerrar: privilegiado && abertoSemLimite,
        pode_editar: privilegiado && c.status === StatusComunicado.AGENDADO,
      };
    });
  }

  /** RF-COM-11: caixa de entrada (Não respondidos / Respondidos / Todos). */
  async caixaEntrada(ator: UsuarioAutenticado, query: ListarCaixaEntradaQuery): Promise<ResultadoPaginado<ComunicadoResumoDto>> {
    const pagina = await this.executar(ator, (ctx) =>
      this.d.repo.listarCaixa(ctx, {
        usuarioId: ator.usuarioId,
        filtro: query.filtro,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'enviado_em'),
        direcao: query.direcao,
        busca: query.busca,
        finalidadeId: query.finalidade_id,
      }),
    );
    return { itens: pagina.itens.map(this.listado), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  /** Enviados pelo ator; gestão (todos) e arquivo (RF-COM-19) para o gestor. */
  async enviados(ator: UsuarioAutenticado, query: ListarComunicadosQuery, todos: boolean): Promise<ResultadoPaginado<ComunicadoResumoDto>> {
    if (todos) this.exigir(ator, AcaoPermissao.GERENCIAR);
    else this.exigir(ator, AcaoPermissao.CRIAR);
    const pagina = await this.executar(ator, (ctx) =>
      this.d.repo.listarEnviados(ctx, {
        emissorId: todos ? null : ator.usuarioId,
        status: query.status,
        arquivados: query.arquivados,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'criado_em'),
        direcao: query.direcao,
        busca: query.busca,
        finalidadeId: query.finalidade_id,
      }),
    );
    return { itens: pagina.itens.map(this.listado), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  /** RF-INI-10 / RN-INI-01: janela de pendências ao entrar. */
  async pendentesLogin(ator: UsuarioAutenticado): Promise<PendentesLoginDto> {
    const itens = await this.executar(ator, (ctx) => this.d.repo.pendentesDoUsuario(ctx, ator.usuarioId, this.d.relogio.agora()));
    return { exibir_janela: itens.length > 0, itens: itens.map(this.listado) };
  }

  /** RF-COM-14: painel de status com pendentes destacados (emissor/gestor). */
  destinatarios(ator: UsuarioAutenticado, id: Id): Promise<DestinatarioComunicadoDto[]> {
    return this.executar(ator, async (ctx) => {
      this.exigirEmissorOuGestor(await this.acesso(ctx, ator, id));
      return (await this.d.repo.listarDestinatarios(ctx, id)).map((x) => this.destinatarioDto(x));
    });
  }

  /** RF-COM-17: controle de leitura e alcance (emissor/gestor). */
  alcance(ator: UsuarioAutenticado, id: Id): Promise<AlcanceComunicadoDto> {
    return this.executar(ator, async (ctx) => {
      this.exigirEmissorOuGestor(await this.acesso(ctx, ator, id));
      return this.alcanceDto(await this.d.repo.contarDestinatarios(ctx, id));
    });
  }

  /** Posicionamentos: emissor/gestor veem todos; destinatário vê os próprios. */
  posicionamentos(ator: UsuarioAutenticado, id: Id): Promise<PosicionamentoDto[]> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const lista = await this.d.repo.listarPosicionamentos(ctx, id, a.emissor || a.gestor ? undefined : ator.usuarioId);
      return lista.map((p) => ({
        id: p.id,
        autor: { id: p.autorId, nome: p.autorNome },
        tipo: p.tipo,
        resposta_rapida: p.respostaRapida,
        texto: p.texto,
        fora_do_prazo: p.foraDoPrazo,
        criado_em: p.criadoEm.toISOString(),
      }));
    });
  }

  /** RF-COM-13: histórico (emissor/gestor). */
  historico(ator: UsuarioAutenticado, id: Id): Promise<EventoComunicadoDto[]> {
    return this.executar(ator, async (ctx) => {
      this.exigirEmissorOuGestor(await this.acesso(ctx, ator, id));
      return (await this.d.repo.listarEventos(ctx, id)).map((e) => ({
        id: e.id,
        tipo: e.tipo,
        ator: e.atorId === null ? null : { id: e.atorId, nome: e.atorNome ?? '' },
        detalhes: e.detalhes,
        ocorrido_em: e.ocorridoEm.toISOString(),
      }));
    });
  }

  /** RF-COM-19: arquivo (somente concluídos/cancelados). */
  arquivar(ator: UsuarioAutenticado, id: Id, arquivar: boolean, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id, true);
      this.exigirEmissorOuGestor(a);
      if (a.comunicado.status !== StatusComunicado.CONCLUIDO && a.comunicado.status !== StatusComunicado.CANCELADO) {
        throw new ErroConflito('Somente comunicados concluídos ou cancelados podem ser arquivados.');
      }
      await this.d.repo.definirArquivado(ctx, id, arquivar ? this.d.relogio.agora() : null);
      await this.auditar(ctx, meta, arquivar ? 'comunicado.arquivar' : 'comunicado.desarquivar', id);
    });
  }

  /** PDF de evidência (pdfkit): texto, destinatários, posicionamentos e histórico (emissor/gestor). */
  async pdf(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ArquivoParaDownload> {
    const dados = await this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      this.exigirEmissorOuGestor(a);
      await this.auditar(ctx, meta, 'comunicado.pdf', id);
      return {
        comunicado: a.comunicado,
        destinatarios: await this.d.repo.listarDestinatarios(ctx, id),
        posicionamentos: await this.d.repo.listarPosicionamentos(ctx, id),
        eventos: await this.d.repo.listarEventos(ctx, id),
        geradoEm: this.d.relogio.agora(),
      };
    });
    return { nome: `comunicado-${dados.comunicado.numero}.pdf`, tipoMime: 'application/pdf', conteudo: await gerarPdfComunicado(dados) };
  }

  /** Download de anexo do comunicado: mesma regra de acesso do comunicado (404). */
  async baixarAnexo(ator: UsuarioAutenticado, id: Id, anexoId: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      await this.acesso(ctx, ator, id);
      const encontrado = await this.d.anexos.buscarAnexo(ctx, anexoId);
      if (!encontrado || encontrado.recurso_tipo !== 'COMUNICADO' || encontrado.recurso_id !== id) throw new ErroNaoEncontrado('Anexo não encontrado.');
      return encontrado;
    });
    if (anexo.status_antivirus === StatusAntivirus.PENDENTE) throw new ErroConflito('O arquivo ainda está em verificação.');
    if (anexo.status_antivirus !== StatusAntivirus.LIMPO && anexo.status_antivirus !== StatusAntivirus.NAO_VERIFICADO) {
      throw new ErroNaoEncontrado('Anexo não encontrado.');
    }
    return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo: await this.d.armazenamento.ler(anexo.chave) };
  }

  // ------------------------------------------------------------------ finalidades (RF-COM-18)

  finalidades(ator: UsuarioAutenticado, incluirInativas: boolean): Promise<FinalidadeComunicadoDto[]> {
    this.exigir(ator, incluirInativas ? AcaoPermissao.GERENCIAR : AcaoPermissao.VISUALIZAR);
    return this.executar(ator, (ctx) => this.d.repo.listarFinalidades(ctx, incluirInativas));
  }

  criarFinalidade(ator: UsuarioAutenticado, entrada: SalvarFinalidadeEntrada, meta: MetadadosRequisicao): Promise<FinalidadeComunicadoDto> {
    this.exigir(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const f = await this.d.repo.criarFinalidade(ctx, entrada);
      await this.d.auditoria.registrar(ctx, {
        acao: 'finalidade_comunicado.criar', entidade: 'finalidades_comunicado', entidadeId: f.id,
        antesDepois: { depois: paraJson(f) }, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash,
      });
      return f;
    });
  }

  atualizarFinalidade(ator: UsuarioAutenticado, id: Id, entrada: SalvarFinalidadeEntrada, meta: MetadadosRequisicao): Promise<FinalidadeComunicadoDto> {
    this.exigir(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const antes = await this.d.repo.buscarFinalidade(ctx, id);
      if (!antes) throw new ErroNaoEncontrado('Finalidade não encontrada.');
      const f = await this.d.repo.atualizarFinalidade(ctx, id, entrada);
      await this.d.auditoria.registrar(ctx, {
        acao: 'finalidade_comunicado.atualizar', entidade: 'finalidades_comunicado', entidadeId: id,
        antesDepois: { antes: paraJson(antes), depois: paraJson(f) }, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash,
      });
      return f;
    });
  }
}
