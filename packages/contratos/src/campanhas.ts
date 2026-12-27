/**
 * Contratos HTTP da Fase 2 — Campanhas automáticas (CPA).
 * JSON em snake_case; datas ISO 8601 UTC; horário em minutos desde 00:00 (fuso da empresa).
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusExecucaoAutomacao, StatusPublicacaoPrevista, TipoAutomacaoPublicacao } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

/** Variáveis aceitas nos modelos, escritas como `{{nome}}` (RF-CPA-05). */
export const VariavelModelo = {
  NOME: 'nome',
  FOTO: 'foto',
  CARGO: 'cargo',
  CARGO_ANTERIOR: 'cargo_anterior',
  DEPARTAMENTO: 'departamento',
  UNIDADE: 'unidade',
  ANOS: 'anos',
  CAMPANHA: 'campanha',
} as const;
export type VariavelModelo = ValorDe<typeof VariavelModelo>;

const VARIAVEIS_PESSOA = [VariavelModelo.NOME, VariavelModelo.FOTO, VariavelModelo.CARGO, VariavelModelo.DEPARTAMENTO, VariavelModelo.UNIDADE] as const;
export const VARIAVEIS_POR_TIPO: Readonly<Record<TipoAutomacaoPublicacao, readonly VariavelModelo[]>> = {
  BOAS_VINDAS: VARIAVEIS_PESSOA,
  MUDANCA_FUNCAO: [...VARIAVEIS_PESSOA, VariavelModelo.CARGO_ANTERIOR],
  TEMPO_CASA: [...VARIAVEIS_PESSOA, VariavelModelo.ANOS],
  CALENDARIO: [VariavelModelo.CAMPANHA],
};

/** Marcadores `{{x}}` do modelo que o tipo de automação não conhece. */
export function variaveisDesconhecidas(tipo: TipoAutomacaoPublicacao, modelo: string): string[] {
  const permitidas = new Set<string>(VARIAVEIS_POR_TIPO[tipo]);
  return [...new Set([...modelo.matchAll(/\{\{([^{}]*)\}\}/g)].map((m) => (m[1] ?? '').trim()))].filter((v) => !permitidas.has(v));
}

const tipo = z.enum(valoresEnum(TipoAutomacaoPublicacao));
const horario = z.number().int().min(0).max(1439);

export const salvarAutomacaoEntradaSchema = z
  .object({
    tipo,
    nome: z.string().trim().min(3).max(150),
    regra: regraVisibilidadeSchema,
    horario_minutos: horario.default(540),
    /** Só TEMPO_CASA; vazio = todos os anos completos. */
    marcos_anos: z.array(z.number().int().min(1).max(70)).max(70).default([]),
    modelo_titulo: z.string().trim().min(1).max(200),
    modelo_html: z.string().trim().min(1).max(5000),
  })
  .strict()
  .superRefine((v, ctx) => {
    for (const campo of ['modelo_titulo', 'modelo_html'] as const) {
      const invalidas = variaveisDesconhecidas(v.tipo, v[campo]);
      if (invalidas.length > 0) ctx.addIssue({ code: 'custom', path: [campo], message: `Variáveis não aceitas: ${invalidas.join(', ')}` });
    }
    if (v.tipo !== TipoAutomacaoPublicacao.TEMPO_CASA && v.marcos_anos.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['marcos_anos'], message: 'Só se aplica a tempo de casa' });
    }
  });
export type SalvarAutomacaoEntrada = z.infer<typeof salvarAutomacaoEntradaSchema>;

export const automacaoSchema = z.object({
  id: idSchema,
  tipo,
  nome: z.string(),
  ativa: z.boolean(),
  regra: regraVisibilidadeSchema,
  horario_minutos: z.number().int(),
  marcos_anos: z.array(z.number().int()),
  modelo_titulo: z.string(),
  modelo_html: z.string(),
  variaveis: z.array(z.enum(valoresEnum(VariavelModelo))),
});
export type AutomacaoDto = z.infer<typeof automacaoSchema>;

export const ativacaoEntradaSchema = z.object({ ativa: z.boolean() }).strict();
export type AtivacaoEntrada = z.infer<typeof ativacaoEntradaSchema>;

/** RF-CPA-07: prévia com um colaborador ou uma campanha do calendário. */
export const previaAutomacaoEntradaSchema = z.object({ usuario_id: idSchema.optional(), campanha_id: idSchema.optional() }).strict();
export type PreviaAutomacaoEntrada = z.infer<typeof previaAutomacaoEntradaSchema>;
export const previaAutomacaoSchema = z.object({
  titulo: z.string(),
  texto: z.string(),
  com_foto: z.boolean(),
  publicaria: z.boolean(),
  motivo: z.string().nullable(),
});
export type PreviaAutomacaoDto = z.infer<typeof previaAutomacaoSchema>;

// ------------------------------------------------------------------ calendário anual
/** Fevereiro aceita 29: em ano comum vale o último dia do mês. */
const diaValido = (dia: number, mes: number): boolean => dia <= new Date(Date.UTC(2024, mes, 0)).getUTCDate();

