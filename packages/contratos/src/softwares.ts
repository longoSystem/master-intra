/**
 * Contratos HTTP da Wave 07 — Softwares e links úteis (SOF).
 * Só HTTPS (ou hosts internos autorizados por configuração) — validação final no serviço.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { TipoSoftware, valoresEnum } from './enums.js';

export const salvarCategoriaSoftwareEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(80),
    icone: z.string().trim().min(1).max(60).nullable().optional(),
    ordem: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();
export type SalvarCategoriaSoftwareEntrada = z.infer<typeof salvarCategoriaSoftwareEntradaSchema>;

export const categoriaSoftwareSchema = z.object({
  id: idSchema,
  nome: z.string(),
  icone: z.string().nullable(),
  ordem: z.number().int(),
  /** Quantidade de itens visíveis ao usuário na categoria (RF-SOF-03). */
  total: z.number().int().min(0),
});
export type CategoriaSoftwareDto = z.infer<typeof categoriaSoftwareSchema>;

export const salvarSoftwareEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoSoftware)).default(TipoSoftware.SOFTWARE),
    nome: z.string().trim().min(2).max(120),
    url: z.string().trim().min(8).max(500),
    descricao: z.string().trim().max(500).nullable().optional(),
    icone: z.string().trim().min(1).max(60).nullable().optional(),
    categoria_id: idSchema.nullable().optional(),
    regra: regraVisibilidadeSchema,
  })
  .strict();
export type SalvarSoftwareEntrada = z.infer<typeof salvarSoftwareEntradaSchema>;

export const softwareSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoSoftware)),
  nome: z.string(),
  url: z.string(),
  descricao: z.string().nullable(),
  icone: z.string().nullable(),
  categoria: z.object({ id: idSchema, nome: z.string() }).nullable(),
  acessos: z.number().int().min(0),
  favorito: z.boolean(),
  /** Só para quem gerencia (regra de visibilidade e saúde do link). */
  regra: regraVisibilidadeSchema.nullable(),
  link_ok: z.boolean().nullable(),
  link_verificado_em: dataHoraIsoSchema.nullable(),
});
export type SoftwareDto = z.infer<typeof softwareSchema>;

const booleanoQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const listarSoftwaresQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  tipo: z.enum(valoresEnum(TipoSoftware)).optional(),
  categoria_id: idSchema.optional(),
  busca: z.string().trim().min(1).max(150).optional(),
  favoritos: booleanoQuery.optional(),
});
export type ListarSoftwaresQuery = z.infer<typeof listarSoftwaresQuerySchema>;

export const maisAcessadosQuerySchema = z.object({ limite: z.coerce.number().int().min(1).max(50).default(10) });
export type MaisAcessadosQuery = z.infer<typeof maisAcessadosQuerySchema>;

export const acessoSoftwareSchema = z.object({ url: z.string(), acessos: z.number().int().min(0) });
export type AcessoSoftwareDto = z.infer<typeof acessoSoftwareSchema>;
