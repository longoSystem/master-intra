/**
 * Contratos HTTP da Fase 2 — Galerias de fotos e vídeos (GAL).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { BaseLegalLgpd, valoresEnum } from './enums.js';
import { OrigemVideo, StatusPedidoRemocao, StatusProcessamentoMidia, TipoMidiaGaleria } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

/** Provedores aceitos em vídeo por link (RF-GAL-06). */
export const HOSTS_VIDEO_PERMITIDOS: readonly string[] = ['www.youtube.com', 'youtube.com', 'youtu.be', 'www.youtube-nocookie.com', 'vimeo.com', 'player.vimeo.com'];

export function urlVideoPermitida(valor: string): boolean {
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && url.username === '' && url.password === '' && url.port === '' && HOSTS_VIDEO_PERMITIDOS.includes(url.hostname);
  } catch {
    return false;
  }
}

export const salvarCategoriaGaleriaEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoMidiaGaleria)),
    nome: z.string().trim().min(2).max(100),
    icone: z.string().trim().regex(/^[a-z][a-z0-9-]{0,59}$/, 'Use o nome do ícone em minúsculas'),
    ordem: z.number().int().min(0).max(999).default(0),
  })
  .strict();
export type SalvarCategoriaGaleriaEntrada = z.infer<typeof salvarCategoriaGaleriaEntradaSchema>;

export const categoriaGaleriaSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoMidiaGaleria)),
  nome: z.string(),
  icone: z.string(),
  ordem: z.number().int(),
});
export type CategoriaGaleriaDto = z.infer<typeof categoriaGaleriaSchema>;
export const listarCategoriasGaleriaQuerySchema = z.object({ tipo: z.enum(valoresEnum(TipoMidiaGaleria)).optional() });

const camposMidia = {
  titulo: z.string().trim().min(3).max(200),
  descricao: z.string().trim().max(500).nullable().optional(),
  categoria_id: idSchema,
  /** Vazio = agora. */
  publicado_em: dataHoraIsoSchema.nullable().optional(),
  regra: regraVisibilidadeSchema,
  /** RN-GAL-02: base legal do uso de imagem. */
  base_legal: z.enum(valoresEnum(BaseLegalLgpd)),
  finalidade_imagem: z.string().trim().max(300).nullable().optional(),
};

const anexosFotosSchema = z
  .array(idSchema)
  .max(100)
  .refine((v) => new Set(v).size === v.length, { error: 'Há fotos repetidas' });

export const salvarAlbumEntradaSchema = z.object({ ...camposMidia, fotos_anexo_ids: anexosFotosSchema.default([]) }).strict();
export type SalvarAlbumEntrada = z.infer<typeof salvarAlbumEntradaSchema>;
export const atualizarAlbumEntradaSchema = z.object(camposMidia).strict();
export type AtualizarAlbumEntrada = z.infer<typeof atualizarAlbumEntradaSchema>;

export const adicionarFotosEntradaSchema = z.object({ anexo_ids: anexosFotosSchema.min(1) }).strict();
export type AdicionarFotosEntrada = z.infer<typeof adicionarFotosEntradaSchema>;
export const atualizarFotoEntradaSchema = z.object({ legenda: z.string().trim().max(300).nullable() }).strict();

export const fotoSchema = z.object({
  id: idSchema,
  legenda: z.string().nullable(),
  status_processamento: z.enum(valoresEnum(StatusProcessamentoMidia)),
  erro: z.string().nullable(),
  largura: z.number().int().nullable(),
  altura: z.number().int().nullable(),
  enviada_por: referenciaSchema.nullable(),
  /** Só quem gerencia recebe fotos ocultadas. */
  ocultada: z.boolean(),
});
export type FotoDto = z.infer<typeof fotoSchema>;

/** RF-GAL-08: progresso do envio múltiplo. */
export const progressoFotosSchema = z.object({
  total: z.number().int().min(0),
  processadas: z.number().int().min(0),
  pendentes: z.number().int().min(0),
  falhas: z.number().int().min(0),
});
export type ProgressoFotosDto = z.infer<typeof progressoFotosSchema>;

const resumoMidia = {
  id: idSchema,
  titulo: z.string(),
  descricao: z.string().nullable(),
  categoria: referenciaSchema,
  autor: referenciaSchema,
  publicado_em: dataHoraIsoSchema.nullable(),
  visualizacoes: z.number().int().min(0),
};

