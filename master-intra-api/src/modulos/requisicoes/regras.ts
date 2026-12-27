import {
  AcaoTramite,
  SensibilidadeFluxo,
  SituacaoEtapa,
  StatusRequisicao,
  TipoResponsavelEtapa,
  type Id,
  type ProdutividadeFluxoDto,
  type RequisicaoResumoDto,
} from '@master-intra/contratos';
import type { AcessoRequisicoes, Identidade, Referencia, RequisicaoRegistro, TramiteRegistro } from './ports.js';

const { RASCUNHO, EM_ANDAMENTO, DEVOLVIDA, CONCLUIDA, REPROVADA, CANCELADA } = StatusRequisicao;
export const STATUS_ABERTOS: readonly StatusRequisicao[] = [RASCUNHO, EM_ANDAMENTO, DEVOLVIDA];
const HORA_MS = 3_600_000;

/** Decide a etapa atual em nome próprio ou delegado; o solicitante nunca decide (RN-REQ-02). */
function identidadeDecide(r: RequisicaoRegistro, i: Identidade, agora: Date): boolean {
  if (r.etapaAtual === null || i.usuarioId === r.solicitante.id) return false;
  if (i.fluxoId !== null && i.fluxoId !== r.fluxo.id) return false;
  // Prazo vencido: a decisão também cabe ao gestor do fluxo (RF-REQ-20).
  if (r.fluxo.gestorId === i.usuarioId && r.prazoEm !== null && r.prazoEm <= agora) return true;
  if (r.responsavelAtual) return r.responsavelAtual.id === i.usuarioId;
  if (r.etapaAtual.tipo === TipoResponsavelEtapa.GRUPO) return r.etapaAtual.segmentoId !== null && i.segmentoIds.includes(r.etapaAtual.segmentoId);
  return r.etapaAtual.tipo === TipoResponsavelEtapa.CARGO && r.etapaAtual.cargoId !== null && r.etapaAtual.cargoId === i.cargoId;
}

export function decisor(r: RequisicaoRegistro, acesso: AcessoRequisicoes): Identidade | null {
  if (r.status !== EM_ANDAMENTO || r.solicitante.id === acesso.usuarioId) return null;
  return acesso.identidades.find((i) => identidadeDecide(r, i, acesso.agora)) ?? null;
}

export const sensivel = (r: { fluxo: { sensibilidade: SensibilidadeFluxo } }): boolean => r.fluxo.sensibilidade !== SensibilidadeFluxo.NENHUMA;

/** RN-REQ-04: em fluxo sensível só participantes; o administrador do módulo não basta. */
export function podeVer(r: RequisicaoRegistro, acesso: AcessoRequisicoes, participou: boolean): boolean {
  if (r.solicitante.id === acesso.usuarioId) return true;
  if (r.status === RASCUNHO || r.enviadaEm === null) return false;
  return participou || r.fluxo.gestorId === acesso.usuarioId || (acesso.administra && !sensivel(r)) || decisor(r, acesso) !== null;
}

export const participouDe = (tramites: readonly Pick<TramiteRegistro, 'ator' | 'encaminhadoPara'>[], usuarioId: Id): boolean =>
  tramites.some((t) => t.ator?.id === usuarioId || t.encaminhadoPara?.id === usuarioId);

/** Ações disponíveis ao ator, que já pode ver a requisição. */
export function acoesDe(r: RequisicaoRegistro, acesso: AcessoRequisicoes): AcaoTramite[] {
  const { ENVIAR, REENVIAR, APROVAR, REPROVAR, DEVOLVER, ENCAMINHAR, COMENTAR, CANCELAR, ARQUIVAR } = AcaoTramite;
  const dono = r.solicitante.id === acesso.usuarioId;
  const gere = r.fluxo.gestorId === acesso.usuarioId || (acesso.administra && !sensivel(r));
  const acoes: AcaoTramite[] = [];
  if (r.status === RASCUNHO && dono) acoes.push(ENVIAR);
  if (r.status === DEVOLVIDA && dono) acoes.push(REENVIAR);
  const decide = decisor(r, acesso) !== null;
  if (decide) acoes.push(APROVAR, REPROVAR, DEVOLVER);
  // O gestor redistribui a etapa parada, menos a da própria requisição.
  if (decide || (r.status === EM_ANDAMENTO && gere && !dono)) acoes.push(ENCAMINHAR);
  if (r.status === EM_ANDAMENTO || r.status === DEVOLVIDA) acoes.push(COMENTAR);
  if (STATUS_ABERTOS.includes(r.status) && (dono || gere)) acoes.push(CANCELAR);
  if ((r.status === CONCLUIDA || r.status === REPROVADA || r.status === CANCELADA) && r.enviadaEm !== null && (dono || gere)) acoes.push(ARQUIVAR);
  return acoes;
}

