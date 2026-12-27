/**
 * Contratos HTTP da Fase 2 — Documentos para assinatura (DOC).
 * JSON em snake_case; datas ISO 8601 UTC; hashes em hexadecimal; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';
import { StatusPublicacao, valoresEnum } from './enums.js';
import { CriterioSignatario, FormatoDocumento } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

/** Situação do colaborador diante do documento (RF-DOC-04, RN-DOC-01). */
export const SituacaoAssinatura = {
  NAO_ASSINADO: 'NAO_ASSINADO',
  ASSINADO: 'ASSINADO',
  DESATUALIZADO: 'DESATUALIZADO',
  /** Assinou, mas saiu do público do documento. */
  DISPENSADO: 'DISPENSADO',
} as const;
export type SituacaoAssinatura = ValorDe<typeof SituacaoAssinatura>;
const situacao = z.enum(valoresEnum(SituacaoAssinatura));

export const signatarioEntradaSchema = z.discriminatedUnion('criterio', [
  z.object({ criterio: z.literal(CriterioSignatario.TODOS) }).strict(),
  z.object({ criterio: z.literal(CriterioSignatario.DEPARTAMENTO), departamento_id: idSchema }).strict(),
  z.object({ criterio: z.literal(CriterioSignatario.CARGO), cargo_id: idSchema }).strict(),
]);
export type SignatarioEntrada = z.infer<typeof signatarioEntradaSchema>;

export const versaoDocumentoEntradaSchema = z.discriminatedUnion('formato', [
  z.object({ formato: z.literal(FormatoDocumento.TEXTO), corpo_html: z.string().trim().min(1).max(200_000) }).strict(),
  z.object({ formato: z.literal(FormatoDocumento.PDF), anexo_id: idSchema }).strict(),
]);
export type VersaoDocumentoEntrada = z.infer<typeof versaoDocumentoEntradaSchema>;

const camposDocumento = {
  titulo: z.string().trim().min(3).max(200),
  descricao: z.string().trim().max(1000).nullable().default(null),
  categoria_id: idSchema.nullable().default(null),
  responsavel_id: idSchema.optional(),
  aviso_obrigatorio: z.boolean().default(false),
  prazo_dias: z.number().int().min(1).max(365).nullable().default(null),
  signatarios: z.array(signatarioEntradaSchema).min(1).max(200),
};
export const atualizarDocumentoEntradaSchema = z.object(camposDocumento).strict();
export type AtualizarDocumentoEntrada = z.infer<typeof atualizarDocumentoEntradaSchema>;
export const criarDocumentoEntradaSchema = z.object({ ...camposDocumento, versao: versaoDocumentoEntradaSchema }).strict();
export type CriarDocumentoEntrada = z.infer<typeof criarDocumentoEntradaSchema>;

export const versaoDocumentoSchema = z.object({
  id: idSchema,
  numero: z.number().int(),
  formato: z.enum(valoresEnum(FormatoDocumento)),
  hash_sha256: z.string(),
  publicada_em: dataHoraIsoSchema.nullable(),
});
export type VersaoDocumentoDto = z.infer<typeof versaoDocumentoSchema>;

export const documentoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao: z.string().nullable(),
  categoria: referenciaSchema.nullable(),
  responsavel: referenciaSchema,
  status: z.enum(valoresEnum(StatusPublicacao)),
  aviso_obrigatorio: z.boolean(),
  prazo_dias: z.number().int().nullable(),
  versao: versaoDocumentoSchema,
  publicado_em: dataHoraIsoSchema.nullable(),
});
export type DocumentoDto = z.infer<typeof documentoSchema>;

export const documentoDetalheSchema = documentoSchema.extend({
  /** Texto da versão vigente, para conferência da gestão; nulo em PDF. */
  corpo_html: z.string().nullable(),
  signatarios: z.array(
    z.object({
      criterio: z.enum(valoresEnum(CriterioSignatario)),
      departamento_id: idSchema.nullable(),
      cargo_id: idSchema.nullable(),
    }),
  ),
  versoes: z.array(versaoDocumentoSchema),
});
export type DocumentoDetalheDto = z.infer<typeof documentoDetalheSchema>;

export const listarDocumentosQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  busca: z.string().trim().max(150).optional(),
  categoria_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusPublicacao)).optional(),
});
export type ListarDocumentosQuery = z.infer<typeof listarDocumentosQuerySchema>;

export const listarMeusDocumentosQuerySchema = paginacaoEntradaSchema.extend({
  busca: z.string().trim().max(150).optional(),
  categoria_id: idSchema.optional(),
  situacao: situacao.optional(),
});
export type ListarMeusDocumentosQuery = z.infer<typeof listarMeusDocumentosQuerySchema>;

export const meuDocumentoSchema = documentoSchema.extend({
  situacao,
  prazo: dataHoraIsoSchema.nullable(),
  /** RN-DOC-02: só há assinatura depois da abertura da versão vigente. */
  aberto: z.boolean(),
  assinada_em: dataHoraIsoSchema.nullable(),
  versao_assinada: z.number().int().nullable(),
  codigo_verificacao: z.string().nullable(),
});
export type MeuDocumentoDto = z.infer<typeof meuDocumentoSchema>;

/** Abertura da versão vigente: para PDF, `corpo_html` é nulo e o arquivo sai por rota própria. */
export const conteudoDocumentoSchema = meuDocumentoSchema.extend({ corpo_html: z.string().nullable() });
export type ConteudoDocumentoDto = z.infer<typeof conteudoDocumentoSchema>;

export const assinarDocumentoEntradaSchema = z.object({ versao_id: idSchema, aceite: z.literal(true) }).strict();
export type AssinarDocumentoEntrada = z.infer<typeof assinarDocumentoEntradaSchema>;

export const assinaturaSchema = z.object({
  documento: referenciaSchema,
  versao: z.number().int(),
  signatario: referenciaSchema,
  assinada_em: dataHoraIsoSchema,
  hash_documento: z.string(),
  codigo_verificacao: z.string(),
  desatualizada: z.boolean(),
});
export type AssinaturaDto = z.infer<typeof assinaturaSchema>;

export const codigoVerificacaoSchema = z.string().trim().toUpperCase().regex(/^[0-9A-F]{32}$/, 'Código de verificação inválido');

export const relatorioAssinaturasQuerySchema = paginacaoEntradaSchema.extend({
  situacao: situacao.optional(),
  departamento_id: idSchema.optional(),
});
export type RelatorioAssinaturasQuery = z.infer<typeof relatorioAssinaturasQuerySchema>;
export const exportarAssinaturasQuerySchema = z.object({
  formato: z.enum(['xlsx', 'csv']).default('xlsx'),
  situacao: situacao.optional(),
  departamento_id: idSchema.optional(),
});
export type ExportarAssinaturasQuery = z.infer<typeof exportarAssinaturasQuerySchema>;

export const linhaAssinaturaSchema = z.object({
  usuario: referenciaSchema,
  departamento: z.string().nullable(),
  cargo: z.string().nullable(),
  situacao,
  versao_assinada: z.number().int().nullable(),
  assinada_em: dataHoraIsoSchema.nullable(),
});
export type LinhaAssinaturaDto = z.infer<typeof linhaAssinaturaSchema>;
