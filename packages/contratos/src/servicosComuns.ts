import { z } from 'zod';
import {
  ModuloCodigo,
  StatusAntivirus,
  TipoConteudo,
  TipoReacao,
  valoresEnum,
} from './enums.js';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';

// ---------------------------------------------------------------------------
// JSON genérico tipado (sem `any`) — rascunhos e auditoria.
// ---------------------------------------------------------------------------
export type JsonValor = string | number | boolean | null | JsonValor[] | { [chave: string]: JsonValor };
export const jsonValorSchema: z.ZodType<JsonValor> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(jsonValorSchema), z.record(z.string(), jsonValorSchema)]),
);

/** Módulo dono de cada tipo de conteúdo (permissões e escopo da busca). */
export const MODULO_DO_CONTEUDO: Readonly<Record<TipoConteudo, ModuloCodigo>> = {
  NOTICIA: 'NTC',
  AVISO: 'AVI',
  COMUNICADO: 'COM',
  ENQUETE: 'ENQ',
  PUBLICACAO_SOCIAL: 'SOC',
  PAGINA_INSTITUCIONAL: 'INS',
  BANNER: 'INI',
  COMENTARIO: 'GER',
  EVENTO: 'EVE',
  SORTEIO: 'EVE',
  ALBUM: 'GAL',
  VIDEO: 'GAL',
  CAMPANHA_IDEIA: 'IDE',
  IDEIA: 'IDE',
  ITEM_CONHECIMENTO: 'BAS',
  RESPOSTA_CONHECIMENTO: 'BAS',
  CURSO: 'CAP',
  FLUXO: 'REQ',
  REQUISICAO: 'REQ',
  RECURSO: 'RES',
  RESERVA: 'RES',
  TAREFA: 'TAR',
  ARQUIVO: 'ARQ',
  DOCUMENTO: 'DOC',
  AUTOMACAO_PUBLICACAO: 'CPA',
  BLOG_POST: 'CAN',
  HOTSITE: 'CAN',
  STORY: 'ENG',
  RECONHECIMENTO: 'ENG',
  CLASSIFICADO: 'ENG',
  COMUNIDADE: 'ENG',
  VAGA: 'REC',
  CHAMADO: 'HLP',
  OBRA: 'BIB',
  AUDITORIA_INTERNA: 'AUD',
  CONVERSA: 'CHT',
  FORMULARIO_PUBLICO: 'EXT',
};

/** Exclusões exigem confirmação explícita (RF-GER-11). */
export const confirmacaoExclusaoQuerySchema = z.object({
  confirmar: z.literal('true', { error: 'Confirme a exclusão com confirmar=true' }),
});

// ---------------------------------------------------------------------------
// Texto rico (RF-GER-08): JSON ProseMirror (TipTap) validado por allowlist.
// ---------------------------------------------------------------------------
export const TipoNoRico = {
  DOC: 'doc', PARAGRAFO: 'paragraph', TEXTO: 'text', TITULO: 'heading', LISTA: 'bulletList',
  LISTA_ORDENADA: 'orderedList', ITEM_LISTA: 'listItem', CITACAO: 'blockquote', CODIGO: 'codeBlock',
  QUEBRA: 'hardBreak', LINHA: 'horizontalRule', IMAGEM: 'image',
} as const;
export const TipoMarcaRica = {
  NEGRITO: 'bold', ITALICO: 'italic', SUBLINHADO: 'underline', TACHADO: 'strike', CODIGO: 'code', LINK: 'link',
} as const;

const urlSegura = z
  .string()
  .max(2000)
  .refine((v) => /^(https?:\/\/|mailto:|\/(?!\/))/i.test(v), 'URL não permitida');

export interface MarcaRica {
  type: (typeof TipoMarcaRica)[keyof typeof TipoMarcaRica];
  attrs?: { href?: string } | undefined;
}
export interface NoRico {
  type: (typeof TipoNoRico)[keyof typeof TipoNoRico];
  attrs?: { level?: number; src?: string; alt?: string | null; start?: number } | undefined;
  text?: string | undefined;
  marks?: MarcaRica[] | undefined;
  content?: NoRico[] | undefined;
}

