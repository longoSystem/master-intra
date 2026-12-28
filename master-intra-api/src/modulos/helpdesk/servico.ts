import {
  AcaoPermissao,
  ModuloCodigo,
  NivelImpactoUrgencia,
  PrioridadeChamado,
  StatusChamado,
  TipoPendencia,
  type AcaoChamadoMotivoEntrada,
  type AvaliarChamadoEntrada,
  type CategoriaChamadoDto,
  type ChamadoAvaliacaoDto,
  type ChamadoDto,
  type ChamadoInteracaoDto,
  type CriarChamadoEntrada,
  type CriarChamadoInteracaoEntrada,
  type GrupoAtendimentoDto,
  type Id,
  type ListarChamadosQuery,
  type PainelHelpDeskDto,
  type PendenciaDto,
  type SalvarCategoriaChamadoEntrada,
  type SalvarGrupoAtendimentoEntrada,
  type SugestaoArtigoHelpDeskDto,
  type TransferirChamadoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { Agendamento, LoggerWorker } from '../../compartilhado/fila/worker.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { criarCalendario, somarTempoUtil, tempoUtilEntre, type CalendarioUtil } from '../requisicoes/calendario.js';
import type { FonteFeriados } from '../requisicoes/ports.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  ChamadoRegistro,
  FonteArtigosConhecimento,
  FonteFlagModulo,
  RepositorioHelpDesk,
} from './ports.js';

const ENTIDADE = 'chamados';
const FUSO_PADRAO = 'America/Sao_Paulo';
const MINUTO_MS = 60_000;
const HORA_MS = 3_600_000;
const DIAS_UTEIS_ENCERRAMENTO = 3;
const HORAS_POR_DIA_UTIL = 8;
const DIAS_LIMITE_REABERTURA = 7;

const PESO_NIVEL: Readonly<Record<NivelImpactoUrgencia, number>> = {
  [NivelImpactoUrgencia.BAIXO]: 1,
  [NivelImpactoUrgencia.MEDIO]: 2,
  [NivelImpactoUrgencia.ALTO]: 3,
  [NivelImpactoUrgencia.CRITICO]: 4,
};

/** RF-HLP-02: matriz impacto × urgência → prioridade. */
export function calcularPrioridadeChamado(
  impacto: NivelImpactoUrgencia,
  urgencia: NivelImpactoUrgencia,
): PrioridadeChamado {
  const soma = PESO_NIVEL[impacto] + PESO_NIVEL[urgencia];
  const maximo = Math.max(PESO_NIVEL[impacto], PESO_NIVEL[urgencia]);
  if (soma >= 7) return PrioridadeChamado.URGENTE;
  if (soma >= 6 || (maximo === 4 && soma >= 5)) return PrioridadeChamado.ALTA;
  if (soma >= 4) return PrioridadeChamado.MEDIA;
  return PrioridadeChamado.BAIXA;
}

function paraDto(c: ChamadoRegistro): ChamadoDto {
  return {
    id: c.id,
    numero: c.numero,
    solicitante_id: c.solicitanteId,
    solicitante_nome: c.solicitanteNome,
    grupo_id: c.grupoId,
    grupo_nome: c.grupoNome,
    categoria_id: c.categoriaId,
    categoria_nome: c.categoriaNome,
    atendente_id: c.atendenteId,
    atendente_nome: c.atendenteNome,
    titulo: c.titulo,
    descricao_html: c.descricaoHtml,
    impacto: c.impacto,
    urgencia: c.urgencia,
    prioridade: c.prioridade,
    status: c.status,
    sla_resposta_ate: c.slaRespostaAte.toISOString(),
    sla_solucao_ate: c.slaSolucaoAte.toISOString(),
    primeira_resposta_em: c.primeiraRespostaEm?.toISOString() ?? null,
    pausado_em: c.pausadoEm?.toISOString() ?? null,
    tempo_pausado_segundos: c.tempoPausadoSegundos,
    resolvido_em: c.resolvidoEm?.toISOString() ?? null,
    encerrado_em: c.encerradoEm?.toISOString() ?? null,
    criado_em: c.criadoEm.toISOString(),
  };
}

