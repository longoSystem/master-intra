import type { Id, RegraSegmento, CondicaoRegra } from '@master-intra/contratos';

/** Atributos de um usuário relevantes para segmentos por regra (RF-EST-07). */
export interface UsuarioSegmentavel {
  id: Id;
  nome: string;
  email: string;
  unidadeId: Id | null;
  departamentoId: Id | null;
  cargoId: Id | null;
  admissao: Date | null;
  perfilIds: readonly Id[];
}

const DIA_MS = 86_400_000;

function atende(condicao: CondicaoRegra, u: UsuarioSegmentavel, agora: Date): boolean {
  switch (condicao.campo) {
    case 'UNIDADE':
      return u.unidadeId !== null && condicao.ids.includes(u.unidadeId);
    case 'DEPARTAMENTO':
      return u.departamentoId !== null && condicao.ids.includes(u.departamentoId);
    case 'CARGO':
      return u.cargoId !== null && condicao.ids.includes(u.cargoId);
    case 'PERFIL':
      return u.perfilIds.some((p) => condicao.ids.includes(p));
    case 'ADMISSAO': {
      if (u.admissao === null) return false;
      const admissao = u.admissao.toISOString().slice(0, 10);
      if (condicao.desde !== undefined && admissao < condicao.desde) return false;
      if (condicao.ate !== undefined && admissao > condicao.ate) return false;
      if (condicao.ultimos_dias !== undefined && agora.getTime() - u.admissao.getTime() > condicao.ultimos_dias * DIA_MS) return false;
      return true;
    }
  }
}

/** Avaliador tipado: E entre condições, OU entre os ids de cada condição. */
export function avaliarRegra(regra: RegraSegmento, usuario: UsuarioSegmentavel, agora: Date): boolean {
  return regra.condicoes.every((c) => atende(c, usuario, agora));
}
