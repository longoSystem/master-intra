import type { PaginacaoEntrada } from '@master-intra/contratos';
import { ErroValidacao } from '../erros/index.js';

export type Direcao = 'asc' | 'desc';

/** Filtro de listagem já validado (paginação + ordenação por coluna permitida). */
export interface FiltroListagem<C extends string> extends PaginacaoEntrada {
  ordenarPor: C;
  direcao: Direcao;
  busca?: string | undefined;
  incluirInativos: boolean;
}

export interface PaginaRegistros<T> {
  itens: T[];
  total: number;
}

/** RF-GER-07: só aceita colunas de ordenação explicitamente permitidas. */
export function resolverOrdenacao<C extends string>(valor: string | undefined, permitidos: readonly C[], padrao: C): C {
  if (valor === undefined) return padrao;
  const encontrado = permitidos.find((p) => p === valor);
  if (encontrado === undefined) {
    throw new ErroValidacao(undefined, { ordenar_por: [`Use um de: ${permitidos.join(', ')}`] });
  }
  return encontrado;
}

export function deslocamento(filtro: PaginacaoEntrada): number {
  return (filtro.pagina - 1) * filtro.por_pagina;
}

/** Converte Date (coluna DATE) em 'AAAA-MM-DD' sem deslocamento de fuso. */
export function dataIso(valor: Date | null): string | null {
  return valor === null ? null : valor.toISOString().slice(0, 10);
}

/** Converte 'AAAA-MM-DD' em Date UTC (coluna DATE). */
export function paraData(valor: string): Date {
  const data = new Date(`${valor}T00:00:00.000Z`);
  if (Number.isNaN(data.getTime())) throw new ErroValidacao('Data inválida.');
  return data;
}

/** Converte a query de listagem (paginação + ordenação + busca) num filtro validado. */
export function filtroDe<C extends string>(
  query: PaginacaoEntrada & { ordenar_por?: string | undefined; direcao: Direcao; busca?: string | undefined; incluir_inativos?: boolean },
  permitidos: readonly C[],
  padrao: C,
): FiltroListagem<C> {
  return {
    pagina: query.pagina,
    por_pagina: query.por_pagina,
    ordenarPor: resolverOrdenacao(query.ordenar_por, permitidos, padrao),
    direcao: query.direcao,
    busca: query.busca,
    incluirInativos: query.incluir_inativos ?? false,
  };
}
