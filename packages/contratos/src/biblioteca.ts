import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusEmprestimo, StatusReservaObra, TipoObraBiblioteca } from './enumsFase3.js';

export const exemplarSchema = z.object({
  id: idSchema,
  obra_id: idSchema,
  codigo_patrimonio: z.string(),
  unidade_id: idSchema.nullable(),
  disponivel: z.boolean(),
});
export type ExemplarDto = z.infer<typeof exemplarSchema>;

export const obraSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  autor: z.string(),
  isbn: z.string().nullable(),
  assunto: z.string().nullable(),
  tipo: z.enum(valoresEnum(TipoObraBiblioteca)),
  anexo_digital_id: idSchema.nullable(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  exemplares_disponiveis: z.number().int().min(0),
  exemplares_total: z.number().int().min(0),
  nota_media: z.number().min(0).max(5).nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ObraDto = z.infer<typeof obraSchema>;

export const salvarObraEntradaSchema = z.object({
  titulo: z.string().trim().min(2).max(200),
  autor: z.string().trim().min(2).max(150),
  isbn: z.string().trim().max(32).nullable().optional(),
  assunto: z.string().trim().max(120).nullable().optional(),
  tipo: z.enum(valoresEnum(TipoObraBiblioteca)),
  anexo_digital_id: idSchema.nullable().optional(),
  descricao: z.string().trim().max(5000).nullable().optional(),
  ativo: z.boolean().optional().default(true),
});
export type SalvarObraEntrada = z.infer<typeof salvarObraEntradaSchema>;

export const criarExemplarEntradaSchema = z.object({
  codigo_patrimonio: z.string().trim().min(1).max(60),
  unidade_id: idSchema.nullable().optional(),
});
export type CriarExemplarEntrada = z.infer<typeof criarExemplarEntradaSchema>;

export const listarObrasQuerySchema = paginacaoEntradaSchema.extend({
  busca: z.string().trim().max(120).optional(),
  assunto: z.string().trim().max(120).optional(),
  tipo: z.enum(valoresEnum(TipoObraBiblioteca)).optional(),
  disponivel: z.coerce.boolean().optional(),
});
export type ListarObrasQuery = z.infer<typeof listarObrasQuerySchema>;

export const emprestimoSchema = z.object({
  id: idSchema,
  exemplar_id: idSchema,
  obra_id: idSchema,
  obra_titulo: z.string(),
  codigo_patrimonio: z.string(),
  usuario_id: idSchema,
  retirado_em: dataHoraIsoSchema,
  prazo_em: dataHoraIsoSchema,
  renovacoes: z.number().int().min(0),
  devolvido_em: dataHoraIsoSchema.nullable(),
  status: z.enum(valoresEnum(StatusEmprestimo)),
});
export type EmprestimoDto = z.infer<typeof emprestimoSchema>;

export const criarEmprestimoEntradaSchema = z.object({
  exemplar_id: idSchema,
  usuario_id: idSchema.optional(),
});
export type CriarEmprestimoEntrada = z.infer<typeof criarEmprestimoEntradaSchema>;

export const listarEmprestimosQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusEmprestimo)).optional(),
  usuario_id: idSchema.optional(),
});
export type ListarEmprestimosQuery = z.infer<typeof listarEmprestimosQuerySchema>;

export const reservaObraSchema = z.object({
  id: idSchema,
  obra_id: idSchema,
  obra_titulo: z.string(),
  usuario_id: idSchema,
  posicao_fila: z.number().int().positive(),
  status: z.enum(valoresEnum(StatusReservaObra)),
  notificado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ReservaObraDto = z.infer<typeof reservaObraSchema>;

export const avaliarObraEntradaSchema = z.object({
  nota: z.number().int().min(1).max(5),
  comentario: z.string().trim().max(1000).nullable().optional(),
});
export type AvaliarObraEntrada = z.infer<typeof avaliarObraEntradaSchema>;

export const obraAvaliacaoSchema = z.object({
  id: idSchema,
  obra_id: idSchema,
  usuario_id: idSchema,
  usuario_nome: z.string(),
  nota: z.number().int().min(1).max(5),
  comentario: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ObraAvaliacaoDto = z.infer<typeof obraAvaliacaoSchema>;

export const regrasBibliotecaSchema = z.object({
  limite_itens: z.number().int().min(1).max(20).default(2),
  dias_emprestimo: z.number().int().min(1).max(90).default(15),
  max_renovacoes: z.number().int().min(0).max(10).default(1),
});
export type RegrasBibliotecaDto = z.infer<typeof regrasBibliotecaSchema>;
