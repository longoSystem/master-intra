import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusNewsletter, TipoBlocoHotsite } from './enumsFase3.js';
import { referenciaSchema } from './perfil.js';

const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug deve conter apenas letras minúsculas, números e hífens');

const urlSeguraCanais = z
  .string()
  .trim()
  .url('URL inválida')
  .max(500)
  .refine((u) => /^https?:\/\//i.test(u), 'URL deve iniciar com http:// ou https://');

// ---------------------------------------------------------------------------
// Blogs (RF-CAN-02)
// ---------------------------------------------------------------------------

export const salvarBlogEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    slug: slugSchema,
    descricao: z.string().trim().max(500).nullable().optional(),
    ativo: z.boolean().default(true),
    autores_ids: z.array(idSchema).min(1).max(50),
  })
  .strict();
export type SalvarBlogEntrada = z.infer<typeof salvarBlogEntradaSchema>;

export const blogSchema = z.object({
  id: idSchema,
  nome: z.string(),
  slug: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  autores: z.array(referenciaSchema),
  criado_em: dataHoraIsoSchema,
});
export type BlogDto = z.infer<typeof blogSchema>;

export const criarPostBlogEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    resumo: z.string().trim().max(500).nullable().optional(),
    corpo_html: z.string().trim().min(1).max(100_000),
    categoria_id: idSchema.nullable().optional(),
    imagem_anexo_id: idSchema.nullable().optional(),
    regra: regraVisibilidadeSchema,
  })
  .strict();
export type CriarPostBlogEntrada = z.infer<typeof criarPostBlogEntradaSchema>;

export const postBlogSchema = z.object({
  id: idSchema,
  blog_id: idSchema,
  titulo: z.string(),
  resumo: z.string().nullable(),
  corpo_html: z.string().nullable(),
  autor: referenciaSchema,
  publicado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type PostBlogDto = z.infer<typeof postBlogSchema>;

// ---------------------------------------------------------------------------
// Hotsites por blocos tipados (RF-CAN-03)
// ---------------------------------------------------------------------------

export const configuracaoBlocoHotsiteSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal(TipoBlocoHotsite.TEXTO),
    titulo: z.string().trim().max(200).optional(),
    html: z.string().min(1).max(50_000),
  }),
  z.object({
    tipo: z.literal(TipoBlocoHotsite.IMAGEM),
    anexo_id: idSchema.optional(),
    url: urlSeguraCanais.optional(),
    legenda: z.string().trim().max(300).optional(),
  }),
  z.object({
    tipo: z.literal(TipoBlocoHotsite.VIDEO),
    url: urlSeguraCanais,
    titulo: z.string().trim().max(200).optional(),
  }),
  z.object({
    tipo: z.literal(TipoBlocoHotsite.BOTAO),
    rotulo: z.string().trim().min(1).max(80),
    url: urlSeguraCanais,
  }),
  z.object({
    tipo: z.literal(TipoBlocoHotsite.GALERIA),
    anexos_ids: z.array(idSchema).min(1).max(20),
  }),
  z.object({
    tipo: z.literal(TipoBlocoHotsite.FORMULARIO),
    titulo: z.string().trim().min(1).max(200),
    campos: z.array(z.object({ nome: z.string().trim().min(1).max(80), obrigatorio: z.boolean().default(false) })).min(1).max(20),
  }),
]);
export type ConfiguracaoBlocoHotsite = z.infer<typeof configuracaoBlocoHotsiteSchema>;

export const blocoHotsiteEntradaSchema = z
  .object({
    ordem: z.number().int().min(0).max(500),
    configuracao: configuracaoBlocoHotsiteSchema,
  })
  .strict();
export type BlocoHotsiteEntrada = z.infer<typeof blocoHotsiteEntradaSchema>;

export const salvarHotsiteEntradaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(200),
    slug: slugSchema,
    publicado: z.boolean().default(false),
    expira_em: dataHoraIsoSchema.nullable().optional(),
    regra: regraVisibilidadeSchema.optional(),
    blocos: z.array(blocoHotsiteEntradaSchema).max(50).default([]),
  })
  .strict();
export type SalvarHotsiteEntrada = z.infer<typeof salvarHotsiteEntradaSchema>;

export const hotsiteBlocoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoBlocoHotsite)),
  ordem: z.number().int().min(0),
  configuracao: configuracaoBlocoHotsiteSchema,
});
export type HotsiteBlocoDto = z.infer<typeof hotsiteBlocoSchema>;

export const hotsiteSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  slug: z.string(),
  conteudo_id: idSchema.nullable(),
  publicado: z.boolean(),
  publicado_em: dataHoraIsoSchema.nullable(),
  expira_em: dataHoraIsoSchema.nullable(),
  criado_por_id: idSchema,
  blocos: z.array(hotsiteBlocoSchema),
  criado_em: dataHoraIsoSchema,
});
export type HotsiteDto = z.infer<typeof hotsiteSchema>;

// ---------------------------------------------------------------------------
// Newsletters (RF-CAN-04 / RF-CAN-05)
// ---------------------------------------------------------------------------