const marcaRicaSchema: z.ZodType<MarcaRica> = z
  .object({
    type: z.enum(valoresEnum(TipoMarcaRica)),
    attrs: z.object({ href: urlSegura.optional() }).strict().optional(),
  })
  .strict();

export const noRicoSchema: z.ZodType<NoRico> = z.lazy(() =>
  z
    .object({
      type: z.enum(valoresEnum(TipoNoRico)),
      attrs: z
        .object({
          level: z.number().int().min(1).max(4).optional(),
          src: urlSegura.optional(),
          alt: z.string().max(300).nullable().optional(),
          start: z.number().int().min(0).optional(),
        })
        .strict()
        .optional(),
      text: z.string().max(20000).optional(),
      marks: z.array(marcaRicaSchema).max(10).optional(),
      content: z.array(noRicoSchema).max(2000).optional(),
    })
    .strict(),
);

/** Documento TipTap completo (nó raiz `doc`). */
export const documentoRicoSchema = noRicoSchema.refine((no) => no.type === 'doc', 'O nó raiz deve ser "doc"');

// ---------------------------------------------------------------------------
// Categorias com ícone (RF-GER-13)
// ---------------------------------------------------------------------------
export const categoriaSchema = z.object({
  id: idSchema,
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  nome: z.string(),
  icone: z.string().nullable(),
  ordem: z.number().int(),
});
export type CategoriaDto = z.infer<typeof categoriaSchema>;

export const listarCategoriasQuerySchema = z.object({ modulo: z.enum(valoresEnum(ModuloCodigo)) });
export const salvarCategoriaEntradaSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  nome: z.string().trim().min(2).max(80),
  icone: z.string().trim().regex(/^[a-z0-9-]{1,60}$/).nullish(),
  ordem: z.number().int().min(0).max(9999).default(0),
});
export type SalvarCategoriaEntrada = z.infer<typeof salvarCategoriaEntradaSchema>;

// ---------------------------------------------------------------------------
// Comentários, reações e visualizações (RF-GER-10)
// ---------------------------------------------------------------------------
export const comentarioSchema = z.object({
  id: idSchema,
  conteudo_id: idSchema,
  comentario_pai_id: idSchema.nullable(),
  autor_id: idSchema,
  autor_nome: z.string(),
  texto: z.string(),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type ComentarioDto = z.infer<typeof comentarioSchema>;

export const criarComentarioEntradaSchema = z.object({
  texto: z.string().trim().min(1).max(2000),
  comentario_pai_id: idSchema.nullish(),
});
export type CriarComentarioEntrada = z.infer<typeof criarComentarioEntradaSchema>;

export const reagirEntradaSchema = z.object({ tipo: z.enum(valoresEnum(TipoReacao)) });
export const resumoReacoesSchema = z.object({
  total: z.number().int().min(0),
  por_tipo: z.partialRecord(z.enum(valoresEnum(TipoReacao)), z.number().int().min(0)),
  minha: z.enum(valoresEnum(TipoReacao)).nullable(),
});
export type ResumoReacoesDto = z.infer<typeof resumoReacoesSchema>;

export const visualizacaoSchema = z.object({
  usuario_id: idSchema,
  nome: z.string(),
  visualizado_em: dataHoraIsoSchema,
});
export type VisualizacaoDto = z.infer<typeof visualizacaoSchema>;

// ---------------------------------------------------------------------------
// Rascunhos com salvamento automático (RF-GER-12)
// ---------------------------------------------------------------------------
const LIMITE_RASCUNHO_BYTES = 256 * 1024;
export const rascunhoSchema = z.object({
  id: idSchema,
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  recurso_tipo: z.string(),
  recurso_id: idSchema.nullable(),
  dados: z.record(z.string(), jsonValorSchema),
  atualizado_em: dataHoraIsoSchema,
});
export type RascunhoDto = z.infer<typeof rascunhoSchema>;

export const salvarRascunhoEntradaSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  recurso_tipo: z.string().trim().regex(/^[A-Z_]{2,40}$/),
  recurso_id: idSchema.nullish(),
  dados: z
    .record(z.string(), jsonValorSchema)
    .refine((d) => JSON.stringify(d).length <= LIMITE_RASCUNHO_BYTES, 'Rascunho excede 256 KB'),
});
export type SalvarRascunhoEntrada = z.infer<typeof salvarRascunhoEntradaSchema>;

