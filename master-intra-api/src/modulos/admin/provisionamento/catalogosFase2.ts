import type { ClienteTransacao } from '../../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { Id } from '@master-intra/contratos';

/** Catálogos iniciais da Fase 2, editáveis pela empresa depois do provisionamento. */
export const CATEGORIAS_GALERIA_PADRAO = [
  { tipo: 'FOTO', nome: 'Institucional', icone: 'building-2' },
  { tipo: 'FOTO', nome: 'Confraternizações', icone: 'party-popper' },
  { tipo: 'VIDEO', nome: 'Institucional', icone: 'building-2' },
  { tipo: 'VIDEO', nome: 'Treinamentos', icone: 'graduation-cap' },
] as const;

export const ASSUNTOS_CONHECIMENTO_PADRAO = [
  { nome: 'Pessoas e benefícios', icone: 'heart-handshake' },
  { nome: 'Sistemas e acessos', icone: 'monitor' },
  { nome: 'Processos internos', icone: 'workflow' },
  { nome: 'Segurança e privacidade', icone: 'shield' },
] as const;

export const AREAS_CONHECIMENTO_PADRAO = [
  { nome: 'Desenvolvimento profissional', icone: 'trending-up' },
  { nome: 'Tecnologia', icone: 'cpu' },
  { nome: 'Qualidade', icone: 'badge-check' },
  { nome: 'Saúde e segurança', icone: 'heart-pulse' },
] as const;

export const AREAS_FLUXO_PADRAO = [
  { nome: 'Recursos Humanos', icone: 'users' },
  { nome: 'Tecnologia', icone: 'cpu' },
  { nome: 'Compras', icone: 'shopping-cart' },
  { nome: 'Financeiro', icone: 'wallet' },
] as const;

export const TIPOS_RECURSO_PADRAO = [
  { nome: 'Salas', icone: 'door-open', controla_retirada: false },
  { nome: 'Veículos', icone: 'car', controla_retirada: true },
  { nome: 'Equipamentos', icone: 'laptop', controla_retirada: true },
] as const;

/**
 * Cria os catálogos iniciais da empresa. Requer o contexto RLS da empresa já definido.
 * Só preenche tabela vazia (contando excluídos): o que o administrador mudou não volta.
 */
export async function semearCatalogosFase2(tx: ClienteTransacao, empresaId: Id): Promise<void> {
  const linhas = <T extends object>(itens: readonly T[]) =>
    itens.map((item, indice) => ({ empresa_id: empresaId, ordem: (indice + 1) * 10, ...item }));

  if ((await tx.categoriaGaleria.count()) === 0) await tx.categoriaGaleria.createMany({ data: linhas(CATEGORIAS_GALERIA_PADRAO) });
  if ((await tx.assuntoConhecimento.count()) === 0) await tx.assuntoConhecimento.createMany({ data: linhas(ASSUNTOS_CONHECIMENTO_PADRAO) });
  if ((await tx.areaConhecimento.count()) === 0) await tx.areaConhecimento.createMany({ data: linhas(AREAS_CONHECIMENTO_PADRAO) });
  if ((await tx.areaFluxo.count()) === 0) await tx.areaFluxo.createMany({ data: linhas(AREAS_FLUXO_PADRAO) });
  if ((await tx.tipoRecurso.count()) === 0) await tx.tipoRecurso.createMany({ data: linhas(TIPOS_RECURSO_PADRAO) });
}
