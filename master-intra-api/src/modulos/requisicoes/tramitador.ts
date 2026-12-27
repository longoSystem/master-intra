import {
  AcaoTramite,
  ModuloCodigo,
  StatusRequisicao,
  TipoResponsavelEtapa,
  type EtapaFluxoDto,
  type Id,
} from '@master-intra/contratos';
import type { ContextoTransacao, Notificador } from '../../compartilhado/ports/index.js';
import type { FontePerfilVisibilidade, PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { criarCalendario, somarHorasUteis, somarTempoUtil, tempoUtilEntre, type CalendarioUtil } from './calendario.js';
import type { AlteracaoRequisicao, FonteFeriados, RepositorioRequisicoes, RequisicaoRegistro } from './ports.js';
import { sensivel } from './regras.js';

const FUSO_PADRAO = 'America/Sao_Paulo';
export const linkRequisicao = (id: Id): string => `/requisicoes/${id}`;

export interface DependenciasTramitador {
  requisicoes: RepositorioRequisicoes;
  perfis: FontePerfilVisibilidade;
  feriados: FonteFeriados;
  notificador: Notificador;
}

interface Destino {
  /** Nulo = qualquer integrante do grupo ou cargo da etapa. */
  responsavelId: Id | null;
  /** A etapa caiu no gestor (ou, se ele for o solicitante, no superior) por falta de responsável. */
  desviado: boolean;
}

/** Entrega da etapa ao responsável, prazos e avisos. Não decide quem pode agir. */
export class Tramitador {
  constructor(private readonly d: DependenciasTramitador) {}

  /** RN-REQ-05: calendário da unidade do solicitante. */
  async calendario(ctx: ContextoTransacao, solicitanteId: Id, agora: Date): Promise<CalendarioUtil> {
    const s = await this.d.requisicoes.solicitante(ctx, solicitanteId);
    return criarCalendario(s?.fuso ?? FUSO_PADRAO, await this.d.feriados.listarFeriados(ctx, s?.unidadeId ?? null), agora);
  }

  /** Coloca a requisição na etapa, com responsável e prazo novos, e avisa quem decide. */
  async entregar(ctx: ContextoTransacao, r: RequisicaoRegistro, etapa: EtapaFluxoDto, autorId: Id, agora: Date): Promise<void> {
    const prazoEm = etapa.prazo_horas_uteis === null ? null : somarHorasUteis(agora, etapa.prazo_horas_uteis, await this.calendario(ctx, r.solicitante.id, agora));
    await this.ativar(ctx, r, etapa, autorId, agora, await this.destino(ctx, r, etapa), { prazoEm, ...(r.enviadaEm === null ? { enviadaEm: agora } : {}) });
  }

  /** Reenvio após devolução: mesma etapa e mesmo responsável, com o tempo útil que restava (RN-REQ-03). */
  async retomar(ctx: ContextoTransacao, r: RequisicaoRegistro, etapa: EtapaFluxoDto, autorId: Id, agora: Date): Promise<void> {
    let prazoEm: Date | null = null;
    if (r.prazoEm !== null && r.pausadoEm !== null) {
      const cal = await this.calendario(ctx, r.solicitante.id, agora);
      prazoEm = somarTempoUtil(agora, tempoUtilEntre(r.pausadoEm, r.prazoEm, cal), cal);
    }
    const anterior = r.responsavelAtual?.id ?? null;
    const mantem = anterior !== null && anterior !== r.solicitante.id && (await this.d.perfis.perfil(ctx, anterior)) !== null;
    const destino = mantem ? { responsavelId: anterior, desviado: false } : await this.destino(ctx, r, etapa);
    await this.ativar(ctx, r, etapa, autorId, agora, destino, { prazoEm, pausadoEm: null });
  }

  private async ativar(ctx: ContextoTransacao, r: RequisicaoRegistro, etapa: EtapaFluxoDto, autorId: Id, agora: Date, destino: Destino, extra: AlteracaoRequisicao): Promise<void> {
    const { responsavelId, desviado } = destino;
    await this.d.requisicoes.atualizar(ctx, r.id, {
      ...extra,
      status: StatusRequisicao.EM_ANDAMENTO,
      etapaAtualId: etapa.id,
      responsavelAtualId: responsavelId,
      ultimaMovimentacaoEm: agora,
    });
    if (desviado && responsavelId !== null) {
      await this.d.requisicoes.registrarTramite(ctx, {
        requisicaoId: r.id,
        etapaId: etapa.id,
        acao: AcaoTramite.ENCAMINHAR,
        atorId: null,
        encaminhadoParaId: responsavelId,
        justificativa: 'Etapa sem responsável disponível: encaminhada ao gestor do fluxo.',
        criadoEm: agora,
      });
    }
    await this.avisarResponsaveis(ctx, r.id, autorId, desviado ? 'requisicao.sem_responsavel' : 'requisicao.para_decidir', agora);
  }

  private async destino(ctx: ContextoTransacao, r: RequisicaoRegistro, etapa: EtapaFluxoDto): Promise<Destino> {
    const superiorId = (await this.d.requisicoes.solicitante(ctx, r.solicitante.id))?.superiorId ?? null;
    const disponivel = async (id: Id | null): Promise<boolean> => id !== null && id !== r.solicitante.id && (await this.d.perfis.perfil(ctx, id)) !== null;
    if (etapa.tipo_responsavel === TipoResponsavelEtapa.GRUPO || etapa.tipo_responsavel === TipoResponsavelEtapa.CARGO) {
      const alvo = etapa.responsavel?.id ?? null;
      const integrantes = (await this.d.perfis.perfis(ctx)).filter((p) => integra(p, etapa.tipo_responsavel, alvo) && p.usuarioId !== r.solicitante.id);
      if (integrantes.length > 0) return { responsavelId: null, desviado: false };
    } else {
      const id = etapa.tipo_responsavel === TipoResponsavelEtapa.SUPERIOR ? superiorId : (etapa.responsavel?.id ?? null);
      if (await disponivel(id)) return { responsavelId: id, desviado: false };
    }
    // RN-REQ-06; se o gestor for o próprio solicitante (RN-REQ-02), vai para o superior dele.
    const substituto = !(await disponivel(r.fluxo.gestorId)) && (await disponivel(superiorId)) ? superiorId : r.fluxo.gestorId;
    return { responsavelId: substituto, desviado: true };
  }

  /** Quem pode decidir a etapa atual, com os delegados vigentes; nunca o solicitante. */
  async responsaveis(ctx: ContextoTransacao, r: RequisicaoRegistro, agora: Date): Promise<Id[]> {
    const etapa = r.etapaAtual;
    if (!etapa) return [];
    const titulares = r.responsavelAtual
      ? [r.responsavelAtual.id]
      : (await this.d.perfis.perfis(ctx)).filter((p) => integra(p, etapa.tipo, etapa.segmentoId ?? etapa.cargoId)).map((p) => p.usuarioId);
    const delegados = (await this.d.requisicoes.delegacoesVigentes(ctx, { deleganteIds: titulares }, agora))
      .filter((d) => d.fluxo === null || d.fluxo.id === r.fluxo.id)
      .map((d) => d.delegado.id);
    return [...new Set([...titulares, ...delegados])].filter((id) => id !== r.solicitante.id);
  }

  async avisarResponsaveis(ctx: ContextoTransacao, id: Id, autorId: Id, tipo: string, agora: Date): Promise<void> {
    const r = await this.d.requisicoes.buscar(ctx, id);
    if (!r) return;
    const texto =
      tipo === 'requisicao.sem_responsavel'
        ? 'A etapa não tem responsável disponível e foi encaminhada a você.'
        : `A etapa "${r.etapaAtual?.nome ?? ''}" aguarda a sua decisão.`;
    await this.avisar(ctx, r, { tipo, texto, autorId, destinatarios: await this.responsaveis(ctx, r, agora) });
  }

  async avisar(ctx: ContextoTransacao, r: RequisicaoRegistro, aviso: { tipo: string; texto: string; autorId: Id | null; destinatarios: readonly Id[] }): Promise<void> {
    if (aviso.destinatarios.length === 0) return;
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.REQ,
      tipo: aviso.tipo,
      titulo: rotulo(r),
      texto: aviso.texto,
      link: linkRequisicao(r.id),
      autorId: aviso.autorId,
      destinatarios: aviso.destinatarios,
      chaveAgrupamento: `${aviso.tipo}:${r.id}`,
    });
  }
}

/** Em fluxo sensível o título não sai do módulo (RN-REQ-04). */
export const rotulo = (r: RequisicaoRegistro): string => (sensivel(r) ? `Requisição nº ${r.numero}` : `Requisição nº ${r.numero}: ${r.titulo}`).slice(0, 200);

function integra(p: PerfilVisibilidade, tipo: TipoResponsavelEtapa, alvo: Id | null): boolean {
  if (alvo === null) return false;
  if (tipo === TipoResponsavelEtapa.GRUPO) return p.segmentoIds.includes(alvo);
  return tipo === TipoResponsavelEtapa.CARGO && p.cargoId === alvo;
}
