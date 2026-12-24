import { z } from 'zod';
import { CriterioVisibilidade, Visibilidade, valoresEnum } from './enums.js';

/** ID inteiro positivo (`id serial4` — LAC-15). */
export const idSchema = z.coerce.number().int().positive();
export type Id = z.infer<typeof idSchema>;

/** Data/hora ISO 8601 em UTC (RN-GER-04). */
export const dataHoraIsoSchema = z.string().datetime();

/** Somente dígitos (CPF/telefone sem máscara — máscaras só no frontend). */
export const somenteDigitosSchema = z.string().regex(/^\d+$/, 'Informe apenas dígitos');

export const cpfSchema = z
  .string()
  .regex(/^\d{11}$/, 'CPF deve conter 11 dígitos')
  .refine(cpfValido, 'CPF inválido');

export const telefoneSchema = z.string().regex(/^\d{10,13}$/, 'Telefone deve conter de 10 a 13 dígitos');

/** Remove tudo que não for dígito. */
export function limparDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Valida dígitos verificadores de CPF (entrada já limpa). */
export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digitos = cpf.split('').map(Number);
  const calcular = (tamanho: number): number => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += (digitos[i] ?? 0) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return calcular(9) === digitos[9] && calcular(10) === digitos[10];
}

/** Parâmetros de paginação (RF-GER-06). */
export const paginacaoEntradaSchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  por_pagina: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginacaoEntrada = z.infer<typeof paginacaoEntradaSchema>;

export const paginacaoMetaSchema = z.object({
  pagina: z.number().int().min(1),
  por_pagina: z.number().int().min(1),
  total: z.number().int().min(0),
  faixa_inicio: z.number().int().min(0),
  faixa_fim: z.number().int().min(0),
});
export type PaginacaoMeta = z.infer<typeof paginacaoMetaSchema>;

export function calcularPaginacaoMeta(entrada: PaginacaoEntrada, total: number): PaginacaoMeta {
  const faixaInicio = total === 0 ? 0 : (entrada.pagina - 1) * entrada.por_pagina + 1;
  const faixaFim = Math.min(entrada.pagina * entrada.por_pagina, total);
  return {
    pagina: entrada.pagina,
    por_pagina: entrada.por_pagina,
    total,
    faixa_inicio: faixaInicio > total ? 0 : faixaInicio,
    faixa_fim: faixaInicio > total ? 0 : faixaFim,
  };
}

export function respostaPaginadaSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({ itens: z.array(item), paginacao: paginacaoMetaSchema });
}

/** Ordenação (RF-GER-07). */
export const DirecaoOrdenacao = { ASC: 'asc', DESC: 'desc' } as const;
export const ordenacaoSchema = z.object({
  ordenar_por: z.string().regex(/^[a-z][a-z0-9_]*$/).optional(),
  direcao: z.enum(valoresEnum(DirecaoOrdenacao)).default('asc'),
});
export type Ordenacao = z.infer<typeof ordenacaoSchema>;

/** Envelope de erro padrão (RNF-OBS-03). */
export const erroRespostaSchema = z.object({
  codigo: z.string(),
  mensagem: z.string(),
  detalhes: z.record(z.string(), z.array(z.string())).optional(),
  id_requisicao: z.string(),
});
export type ErroResposta = z.infer<typeof erroRespostaSchema>;

/** Regra de visibilidade de conteúdo (público ou segmentado por critérios). */
export const regraVisibilidadeSchema = z.object({
  visibilidade: z.enum(valoresEnum(Visibilidade)),
  criterios: z
    .array(
      z.object({
        criterio: z.enum(valoresEnum(CriterioVisibilidade)),
        ids: z.array(idSchema).min(1),
      }),
    )
    .default([]),
});
export type RegraVisibilidade = z.infer<typeof regraVisibilidadeSchema>;

/** Resposta do endpoint de saúde. */
export const saudeRespostaSchema = z.object({
  status: z.literal('ok'),
  versao: z.string(),
  data_hora: dataHoraIsoSchema,
});
export type SaudeResposta = z.infer<typeof saudeRespostaSchema>;
