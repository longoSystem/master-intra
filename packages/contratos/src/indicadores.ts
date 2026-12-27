/**
 * Contratos HTTP da Fase 2 — Indicadores (IND).
 * Grupos com menos de 5 pessoas saem com `suprimido: true` e valores nulos (RN-IND-01).
 * Percentuais vão de 0 a 100; `atualizado_em` é a hora da última agregação (RN-IND-03).
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema } from './comum.js';
import { filtrosRelatorioSchema } from './definicoesFase2.js';
import { ModuloCodigo, valoresEnum } from './enums.js';
import { FormatoRelatorio, FrequenciaRecorrencia, TipoIndicador } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

/** RN-IND-01 */
export const TAMANHO_MINIMO_GRUPO = 5;
const DIAS_MAXIMOS_PERIODO = 366;

/** RN-IND-02: o gestor recebe só a própria equipe; os demais, o consolidado. */
export const EscopoIndicador = { EQUIPE: 'EQUIPE', CONSOLIDADO: 'CONSOLIDADO' } as const;
export type EscopoIndicador = ValorDe<typeof EscopoIndicador>;
const escopo = z.enum(valoresEnum(EscopoIndicador));

const camposFiltro = {
  unidade_id: idSchema.optional(),
  departamento_id: idSchema.optional(),
  de: z.iso.date().optional(),
  ate: z.iso.date().optional(),
};
const periodoValido = (v: { de?: string | undefined; ate?: string | undefined; unidade_id?: number | undefined; departamento_id?: number | undefined }, ctx: z.RefinementCtx): void => {
  if (v.unidade_id !== undefined && v.departamento_id !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['departamento_id'], message: 'Filtre por unidade ou por departamento' });
  }
  if (v.de === undefined || v.ate === undefined) return;
  if (v.ate < v.de) ctx.addIssue({ code: 'custom', path: ['ate'], message: 'O fim deve ser igual ou posterior ao início' });
  else if (Date.parse(v.ate) - Date.parse(v.de) > DIAS_MAXIMOS_PERIODO * 86_400_000) {
    ctx.addIssue({ code: 'custom', path: ['ate'], message: `O período máximo é de ${DIAS_MAXIMOS_PERIODO} dias` });
  }
};

/** Sem `de`/`ate`: últimos 30 dias. */
export const filtroIndicadoresQuerySchema = z.object(camposFiltro).superRefine(periodoValido);
export type FiltroIndicadoresQuery = z.infer<typeof filtroIndicadoresQuerySchema>;

export const pontoIndicadorSchema = z.object({ data: z.iso.date(), valor: z.number() });
export const indicadorSchema = z.object({
  tipo: z.enum(valoresEnum(TipoIndicador)),
  /** Acessos: soma do período. Demais: valor do último dia agregado. */
  valor: z.number().nullable(),
  tamanho_grupo: z.number().int().nullable(),
  suprimido: z.boolean(),
  serie: z.array(pontoIndicadorSchema),
});
export type IndicadorDto = z.infer<typeof indicadorSchema>;

const cabecalho = { escopo, de: z.iso.date(), ate: z.iso.date(), atualizado_em: dataHoraIsoSchema.nullable() };
export const painelIndicadoresSchema = z.object({ ...cabecalho, indicadores: z.array(indicadorSchema) });
export type PainelIndicadoresDto = z.infer<typeof painelIndicadoresSchema>;

export const AgrupamentoAcessos = { MODULO: 'modulo', UNIDADE: 'unidade', DEPARTAMENTO: 'departamento' } as const;
export type AgrupamentoAcessos = ValorDe<typeof AgrupamentoAcessos>;
export const acessosQuerySchema = z
  .object({ ...camposFiltro, agrupar: z.enum(valoresEnum(AgrupamentoAcessos)).default('modulo') })
  .superRefine(periodoValido);
export type AcessosQuery = z.infer<typeof acessosQuerySchema>;

export const grupoAcessosSchema = z.object({
  id: idSchema.nullable(),
  modulo: z.enum(valoresEnum(ModuloCodigo)).nullable(),
  nome: z.string().nullable(),
  acessos: z.number().nullable(),
  tamanho_grupo: z.number().int().nullable(),
  suprimido: z.boolean(),
});
export type GrupoAcessosDto = z.infer<typeof grupoAcessosSchema>;
export const acessosRespostaSchema = z.object({ ...cabecalho, grupos: z.array(grupoAcessosSchema) });
export type AcessosRespostaDto = z.infer<typeof acessosRespostaSchema>;

