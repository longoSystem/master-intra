import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { DecisaoModeracao, ModeracaoPublicacao, valoresEnum } from './enums.js';
import { PapelComunidade, StatusMembroComunidade, TipoComunidade } from './enumsFase3.js';
import { referenciaSchema } from './perfil.js';

/** RN-ENG-02: limite mensal padrão de reconhecimentos por pessoa. */
export const LIMITE_MENSAL_RECONHECIMENTOS = 5;
/** RN-ENG-01: duração do story em horas. */
export const DURACAO_STORY_HORAS = 24;
/** RN-ENG-03: duração do classificado em dias. */
export const DURACAO_CLASSIFICADO_DIAS = 30;
/** RN-ENG-03: aviso obrigatório de não intermediação. */
export const AVISO_NAO_INTERMEDIACAO_CLASSIFICADO =
  'A empresa não intermedeia, garante ou se responsabiliza pelas negociações realizadas nos classificados.';

// ---------------------------------------------------------------------------
// Stories (RF-ENG-01, RN-ENG-01)
// ---------------------------------------------------------------------------

export const criarStoryEntradaSchema = z
  .object({
    anexo_id: idSchema,
    legenda: z.string().trim().max(300).nullable().optional(),
  })
  .strict();
export type CriarStoryEntrada = z.infer<typeof criarStoryEntradaSchema>;

export const storySchema = z.object({
  id: idSchema,
  autor: referenciaSchema,
  anexo_id: idSchema,
  legenda: z.string().nullable(),
  expira_em: dataHoraIsoSchema,
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
  criado_em: dataHoraIsoSchema,
});
export type StoryDto = z.infer<typeof storySchema>;

// ---------------------------------------------------------------------------
// Reconhecimentos & Selos (RF-ENG-02/03, RN-ENG-02)
// ---------------------------------------------------------------------------

export const criarReconhecimentoEntradaSchema = z
  .object({
    destinatario_id: idSchema,
    valor_empresa: z.string().trim().min(2).max(100),
    mensagem: z.string().trim().min(3).max(1000),
    compartilhar_feed: z.boolean().default(true),
  })
  .strict();
export type CriarReconhecimentoEntrada = z.infer<typeof criarReconhecimentoEntradaSchema>;

export const reconhecimentoSchema = z.object({
  id: idSchema,
  remetente: referenciaSchema,
  destinatario: referenciaSchema,
  valor_empresa: z.string(),
  mensagem: z.string(),
  compartilhar_feed: z.boolean(),
  conteudo_id: idSchema.nullable(),
  competencia_referencia: z.string(),
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
  criado_em: dataHoraIsoSchema,
});
export type ReconhecimentoDto = z.infer<typeof reconhecimentoSchema>;

export const seloPerfilSchema = z.object({
  id: idSchema,
  usuario_id: idSchema,
  reconhecimento_id: idSchema,
  valor_empresa: z.string(),
  concedido_em: dataHoraIsoSchema,
});
export type SeloPerfilDto = z.infer<typeof seloPerfilSchema>;

// ---------------------------------------------------------------------------
// Classificados (RF-ENG-04, RN-ENG-03)
// ---------------------------------------------------------------------------

export const salvarClassificadoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    categoria: z.string().trim().min(2).max(80),
    descricao: z.string().trim().min(5).max(2000),
    preco_centavos: z.number().int().min(0).max(100_000_000).nullable().optional(),
    contato: z.string().trim().min(3).max(150),
    anexo_id: idSchema.nullable().optional(),
  })
  .strict();
export type SalvarClassificadoEntrada = z.infer<typeof salvarClassificadoEntradaSchema>;

export const classificadoSchema = z.object({
  id: idSchema,
  autor: referenciaSchema,
  titulo: z.string(),
  categoria: z.string(),
  descricao: z.string(),
  preco_centavos: z.number().int().nullable(),
  contato: z.string(),
  anexo_id: idSchema.nullable(),
  expira_em: dataHoraIsoSchema,
  aviso_nao_intermediacao: z.string(),
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
  criado_em: dataHoraIsoSchema,
});
export type ClassificadoDto = z.infer<typeof classificadoSchema>;

export const listarClassificadosQuerySchema = paginacaoEntradaSchema.extend({
  categoria: z.string().trim().max(80).optional(),
  termo: z.string().trim().max(100).optional(),
});
export type ListarClassificadosQuery = z.infer<typeof listarClassificadosQuerySchema>;

// ---------------------------------------------------------------------------
// Comunidades (RF-ENG-05)
// ---------------------------------------------------------------------------

const slugComunidadeSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug deve conter apenas letras minúsculas, números e hífens');

export const salvarComunidadeEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    slug: slugComunidadeSchema,
    descricao: z.string().trim().max(1000).nullable().optional(),
    tipo: z.enum(valoresEnum(TipoComunidade)).default(TipoComunidade.ABERTA),
  })
  .strict();
export type SalvarComunidadeEntrada = z.infer<typeof salvarComunidadeEntradaSchema>;

export const comunidadeMembroSchema = z.object({
  usuario: referenciaSchema,
  papel: z.enum(valoresEnum(PapelComunidade)),
  status: z.enum(valoresEnum(StatusMembroComunidade)),
  criado_em: dataHoraIsoSchema,
});
export type ComunidadeMembroDto = z.infer<typeof comunidadeMembroSchema>;

export const comunidadeSchema = z.object({
  id: idSchema,
  nome: z.string(),
  slug: z.string(),
  descricao: z.string().nullable(),
  tipo: z.enum(valoresEnum(TipoComunidade)),
  criado_por_id: idSchema,
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
  total_membros_ativos: z.number().int().min(0),
  meu_status: z.enum(valoresEnum(StatusMembroComunidade)).nullable(),
  meu_papel: z.enum(valoresEnum(PapelComunidade)).nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ComunidadeDto = z.infer<typeof comunidadeSchema>;

export const convidarMembroComunidadeEntradaSchema = z
  .object({
    usuario_id: idSchema,
    papel: z.enum(valoresEnum(PapelComunidade)).default(PapelComunidade.MEMBRO),
  })
  .strict();
export type ConvidarMembroComunidadeEntrada = z.infer<typeof convidarMembroComunidadeEntradaSchema>;

export const responderIngressoComunidadeEntradaSchema = z
  .object({
    aceitar: z.boolean(),
  })
  .strict();
export type ResponderIngressoComunidadeEntrada = z.infer<typeof responderIngressoComunidadeEntradaSchema>;

// ---------------------------------------------------------------------------
// Moderação unificada (RF-ENG-06)
// ---------------------------------------------------------------------------

export const moderarEngajamentoEntradaSchema = z
  .object({
    decisao: z.enum(valoresEnum(DecisaoModeracao)),
    motivo: z.string().trim().min(3).max(300),
  })
  .strict();
export type ModerarEngajamentoEntrada = z.infer<typeof moderarEngajamentoEntradaSchema>;
