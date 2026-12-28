import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusCandidatura, StatusVaga, TipoDivulgacaoVaga } from './enumsFase3.js';

export const etapaVagaSchema = z.object({
  id: idSchema,
  vaga_id: idSchema,
  nome: z.string(),
  ordem: z.number().int().min(1),
  sigilosa_gestor_atual: z.boolean(),
});
export type EtapaVagaDto = z.infer<typeof etapaVagaSchema>;

export const etapaVagaEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(100),
  ordem: z.number().int().min(1).max(50),
  sigilosa_gestor_atual: z.boolean().optional().default(false),
});
export type EtapaVagaEntrada = z.infer<typeof etapaVagaEntradaSchema>;

export const vagaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao_html: z.string(),
  requisitos_html: z.string().nullable(),
  tipo_divulgacao: z.enum(valoresEnum(TipoDivulgacaoVaga)),
  departamento_id: idSchema.nullable(),
  cargo_id: idSchema.nullable(),
  unidade_id: idSchema.nullable(),
  gestor_id: idSchema,
  status: z.enum(valoresEnum(StatusVaga)),
  etapa_visivel_gestor_ordem: z.number().int().nullable(),
  publicada_em: dataHoraIsoSchema.nullable(),
  encerrada_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
  etapas: z.array(etapaVagaSchema),
});
export type VagaDto = z.infer<typeof vagaSchema>;

export const criarVagaEntradaSchema = z.object({
  titulo: z.string().trim().min(3).max(200),
  descricao_html: z.string().trim().min(5).max(30000),
  requisitos_html: z.string().trim().max(30000).nullable().optional(),
  tipo_divulgacao: z.enum(valoresEnum(TipoDivulgacaoVaga)).default(TipoDivulgacaoVaga.INTERNA),
  departamento_id: idSchema.nullable().optional(),
  cargo_id: idSchema.nullable().optional(),
  unidade_id: idSchema.nullable().optional(),
  gestor_id: idSchema.optional(),
  etapa_visivel_gestor_ordem: z.number().int().min(1).max(50).nullable().optional(),
  etapas: z.array(etapaVagaEntradaSchema).min(1).max(20).optional(),
});
export type CriarVagaEntrada = z.infer<typeof criarVagaEntradaSchema>;

export const atualizarVagaEntradaSchema = z.object({
  titulo: z.string().trim().min(3).max(200).optional(),
  descricao_html: z.string().trim().min(5).max(30000).optional(),
  requisitos_html: z.string().trim().max(30000).nullable().optional(),
  tipo_divulgacao: z.enum(valoresEnum(TipoDivulgacaoVaga)).optional(),
  departamento_id: idSchema.nullable().optional(),
  cargo_id: idSchema.nullable().optional(),
  unidade_id: idSchema.nullable().optional(),
  gestor_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusVaga)).optional(),
  etapa_visivel_gestor_ordem: z.number().int().min(1).max(50).nullable().optional(),
});
export type AtualizarVagaEntrada = z.infer<typeof atualizarVagaEntradaSchema>;

export const listarVagasQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusVaga)).optional(),
  tipo_divulgacao: z.enum(valoresEnum(TipoDivulgacaoVaga)).optional(),
  termo: z.string().trim().max(120).optional(),
});
export type ListarVagasQuery = z.infer<typeof listarVagasQuerySchema>;

export const candidatoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  email: z.string().email(),
  telefone: z.string().nullable(),
  curriculo_resumo: z.string().nullable(),
  anexo_curriculo_id: idSchema.nullable(),
  aceite_privacidade_em: dataHoraIsoSchema,
  eliminar_em: dataHoraIsoSchema,
  usuario_id: idSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type CandidatoDto = z.infer<typeof candidatoSchema>;

export const criarCandidatoEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254),
  telefone: z.string().trim().max(30).nullable().optional(),
  curriculo_resumo: z.string().trim().max(20000).nullable().optional(),
  anexo_curriculo_id: idSchema.nullable().optional(),
  aceite_privacidade: z.literal(true, {
    message: 'É obrigatório aceitar a política de privacidade (RN-REC-02).',
  }),
});
export type CriarCandidatoEntrada = z.infer<typeof criarCandidatoEntradaSchema>;

