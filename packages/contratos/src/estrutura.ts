import { z } from 'zod';
import { TipoSegmento, TipoUnidade, valoresEnum } from './enums.js';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';

const textoOpcional = (max: number) => z.string().trim().max(max).nullish();

/** Filtros comuns das listagens de estrutura (RF-GER-05..07). */
export const listarEstruturaQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  busca: z.string().trim().max(150).optional(),
  incluir_inativos: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
export type ListarEstruturaQuery = z.infer<typeof listarEstruturaQuerySchema>;

// ---------------------------------------------------------------------------
// Unidades (RF-EST-01)
// ---------------------------------------------------------------------------
export const unidadeSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoUnidade)),
  matriz_id: idSchema.nullable(),
  nome: z.string(),
  logradouro: z.string().nullable(),
  numero: z.string().nullable(),
  complemento: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  cep: z.string().nullable(),
  fuso_horario: z.string(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type UnidadeDto = z.infer<typeof unidadeSchema>;

export const criarUnidadeEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoUnidade)),
    matriz_id: idSchema.nullish(),
    nome: z.string().trim().min(2).max(150),
    logradouro: textoOpcional(200),
    numero: textoOpcional(20),
    complemento: textoOpcional(100),
    bairro: textoOpcional(100),
    cidade: textoOpcional(100),
    uf: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).nullish(),
    cep: z.string().regex(/^\d{8}$/, 'CEP deve conter 8 dígitos').nullish(),
    fuso_horario: z.string().trim().min(3).max(64).optional(),
  })
  .strict();
export type CriarUnidadeEntrada = z.infer<typeof criarUnidadeEntradaSchema>;
export const atualizarUnidadeEntradaSchema = criarUnidadeEntradaSchema.partial().strict();
export type AtualizarUnidadeEntrada = z.infer<typeof atualizarUnidadeEntradaSchema>;

// ---------------------------------------------------------------------------
// Departamentos (RF-EST-02)
// ---------------------------------------------------------------------------
export const departamentoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  sigla: z.string().nullable(),
  superior_id: idSchema.nullable(),
  responsavel_id: idSchema.nullable(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type DepartamentoDto = z.infer<typeof departamentoSchema>;

export const criarDepartamentoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    sigla: textoOpcional(20),
    superior_id: idSchema.nullish(),
    responsavel_id: idSchema.nullish(),
  })
  .strict();
export type CriarDepartamentoEntrada = z.infer<typeof criarDepartamentoEntradaSchema>;
export const atualizarDepartamentoEntradaSchema = criarDepartamentoEntradaSchema.partial().strict();
export type AtualizarDepartamentoEntrada = z.infer<typeof atualizarDepartamentoEntradaSchema>;

// ---------------------------------------------------------------------------
// Cargos e competências (RF-EST-03/04)
// ---------------------------------------------------------------------------
export const competenciaCargoSchema = z.object({
  competencia_id: idSchema,
  nome: z.string(),
  nivel_esperado: z.number().int().nullable(),
});

export const cargoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  responsabilidades: z.string().nullable(),
  requisitos: z.string().nullable(),
  nivel: z.string().nullable(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type CargoDto = z.infer<typeof cargoSchema>;

export const cargoDetalheSchema = cargoSchema.extend({ competencias: z.array(competenciaCargoSchema) });
export type CargoDetalheDto = z.infer<typeof cargoDetalheSchema>;

export const criarCargoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    descricao: textoOpcional(5000),
    responsabilidades: textoOpcional(5000),
    requisitos: textoOpcional(5000),
    nivel: textoOpcional(60),
  })
  .strict();
export type CriarCargoEntrada = z.infer<typeof criarCargoEntradaSchema>;
export const atualizarCargoEntradaSchema = criarCargoEntradaSchema.partial().strict();
export type AtualizarCargoEntrada = z.infer<typeof atualizarCargoEntradaSchema>;

export const definirCompetenciasCargoEntradaSchema = z
  .object({
    competencias: z
      .array(z.object({ competencia_id: idSchema, nivel_esperado: z.number().int().min(1).max(5).nullish() }).strict())
      .max(200),
  })
  .strict();
export type DefinirCompetenciasCargoEntrada = z.infer<typeof definirCompetenciasCargoEntradaSchema>;

export const competenciaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type CompetenciaDto = z.infer<typeof competenciaSchema>;

export const criarCompetenciaEntradaSchema = z
  .object({ nome: z.string().trim().min(2).max(150), descricao: textoOpcional(5000) })
  .strict();