export const salvarNewsletterEntradaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(200),
    assunto: z.string().trim().min(2).max(200),
    corpo_html: z.string().trim().min(1).max(200_000),
    agendada_em: dataHoraIsoSchema.nullable().optional(),
    destinatarios_ids: z.array(idSchema).min(1).max(5000).optional(),
  })
  .strict();
export type SalvarNewsletterEntrada = z.infer<typeof salvarNewsletterEntradaSchema>;

export const enviarNewsletterEntradaSchema = z
  .object({
    destinatarios_ids: z.array(idSchema).min(1).max(5000).optional(),
  })
  .strict();
export type EnviarNewsletterEntrada = z.infer<typeof enviarNewsletterEntradaSchema>;

export const metricasNewsletterSchema = z.object({
  total_envios: z.number().int().min(0),
  enviados: z.number().int().min(0),
  falhas: z.number().int().min(0),
  aberturas: z.number().int().min(0),
  cliques: z.number().int().min(0),
});
export type MetricasNewsletterDto = z.infer<typeof metricasNewsletterSchema>;

export const newsletterSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  assunto: z.string(),
  corpo_html: z.string(),
  status: z.enum(valoresEnum(StatusNewsletter)),
  agendada_em: dataHoraIsoSchema.nullable(),
  enviada_em: dataHoraIsoSchema.nullable(),
  criado_por_id: idSchema,
  metricas: metricasNewsletterSchema,
  criado_em: dataHoraIsoSchema,
});
export type NewsletterDto = z.infer<typeof newsletterSchema>;

export const cliqueNewsletterQuerySchema = z.object({
  token: z.string().min(10).max(1024),
  url: urlSeguraCanais,
});
export type CliqueNewsletterQuery = z.infer<typeof cliqueNewsletterQuerySchema>;

// ---------------------------------------------------------------------------
// TV Corporativa (RF-CAN-06 / RF-CAN-07 / RF-CAN-08 / RN-CAN-01)
// ---------------------------------------------------------------------------

export const salvarTvLocalEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    unidade_id: idSchema.nullable().optional(),
    descricao: z.string().trim().max(300).nullable().optional(),
    ativo: z.boolean().default(true),
  })
  .strict();
export type SalvarTvLocalEntrada = z.infer<typeof salvarTvLocalEntradaSchema>;

export const tvLocalSchema = z.object({
  id: idSchema,
  nome: z.string(),
  unidade_id: idSchema.nullable(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type TvLocalDto = z.infer<typeof tvLocalSchema>;

export const salvarTvProgramacaoEntradaSchema = z
  .object({
    tv_local_id: idSchema,
    titulo: z.string().trim().min(2).max(150),
    ativa: z.boolean().default(true),
  })
  .strict();
export type SalvarTvProgramacaoEntrada = z.infer<typeof salvarTvProgramacaoEntradaSchema>;

export const salvarTvItemEntradaSchema = z
  .object({
    programacao_id: idSchema,
    conteudo_id: idSchema.nullable().optional(),
    anexo_id: idSchema.nullable().optional(),
    titulo: z.string().trim().min(2).max(200),
    ordem: z.number().int().min(0).max(1000).default(0),
    duracao_segundos: z.number().int().min(3).max(3600).default(15),
    inicio_em: dataHoraIsoSchema.nullable().optional(),
    termino_em: dataHoraIsoSchema.nullable().optional(),
    ativo: z.boolean().default(true),
  })
  .strict()
  .refine((v) => !v.inicio_em || !v.termino_em || Date.parse(v.termino_em) > Date.parse(v.inicio_em), {
    message: 'Término deve ser posterior ao início',
    path: ['termino_em'],
  });
export type SalvarTvItemEntrada = z.infer<typeof salvarTvItemEntradaSchema>;

export const tvItemSchema = z.object({
  id: idSchema,
  programacao_id: idSchema,
  conteudo_id: idSchema.nullable(),
  anexo_id: idSchema.nullable(),
  titulo: z.string(),
  ordem: z.number().int(),
  duracao_segundos: z.number().int(),
  inicio_em: dataHoraIsoSchema.nullable(),
  termino_em: dataHoraIsoSchema.nullable(),
  ativo: z.boolean(),
});
export type TvItemDto = z.infer<typeof tvItemSchema>;

export const tvProgramacaoSchema = z.object({
  id: idSchema,
  tv_local_id: idSchema,
  titulo: z.string(),
  ativa: z.boolean(),
  itens: z.array(tvItemSchema),
  criado_em: dataHoraIsoSchema,
});
export type TvProgramacaoDto = z.infer<typeof tvProgramacaoSchema>;

export const tvPlaylistRespostaSchema = z.object({
  local: tvLocalSchema,
  gerado_em: dataHoraIsoSchema,
  itens: z.array(tvItemSchema),
});
export type TvPlaylistResposta = z.infer<typeof tvPlaylistRespostaSchema>;

export const listarCanaisQuerySchema = paginacaoEntradaSchema.extend({
  termo: z.string().trim().max(100).optional(),
});
export type ListarCanaisQuery = z.infer<typeof listarCanaisQuerySchema>;