export const listarCandidatosQuerySchema = paginacaoEntradaSchema.extend({
  termo: z.string().trim().max(120).optional(),
  apenas_internos: z.coerce.boolean().optional(),
});
export type ListarCandidatosQuery = z.infer<typeof listarCandidatosQuerySchema>;

export const candidaturaSchema = z.object({
  id: idSchema,
  vaga_id: idSchema,
  etapa_id: idSchema,
  etapa_nome: z.string(),
  etapa_ordem: z.number().int(),
  candidato_id: idSchema.nullable(),
  usuario_id: idSchema.nullable(),
  nome_candidato: z.string(),
  email_candidato: z.string().nullable(),
  interna: z.boolean(),
  sigilosa: z.boolean(),
  status: z.enum(valoresEnum(StatusCandidatura)),
  curriculo_resumo: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type CandidaturaDto = z.infer<typeof candidaturaSchema>;

export const candidaturaExternaEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254),
  telefone: z.string().trim().max(30).nullable().optional(),
  curriculo_resumo: z.string().trim().max(20000).nullable().optional(),
  anexo_curriculo_id: idSchema.nullable().optional(),
  aceite_privacidade: z.literal(true, {
    message: 'É obrigatório aceitar a política de privacidade (RN-REC-02).',
  }),
});
export type CandidaturaExternaEntrada = z.infer<typeof candidaturaExternaEntradaSchema>;

export const moverEtapaCandidaturaEntradaSchema = z.object({
  etapa_id: idSchema,
  observacao: z.string().trim().max(500).optional(),
});
export type MoverEtapaCandidaturaEntrada = z.infer<typeof moverEtapaCandidaturaEntradaSchema>;

export const atualizarStatusCandidaturaEntradaSchema = z.object({
  status: z.enum(valoresEnum(StatusCandidatura)),
});
export type AtualizarStatusCandidaturaEntrada = z.infer<typeof atualizarStatusCandidaturaEntradaSchema>;

export const listarCandidaturasQuerySchema = paginacaoEntradaSchema.extend({
  etapa_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusCandidatura)).optional(),
});
export type ListarCandidaturasQuery = z.infer<typeof listarCandidaturasQuerySchema>;

export const quadroVagaSchema = z.object({
  vaga_id: idSchema,
  titulo: z.string(),
  colunas: z.array(
    z.object({
      etapa: etapaVagaSchema,
      candidaturas: z.array(candidaturaSchema),
    }),
  ),
});
export type QuadroVagaDto = z.infer<typeof quadroVagaSchema>;

export const indicacaoSchema = z.object({
  id: idSchema,
  vaga_id: idSchema,
  indicado_por_id: idSchema,
  candidato_id: idSchema.nullable(),
  nome_indicado: z.string(),
  email_indicado: z.string(),
  observacoes: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type IndicacaoDto = z.infer<typeof indicacaoSchema>;

export const criarIndicacaoEntradaSchema = z.object({
  nome_indicado: z.string().trim().min(2).max(150),
  email_indicado: z.string().trim().email().max(254),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});
export type CriarIndicacaoEntrada = z.infer<typeof criarIndicacaoEntradaSchema>;

export const avaliacaoCandidatoSchema = z.object({
  id: idSchema,
  candidatura_id: idSchema,
  avaliador_id: idSchema,
  nota: z.number().int().min(1).max(5).nullable(),
  comentario: z.string().nullable(),
  recomendacao: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type AvaliacaoCandidatoDto = z.infer<typeof avaliacaoCandidatoSchema>;

export const criarAvaliacaoCandidatoEntradaSchema = z.object({
  nota: z.number().int().min(1).max(5).nullable().optional(),
  comentario: z.string().trim().min(2).max(4000).nullable().optional(),
  recomendacao: z.string().trim().max(60).nullable().optional(),
});
export type CriarAvaliacaoCandidatoEntrada = z.infer<typeof criarAvaliacaoCandidatoEntradaSchema>;