export interface DependenciasServicoHelpDesk {
  uow: UnidadeTrabalho;
  repo: RepositorioHelpDesk;
  flags: FonteFlagModulo;
  feriados: FonteFeriados;
  conhecimento: FonteArtigosConhecimento;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export class ServicoHelpDesk {
  constructor(private readonly d: DependenciasServicoHelpDesk) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private async exigirModuloAtivo(ctx: ContextoTransacao, usuarioId: Id | null): Promise<{ unidadeId: Id | null; fuso: string }> {
    const info = usuarioId !== null ? await this.d.flags.unidadeDoUsuario(ctx, usuarioId) : null;
    const unidadeId = info?.unidadeId ?? null;
    let ativo = false;
    try {
      ativo = await this.d.flags.moduloAtivo(ctx, ModuloCodigo.HLP, unidadeId);
    } catch {
      ativo = false;
    }
    if (!ativo) throw new ErroNaoEncontrado('Módulo Help Desk indisponível.');
    return { unidadeId, fuso: info?.fuso ?? FUSO_PADRAO };
  }

  private async calendario(ctx: ContextoTransacao, unidadeId: Id | null, fuso: string, agora: Date): Promise<CalendarioUtil> {
    const feriados = await this.d.feriados.listarFeriados(ctx, unidadeId);
    return criarCalendario(fuso, feriados, agora);
  }

  private podeGerenciar(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.HLP, AcaoPermissao.GERENCIAR);
  }

  private async ehMembroGrupo(ctx: ContextoTransacao, grupoId: Id, usuarioId: Id): Promise<boolean> {
    const g = await this.d.repo.buscarGrupo(ctx, grupoId);
    if (!g) return false;
    return g.membros_ids.includes(usuarioId) || g.coordenadores_ids.includes(usuarioId);
  }

  private async exigirAcessoChamado(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<{ chamado: ChamadoRegistro; equipe: boolean }> {
    const chamado = await this.d.repo.buscarChamado(ctx, id);
    if (!chamado) throw new ErroNaoEncontrado('Chamado não encontrado.');
    const equipe = this.podeGerenciar(ator) || (await this.ehMembroGrupo(ctx, chamado.grupoId, ator.usuarioId));
    if (!equipe && chamado.solicitanteId !== ator.usuarioId) {
      throw new ErroNaoEncontrado('Chamado não encontrado.');
    }
    return { chamado, equipe };
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, {
      acao,
      entidade: ENTIDADE,
      entidadeId: id,
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  async exigirAtivo(ator: UsuarioAutenticado): Promise<void> {
    await this.executar(ator, (ctx) => this.exigirModuloAtivo(ctx, ator.usuarioId));
  }

  async sugerirArtigos(ator: UsuarioAutenticado, termo: string): Promise<SugestaoArtigoHelpDeskDto[]> {
    await this.executar(ator, (ctx) => this.exigirModuloAtivo(ctx, ator.usuarioId));
    return this.d.conhecimento.sugerirParaHelpDesk(ator, termo);
  }

  listarGrupos(ator: UsuarioAutenticado): Promise<GrupoAtendimentoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      return this.d.repo.listarGrupos(ctx);
    });
  }

