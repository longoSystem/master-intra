import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusDenuncia } from './enumsFase3.js';

export const conviteExternoSchema = z.object({
  id: idSchema,
  email: z.string().email(),
  nome: z.string(),
  perfil_id: idSchema,
  expira_em: dataHoraIsoSchema,
  aceito_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ConviteExternoDto = z.infer<typeof conviteExternoSchema>;

export const criarConviteExternoEntradaSchema = z.object({
  email: z.string().trim().email().max(254),
  nome: z.string().trim().min(2).max(150),
  perfil_id: idSchema,
  validade_dias: z.number().int().min(1).max(90).default(7),
});
export type CriarConviteExternoEntrada = z.infer<typeof criarConviteExternoEntradaSchema>;

export const aceitarConviteExternoEntradaSchema = z.object({
  token: z.string().trim().min(16).max(200),
  senha: z.string().min(8).max(128),
});
export type AceitarConviteExternoEntrada = z.infer<typeof aceitarConviteExternoEntradaSchema>;

export const compartilhamentoExternoSchema = z.object({
  id: idSchema,
  anexo_id: idSchema,
  titulo: z.string(),
  perfil_id: idSchema.nullable(),
  expira_em: dataHoraIsoSchema.nullable(),
  max_downloads: z.number().int().positive().nullable(),
  downloads: z.number().int().min(0),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type CompartilhamentoExternoDto = z.infer<typeof compartilhamentoExternoSchema>;

export const criarCompartilhamentoExternoEntradaSchema = z.object({
  anexo_id: idSchema,
  titulo: z.string().trim().min(2).max(200),
  perfil_id: idSchema.nullable().optional(),
  expira_em: dataHoraIsoSchema.nullable().optional(),
  max_downloads: z.number().int().min(1).max(10000).nullable().optional(),
});
export type CriarCompartilhamentoExternoEntrada = z.infer<typeof criarCompartilhamentoExternoEntradaSchema>;

export const campoFormularioPublicoSchema = z.object({
  chave: z.string().trim().min(1).max(60),
  rotulo: z.string().trim().min(1).max(150),
  tipo: z.enum(['TEXTO', 'TEXTO_LONGO', 'NUMERO', 'EMAIL', 'ESCOLHA', 'BOOLEANO']),
  obrigatorio: z.boolean().default(false),
  opcoes: z.array(z.string().trim().min(1).max(120)).optional(),
});
export type CampoFormularioPublicoDto = z.infer<typeof campoFormularioPublicoSchema>;

export const formularioPublicoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  slug: z.string(),
  descricao: z.string().nullable(),
  campos: z.array(campoFormularioPublicoSchema),
  ativo: z.boolean(),
  expira_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type FormularioPublicoDto = z.infer<typeof formularioPublicoSchema>;

export const salvarFormularioPublicoEntradaSchema = z.object({
  titulo: z.string().trim().min(3).max(200),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  descricao: z.string().trim().max(2000).nullable().optional(),
  campos: z.array(campoFormularioPublicoSchema).min(1).max(50),
  ativo: z.boolean().optional().default(true),
  expira_em: dataHoraIsoSchema.nullable().optional(),
});
export type SalvarFormularioPublicoEntrada = z.infer<typeof salvarFormularioPublicoEntradaSchema>;

export const valorRespostaFormularioSchema = z.union([
  z.string().max(5000),
  z.number(),
  z.boolean(),
  z.array(z.string().max(200)),
  z.null(),
]);

export const enviarFormularioPublicoEntradaSchema = z.object({
  respostas: z.record(z.string(), valorRespostaFormularioSchema),
  captcha_token: z.string().trim().optional(),
  honeypot: z.string().optional(),
  iniciado_em_ms: z.number().int().positive().optional(),
});
export type EnviarFormularioPublicoEntrada = z.infer<typeof enviarFormularioPublicoEntradaSchema>;

export const candidaturaPublicaEntradaSchema = z.object({
  nome: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254),
  telefone: z.string().trim().max(20).nullable().optional(),
  curriculo_resumo: z.string().trim().max(5000).nullable().optional(),
  captcha_token: z.string().trim().optional(),
  honeypot: z.string().optional(),
  iniciado_em_ms: z.number().int().positive().optional(),
});
export type CandidaturaPublicaEntrada = z.infer<typeof candidaturaPublicaEntradaSchema>;

export const criarDenunciaEntradaSchema = z.object({
  categoria: z.string().trim().min(2).max(80),
  descricao: z.string().trim().min(10).max(10000),
  anexo_id: idSchema.nullable().optional(),
  captcha_token: z.string().trim().optional(),
  honeypot: z.string().optional(),
  iniciado_em_ms: z.number().int().positive().optional(),
});
export type CriarDenunciaEntrada = z.infer<typeof criarDenunciaEntradaSchema>;

export const denunciaPublicaSchema = z.object({
  protocolo: z.string(),
  categoria: z.string(),
  status: z.enum(valoresEnum(StatusDenuncia)),
  resposta_publica: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type DenunciaPublicaDto = z.infer<typeof denunciaPublicaSchema>;

export const denunciaGestaoSchema = denunciaPublicaSchema.extend({
  id: idSchema,
  descricao: z.string(),
  anexo_id: idSchema.nullable(),
});
export type DenunciaGestaoDto = z.infer<typeof denunciaGestaoSchema>;

export const atualizarDenunciaEntradaSchema = z.object({
  status: z.enum(valoresEnum(StatusDenuncia)),
  resposta_publica: z.string().trim().max(5000).nullable().optional(),
});
export type AtualizarDenunciaEntrada = z.infer<typeof atualizarDenunciaEntradaSchema>;

export const listarDenunciasQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusDenuncia)).optional(),
});
export type ListarDenunciasQuery = z.infer<typeof listarDenunciasQuerySchema>;
