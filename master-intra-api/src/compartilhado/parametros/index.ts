import {
  avisosObrigatoriosSchema,
  CategoriaGuarda,
  ChaveParametro,
  prazosGuardaSchema,
  type JsonValor,
  type ModuloCodigo,
} from '@master-intra/contratos';
import type { z } from 'zod';
import type { ContextoTransacao } from '../ports/index.js';

/** Port: parâmetros por empresa (`parametros_empresa`, JSON objeto validado por chave). */
export interface RepositorioParametros {
  obter(contexto: ContextoTransacao, chave: ChaveParametro): Promise<JsonValor | null>;
  salvar(contexto: ContextoTransacao, chave: ChaveParametro, valor: { [chave: string]: JsonValor }): Promise<void>;
}

/** Lê e valida um parâmetro; valor ausente ou inválido → `padrao`. */
export async function lerParametro<S extends z.ZodTypeAny>(
  repositorio: RepositorioParametros,
  contexto: ContextoTransacao,
  chave: ChaveParametro,
  schema: S,
  padrao: z.output<S>,
): Promise<z.output<S>> {
  const valor = await repositorio.obter(contexto, chave);
  if (valor === null) return padrao;
  const resultado = schema.safeParse(valor);
  return resultado.success ? resultado.data : padrao;
}

/** Prazos de guarda padrão (dias) quando a empresa não configurou (RF-LGP-07). */
export const PRAZOS_GUARDA_PADRAO: Readonly<Record<CategoriaGuarda, number>> = {
  [CategoriaGuarda.NOTIFICACOES]: 365,
  [CategoriaGuarda.RASCUNHOS]: 180,
  [CategoriaGuarda.ANEXOS_EXCLUIDOS]: 30,
};

export async function prazoGuardaDias(repositorio: RepositorioParametros, contexto: ContextoTransacao, categoria: CategoriaGuarda): Promise<number> {
  const prazos = await lerParametro(repositorio, contexto, ChaveParametro.PRAZOS_GUARDA, prazosGuardaSchema, { itens: [] });
  return prazos.itens.find((i) => i.categoria === categoria)?.dias ?? PRAZOS_GUARDA_PADRAO[categoria];
}

export async function modulosObrigatorios(repositorio: RepositorioParametros, contexto: ContextoTransacao): Promise<ModuloCodigo[]> {
  return (await lerParametro(repositorio, contexto, ChaveParametro.AVISOS_OBRIGATORIOS, avisosObrigatoriosSchema, { modulos: [] })).modulos;
}