  salvarGrupo(ator: UsuarioAutenticado, entrada: SalvarGrupoAtendimentoEntrada, meta: MetadadosRequisicao, id?: Id): Promise<GrupoAtendimentoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const grupo = id === undefined ? await this.d.repo.criarGrupo(ctx, entrada) : await this.d.repo.atualizarGrupo(ctx, id, entrada);
      await this.auditar(ctx, meta, id === undefined ? 'helpdesk.grupo.criar' : 'helpdesk.grupo.atualizar', grupo.id);
      return grupo;
    });
  }

  listarCategorias(ator: UsuarioAutenticado, grupoId?: Id): Promise<CategoriaChamadoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      return this.d.repo.listarCategorias(ctx, grupoId);
    });
  }

  salvarCategoria(ator: UsuarioAutenticado, entrada: SalvarCategoriaChamadoEntrada, meta: MetadadosRequisicao, id?: Id): Promise<CategoriaChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const grupo = await this.d.repo.buscarGrupo(ctx, entrada.grupo_id);
      if (!grupo) throw new ErroNaoEncontrado('Grupo de atendimento não encontrado.');
      const cat = id === undefined ? await this.d.repo.criarCategoria(ctx, entrada) : await this.d.repo.atualizarCategoria(ctx, id, entrada);
      await this.auditar(ctx, meta, id === undefined ? 'helpdesk.categoria.criar' : 'helpdesk.categoria.atualizar', cat.id);
      return cat;
    });
  }

  listarChamados(ator: UsuarioAutenticado, query: ListarChamadosQuery): Promise<ResultadoPaginado<ChamadoDto>> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const gerente = this.podeGerenciar(ator);
      const pagina = await this.d.repo.listarChamados(
        ctx,
        {
          status: query.status,
          grupoId: query.grupo_id,
          prioridade: query.prioridade,
          busca: query.busca,
          solicitanteOuAtendenteId: query.meus || !gerente ? ator.usuarioId : undefined,
        },
        query,
      );
      return { ...pagina, itens: pagina.itens.map(paraDto) };
    });
  }

  detalharChamado(ator: UsuarioAutenticado, id: Id): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado } = await this.exigirAcessoChamado(ctx, ator, id);
      return paraDto(chamado);
    });
  }

  criarChamado(ator: UsuarioAutenticado, entrada: CriarChamadoEntrada, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      const { unidadeId, fuso } = await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const grupo = await this.d.repo.buscarGrupo(ctx, entrada.grupo_id);
      if (!grupo || !grupo.ativo) throw new ErroNaoEncontrado('Grupo de atendimento não encontrado.');
      const cat = await this.d.repo.buscarCategoria(ctx, entrada.categoria_id);
      if (!cat || !cat.ativo || cat.grupo_id !== grupo.id) throw new ErroValidacao('Categoria inválida para o grupo.');

      const agora = this.d.relogio.agora();
      const cal = await this.calendario(ctx, unidadeId, fuso, agora);
      const prioridade = calcularPrioridadeChamado(entrada.impacto, entrada.urgencia);
      const slaRespostaAte = somarTempoUtil(agora, cat.sla_resposta_minutos * MINUTO_MS, cal);
      const slaSolucaoAte = somarTempoUtil(agora, cat.sla_solucao_minutos * MINUTO_MS, cal);

      const criado = await this.d.repo.criarChamado(ctx, {
        solicitanteId: ator.usuarioId,
        grupoId: grupo.id,
        categoriaId: cat.id,
        titulo: entrada.titulo,
        descricaoHtml: sanitizarHtml(entrada.descricao_html),
        impacto: entrada.impacto,
        urgencia: entrada.urgencia,
        prioridade,
        slaRespostaAte,
        slaSolucaoAte,
      });

      const destinatarios = [...new Set([...grupo.membros_ids, ...grupo.coordenadores_ids])];
      if (destinatarios.length > 0) {
        await this.d.notificador.notificar(ctx, {
          modulo: ModuloCodigo.HLP,
          tipo: 'helpdesk.chamado.aberto',
          titulo: `Chamado #${criado.numero}: ${criado.titulo}`,
          texto: `Prioridade ${criado.prioridade}`,
          link: `/helpdesk/chamados/${criado.id}`,
          autorId: ator.usuarioId,
          destinatarios,
        });
      }
      await this.auditar(ctx, meta, 'helpdesk.chamado.abrir', criado.id);
      return paraDto(criado);
    });
  }

  assumir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado, equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      if (!equipe) throw new ErroProibido('Apenas membros da equipe podem assumir chamados.');
      if (chamado.status === StatusChamado.ENCERRADO || chamado.status === StatusChamado.CANCELADO) {
        throw new ErroConflito('Chamado encerrado ou cancelado não pode ser assumido.');
      }
      const agora = this.d.relogio.agora();
      const atualizado = await this.d.repo.atualizarChamado(ctx, id, {
        atendenteId: ator.usuarioId,
        status: StatusChamado.EM_ATENDIMENTO,
        primeiraRespostaEm: chamado.primeiraRespostaEm ?? agora,
      });
      await this.auditar(ctx, meta, 'helpdesk.chamado.assumir', id);
      return paraDto(atualizado);
    });
  }

  transferir(ator: UsuarioAutenticado, id: Id, entrada: TransferirChamadoEntrada, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado, equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      if (!equipe) throw new ErroProibido();
      if (chamado.status === StatusChamado.ENCERRADO || chamado.status === StatusChamado.CANCELADO) {
        throw new ErroConflito('Chamado encerrado ou cancelado não pode ser transferido.');
      }
      const grupo = await this.d.repo.buscarGrupo(ctx, entrada.grupo_id);
      if (!grupo || !grupo.ativo) throw new ErroNaoEncontrado('Grupo de destino não encontrado.');
      if (entrada.atendente_id !== undefined && entrada.atendente_id !== null && !grupo.membros_ids.includes(entrada.atendente_id) && !grupo.coordenadores_ids.includes(entrada.atendente_id)) {
        throw new ErroValidacao('Atendente não pertence ao grupo de destino.');
      }
      const atualizado = await this.d.repo.atualizarChamado(ctx, id, {
        grupoId: grupo.id,
        atendenteId: entrada.atendente_id ?? null,
      });
      await this.auditar(ctx, meta, 'helpdesk.chamado.transferir', id);
      return paraDto(atualizado);
    });
  }

  /** RN-HLP-01: pausa SLA enquanto aguarda o solicitante. */
  pausar(ator: UsuarioAutenticado, id: Id, _entrada: AcaoChamadoMotivoEntrada, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado, equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      if (!equipe) throw new ErroProibido();
      if (chamado.status !== StatusChamado.EM_ATENDIMENTO && chamado.status !== StatusChamado.ABERTO && chamado.status !== StatusChamado.REABERTO) {
        throw new ErroConflito('Chamado não está em atendimento para ser pausado.');
      }
      const agora = this.d.relogio.agora();
      const atualizado = await this.d.repo.atualizarChamado(ctx, id, {
        status: StatusChamado.AGUARDANDO_SOLICITANTE,
        pausadoEm: agora,
        primeiraRespostaEm: chamado.primeiraRespostaEm ?? agora,
      });
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.HLP,
        tipo: 'helpdesk.chamado.aguardando',
        titulo: `Chamado #${chamado.numero} aguarda seu retorno`,
        texto: null,
        link: `/helpdesk/chamados/${id}`,
        autorId: ator.usuarioId,
        destinatarios: [chamado.solicitanteId],
      });
      await this.auditar(ctx, meta, 'helpdesk.chamado.pausar', id);
      return paraDto(atualizado);
    });
  }

  private async retomarInterno(ctx: ContextoTransacao, chamado: ChamadoRegistro, unidadeId: Id | null, fuso: string, agora: Date): Promise<ChamadoRegistro> {
    const cal = await this.calendario(ctx, unidadeId, fuso, agora);
    const pausaUtilMs = chamado.pausadoEm ? tempoUtilEntre(chamado.pausadoEm, agora, cal) : 0;
    const novaSlaSolucao = pausaUtilMs > 0 ? somarTempoUtil(chamado.slaSolucaoAte, pausaUtilMs, cal) : chamado.slaSolucaoAte;
    const novaSlaResposta =
      chamado.primeiraRespostaEm === null && pausaUtilMs > 0 ? somarTempoUtil(chamado.slaRespostaAte, pausaUtilMs, cal) : chamado.slaRespostaAte;
    return this.d.repo.atualizarChamado(ctx, chamado.id, {
      status: StatusChamado.EM_ATENDIMENTO,
      pausadoEm: null,
      tempoPausadoSegundos: chamado.tempoPausadoSegundos + Math.round(pausaUtilMs / 1000),
      slaSolucaoAte: novaSlaSolucao,
      slaRespostaAte: novaSlaResposta,
    });
  }

  retomar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      const { unidadeId, fuso } = await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado } = await this.exigirAcessoChamado(ctx, ator, id);
      if (chamado.status !== StatusChamado.AGUARDANDO_SOLICITANTE) {
        throw new ErroConflito('Chamado não está pausado.');
      }
      const atualizado = await this.retomarInterno(ctx, chamado, unidadeId, fuso, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'helpdesk.chamado.retomar', id);
      return paraDto(atualizado);
    });
  }

  resolver(ator: UsuarioAutenticado, id: Id, _entrada: AcaoChamadoMotivoEntrada, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      const { unidadeId, fuso } = await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado, equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      if (!equipe) throw new ErroProibido();
      if (chamado.status === StatusChamado.ENCERRADO || chamado.status === StatusChamado.CANCELADO) {
        throw new ErroConflito('Chamado já encerrado ou cancelado.');
      }
      const agora = this.d.relogio.agora();
      const base = chamado.status === StatusChamado.AGUARDANDO_SOLICITANTE ? await this.retomarInterno(ctx, chamado, unidadeId, fuso, agora) : chamado;
      const atualizado = await this.d.repo.atualizarChamado(ctx, id, {
        status: StatusChamado.RESOLVIDO,
        resolvidoEm: agora,
        primeiraRespostaEm: base.primeiraRespostaEm ?? agora,
      });
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.HLP,
        tipo: 'helpdesk.chamado.resolvido',
        titulo: `Chamado #${chamado.numero} resolvido`,
        texto: null,
        link: `/helpdesk/chamados/${id}`,
        autorId: ator.usuarioId,
        destinatarios: [chamado.solicitanteId],
      });
      await this.auditar(ctx, meta, 'helpdesk.chamado.resolver', id);
      return paraDto(atualizado);
    });
  }

  /** RN-HLP-02: reabertura permitida em até 7 dias após resolução. */
  reabrir(ator: UsuarioAutenticado, id: Id, _entrada: AcaoChamadoMotivoEntrada, meta: MetadadosRequisicao): Promise<ChamadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado } = await this.exigirAcessoChamado(ctx, ator, id);
      if (chamado.status !== StatusChamado.RESOLVIDO || !chamado.resolvidoEm) {
        throw new ErroConflito('Apenas chamados resolvidos podem ser reabertos.');
      }
      const agora = this.d.relogio.agora();
      const dias = (agora.getTime() - chamado.resolvidoEm.getTime()) / (24 * HORA_MS);
      if (dias > DIAS_LIMITE_REABERTURA) {
        throw new ErroConflito('Prazo de 7 dias para reabertura expirado.');
      }
      const atualizado = await this.d.repo.atualizarChamado(ctx, id, {
        status: StatusChamado.REABERTO,
        resolvidoEm: null,
      });
      await this.auditar(ctx, meta, 'helpdesk.chamado.reabrir', id);
      return paraDto(atualizado);
    });
  }

  listarInteracoes(ator: UsuarioAutenticado, id: Id): Promise<ChamadoInteracaoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      return this.d.repo.listarInteracoes(ctx, id, equipe);
    });
  }

  interagir(ator: UsuarioAutenticado, id: Id, entrada: CriarChamadoInteracaoEntrada, meta: MetadadosRequisicao): Promise<ChamadoInteracaoDto> {
    return this.executar(ator, async (ctx) => {
      const { unidadeId, fuso } = await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado, equipe } = await this.exigirAcessoChamado(ctx, ator, id);
      if (entrada.interna && !equipe) throw new ErroProibido('Notas internas são restritas à equipe.');
      if (chamado.status === StatusChamado.ENCERRADO || chamado.status === StatusChamado.CANCELADO) {
        throw new ErroConflito('Chamado encerrado ou cancelado.');
      }
      const agora = this.d.relogio.agora();
      if (!entrada.interna && chamado.status === StatusChamado.AGUARDANDO_SOLICITANTE && chamado.solicitanteId === ator.usuarioId) {
        await this.retomarInterno(ctx, chamado, unidadeId, fuso, agora);
      } else if (!entrada.interna && equipe && chamado.primeiraRespostaEm === null) {
        await this.d.repo.atualizarChamado(ctx, id, { primeiraRespostaEm: agora });
      }
      const criada = await this.d.repo.criarInteracao(ctx, id, ator.usuarioId, entrada.interna, entrada.mensagem, entrada.anexo_id ?? null);
      await this.auditar(ctx, meta, 'helpdesk.chamado.interagir', id);
      return criada;
    });
  }

  avaliar(ator: UsuarioAutenticado, id: Id, entrada: AvaliarChamadoEntrada, meta: MetadadosRequisicao): Promise<ChamadoAvaliacaoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      const { chamado } = await this.exigirAcessoChamado(ctx, ator, id);
      if (chamado.solicitanteId !== ator.usuarioId) throw new ErroProibido('Apenas o solicitante pode avaliar.');
      if (chamado.status !== StatusChamado.RESOLVIDO && chamado.status !== StatusChamado.ENCERRADO) {
        throw new ErroConflito('Avaliação disponível apenas após resolução.');
      }
      const av = await this.d.repo.salvarAvaliacao(ctx, id, ator.usuarioId, entrada.nota, entrada.comentario ?? null);
      await this.auditar(ctx, meta, 'helpdesk.chamado.avaliar', id);
      return av;
    });
  }

  painel(ator: UsuarioAutenticado): Promise<PainelHelpDeskDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirModuloAtivo(ctx, ator.usuarioId);
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      return this.d.repo.painel(ctx);
    });
  }

  /** RN-HLP-02: job de encerramento após 3 dias úteis sem retorno (fail-closed se HLP desligado). */
  async encerrarResolvidosExpirados(empresaId: Id): Promise<number> {
    return this.d.uow.executar(empresaId, async (ctx) => {
      let ativo = false;
      try {
        ativo = await this.d.flags.moduloAtivo(ctx, ModuloCodigo.HLP, null);
      } catch {
        ativo = false;
      }
      if (!ativo) return 0;

      const agora = this.d.relogio.agora();
      const cal = await this.calendario(ctx, null, FUSO_PADRAO, agora);
      const limiteMs = DIAS_UTEIS_ENCERRAMENTO * HORAS_POR_DIA_UTIL * HORA_MS;
      const resolvidos = await this.d.repo.listarResolvidosParaEncerramento(ctx);
      let encerrados = 0;
      for (const c of resolvidos) {
        if (!c.resolvidoEm) continue;
        if (tempoUtilEntre(c.resolvidoEm, agora, cal) >= limiteMs) {
          await this.d.repo.atualizarChamado(ctx, c.id, { status: StatusChamado.ENCERRADO, encerradoEm: agora });
          encerrados += 1;
        }
      }
      return encerrados;
    });
  }

  async listarPendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      let ativo = false;
      try {
        ativo = await this.d.flags.moduloAtivo(ctx, ModuloCodigo.HLP, null);
      } catch {
        return [];
      }
      if (!ativo) return [];
      const pagina = await this.d.repo.listarChamados(
        ctx,
        { solicitanteOuAtendenteId: ator.usuarioId, status: StatusChamado.AGUARDANDO_SOLICITANTE },
        { pagina: 1, por_pagina: 10 },
      );
      return pagina.itens.map((c) => ({
        tipo: TipoPendencia.HELP_DESK,
        id: c.id,
        titulo: `Chamado #${c.numero}: ${c.titulo}`,
        prazo: c.slaSolucaoAte.toISOString(),
        link: `/helpdesk/chamados/${c.id}`,
      }));
    });
  }
}

export function provedorPendenciasHelpDesk(servico: ServicoHelpDesk): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.HLP,
    listar: (ator) => servico.listarPendencias(ator),
  };
}

export function agendamentoEncerramentoHelpDesk(
  servico: ServicoHelpDesk,
  logger: LoggerWorker,
): Agendamento {
  return {
    nome: 'helpdesk.encerrar_resolvidos',
    intervaloMs: 60 * 60_000,
    async executar(ctx) {
      const qtd = await servico.encerrarResolvidosExpirados(ctx.empresaId).catch(() => 0);
      if (qtd > 0) logger.info({ empresaId: ctx.empresaId, encerrados: qtd }, 'Chamados resolvidos encerrados automaticamente');
    },
  };
}
