/**
 * Contratos HTTP da Fase 2 — Caixa de Ideias (IDE).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { SituacaoIdeia } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

export const SituacaoCampanha = { AGENDADA: 'AGENDADA', ABERTA: 'ABERTA', ENCERRADA: 'ENCERRADA' } as const;
export type SituacaoCampanha = ValorDe<typeof SituacaoCampanha>;

export const criterioCampanhaEntradaSchema = z
  .object({ nome: z.string().trim().min(2).max(150), descricao: z.string().trim().max(500).nullable().optional(), peso: z.number().int().min(1).max(100).default(1) })
  .strict();

export const salvarCampanhaEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao_html: z.string().max(50_000).nullable().optional(),
    /** Ausente = quem cria. */
    responsavel_id: idSchema.optional(),
    inicio_em: dataHoraIsoSchema,
    termino_em: dataHoraIsoSchema,
    aceita_anonimo: z.boolean().default(false),
    premiacao: z.string().trim().max(1000).nullable().optional(),
    criterios: z
      .array(criterioCampanhaEntradaSchema)
      .min(1)
      .max(20)
      .refine((v) => new Set(v.map((c) => c.nome.toLowerCase())).size === v.length, { error: 'Há critérios repetidos' }),
    regra: regraVisibilidadeSchema,
  })
  .strict()
  .refine((v) => new Date(v.termino_em).getTime() > new Date(v.inicio_em).getTime(), { error: 'O término deve ser posterior ao início', path: ['termino_em'] });
export type SalvarCampanhaEntrada = z.infer<typeof salvarCampanhaEntradaSchema>;

export const campanhaResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao_html: z.string().nullable(),
  inicio_em: dataHoraIsoSchema,
  termino_em: dataHoraIsoSchema,
  situacao: z.enum(valoresEnum(SituacaoCampanha)),
  responsavel: referenciaSchema,
  total_ideias: z.number().int().min(0),
  aceita_anonimo: z.boolean(),
});
export type CampanhaResumoDto = z.infer<typeof campanhaResumoSchema>;
export const campanhaDetalheSchema = campanhaResumoSchema.extend({
  premiacao: z.string().nullable(),
  criterios: z.array(z.object({ id: idSchema, nome: z.string(), descricao: z.string().nullable(), peso: z.number(), ordem: z.number().int() })),
  regra: regraVisibilidadeSchema,
  pode_gerenciar: z.boolean(),
  pode_avaliar: z.boolean(),
  pode_enviar: z.boolean(),
});
export type CampanhaDetalheDto = z.infer<typeof campanhaDetalheSchema>;
export const listarCampanhasQuerySchema = paginacaoEntradaSchema.extend({
  situacao: z.enum(valoresEnum(SituacaoCampanha)).optional(),
  busca: z.string().trim().min(1).max(150).optional(),
});
export type ListarCampanhasQuery = z.infer<typeof listarCampanhasQuerySchema>;

export const enviarIdeiaEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao_html: z.string().trim().min(3).max(50_000),
    anonima: z.boolean().default(false),
    anexo_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => !(v.anonima && v.anexo_id), { error: 'Ideia anônima não aceita anexo, que identificaria o autor', path: ['anexo_id'] });
export type EnviarIdeiaEntrada = z.infer<typeof enviarIdeiaEntradaSchema>;

