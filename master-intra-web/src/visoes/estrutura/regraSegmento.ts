import { regraSegmentoSchema, type CampoRegraSegmento, type CondicaoRegra, type RegraSegmento } from '@master-intra/contratos';

/** Condição em edição na tela: todos os campos presentes, convertidos para o contrato ao salvar. */
export interface CondicaoEditavel {
  campo: CampoRegraSegmento;
  ids: number[];
  ultimos_dias: number | null;
  desde: string | null;
  ate: string | null;
}

export function novaCondicao(campo: CampoRegraSegmento = 'UNIDADE'): CondicaoEditavel {
  return { campo, ids: [], ultimos_dias: null, desde: null, ate: null };
}

export function deRegra(regra: RegraSegmento | null): CondicaoEditavel[] {
  if (!regra) return [novaCondicao()];
  return regra.condicoes.map((c) =>
    c.campo === 'ADMISSAO'
      ? { campo: c.campo, ids: [], ultimos_dias: c.ultimos_dias ?? null, desde: c.desde ?? null, ate: c.ate ?? null }
      : { campo: c.campo, ids: [...c.ids], ultimos_dias: null, desde: null, ate: null },
  );
}

function paraCondicao(c: CondicaoEditavel): CondicaoRegra {
  if (c.campo === 'ADMISSAO') {
    return {
      campo: 'ADMISSAO',
      ...(c.ultimos_dias !== null ? { ultimos_dias: c.ultimos_dias } : {}),
      ...(c.desde ? { desde: c.desde } : {}),
      ...(c.ate ? { ate: c.ate } : {}),
    };
  }
  return { campo: c.campo, ids: [...c.ids] };
}

/** Converte e valida contra o contrato; `null` quando algum critério está incompleto (RF-EST-06). */
export function paraRegra(condicoes: readonly CondicaoEditavel[]): RegraSegmento | null {
  const r = regraSegmentoSchema.safeParse({ condicoes: condicoes.map(paraCondicao) });
  return r.success ? r.data : null;
}