/** Etapa em que a requisição está; quando devolvida, a que a devolveu. */
export function etapaAtiva(r: RequisicaoRegistro, tramites: readonly TramiteRegistro[]): Referencia | null {
  if (r.etapaAtual) return { id: r.etapaAtual.id, nome: r.etapaAtual.nome };
  if (r.status !== DEVOLVIDA) return null;
  return tramites.filter((t) => t.acao === AcaoTramite.DEVOLVER).at(-1)?.etapa ?? null;
}

/** RF-REQ-06. */
export function progressoDe(
  r: RequisicaoRegistro,
  etapas: readonly (Referencia & { ordem: number })[],
  tramites: readonly TramiteRegistro[],
): RequisicaoResumoDto['progresso'] {
  const com = (acao: AcaoTramite) => new Set(tramites.filter((t) => t.acao === acao).map((t) => t.etapa?.id));
  const aprovadas = com(AcaoTramite.APROVAR);
  const reprovadas = com(AcaoTramite.REPROVAR);
  const ativa = etapaAtiva(r, tramites)?.id;
  const alcancada = Math.max(0, ...etapas.filter((e) => e.id === ativa || aprovadas.has(e.id) || reprovadas.has(e.id)).map((e) => e.ordem));
  return etapas.map((e) => {
    let situacao: SituacaoEtapa = SituacaoEtapa.PENDENTE;
    if (reprovadas.has(e.id)) situacao = SituacaoEtapa.REPROVADA;
    else if (aprovadas.has(e.id)) situacao = SituacaoEtapa.CONCLUIDA;
    else if (e.id === ativa) situacao = SituacaoEtapa.ATUAL;
    else if (r.concluidaEm !== null || e.ordem < alcancada) situacao = SituacaoEtapa.PULADA;
    return { id: e.id, nome: e.nome, ordem: e.ordem, situacao };
  });
}

const CAMPO_DECISAO: Partial<Record<AcaoTramite, 'aprovadas' | 'reprovadas' | 'devolvidas' | 'encaminhadas'>> = {
  APROVAR: 'aprovadas',
  REPROVAR: 'reprovadas',
  DEVOLVER: 'devolvidas',
  ENCAMINHAR: 'encaminhadas',
};

/** Decisões por pessoa; o tempo conta desde o trâmite anterior que entregou a etapa (comentário e alerta não contam). */
export function produtividade(tramites: readonly TramiteRegistro[]): ProdutividadeFluxoDto {
  const recebidaEm = new Map<Id, Date>();
  const porPessoa = new Map<Id, ProdutividadeFluxoDto[number] & { horas: number; decisoes: number }>();
  for (const t of tramites) {
    if (t.acao === AcaoTramite.COMENTAR || t.acao === AcaoTramite.ESCALONAR) continue;
    const desde = recebidaEm.get(t.requisicaoId);
    recebidaEm.set(t.requisicaoId, t.criadoEm);
    if (!t.ator || !desde) continue;
    const campo = CAMPO_DECISAO[t.acao];
    if (campo === undefined) continue;
    const p = porPessoa.get(t.ator.id) ?? { responsavel: t.ator, aprovadas: 0, reprovadas: 0, devolvidas: 0, encaminhadas: 0, media_horas_decisao: 0, horas: 0, decisoes: 0 };
    p[campo] += 1;
    p.horas += (t.criadoEm.getTime() - desde.getTime()) / HORA_MS;
    p.decisoes += 1;
    porPessoa.set(t.ator.id, p);
  }
  return [...porPessoa.values()]
    .sort((a, b) => b.decisoes - a.decisoes)
    .map(({ horas, decisoes, ...p }) => ({ ...p, media_horas_decisao: arredondar(horas / decisoes) }));
}

export const arredondar = (n: number): number => Math.round(n * 100) / 100;
export const horasEntre = (de: Date, ate: Date): number => (ate.getTime() - de.getTime()) / HORA_MS;