export const salvarCampanhaCalendarioEntradaSchema = z
  .object({
    nome: z.string().trim().min(3).max(150),
    descricao: z.string().trim().max(1000).nullable().default(null),
    cor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use o formato #RRGGBB'),
    dia_inicio: z.number().int().min(1).max(31),
    mes_inicio: z.number().int().min(1).max(12),
    dia_fim: z.number().int().min(1).max(31),
    mes_fim: z.number().int().min(1).max(12),
    automacao_id: idSchema.nullable().default(null),
    modelo_titulo: z.string().trim().min(1).max(200).nullable().default(null),
    modelo_html: z.string().trim().min(1).max(5000).nullable().default(null),
    ativa: z.boolean().default(false),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!diaValido(v.dia_inicio, v.mes_inicio)) ctx.addIssue({ code: 'custom', path: ['dia_inicio'], message: 'Dia inexistente no mês' });
    if (!diaValido(v.dia_fim, v.mes_fim)) ctx.addIssue({ code: 'custom', path: ['dia_fim'], message: 'Dia inexistente no mês' });
    if (v.ativa && v.automacao_id === null) ctx.addIssue({ code: 'custom', path: ['automacao_id'], message: 'Escolha a automação que publicará a campanha' });
    for (const campo of ['modelo_titulo', 'modelo_html'] as const) {
      const invalidas = variaveisDesconhecidas(TipoAutomacaoPublicacao.CALENDARIO, v[campo] ?? '');
      if (invalidas.length > 0) ctx.addIssue({ code: 'custom', path: [campo], message: `Variáveis não aceitas: ${invalidas.join(', ')}` });
    }
  });
export type SalvarCampanhaCalendarioEntrada = z.infer<typeof salvarCampanhaCalendarioEntradaSchema>;

export const campanhaCalendarioSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  cor: z.string(),
  dia_inicio: z.number().int(),
  mes_inicio: z.number().int(),
  dia_fim: z.number().int(),
  mes_fim: z.number().int(),
  automacao_id: idSchema.nullable(),
  modelo_titulo: z.string().nullable(),
  modelo_html: z.string().nullable(),
  ativa: z.boolean(),
});
export type CampanhaCalendarioDto = z.infer<typeof campanhaCalendarioSchema>;

/** Campanha pronta do catálogo do sistema (RF-CPA-03). */
export const campanhaProntaSchema = z.object({
  codigo: z.string(),
  nome: z.string(),
  descricao: z.string(),
  cor: z.string(),
  dia_inicio: z.number().int(),
  mes_inicio: z.number().int(),
  dia_fim: z.number().int(),
  mes_fim: z.number().int(),
  modelo_titulo: z.string(),
  modelo_html: z.string(),
  adotada: z.boolean(),
});
export type CampanhaProntaDto = z.infer<typeof campanhaProntaSchema>;
export const adotarCampanhasEntradaSchema = z
  .object({ codigos: z.array(z.string().max(40)).min(1).max(50), automacao_id: idSchema.nullable().default(null) })
  .strict();
export type AdotarCampanhasEntrada = z.infer<typeof adotarCampanhasEntradaSchema>;

// ------------------------------------------------------------------ previstas e histórico
export const listarPrevistasQuerySchema = paginacaoEntradaSchema.extend({
  automacao_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusPublicacaoPrevista)).optional(),
});
export type ListarPrevistasQuery = z.infer<typeof listarPrevistasQuerySchema>;
export const publicacaoPrevistaSchema = z.object({
  id: idSchema,
  automacao: referenciaSchema,
  tipo,
  usuario: referenciaSchema.nullable(),
  campanha: referenciaSchema.nullable(),
  prevista_para: dataHoraIsoSchema,
  status: z.enum(valoresEnum(StatusPublicacaoPrevista)),
});
export type PublicacaoPrevistaDto = z.infer<typeof publicacaoPrevistaSchema>;
export const adiarPrevistaEntradaSchema = z.object({ prevista_para: dataHoraIsoSchema }).strict();
export type AdiarPrevistaEntrada = z.infer<typeof adiarPrevistaEntradaSchema>;

export const listarExecucoesQuerySchema = paginacaoEntradaSchema.extend({
  automacao_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusExecucaoAutomacao)).optional(),
});
export type ListarExecucoesQuery = z.infer<typeof listarExecucoesQuerySchema>;
export const execucaoAutomacaoSchema = z.object({
  id: idSchema,
  automacao: referenciaSchema,
  usuario: referenciaSchema.nullable(),
  campanha: referenciaSchema.nullable(),
  chave_periodo: z.string(),
  status: z.enum(valoresEnum(StatusExecucaoAutomacao)),
  conteudo_id: idSchema.nullable(),
  motivo: z.string().nullable(),
  executada_em: dataHoraIsoSchema,
});
export type ExecucaoAutomacaoDto = z.infer<typeof execucaoAutomacaoSchema>;