export const ideiaResumoSchema = z.object({
  id: idSchema,
  campanha: z.object({ id: idSchema, titulo: z.string() }),
  titulo: z.string(),
  situacao: z.enum(valoresEnum(SituacaoIdeia)),
  /** `null` em ideia anônima. */
  autor: referenciaSchema.nullable(),
  anonima: z.boolean(),
  total_votos: z.number().int().min(0),
  total_comentarios: z.number().int().min(0),
  votei: z.boolean(),
  premio: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type IdeiaResumoDto = z.infer<typeof ideiaResumoSchema>;

export const retornoIdeiaSchema = z.object({ situacao: z.enum(valoresEnum(SituacaoIdeia)), mensagem: z.string(), criado_em: dataHoraIsoSchema });
export const ideiaDetalheSchema = ideiaResumoSchema.extend({
  descricao_html: z.string(),
  possui_anexo: z.boolean(),
  tarefa_id: idSchema.nullable(),
  /** Retornos: só para o autor e quem avalia. */
  retornos: z.array(retornoIdeiaSchema),
  /** Média ponderada 0..10: só para quem avalia. */
  nota_media: z.number().nullable(),
  minhas_notas: z.array(z.object({ criterio_id: idSchema, nota: z.number(), comentario: z.string().nullable() })),
  pode_votar: z.boolean(),
  pode_avaliar: z.boolean(),
});
export type IdeiaDetalheDto = z.infer<typeof ideiaDetalheSchema>;

/** O código de acompanhamento aparece uma única vez, só em ideia anônima. */
export const ideiaEnviadaSchema = z.object({ id: idSchema, codigo_acompanhamento: z.string().nullable() });
export type IdeiaEnviadaDto = z.infer<typeof ideiaEnviadaSchema>;
export const acompanharIdeiaEntradaSchema = z.object({ codigo: z.string().trim().min(20).max(200) }).strict();
export const acompanhamentoIdeiaSchema = z.object({
  titulo: z.string(),
  campanha_titulo: z.string(),
  situacao: z.enum(valoresEnum(SituacaoIdeia)),
  premio: z.string().nullable(),
  retornos: z.array(retornoIdeiaSchema),
});
export type AcompanhamentoIdeiaDto = z.infer<typeof acompanhamentoIdeiaSchema>;

export const OrdemIdeias = { RECENTES: 'RECENTES', MAIS_VOTADAS: 'MAIS_VOTADAS' } as const;
export type OrdemIdeias = ValorDe<typeof OrdemIdeias>;
export const listarIdeiasQuerySchema = paginacaoEntradaSchema.extend({
  campanha_id: idSchema.optional(),
  situacao: z.enum(valoresEnum(SituacaoIdeia)).optional(),
  minhas: z.stringbool().default(false),
  busca: z.string().trim().min(1).max(150).optional(),
  ordem: z.enum(valoresEnum(OrdemIdeias)).default(OrdemIdeias.RECENTES),
});
export type ListarIdeiasQuery = z.infer<typeof listarIdeiasQuerySchema>;

export const comentarIdeiaEntradaSchema = z.object({ texto: z.string().trim().min(1).max(2000) }).strict();
export const comentarioIdeiaSchema = z.object({ id: idSchema, autor: referenciaSchema, texto: z.string(), criado_em: dataHoraIsoSchema, pode_excluir: z.boolean() });
export type ComentarioIdeiaDto = z.infer<typeof comentarioIdeiaSchema>;

export const avaliarIdeiaEntradaSchema = z
  .object({
    notas: z
      .array(z.object({ criterio_id: idSchema, nota: z.number().int().min(0).max(10), comentario: z.string().trim().max(1000).nullable().optional() }).strict())
      .min(1)
      .max(20),
  })
  .strict();
export type AvaliarIdeiaEntrada = z.infer<typeof avaliarIdeiaEntradaSchema>;

/** RN-IDE-02: toda decisão exige a mensagem de retorno ao autor. */
export const decidirIdeiaEntradaSchema = z
  .object({ situacao: z.enum([SituacaoIdeia.APROVADA, SituacaoIdeia.RECUSADA, SituacaoIdeia.IMPLANTADA]), mensagem: z.string().trim().min(3).max(2000) })
  .strict();
export type DecidirIdeiaEntrada = z.infer<typeof decidirIdeiaEntradaSchema>;
export const premiarIdeiaEntradaSchema = z.object({ premio: z.string().trim().min(2).max(200), mensagem: z.string().trim().min(3).max(2000) }).strict();
export type PremiarIdeiaEntrada = z.infer<typeof premiarIdeiaEntradaSchema>;
export const converterIdeiaEntradaSchema = z.object({ responsavel_id: idSchema, prazo_em: dataHoraIsoSchema.nullable().optional() }).strict();
export type ConverterIdeiaEntrada = z.infer<typeof converterIdeiaEntradaSchema>;
