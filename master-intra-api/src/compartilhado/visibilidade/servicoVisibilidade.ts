import { CriterioVisibilidade, Visibilidade, type Id, type RegraVisibilidade } from '@master-intra/contratos';
import type { ContextoTransacao } from '../ports/index.js';

/**
 * RN-GER-02: E entre tipos de critério diferentes, OU entre valores do mesmo tipo.
 * Recebe, por critério, se o sujeito atende a pelo menos um dos valores.
 */
export function combinarCriterios<T extends string>(avaliacoes: readonly { tipo: T; atende: boolean }[]): boolean {
  const porTipo = new Map<T, boolean>();
  for (const { tipo, atende } of avaliacoes) porTipo.set(tipo, (porTipo.get(tipo) ?? false) || atende);
  return [...porTipo.values()].every(Boolean);
}

/** Atributos do usuário relevantes para a visibilidade de conteúdos. */
export interface PerfilVisibilidade {
  usuarioId: Id;
  unidadeId: Id | null;
  departamentoId: Id | null;
  cargoId: Id | null;
  segmentoIds: readonly Id[];
}

function valorDoCriterio(perfil: PerfilVisibilidade, criterio: CriterioVisibilidade): readonly Id[] {
  switch (criterio) {
    case CriterioVisibilidade.UNIDADE:
      return perfil.unidadeId === null ? [] : [perfil.unidadeId];
    case CriterioVisibilidade.DEPARTAMENTO:
      return perfil.departamentoId === null ? [] : [perfil.departamentoId];
    case CriterioVisibilidade.CARGO:
      return perfil.cargoId === null ? [] : [perfil.cargoId];
    case CriterioVisibilidade.SEGMENTO:
      return perfil.segmentoIds;
  }
}

/** Serviço de visibilidade (RN-GER-02) usado pelas listagens. Puro e sem I/O. */
export class ServicoVisibilidade {
  visivel(regra: RegraVisibilidade, perfil: PerfilVisibilidade, opcoes: { autorId?: Id | null } = {}): boolean {
    if (opcoes.autorId !== undefined && opcoes.autorId === perfil.usuarioId) return true;
    if (regra.visibilidade === Visibilidade.PUBLICO && regra.criterios.length === 0) return true;
    if (regra.criterios.length === 0) return false;
    return combinarCriterios(
      regra.criterios.map((c) => {
        const valores = valorDoCriterio(perfil, c.criterio);
        return { tipo: c.criterio, atende: c.ids.some((id) => valores.includes(id)) };
      }),
    );
  }

  filtrar<T>(itens: readonly T[], regraDe: (item: T) => RegraVisibilidade, perfil: PerfilVisibilidade): T[] {
    return itens.filter((item) => this.visivel(regraDe(item), perfil));
  }
}

/** Port: atributos de visibilidade dos usuários (unidade, departamento, cargo e segmentos efetivos). */
export interface FontePerfilVisibilidade {
  /** Perfil do usuário; `null` se não existir/inativo na empresa do contexto. */
  perfil(contexto: ContextoTransacao, usuarioId: Id): Promise<PerfilVisibilidade | null>;
  /** Perfis dos usuários ATIVOS (opcionalmente restritos a `usuarioIds`). */
  perfis(contexto: ContextoTransacao, usuarioIds?: readonly Id[]): Promise<PerfilVisibilidade[]>;
}

/**
 * Destinatários que podem abrir um conteúdo (feed, notificações): mesma regra de `visivel`.
 * O autor só é incluído se a regra o alcançar (o Notificador o remove — RN-NOT-01).
 */
export function destinatariosVisiveis(
  servico: ServicoVisibilidade,
  regra: RegraVisibilidade,
  perfis: readonly PerfilVisibilidade[],
): Id[] {
  return perfis.filter((p) => servico.visivel(regra, p)).map((p) => p.usuarioId);
}