export const listarRascunhosQuerySchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)).optional(),
  recurso_tipo: z.string().trim().regex(/^[A-Z_]{2,40}$/).optional(),
  recurso_id: idSchema.optional(),
});

// ---------------------------------------------------------------------------
// Anexos (RF-GER-14 / RNF-SEG upload)
// ---------------------------------------------------------------------------
export const anexoSchema = z.object({
  id: idSchema,
  recurso_tipo: z.enum(valoresEnum(TipoConteudo)).nullable(),
  recurso_id: idSchema.nullable(),
  nome_original: z.string(),
  mime_real: z.string(),
  tamanho_bytes: z.number().int().min(0),
  sha256: z.string(),
  status_antivirus: z.enum(valoresEnum(StatusAntivirus)),
  criado_em: dataHoraIsoSchema,
});
export type AnexoDto = z.infer<typeof anexoSchema>;

/** Campos de formulário que acompanham o arquivo multipart. */
export const camposEnvioAnexoSchema = z
  .object({
    recurso_tipo: z.enum(valoresEnum(TipoConteudo)).optional(),
    recurso_id: idSchema.optional(),
  })
  .refine((c) => (c.recurso_tipo === undefined) === (c.recurso_id === undefined), {
    message: 'Informe recurso_tipo e recurso_id juntos',
    path: ['recurso_id'],
  });
export type CamposEnvioAnexo = z.infer<typeof camposEnvioAnexoSchema>;

// ---------------------------------------------------------------------------
// Busca global (RF-GER-04): FTS portuguese + unaccent, sempre filtrada por visibilidade.
// ---------------------------------------------------------------------------
export const buscaQuerySchema = paginacaoEntradaSchema.extend({
  q: z.string().trim().min(2).max(150),
  modulo: z.enum(valoresEnum(ModuloCodigo)).optional(),
});
export type BuscaQuery = z.infer<typeof buscaQuerySchema>;

export const resultadoBuscaSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoConteudo)),
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  titulo: z.string(),
  resumo: z.string().nullable(),
  publicado_em: dataHoraIsoSchema.nullable(),
  relevancia: z.number(),
});
export type ResultadoBuscaDto = z.infer<typeof resultadoBuscaSchema>;

// ---------------------------------------------------------------------------
// Auditoria (RF-ADM / RNF-SEG): consulta e exportação.
// ---------------------------------------------------------------------------
export const FormatoExportacao = { XLSX: 'xlsx', CSV: 'csv' } as const;
export type FormatoExportacao = (typeof FormatoExportacao)[keyof typeof FormatoExportacao];

const filtrosAuditoria = {
  ator_id: idSchema.optional(),
  acao: z.string().trim().max(60).optional(),
  entidade: z.string().trim().max(60).optional(),
  de: dataHoraIsoSchema.optional(),
  ate: dataHoraIsoSchema.optional(),
};
export const listarAuditoriaQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend(filtrosAuditoria);
export type ListarAuditoriaQuery = z.infer<typeof listarAuditoriaQuerySchema>;
export const exportarAuditoriaQuerySchema = z.object({
  ...filtrosAuditoria,
  formato: z.enum(valoresEnum(FormatoExportacao)).default('xlsx'),
});
export type ExportarAuditoriaQuery = z.infer<typeof exportarAuditoriaQuerySchema>;

export const logAuditoriaSchema = z.object({
  id: z.string(),
  ocorrido_em: dataHoraIsoSchema,
  ator_id: idSchema.nullable(),
  acao: z.string(),
  entidade: z.string(),
  entidade_id: z.string().nullable(),
  antes_depois: jsonValorSchema.nullable(),
  id_requisicao: z.string().nullable(),
});
export type LogAuditoriaDto = z.infer<typeof logAuditoriaSchema>;