export const albumResumoSchema = z.object({ ...resumoMidia, quantidade_fotos: z.number().int().min(0), capa_foto_id: idSchema.nullable() });
export type AlbumResumoDto = z.infer<typeof albumResumoSchema>;
const gestaoMidia = {
  regra: regraVisibilidadeSchema,
  base_legal: z.enum(valoresEnum(BaseLegalLgpd)),
  finalidade_imagem: z.string().nullable(),
  pode_gerenciar: z.boolean(),
};
export const albumDetalheSchema = albumResumoSchema.extend(gestaoMidia);
export type AlbumDetalheDto = z.infer<typeof albumDetalheSchema>;

export const salvarVideoEntradaSchema = z
  .object({
    ...camposMidia,
    origem: z.enum(valoresEnum(OrigemVideo)),
    /** Obrigatório na criação com origem ARQUIVO; na edição, ausente mantém o arquivo atual. */
    anexo_id: idSchema.optional(),
    url: z.string().trim().max(500).refine(urlVideoPermitida, { error: 'Use um link https de um provedor de vídeo permitido' }).optional(),
    duracao_segundos: z.number().int().min(1).max(86_400).nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.origem === OrigemVideo.LINK && v.url === undefined) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Informe o link do vídeo' });
    if (v.origem === OrigemVideo.LINK && v.anexo_id !== undefined) ctx.addIssue({ code: 'custom', path: ['anexo_id'], message: 'Vídeo por link não aceita arquivo' });
    if (v.origem === OrigemVideo.ARQUIVO && v.url !== undefined) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Vídeo por arquivo não aceita link' });
  });
export type SalvarVideoEntrada = z.infer<typeof salvarVideoEntradaSchema>;

export const videoResumoSchema = z.object({
  ...resumoMidia,
  origem: z.enum(valoresEnum(OrigemVideo)),
  url: z.string().nullable(),
  duracao_segundos: z.number().int().nullable(),
  ocultado: z.boolean(),
});
export type VideoResumoDto = z.infer<typeof videoResumoSchema>;
export const videoDetalheSchema = videoResumoSchema.extend(gestaoMidia);
export type VideoDetalheDto = z.infer<typeof videoDetalheSchema>;

/** RF-GAL-03: Meus ou Todos, por categoria. */
export const listarGaleriaQuerySchema = paginacaoEntradaSchema.extend({
  meus: z.stringbool().default(false),
  categoria_id: idSchema.optional(),
  busca: z.string().trim().min(1).max(150).optional(),
});
export type ListarGaleriaQuery = z.infer<typeof listarGaleriaQuerySchema>;

// ------------------------------------------------------------------ pedidos de remoção (RF-GAL-09)

export const AlvoRemocaoImagem = { FOTO_ALBUM: 'FOTO_ALBUM', FOTO_EVENTO: 'FOTO_EVENTO', VIDEO: 'VIDEO' } as const;
export type AlvoRemocaoImagem = ValorDe<typeof AlvoRemocaoImagem>;

export const pedirRemocaoEntradaSchema = z
  .object({
    alvo: z.enum(valoresEnum(AlvoRemocaoImagem)),
    /** Id da foto ou do vídeo. */
    alvo_id: idSchema,
    motivo: z.string().trim().min(3).max(1000),
  })
  .strict();
export type PedirRemocaoEntrada = z.infer<typeof pedirRemocaoEntradaSchema>;

export const analisarRemocaoEntradaSchema = z.object({ aceitar: z.boolean(), resposta: z.string().trim().min(3).max(1000) }).strict();
export type AnalisarRemocaoEntrada = z.infer<typeof analisarRemocaoEntradaSchema>;

export const pedidoRemocaoSchema = z.object({
  id: idSchema,
  alvo: z.enum(valoresEnum(AlvoRemocaoImagem)),
  alvo_id: idSchema,
  conteudo_id: idSchema,
  conteudo_titulo: z.string(),
  solicitante: referenciaSchema,
  motivo: z.string(),
  base_legal: z.enum(valoresEnum(BaseLegalLgpd)).nullable(),
  status: z.enum(valoresEnum(StatusPedidoRemocao)),
  solicitacao_lgpd_id: idSchema.nullable(),
  resposta: z.string().nullable(),
  analisado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type PedidoRemocaoDto = z.infer<typeof pedidoRemocaoSchema>;

export const listarPedidosRemocaoQuerySchema = paginacaoEntradaSchema.extend({ status: z.enum(valoresEnum(StatusPedidoRemocao)).optional() });
export type ListarPedidosRemocaoQuery = z.infer<typeof listarPedidosRemocaoQuerySchema>;
