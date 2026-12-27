/**
 * Contratos HTTP da Fase 2 — Arquivos (ARQ).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';
import { StatusAntivirus, valoresEnum } from './enums.js';
import { NivelPermissaoArquivo } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];
const nivel = z.enum(valoresEnum(NivelPermissaoArquivo));

export const BeneficiarioArquivo = {
  TODOS: 'TODOS',
  USUARIO: 'USUARIO',
  DEPARTAMENTO: 'DEPARTAMENTO',
  CARGO: 'CARGO',
  SEGMENTO: 'SEGMENTO',
} as const;
export type BeneficiarioArquivo = ValorDe<typeof BeneficiarioArquivo>;

export const permissaoArquivoSchema = z
  .object({ beneficiario: z.enum(valoresEnum(BeneficiarioArquivo)), beneficiario_id: idSchema.nullable().default(null), nivel })
  .strict()
  .refine((p) => (p.beneficiario === BeneficiarioArquivo.TODOS) === (p.beneficiario_id === null), {
    error: 'Informe o beneficiário, ou nenhum para todos',
    path: ['beneficiario_id'],
  });
export type PermissaoArquivoDto = z.infer<typeof permissaoArquivoSchema>;

/** RN-ARQ-01: com `herda`, valem as permissões da pasta acima e a lista deve vir vazia. */
export const definirPermissoesEntradaSchema = z
  .object({ herda: z.boolean(), permissoes: z.array(permissaoArquivoSchema).max(200).default([]) })
  .strict()
  .refine((v) => new Set(v.permissoes.map((p) => `${p.beneficiario}:${p.beneficiario_id ?? ''}`)).size === v.permissoes.length, {
    error: 'Beneficiário repetido',
    path: ['permissoes'],
  });
export type DefinirPermissoesEntrada = z.infer<typeof definirPermissoesEntradaSchema>;
export const permissoesItemSchema = z.object({ herda: z.boolean(), permissoes: z.array(permissaoArquivoSchema) });
export type PermissoesItemDto = z.infer<typeof permissoesItemSchema>;

const nomeItem = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\\/:*?"<>|\p{Cc}]+$/u, 'O nome contém caracteres não permitidos');

export const criarPastaEntradaSchema = z.object({ nome: nomeItem.max(150), pasta_pai_id: idSchema.nullable().default(null) }).strict();
export type CriarPastaEntrada = z.infer<typeof criarPastaEntradaSchema>;
/** `pasta_pai_id: null` move para a raiz; ausente mantém. */
export const editarPastaEntradaSchema = z.object({ nome: nomeItem.max(150).optional(), pasta_pai_id: idSchema.nullable().optional() }).strict();
export type EditarPastaEntrada = z.infer<typeof editarPastaEntradaSchema>;
export const editarArquivoEntradaSchema = z.object({ nome: nomeItem.max(255).optional(), pasta_id: idSchema.optional() }).strict();
export type EditarArquivoEntrada = z.infer<typeof editarArquivoEntradaSchema>;

export const pastaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  pasta_pai_id: idSchema.nullable(),
  criado_por: referenciaSchema,
  herda_permissoes: z.boolean(),
  nivel,
  criado_em: dataHoraIsoSchema,
});
export type PastaDto = z.infer<typeof pastaSchema>;

export const arquivoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  pasta_id: idSchema,
  criado_por: referenciaSchema,
  herda_permissoes: z.boolean(),
  versao_atual: z.number().int(),
  mime: z.string(),
  tamanho_bytes: z.number().int(),
  /** RN-ARQ-02: só LIMPO (ou NAO_VERIFICADO sem antivírus configurado) é servido. */
  status_antivirus: z.enum(valoresEnum(StatusAntivirus)),
  pre_visualizavel: z.boolean(),
  nivel,
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type ArquivoDto = z.infer<typeof arquivoSchema>;

/** Sem pasta = raiz, com os itens compartilhados cuja pasta de origem o usuário não vê. */
export const conteudoPastaSchema = z.object({ pasta: pastaSchema.nullable(), caminho: z.array(referenciaSchema), pastas: z.array(pastaSchema), arquivos: z.array(arquivoSchema) });
export type ConteudoPastaDto = z.infer<typeof conteudoPastaSchema>;
export const conteudoPastaQuerySchema = z.object({ pasta_id: idSchema.optional() });

export const CategoriaArquivo = { PDF: 'PDF', IMAGEM: 'IMAGEM', VIDEO: 'VIDEO', TEXTO: 'TEXTO', OUTRO: 'OUTRO' } as const;
export type CategoriaArquivo = ValorDe<typeof CategoriaArquivo>;
/** RF-ARQ-06: `busca` cobre o nome e o texto extraído. */
export const buscarArquivosQuerySchema = paginacaoEntradaSchema.extend({
  busca: z.string().trim().min(1).max(200).optional(),
  tipo: z.enum(valoresEnum(CategoriaArquivo)).optional(),
  autor_id: idSchema.optional(),
  de: z.iso.date().optional(),
  ate: z.iso.date().optional(),
  ...ordenacaoSchema.shape,
});
export type BuscarArquivosQuery = z.infer<typeof buscarArquivosQuerySchema>;

/** RF-ARQ-03: cada arquivo do envio tem o próprio resultado. */
export const envioArquivoSchema = z.object({ nome: z.string(), arquivo: arquivoSchema.nullable(), erro: z.string().nullable() });
export type EnvioArquivoDto = z.infer<typeof envioArquivoSchema>;

export const versaoArquivoSchema = z.object({
  numero: z.number().int(),
  atual: z.boolean(),
  enviado_por: referenciaSchema,
  tamanho_bytes: z.number().int(),
  mime: z.string(),
  status_antivirus: z.enum(valoresEnum(StatusAntivirus)),
  restaurada_de_numero: z.number().int().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type VersaoArquivoDto = z.infer<typeof versaoArquivoSchema>;
export const versaoQuerySchema = z.object({ versao: z.coerce.number().int().positive().optional() });

export const downloadArquivoSchema = z.object({ usuario: referenciaSchema, versao: z.number().int(), criado_em: dataHoraIsoSchema });
export type DownloadArquivoDto = z.infer<typeof downloadArquivoSchema>;

export const criarLinkDownloadEntradaSchema = z
  .object({ validade_minutos: z.number().int().min(1).max(1440).default(15), versao: z.number().int().positive().optional() })
  .strict();
export type CriarLinkDownloadEntrada = z.infer<typeof criarLinkDownloadEntradaSchema>;
/** O token só é exibido na criação e só serve ao usuário que o gerou (RN-ARQ-03). */
export const linkDownloadSchema = z.object({ token: z.string(), expira_em: dataHoraIsoSchema });
export type LinkDownloadDto = z.infer<typeof linkDownloadSchema>;

export const TipoItemLixeira = { PASTA: 'PASTA', ARQUIVO: 'ARQUIVO' } as const;
export type TipoItemLixeira = ValorDe<typeof TipoItemLixeira>;
export const itemLixeiraSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoItemLixeira)),
  nome: z.string(),
  excluido_por: referenciaSchema,
  excluido_em: dataHoraIsoSchema,
  expurgar_em: dataHoraIsoSchema,
});
export type ItemLixeiraDto = z.infer<typeof itemLixeiraSchema>;
