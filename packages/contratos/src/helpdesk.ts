import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { NivelImpactoUrgencia, PrioridadeChamado, StatusChamado } from './enumsFase3.js';

export const grupoAtendimentoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  membros_ids: z.array(idSchema),
  coordenadores_ids: z.array(idSchema),
});
export type GrupoAtendimentoDto = z.infer<typeof grupoAtendimentoSchema>;

export const salvarGrupoAtendimentoEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  descricao: z.string().trim().max(300).nullable().optional(),
  ativo: z.boolean().optional().default(true),
  membros_ids: z.array(idSchema).optional().default([]),
  coordenadores_ids: z.array(idSchema).optional().default([]),
});
export type SalvarGrupoAtendimentoEntrada = z.infer<typeof salvarGrupoAtendimentoEntradaSchema>;

export const categoriaChamadoSchema = z.object({
  id: idSchema,
  grupo_id: idSchema,
  nome: z.string(),
  sla_resposta_minutos: z.number().int().positive(),
  sla_solucao_minutos: z.number().int().positive(),
  ativo: z.boolean(),
});
export type CategoriaChamadoDto = z.infer<typeof categoriaChamadoSchema>;

export const salvarCategoriaChamadoEntradaSchema = z.object({
  grupo_id: idSchema,
  nome: z.string().trim().min(2).max(120),
  sla_resposta_minutos: z.number().int().min(5).max(43200).default(60),
  sla_solucao_minutos: z.number().int().min(15).max(129600).default(480),
  ativo: z.boolean().optional().default(true),
});
export type SalvarCategoriaChamadoEntrada = z.infer<typeof salvarCategoriaChamadoEntradaSchema>;

export const chamadoSchema = z.object({
  id: idSchema,
  numero: z.number().int().positive(),
  solicitante_id: idSchema,
  solicitante_nome: z.string(),
  grupo_id: idSchema,
  grupo_nome: z.string(),
  categoria_id: idSchema,
  categoria_nome: z.string(),
  atendente_id: idSchema.nullable(),
  atendente_nome: z.string().nullable(),
  titulo: z.string(),
  descricao_html: z.string(),
  impacto: z.enum(valoresEnum(NivelImpactoUrgencia)),
  urgencia: z.enum(valoresEnum(NivelImpactoUrgencia)),
  prioridade: z.enum(valoresEnum(PrioridadeChamado)),
  status: z.enum(valoresEnum(StatusChamado)),
  sla_resposta_ate: dataHoraIsoSchema,
  sla_solucao_ate: dataHoraIsoSchema,
  primeira_resposta_em: dataHoraIsoSchema.nullable(),
  pausado_em: dataHoraIsoSchema.nullable(),
  tempo_pausado_segundos: z.number().int().min(0),
  resolvido_em: dataHoraIsoSchema.nullable(),
  encerrado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ChamadoDto = z.infer<typeof chamadoSchema>;

export const criarChamadoEntradaSchema = z.object({
  grupo_id: idSchema,
  categoria_id: idSchema,
  titulo: z.string().trim().min(3).max(200),
  descricao_html: z.string().trim().min(3).max(30000),
  impacto: z.enum(valoresEnum(NivelImpactoUrgencia)).default(NivelImpactoUrgencia.MEDIO),
  urgencia: z.enum(valoresEnum(NivelImpactoUrgencia)).default(NivelImpactoUrgencia.MEDIO),
});
export type CriarChamadoEntrada = z.infer<typeof criarChamadoEntradaSchema>;

export const listarChamadosQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusChamado)).optional(),
  grupo_id: idSchema.optional(),
  prioridade: z.enum(valoresEnum(PrioridadeChamado)).optional(),
  meus: z.coerce.boolean().optional(),
  busca: z.string().trim().max(120).optional(),
});
export type ListarChamadosQuery = z.infer<typeof listarChamadosQuerySchema>;

export const transferirChamadoEntradaSchema = z.object({
  grupo_id: idSchema,
  atendente_id: idSchema.nullable().optional(),
  motivo: z.string().trim().max(500).optional(),
});
export type TransferirChamadoEntrada = z.infer<typeof transferirChamadoEntradaSchema>;

export const acaoChamadoMotivoEntradaSchema = z.object({
  motivo: z.string().trim().min(2).max(1000).optional(),
});
export type AcaoChamadoMotivoEntrada = z.infer<typeof acaoChamadoMotivoEntradaSchema>;

export const chamadoInteracaoSchema = z.object({
  id: idSchema,
  chamado_id: idSchema,
  autor_id: idSchema,
  autor_nome: z.string(),
  interna: z.boolean(),
  mensagem: z.string(),
  anexo_id: idSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ChamadoInteracaoDto = z.infer<typeof chamadoInteracaoSchema>;

export const criarChamadoInteracaoEntradaSchema = z.object({
  mensagem: z.string().trim().min(1).max(10000),
  interna: z.boolean().optional().default(false),
  anexo_id: idSchema.nullable().optional(),
});
export type CriarChamadoInteracaoEntrada = z.infer<typeof criarChamadoInteracaoEntradaSchema>;

export const avaliarChamadoEntradaSchema = z.object({
  nota: z.number().int().min(1).max(5),
  comentario: z.string().trim().max(1000).nullable().optional(),
});
export type AvaliarChamadoEntrada = z.infer<typeof avaliarChamadoEntradaSchema>;

export const chamadoAvaliacaoSchema = z.object({
  id: idSchema,
  chamado_id: idSchema,
  usuario_id: idSchema,
  nota: z.number().int().min(1).max(5),
  comentario: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ChamadoAvaliacaoDto = z.infer<typeof chamadoAvaliacaoSchema>;

export const sugestaoConhecimentoChamadoQuerySchema = z.object({
  termo: z.string().trim().min(2).max(120),
});
export type SugestaoConhecimentoChamadoQuery = z.infer<typeof sugestaoConhecimentoChamadoQuerySchema>;

export const sugestaoArtigoHelpDeskSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  resumo: z.string().nullable(),
});
export type SugestaoArtigoHelpDeskDto = z.infer<typeof sugestaoArtigoHelpDeskSchema>;

export const painelHelpDeskSchema = z.object({
  total: z.number().int().min(0),
  abertos: z.number().int().min(0),
  aguardando_solicitante: z.number().int().min(0),
  resolvidos: z.number().int().min(0),
  encerrados: z.number().int().min(0),
  cumprimento_sla_resposta_percentual: z.number().min(0).max(100),
  cumprimento_sla_solucao_percentual: z.number().min(0).max(100),
  tempo_medio_solucao_minutos: z.number().min(0),
  nota_media_satisfacao: z.number().min(0).max(5).nullable(),
});
export type PainelHelpDeskDto = z.infer<typeof painelHelpDeskSchema>;

export const linkExternoHelpDeskSchema = z.object({
  habilitado: z.boolean(),
  sistema_externo_url: z.string().url().nullable(),
});
export type LinkExternoHelpDeskDto = z.infer<typeof linkExternoHelpDeskSchema>;
