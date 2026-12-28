import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusAuditoriaInterna, StatusNaoConformidade, StatusPlanoAuditoria } from './enumsFase3.js';

const dataIsoSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato AAAA-MM-DD');

export const planoAuditoriaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  ano: z.number().int().min(2000).max(2100),
  objetivo: z.string().nullable(),
  status: z.enum(valoresEnum(StatusPlanoAuditoria)),
  criado_por_id: idSchema,
  criado_em: dataHoraIsoSchema,
});
export type PlanoAuditoriaDto = z.infer<typeof planoAuditoriaSchema>;

export const criarPlanoAuditoriaEntradaSchema = z.object({
  titulo: z.string().trim().min(3).max(200),
  ano: z.number().int().min(2000).max(2100),
  objetivo: z.string().trim().max(2000).nullable().optional(),
});
export type CriarPlanoAuditoriaEntrada = z.infer<typeof criarPlanoAuditoriaEntradaSchema>;

export const perguntaChecklistEntradaSchema = z.object({
  texto: z.string().trim().min(3).max(500),
  peso: z.number().int().min(1).max(100).default(1),
  ordem: z.number().int().min(0).max(500).default(0),
});
export type PerguntaChecklistEntrada = z.infer<typeof perguntaChecklistEntradaSchema>;

export const perguntaChecklistSchema = z.object({
  id: idSchema,
  modelo_id: idSchema,
  texto: z.string(),
  peso: z.number().int().positive(),
  ordem: z.number().int().min(0),
});
export type PerguntaChecklistDto = z.infer<typeof perguntaChecklistSchema>;

export const modeloChecklistSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  perguntas: z.array(perguntaChecklistSchema),
});
export type ModeloChecklistDto = z.infer<typeof modeloChecklistSchema>;

export const salvarModeloChecklistEntradaSchema = z.object({
  nome: z.string().trim().min(3).max(150),
  descricao: z.string().trim().max(2000).nullable().optional(),
  ativo: z.boolean().optional().default(true),
  perguntas: z.array(perguntaChecklistEntradaSchema).min(1).max(200),
});
export type SalvarModeloChecklistEntrada = z.infer<typeof salvarModeloChecklistEntradaSchema>;

export const auditoriaSchema = z.object({
  id: idSchema,
  plano_id: idSchema.nullable(),
  modelo_id: idSchema,
  departamento_id: idSchema,
  departamento_nome: z.string(),
  auditor_id: idSchema,
  auditor_nome: z.string(),
  titulo: z.string(),
  data_prevista: dataIsoSchema,
  realizada_em: dataHoraIsoSchema.nullable(),
  nota_final: z.number().min(0).max(100).nullable(),
  status: z.enum(valoresEnum(StatusAuditoriaInterna)),
  criado_em: dataHoraIsoSchema,
});
export type AuditoriaDto = z.infer<typeof auditoriaSchema>;

export const criarAuditoriaEntradaSchema = z.object({
  plano_id: idSchema.nullable().optional(),
  modelo_id: idSchema,
  departamento_id: idSchema,
  auditor_id: idSchema,
  titulo: z.string().trim().min(3).max(200),
  data_prevista: dataIsoSchema,
});
export type CriarAuditoriaEntrada = z.infer<typeof criarAuditoriaEntradaSchema>;

export const listarAuditoriasQuerySchema = paginacaoEntradaSchema.extend({
  departamento_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusAuditoriaInterna)).optional(),
  plano_id: idSchema.optional(),
});
export type ListarAuditoriasQuery = z.infer<typeof listarAuditoriasQuerySchema>;

export const respostaAuditoriaEntradaSchema = z.object({
  pergunta_id: idSchema,
  conforme: z.boolean(),
  evidencia: z.string().trim().max(2000).nullable().optional(),
  observacao: z.string().trim().max(2000).nullable().optional(),
  anexo_id: idSchema.nullable().optional(),
});
export type RespostaAuditoriaEntrada = z.infer<typeof respostaAuditoriaEntradaSchema>;

export const executarAuditoriaEntradaSchema = z.object({
  respostas: z.array(respostaAuditoriaEntradaSchema).min(1),
});
export type ExecutarAuditoriaEntrada = z.infer<typeof executarAuditoriaEntradaSchema>;

export const naoConformidadeSchema = z.object({
  id: idSchema,
  auditoria_id: idSchema,
  resposta_id: idSchema.nullable(),
  descricao: z.string(),
  responsavel_id: idSchema,
  responsavel_nome: z.string(),
  prazo: dataIsoSchema,
  verificador_id: idSchema.nullable(),
  verificada_em: dataHoraIsoSchema.nullable(),
  eficaz: z.boolean().nullable(),
  status: z.enum(valoresEnum(StatusNaoConformidade)),
  criado_em: dataHoraIsoSchema,
});
export type NaoConformidadeDto = z.infer<typeof naoConformidadeSchema>;

export const criarNaoConformidadeEntradaSchema = z.object({
  resposta_id: idSchema.nullable().optional(),
  descricao: z.string().trim().min(5).max(3000),
  responsavel_id: idSchema,
  prazo: dataIsoSchema,
});
export type CriarNaoConformidadeEntrada = z.infer<typeof criarNaoConformidadeEntradaSchema>;

export const acaoCorretivaSchema = z.object({
  id: idSchema,
  nao_conformidade_id: idSchema,
  descricao: z.string(),
  responsavel_id: idSchema,
  prazo: dataIsoSchema,
  concluida_em: dataHoraIsoSchema.nullable(),
  evidencia: z.string().nullable(),
});
export type AcaoCorretivaDto = z.infer<typeof acaoCorretivaSchema>;

export const criarAcaoCorretivaEntradaSchema = z.object({
  descricao: z.string().trim().min(5).max(2000),
  responsavel_id: idSchema,
  prazo: dataIsoSchema,
});
export type CriarAcaoCorretivaEntrada = z.infer<typeof criarAcaoCorretivaEntradaSchema>;

export const concluirAcaoCorretivaEntradaSchema = z.object({
  evidencia: z.string().trim().min(3).max(2000),
});
export type ConcluirAcaoCorretivaEntrada = z.infer<typeof concluirAcaoCorretivaEntradaSchema>;

export const verificarEficaciaEntradaSchema = z.object({
  eficaz: z.boolean(),
});
export type VerificarEficaciaEntrada = z.infer<typeof verificarEficaciaEntradaSchema>;

export const relatorioAuditoriaComparativoSchema = z.object({
  auditoria: auditoriaSchema,
  total_perguntas: z.number().int().min(0),
  conformes: z.number().int().min(0),
  nao_conformidades_abertas: z.number().int().min(0),
  nao_conformidades_encerradas: z.number().int().min(0),
  historico_departamento: z.array(
    z.object({
      auditoria_id: idSchema,
      titulo: z.string(),
      realizada_em: dataHoraIsoSchema.nullable(),
      nota_final: z.number().nullable(),
    }),
  ),
});
export type RelatorioAuditoriaComparativoDto = z.infer<typeof relatorioAuditoriaComparativoSchema>;