/** Pontos de melhoria (RF-IND-02): indicadores abaixo da meta. */
export const engajamentoAreaSchema = z.object({
  departamento: referenciaSchema,
  adesao: z.number().nullable(),
  engajamento: z.number().nullable(),
  alcance_comunicados: z.number().nullable(),
  tamanho_grupo: z.number().int().nullable(),
  suprimido: z.boolean(),
  pontos_melhoria: z.array(z.enum(valoresEnum(TipoIndicador))),
});
export type EngajamentoAreaDto = z.infer<typeof engajamentoAreaSchema>;
export const engajamentoRespostaSchema = z.object({
  escopo,
  meta_percentual: z.number(),
  atualizado_em: dataHoraIsoSchema.nullable(),
  areas: z.array(engajamentoAreaSchema),
});
export type EngajamentoRespostaDto = z.infer<typeof engajamentoRespostaSchema>;

const contagemPrazos = z.object({
  abertas: z.number().int(),
  no_prazo: z.number().int(),
  vencidas: z.number().int(),
  sem_prazo: z.number().int(),
  concluidas_no_periodo: z.number().int(),
});
export type ContagemPrazosDto = z.infer<typeof contagemPrazos>;
export const prazosRespostaSchema = z.object({
  ...cabecalho,
  tamanho_grupo: z.number().int().nullable(),
  suprimido: z.boolean(),
  requisicoes: contagemPrazos.nullable(),
  tarefas: contagemPrazos.nullable(),
});
export type PrazosRespostaDto = z.infer<typeof prazosRespostaSchema>;

/** RF-IND-06: indicadores de perfil, só para quem administra pessoas (RH). */
export const CampoPerfilIndicador = {
  FOTO: 'foto',
  SOBRE: 'sobre',
  TELEFONE: 'telefone',
  NASCIMENTO: 'nascimento',
  CIDADE: 'cidade',
  CURRICULO: 'curriculo',
} as const;
export type CampoPerfilIndicador = ValorDe<typeof CampoPerfilIndicador>;
const distribuicaoSchema = z.object({
  id: idSchema.nullable(),
  nome: z.string().nullable(),
  pessoas: z.number().int().nullable(),
  preenchimento: z.number().nullable(),
  suprimido: z.boolean(),
});
export type DistribuicaoPerfilDto = z.infer<typeof distribuicaoSchema>;
export const perfilRespostaSchema = z.object({
  pessoas: z.number().int().nullable(),
  preenchimento: z.number().nullable(),
  suprimido: z.boolean(),
  campos: z.array(z.object({ campo: z.enum(valoresEnum(CampoPerfilIndicador)), percentual: z.number() })),
  por_unidade: z.array(distribuicaoSchema),
  por_departamento: z.array(distribuicaoSchema),
  atualizado_em: dataHoraIsoSchema,
});
export type PerfilIndicadoresDto = z.infer<typeof perfilRespostaSchema>;

// ------------------------------------------------------------------ exportação e envio agendado
export const exportarIndicadoresQuerySchema = z
  .object({ ...camposFiltro, formato: z.enum(valoresEnum(FormatoRelatorio)).default(FormatoRelatorio.XLSX), tipo: z.enum(valoresEnum(TipoIndicador)).optional() })
  .superRefine(periodoValido);
export type ExportarIndicadoresQuery = z.infer<typeof exportarIndicadoresQuerySchema>;

export const salvarRelatorioEntradaSchema = z
  .object({
    nome: z.string().trim().min(3).max(150),
    tipo: z.enum(valoresEnum(TipoIndicador)),
    filtros: filtrosRelatorioSchema.default({}),
    formato: z.enum(valoresEnum(FormatoRelatorio)).default(FormatoRelatorio.PDF),
    frequencia: z.enum(valoresEnum(FrequenciaRecorrencia)),
    ativo: z.boolean().default(true),
    proximo_envio_em: dataHoraIsoSchema,
    destinatarios_ids: z.array(idSchema).min(1).max(50),
  })
  .strict()
  .refine((v) => v.filtros.unidade_id === undefined || v.filtros.departamento_id === undefined, {
    error: 'Filtre por unidade ou por departamento',
    path: ['filtros'],
  });
export type SalvarRelatorioEntrada = z.infer<typeof salvarRelatorioEntradaSchema>;
export const relatorioAgendadoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  tipo: z.enum(valoresEnum(TipoIndicador)),
  filtros: filtrosRelatorioSchema,
  formato: z.enum(valoresEnum(FormatoRelatorio)),
  frequencia: z.enum(valoresEnum(FrequenciaRecorrencia)),
  ativo: z.boolean(),
  proximo_envio_em: dataHoraIsoSchema,
  ultimo_envio_em: dataHoraIsoSchema.nullable(),
  destinatarios: z.array(referenciaSchema),
});
export type RelatorioAgendadoDto = z.infer<typeof relatorioAgendadoSchema>;
