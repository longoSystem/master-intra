import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import {
  FormatoImportacaoHolerite,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
} from './enumsFase3.js';

export const competenciaHoleriteSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Competência deve estar no formato AAAA-MM.');

export const rubricaHoleriteSchema = z.object({
  codigo: z.string().trim().min(1).max(40),
  descricao: z.string().trim().min(1).max(160),
  valor: z.number().finite().nonnegative(),
});
export type RubricaHoleriteDto = z.infer<typeof rubricaHoleriteSchema>;

export const dadosHoleriteSchema = z.object({
  matricula: z.string().trim().min(1).max(60).nullable(),
  nome_titular: z.string().trim().min(1).max(150),
  salario_base: z.number().finite().nonnegative(),
  proventos: z.array(rubricaHoleriteSchema),
  descontos: z.array(rubricaHoleriteSchema),
  total_proventos: z.number().finite().nonnegative(),
  total_descontos: z.number().finite().nonnegative(),
  valor_liquido: z.number().finite(),
  observacoes: z.string().trim().max(500).nullable().optional(),
});
export type DadosHoleriteDto = z.infer<typeof dadosHoleriteSchema>;

export const tipoHoleriteSchema = z.object({
  id: idSchema,
  codigo: z.string(),
  nome: z.string(),
  ativo: z.boolean(),
  ordem: z.number().int(),
  criado_em: dataHoraIsoSchema,
});
export type TipoHoleriteDto = z.infer<typeof tipoHoleriteSchema>;

export const criarTipoHoleriteEntradaSchema = z.object({
  codigo: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/),
  nome: z.string().trim().min(2).max(100),
  ativo: z.boolean().optional().default(true),
  ordem: z.number().int().min(0).max(999).optional().default(0),
});
export type CriarTipoHoleriteEntrada = z.infer<typeof criarTipoHoleriteEntradaSchema>;

export const atualizarTipoHoleriteEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(100).optional(),
  ativo: z.boolean().optional(),
  ordem: z.number().int().min(0).max(999).optional(),
});
export type AtualizarTipoHoleriteEntrada = z.infer<typeof atualizarTipoHoleriteEntradaSchema>;

export const inconsistenciaHoleriteSchema = z.object({
  linha: z.number().int().min(1),
  identificador: z.string().nullable(),
  motivo: z.string(),
});
export type InconsistenciaHoleriteDto = z.infer<typeof inconsistenciaHoleriteSchema>;

export const importarHoleriteEntradaSchema = z.object({
  tipo_holerite_id: idSchema,
  competencia: competenciaHoleriteSchema,
  formato: z.enum(valoresEnum(FormatoImportacaoHolerite)),
  conteudo: z.string().min(1).max(5_000_000),
  anexo_id: idSchema.nullable().optional(),
});
export type ImportarHoleriteEntrada = z.infer<typeof importarHoleriteEntradaSchema>;

export const importarHoleriteApiEntradaSchema = z.object({
  tipo_codigo: z.string().trim().min(2).max(40),
  competencia: competenciaHoleriteSchema,
  formato: z.enum(valoresEnum(FormatoImportacaoHolerite)),
  conteudo: z.string().min(1).max(5_000_000),
  publicar_automaticamente: z.boolean().optional().default(false),
});
export type ImportarHoleriteApiEntrada = z.infer<typeof importarHoleriteApiEntradaSchema>;

export const importacaoHoleriteSchema = z.object({
  id: idSchema,
  tipo_holerite_id: idSchema,
  tipo_codigo: z.string(),
  tipo_nome: z.string(),
  competencia: competenciaHoleriteSchema,
  formato: z.enum(valoresEnum(FormatoImportacaoHolerite)),
  status: z.enum(valoresEnum(StatusImportacaoHolerite)),
  total_registros: z.number().int().min(0),
  total_validos: z.number().int().min(0),
  total_inconsistencias: z.number().int().min(0),
  totais_conferencia: z.object({
    total_proventos: z.number(),
    total_descontos: z.number(),
    total_liquido: z.number(),
  }),
  inconsistencias: z.array(inconsistenciaHoleriteSchema),
  importado_por_id: idSchema,
  publicado_por_id: idSchema.nullable(),
  publicado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ImportacaoHoleriteDto = z.infer<typeof importacaoHoleriteSchema>;

export const holeriteResumoSchema = z.object({
  id: idSchema,
  usuario_id: idSchema,
  tipo_holerite_id: idSchema,
  tipo_codigo: z.string(),
  tipo_nome: z.string(),
  competencia: competenciaHoleriteSchema,
  versao: z.number().int().min(1),
  publicado: z.boolean(),
  publicado_em: dataHoraIsoSchema.nullable(),
  ciente: z.boolean(),
  ciente_em: dataHoraIsoSchema.nullable(),
  divergencias_abertas: z.number().int().min(0),
});
export type HoleriteResumoDto = z.infer<typeof holeriteResumoSchema>;

export const divergenciaHoleriteSchema = z.object({
  id: idSchema,
  holerite_id: idSchema,
  usuario_id: idSchema,
  descricao: z.string(),
  status: z.enum(valoresEnum(StatusDivergenciaHolerite)),
  resposta_rh: z.string().nullable(),
  respondido_por_id: idSchema.nullable(),
  respondido_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type DivergenciaHoleriteDto = z.infer<typeof divergenciaHoleriteSchema>;

export const holeriteDetalheSchema = holeriteResumoSchema.extend({
  dados: dadosHoleriteSchema,
  divergencias: z.array(divergenciaHoleriteSchema),
});
export type HoleriteDetalheDto = z.infer<typeof holeriteDetalheSchema>;

export const reautenticarHoleriteEntradaSchema = z.object({
  senha: z.string().min(1).max(200),
});
export type ReautenticarHoleriteEntrada = z.infer<typeof reautenticarHoleriteEntradaSchema>;

export const reautenticarHoleriteRespostaSchema = z.object({
  token_reautenticacao: z.string(),
  expira_em: dataHoraIsoSchema,
});
export type ReautenticarHoleriteResposta = z.infer<typeof reautenticarHoleriteRespostaSchema>;

export const criarDivergenciaEntradaSchema = z.object({
  descricao: z.string().trim().min(5).max(2000),
});
export type CriarDivergenciaEntrada = z.infer<typeof criarDivergenciaEntradaSchema>;

export const responderDivergenciaEntradaSchema = z.object({
  status: z.enum([
    StatusDivergenciaHolerite.EM_ANALISE,
    StatusDivergenciaHolerite.RESOLVIDA,
    StatusDivergenciaHolerite.IMPROCEDENTE,
  ]),
  resposta_rh: z.string().trim().min(2).max(2000),
});
export type ResponderDivergenciaEntrada = z.infer<typeof responderDivergenciaEntradaSchema>;

export const listarHoleritesQuerySchema = paginacaoEntradaSchema.extend({
  competencia: competenciaHoleriteSchema.optional(),
  tipo_holerite_id: idSchema.optional(),
  usuario_id: idSchema.optional(),
});
export type ListarHoleritesQuery = z.infer<typeof listarHoleritesQuerySchema>;

export const listarImportacoesQuerySchema = paginacaoEntradaSchema.extend({
  competencia: competenciaHoleriteSchema.optional(),
  tipo_holerite_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusImportacaoHolerite)).optional(),
});
export type ListarImportacoesQuery = z.infer<typeof listarImportacoesQuerySchema>;

export const listarDivergenciasQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusDivergenciaHolerite)).optional(),
});
export type ListarDivergenciasQuery = z.infer<typeof listarDivergenciasQuerySchema>;