export type CriarCompetenciaEntrada = z.infer<typeof criarCompetenciaEntradaSchema>;
export const atualizarCompetenciaEntradaSchema = criarCompetenciaEntradaSchema.partial().strict();
export type AtualizarCompetenciaEntrada = z.infer<typeof atualizarCompetenciaEntradaSchema>;

// ---------------------------------------------------------------------------
// Segmentos (RF-EST-06/07) — regra tipada: E entre condições, OU entre ids.
// ---------------------------------------------------------------------------
export const CampoRegraSegmento = {
  UNIDADE: 'UNIDADE',
  DEPARTAMENTO: 'DEPARTAMENTO',
  CARGO: 'CARGO',
  PERFIL: 'PERFIL',
  ADMISSAO: 'ADMISSAO',
} as const;
export type CampoRegraSegmento = (typeof CampoRegraSegmento)[keyof typeof CampoRegraSegmento];

const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');

export const condicaoRegraSchema = z.discriminatedUnion('campo', [
  z.object({ campo: z.literal('UNIDADE'), ids: z.array(idSchema).min(1).max(500) }).strict(),
  z.object({ campo: z.literal('DEPARTAMENTO'), ids: z.array(idSchema).min(1).max(500) }).strict(),
  z.object({ campo: z.literal('CARGO'), ids: z.array(idSchema).min(1).max(500) }).strict(),
  z.object({ campo: z.literal('PERFIL'), ids: z.array(idSchema).min(1).max(100) }).strict(),
  z
    .object({
      campo: z.literal('ADMISSAO'),
      ultimos_dias: z.number().int().min(1).max(36500).optional(),
      desde: dataSchema.optional(),
      ate: dataSchema.optional(),
    })
    .strict(),
]);
export type CondicaoRegra = z.infer<typeof condicaoRegraSchema>;

export const regraSegmentoSchema = z
  .object({ condicoes: z.array(condicaoRegraSchema).min(1).max(10) })
  .strict()
  .superRefine((regra, ctx) => {
    regra.condicoes.forEach((c, indice) => {
      if (c.campo === 'ADMISSAO' && c.ultimos_dias === undefined && c.desde === undefined && c.ate === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['condicoes', indice],
          message: 'Informe ultimos_dias, desde ou ate',
        });
      }
    });
  });
export type RegraSegmento = z.infer<typeof regraSegmentoSchema>;

export const segmentoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  tipo: z.enum(valoresEnum(TipoSegmento)),
  regra: regraSegmentoSchema.nullable(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type SegmentoDto = z.infer<typeof segmentoSchema>;

export const criarSegmentoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    descricao: textoOpcional(500),
    tipo: z.enum(valoresEnum(TipoSegmento)),
    regra: regraSegmentoSchema.nullish(),
    membros: z.array(idSchema).max(10000).optional(),
  })
  .strict()
  .refine((s) => (s.tipo === 'REGRA' ? s.regra != null : s.regra == null), {
    message: 'Segmento por regra exige "regra"; segmento manual não aceita "regra"',
    path: ['regra'],
  });
export type CriarSegmentoEntrada = z.infer<typeof criarSegmentoEntradaSchema>;

export const atualizarSegmentoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150).optional(),
    descricao: textoOpcional(500),
    regra: regraSegmentoSchema.optional(),
    membros: z.array(idSchema).max(10000).optional(),
  })
  .strict();
export type AtualizarSegmentoEntrada = z.infer<typeof atualizarSegmentoEntradaSchema>;

export const membroResumoSchema = z.object({ id: idSchema, nome: z.string(), email: z.string() });
export type MembroResumo = z.infer<typeof membroResumoSchema>;

export const previaSegmentoRespostaSchema = z.object({
  total: z.number().int().min(0),
  amostra: z.array(membroResumoSchema),
});
export type PreviaSegmentoResposta = z.infer<typeof previaSegmentoRespostaSchema>;

// ---------------------------------------------------------------------------
// Meu cargo (RF-EST-08)
// ---------------------------------------------------------------------------
export const meuCargoRespostaSchema = z.object({
  cargo: cargoDetalheSchema.nullable(),
  departamento: departamentoSchema.nullable(),
  unidade: z.object({ id: idSchema, nome: z.string(), tipo: z.enum(valoresEnum(TipoUnidade)) }).nullable(),
  superior: z.object({ id: idSchema, nome: z.string() }).nullable(),
});
export type MeuCargoResposta = z.infer<typeof meuCargoRespostaSchema>;
