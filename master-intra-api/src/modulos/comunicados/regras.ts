import {
  OrigemDestinatario,
  PapelDestinatario,
  StatusComunicado,
  StatusExibicaoComunicado,
  type Id,
  type SelecaoDestinatarios,
} from '@master-intra/contratos';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ComunicadoRegistro, NovoDestinatario } from './ports.js';

/** Tamanho do lote de INSERT de destinatários (meta: 10 mil em ≤ 10 min). */
export const LOTE_INSERCAO_DESTINATARIOS = 1000;
/** Tamanho do lote de notificações enfileiradas por tarefa. */
export const LOTE_NOTIFICACAO = 500;

/** Resposta após o limite de retorno é aceita, mas marcada fora do prazo (decisão 13.6). */
export function foraDoPrazo(c: Pick<ComunicadoRegistro, 'limiteRetorno'>, agora: Date): boolean {
  return c.limiteRetorno !== null && agora.getTime() > c.limiteRetorno.getTime();
}

/** Na tela, um comunicado em andamento com limite vencido aparece como concluído. */
export function statusExibicao(c: Pick<ComunicadoRegistro, 'status' | 'limiteRetorno'>, agora: Date): StatusExibicaoComunicado {
  if (c.status === StatusComunicado.EM_ANDAMENTO && foraDoPrazo(c, agora)) return StatusExibicaoComunicado.CONCLUIDO;
  return c.status;
}

const PRIORIDADE: Readonly<Record<PapelDestinatario, number>> = {
  RESPONSAVEL: 3,
  COPIA: 2,
  COPIA_OCULTA: 1,
};

/**
 * Expande a seleção no momento do ENVIO (snapshot — decisão 13.6). Considera apenas usuários
 * ativos (`perfis`). Quem aparece em mais de um grupo fica com o papel mais forte
 * (responsável > cópia > cópia oculta).
 */
export function resolverDestinatarios(selecao: SelecaoDestinatarios, perfis: readonly PerfilVisibilidade[]): NovoDestinatario[] {
  const ativos = new Map(perfis.map((p) => [p.usuarioId, p]));
  const escolhidos = new Map<Id, NovoDestinatario>();
  const incluir = (novo: NovoDestinatario): void => {
    if (!ativos.has(novo.usuarioId)) return;
    const atual = escolhidos.get(novo.usuarioId);
    if (!atual || PRIORIDADE[novo.papel] > PRIORIDADE[atual.papel]) escolhidos.set(novo.usuarioId, novo);
  };
  const individual = (usuarioId: Id, papel: PapelDestinatario): NovoDestinatario => ({
    usuarioId,
    papel,
    oculto: papel === PapelDestinatario.COPIA_OCULTA,
    origem: OrigemDestinatario.INDIVIDUAL,
    origemId: null,
  });

  for (const id of selecao.copias_ocultas) incluir(individual(id, PapelDestinatario.COPIA_OCULTA));
  for (const p of perfis) {
    const copia = (origem: OrigemDestinatario, origemId: Id): void =>
      incluir({ usuarioId: p.usuarioId, papel: PapelDestinatario.COPIA, oculto: false, origem, origemId });
    const seg = p.segmentoIds.find((s) => selecao.segmentos.includes(s));
    if (seg !== undefined) copia(OrigemDestinatario.SEGMENTO, seg);
    else if (p.departamentoId !== null && selecao.departamentos.includes(p.departamentoId)) copia(OrigemDestinatario.DEPARTAMENTO, p.departamentoId);
    else if (p.unidadeId !== null && selecao.unidades.includes(p.unidadeId)) copia(OrigemDestinatario.UNIDADE, p.unidadeId);
    else if (p.cargoId !== null && selecao.cargos.includes(p.cargoId)) copia(OrigemDestinatario.CARGO, p.cargoId);
  }
  for (const id of selecao.copias) incluir(individual(id, PapelDestinatario.COPIA));
  for (const id of selecao.responsaveis) incluir(individual(id, PapelDestinatario.RESPONSAVEL));
  return [...escolhidos.values()];
}

export function emLotes<T>(itens: readonly T[], tamanho: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** Texto puro a partir do HTML já sanitizado (PDF de evidência). */
export function textoDeHtml(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-4]|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
