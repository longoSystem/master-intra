import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { DecisaoModeracao, ModeracaoPublicacao, OrigemPublicacaoAutomatica, Visibilidade, valoresEnum } from './enums.js';
import { referenciaSchema } from './perfil.js';

const textoPublicacao = z.string().trim().min(1).max(5000);

/** RF-ENQ-08: enquete anexada à publicação — entregue pela Wave 07 via port. */
export const enquetePublicacaoEntradaSchema = z.object({
  pergunta: z.string().trim().min(3).max(300),
  opcoes: z.array(z.string().trim().min(1).max(150)).min(2).max(10),
});

/** RF-SOC-01/02/08: texto, mídias, menções, emojis (texto UTF-8), agendamento, visibilidade e mural de colega. */
export const criarPublicacaoEntradaSchema = z.object({
  texto: textoPublicacao,
  midia_anexo_ids: z.array(idSchema).max(10).default([]),
  mencoes: z.array(idSchema).max(20).default([]),
  regra: regraVisibilidadeSchema.default({ visibilidade: Visibilidade.PUBLICO, criterios: [] }),
  /** Vazio: publica agora; futuro: agendada. */
  publicado_em: dataHoraIsoSchema.nullish(),
  /** Publicação na linha do tempo de um colega (RF-SOC-08). */
  alvo_usuario_id: idSchema.nullish(),
  enquete: enquetePublicacaoEntradaSchema.nullish(),
});
export type CriarPublicacaoEntrada = z.infer<typeof criarPublicacaoEntradaSchema>;

export const editarPublicacaoEntradaSchema = z.object({
  texto: textoPublicacao,
  mencoes: z.array(idSchema).max(20).default([]),
});
export type EditarPublicacaoEntrada = z.infer<typeof editarPublicacaoEntradaSchema>;

export const publicacaoSchema = z.object({
  id: idSchema,
  autor: referenciaSchema,
  alvo: referenciaSchema.nullable(),
  texto: z.string(),
  midias: z.array(z.object({ anexo_id: idSchema })),
  mencoes: z.array(referenciaSchema),
  regra: regraVisibilidadeSchema,
  publicado_em: dataHoraIsoSchema.nullable(),
  agendada: z.boolean(),
  /** RN-SOC-03: marca "editado". */
  editado_em: dataHoraIsoSchema.nullable(),
  fixada_ate: dataHoraIsoSchema.nullable(),
  origem_automatica: z.enum(valoresEnum(OrigemPublicacaoAutomatica)).nullable(),
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
  enquete_id: idSchema.nullable(),
  pode_editar: z.boolean(),
});
export type PublicacaoDto = z.infer<typeof publicacaoSchema>;

/** RF-SOC-04: feed cronológico com paginação por cursor. */
export const feedQuerySchema = z.object({
  cursor: z.string().trim().max(200).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20),
  /** Linha do tempo de uma pessoa (publicações dela ou para ela). */
  usuario_id: idSchema.optional(),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const feedSchema = z.object({
  /** Fixadas vigentes (RF-SOC-12) — só na primeira página. */
  fixadas: z.array(publicacaoSchema),
  itens: z.array(publicacaoSchema),
  proximo_cursor: z.string().nullable(),
});
export type FeedDto = z.infer<typeof feedSchema>;

/** RF-SOC-10, RN-SOC-01. */
export const denunciarPublicacaoEntradaSchema = z.object({ motivo: z.string().trim().min(3).max(500) });
export type DenunciarPublicacaoEntrada = z.infer<typeof denunciarPublicacaoEntradaSchema>;
export const resultadoDenunciaSchema = z.object({ denuncias: z.number().int().min(1), oculta: z.boolean() });
export type ResultadoDenunciaDto = z.infer<typeof resultadoDenunciaSchema>;

/** RF-SOC-11, RN-SOC-02: o autor é avisado da remoção e do motivo. */
export const moderarPublicacaoEntradaSchema = z.object({
  decisao: z.enum(valoresEnum(DecisaoModeracao)),
  motivo: z.string().trim().min(3).max(500),
});
export type ModerarPublicacaoEntrada = z.infer<typeof moderarPublicacaoEntradaSchema>;

export const publicacaoDenunciadaSchema = z.object({
  publicacao: publicacaoSchema,
  denuncias_total: z.number().int().min(1),
  motivos: z.array(z.string()),
});
export type PublicacaoDenunciadaDto = z.infer<typeof publicacaoDenunciadaSchema>;
export const listarModeracaoQuerySchema = paginacaoEntradaSchema;

/** RF-SOC-12: fixar por período. */
export const fixarPublicacaoEntradaSchema = z.object({ ate: dataHoraIsoSchema });
export type FixarPublicacaoEntrada = z.infer<typeof fixarPublicacaoEntradaSchema>;
