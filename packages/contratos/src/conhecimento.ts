/**
 * Contratos HTTP da Fase 2 — Base de Conhecimento (BAS).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusAprovacaoConhecimento, TipoItemConhecimento } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

const dataSchema = z.iso.date();
const semRepeticao = (v: readonly unknown[]): boolean => new Set(v).size === v.length;
const idsUnicos = (max: number) => z.array(idSchema).max(max).refine(semRepeticao, { error: 'Há itens repetidos' });
const corpoHtml = z.string().max(100_000);
const urlHttps = z.url({ protocol: /^https$/ }).max(500);

// ---------------------------------------------------------------------------
// Assuntos e áreas (RF-BAS-12)
// ---------------------------------------------------------------------------

export const salvarAreaConhecimentoEntradaSchema = z
  .object({ nome: z.string().trim().min(2).max(100), icone: z.string().trim().min(1).max(60), ordem: z.number().int().min(0).max(9999).default(0) })
  .strict();
export type SalvarAreaConhecimentoEntrada = z.infer<typeof salvarAreaConhecimentoEntradaSchema>;
export const areaConhecimentoSchema = z.object({ id: idSchema, nome: z.string(), icone: z.string(), ordem: z.number().int() });
export type AreaConhecimentoDto = z.infer<typeof areaConhecimentoSchema>;

/** Especialistas são avisados de novas perguntas do assunto. */
export const salvarAssuntoConhecimentoEntradaSchema = salvarAreaConhecimentoEntradaSchema.extend({ especialistas_ids: idsUnicos(50).default([]) }).strict();
export type SalvarAssuntoConhecimentoEntrada = z.infer<typeof salvarAssuntoConhecimentoEntradaSchema>;
export const assuntoConhecimentoSchema = areaConhecimentoSchema.extend({ especialistas: z.array(referenciaSchema) });
export type AssuntoConhecimentoDto = z.infer<typeof assuntoConhecimentoSchema>;

// ---------------------------------------------------------------------------
// Configuração do módulo (RN-BAS-03/04)
// ---------------------------------------------------------------------------

const pontos = z.number().int().min(0).max(1000);
export const configuracaoConhecimentoSchema = z
  .object({
    pontos: z.object({ PERGUNTA: pontos, RESPOSTA: pontos, MELHOR_RESPOSTA: pontos, ARTIGO: pontos, MANUAL: pontos }).strict(),
    /** Limite por arquivo do módulo; nunca supera o limite global de envio. */
    limite_upload_mb: z.number().int().min(1).max(525),
    /** Hosts de vídeo aceitos além dos padrões. */
    hosts_video: z.array(z.string().trim().toLowerCase().regex(/^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/)).max(20),
  })
  .strict();
export type ConfiguracaoConhecimentoDto = z.infer<typeof configuracaoConhecimentoSchema>;
export const CONFIGURACAO_CONHECIMENTO_PADRAO: ConfiguracaoConhecimentoDto = {
  pontos: { PERGUNTA: 1, RESPOSTA: 3, MELHOR_RESPOSTA: 10, ARTIGO: 5, MANUAL: 5 },
  limite_upload_mb: 100,
  hosts_video: [],
};

// ---------------------------------------------------------------------------
// Entrada dos itens (RF-BAS-03..11)
// ---------------------------------------------------------------------------

const comuns = {
  regra: regraVisibilidadeSchema,
  /** Pessoas do público avisadas diretamente. */
  compartilhado_com_ids: idsUnicos(200).default([]),
};
const classificacao = { titulo: z.string().trim().min(3).max(200), assunto_id: idSchema, area_id: idSchema };
const vencimento = { vence_em: dataSchema.nullable().optional() };
/** Aprovação obrigatória (RF-BAS-18): `false` guarda como rascunho. */
const aprovacao = { enviar_para_aprovacao: z.boolean().default(true), resumo_alteracao: z.string().trim().max(500).nullable().optional() };

const perguntaEntradaSchema = z
  .object({
    tipo: z.literal(TipoItemConhecimento.PERGUNTA),
    pergunta: z.string().trim().min(5).max(500),
    detalhes_html: corpoHtml.nullable().optional(),
    palavras_relacionadas: z
      .array(z.string().trim().min(5).max(60))
      .min(1)
      .max(3)
      .refine((v) => semRepeticao(v.map((p) => p.toLowerCase())), { error: 'Há palavras repetidas' }),
    assunto_id: idSchema.nullable().optional(),
    /** Confirma que as sugestões não resolveram (RN-BAS-02). Ignorado na edição. */
    nenhuma_solucao_serviu: z.boolean().default(false),
    ...comuns,
  })
  .strict();
const artigoEntradaSchema = z
  .object({
    tipo: z.literal(TipoItemConhecimento.ARTIGO),
    ...classificacao,
    corpo_html: corpoHtml.min(1),
    anexos_ids: idsUnicos(20).default([]),
    resumo_alteracao: aprovacao.resumo_alteracao,
    ...vencimento,
    ...comuns,
  })
  .strict();
export const topicoManualEntradaSchema = z
  .object({ titulo: z.string().trim().min(2).max(200), corpo_html: corpoHtml.nullable().optional(), arquivos_ids: idsUnicos(20).default([]) })
  .strict();
const manualEntradaSchema = z
  .object({
    tipo: z.literal(TipoItemConhecimento.MANUAL),
    ...classificacao,
    descricao_html: corpoHtml.nullable().optional(),
    anexo_id: idSchema,
    topicos: z.array(topicoManualEntradaSchema).max(50).default([]),
    ...vencimento,
    ...aprovacao,
    ...comuns,
  })
  .strict();
const videoEntradaSchema = z
  .object({
    tipo: z.literal(TipoItemConhecimento.VIDEO),
    ...classificacao,
    descricao_html: corpoHtml.nullable().optional(),
    url: urlHttps,
    resumo_alteracao: aprovacao.resumo_alteracao,
    ...vencimento,
    ...comuns,
  })
  .strict();
const fluxoEntradaSchema = z
  .object({
    tipo: z.literal(TipoItemConhecimento.FLUXO),
    ...classificacao,
    descricao_html: corpoHtml.nullable().optional(),
    /** JPEG ou PNG até 2048x2048; obrigatória na criação. */
    capa_anexo_id: idSchema.optional(),
    anexo_id: idSchema.nullable().optional(),
    url: urlHttps.nullable().optional(),
    ...vencimento,
    ...aprovacao,
    ...comuns,
  })
  .strict();

export const salvarItemConhecimentoEntradaSchema = z
  .discriminatedUnion('tipo', [perguntaEntradaSchema, artigoEntradaSchema, manualEntradaSchema, videoEntradaSchema, fluxoEntradaSchema])
  .superRefine((v, ctx) => {
    if (v.tipo === TipoItemConhecimento.FLUXO && Boolean(v.anexo_id) === Boolean(v.url)) ctx.addIssue({ code: 'custom', path: ['anexo_id'], message: 'Informe um anexo ou um link' });
    if (v.tipo === TipoItemConhecimento.MANUAL) {
      const arquivos = [v.anexo_id, ...v.topicos.flatMap((t) => t.arquivos_ids)];
      if (!semRepeticao(arquivos)) ctx.addIssue({ code: 'custom', path: ['topicos'], message: 'O mesmo arquivo foi usado mais de uma vez' });
    }
  });
export type SalvarItemConhecimentoEntrada = z.infer<typeof salvarItemConhecimentoEntradaSchema>;

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

export const SituacaoVencimento = { SEM_VENCIMENTO: 'SEM_VENCIMENTO', VIGENTE: 'VIGENTE', A_VENCER: 'A_VENCER', VENCIDO: 'VENCIDO' } as const;
export type SituacaoVencimento = ValorDe<typeof SituacaoVencimento>;

export const itemConhecimentoResumoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoItemConhecimento)),
  titulo: z.string(),
  /** Texto completo da pergunta. */
  pergunta: z.string().nullable(),
  autor: referenciaSchema,
  assunto: referenciaSchema.nullable(),
  area: referenciaSchema.nullable(),
  palavras_relacionadas: z.array(z.string()),
  status_aprovacao: z.enum(valoresEnum(StatusAprovacaoConhecimento)),
  situacao_vencimento: z.enum(valoresEnum(SituacaoVencimento)),
  vence_em: dataSchema.nullable(),
  possui_capa: z.boolean(),
  total_respostas: z.number().int().min(0),
  possui_melhor_resposta: z.boolean(),
  total_visualizacoes: z.number().int().min(0),
  arquivado: z.boolean(),
  publicado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ItemConhecimentoResumoDto = z.infer<typeof itemConhecimentoResumoSchema>;

export const arquivoConhecimentoSchema = z.object({ id: idSchema, nome: z.string(), tipo_mime: z.string(), tamanho_bytes: z.number().int().min(0) });
export type ArquivoConhecimentoDto = z.infer<typeof arquivoConhecimentoSchema>;

export const itemConhecimentoDetalheSchema = itemConhecimentoResumoSchema.extend({
  corpo_html: z.string().nullable(),
  url: z.string().nullable(),
  /** Anexo único de manual/fluxo ou os vários do artigo. */
  anexos: z.array(arquivoConhecimentoSchema),
  topicos: z.array(z.object({ id: idSchema, titulo: z.string(), corpo_html: z.string().nullable(), arquivos: z.array(arquivoConhecimentoSchema) })),
  versao_atual: z.number().int().min(1),
  revisado_em: dataHoraIsoSchema.nullable(),
  aprovado_por: referenciaSchema.nullable(),
  /** Só para quem edita ou aprova. */
  motivo_devolucao: z.string().nullable(),
  regra: regraVisibilidadeSchema.nullable(),
  compartilhado_com: z.array(referenciaSchema),
  pode_editar: z.boolean(),
  pode_aprovar: z.boolean(),
  pode_responder: z.boolean(),
  pode_marcar_melhor: z.boolean(),
});
export type ItemConhecimentoDetalheDto = z.infer<typeof itemConhecimentoDetalheSchema>;

export const ListaConhecimento = {
  /** Itens de autoria própria. */
  MEUS: 'MEUS',
  MINHAS_PERGUNTAS: 'MINHAS_PERGUNTAS',
  PERGUNTAS_QUE_RESPONDI: 'PERGUNTAS_QUE_RESPONDI',
  NAO_RESPONDIDAS: 'NAO_RESPONDIDAS',
  COMPARTILHADOS_COMIGO: 'COMPARTILHADOS_COMIGO',
  /** Fila de quem aprova. */
  EM_APROVACAO: 'EM_APROVACAO',
} as const;
export type ListaConhecimento = ValorDe<typeof ListaConhecimento>;
export const OrdemConhecimento = { RECENTES: 'RECENTES', MAIS_ACESSADOS: 'MAIS_ACESSADOS', TITULO: 'TITULO' } as const;
export type OrdemConhecimento = ValorDe<typeof OrdemConhecimento>;

export const listarConhecimentoQuerySchema = paginacaoEntradaSchema.extend({
  lista: z.enum(valoresEnum(ListaConhecimento)).optional(),
  tipo: z.enum(valoresEnum(TipoItemConhecimento)).optional(),
  assunto_id: z.coerce.number().int().positive().optional(),
  area_id: z.coerce.number().int().positive().optional(),
  busca: z.string().trim().min(2).max(500).optional(),
  arquivados: z.stringbool().default(false),
  ordem: z.enum(valoresEnum(OrdemConhecimento)).default(OrdemConhecimento.RECENTES),
});
export type ListarConhecimentoQuery = z.infer<typeof listarConhecimentoQuerySchema>;

export const inicioConhecimentoSchema = z.object({
  assuntos_populares: z.array(areaConhecimentoSchema.omit({ ordem: true }).extend({ total: z.number().int().min(0) })),
  totais_por_tipo: z.array(z.object({ tipo: z.enum(valoresEnum(TipoItemConhecimento)), total: z.number().int().min(0) })),
  recentes: z.array(itemConhecimentoResumoSchema),
  mais_acessados: z.array(itemConhecimentoResumoSchema),
  meus_pontos: z.number().int().min(0),
});
export type InicioConhecimentoDto = z.infer<typeof inicioConhecimentoSchema>;

export const sugestoesConhecimentoQuerySchema = z.object({ termo: z.string().trim().min(3).max(500) });
export const sugestoesConhecimentoSchema = z.object({ itens: z.array(itemConhecimentoResumoSchema) });
export type SugestoesConhecimentoDto = z.infer<typeof sugestoesConhecimentoSchema>;

// ---------------------------------------------------------------------------
// Respostas (RF-BAS-05/06), aprovação, revisão, versões e pontuação
// ---------------------------------------------------------------------------

export const responderConhecimentoEntradaSchema = z.object({ corpo_html: z.string().trim().min(1).max(50_000) }).strict();
export const respostaConhecimentoSchema = z.object({
  id: idSchema,
  autor: referenciaSchema,
  corpo_html: z.string(),
  melhor: z.boolean(),
  criado_em: dataHoraIsoSchema,
  pode_excluir: z.boolean(),
});
export type RespostaConhecimentoDto = z.infer<typeof respostaConhecimentoSchema>;

export const decidirConhecimentoEntradaSchema = z
  .object({ aprovar: z.boolean(), motivo: z.string().trim().min(3).max(1000).nullable().optional() })
  .strict()
  .refine((v) => v.aprovar || Boolean(v.motivo), { error: 'Informe o motivo da devolução', path: ['motivo'] });
export type DecidirConhecimentoEntrada = z.infer<typeof decidirConhecimentoEntradaSchema>;
/** Confirma que o conteúdo segue válido, com novo vencimento (RN-BAS-01). */
export const revisarConhecimentoEntradaSchema = z.object({ vence_em: dataSchema.nullable() }).strict();

export const versaoConhecimentoSchema = z.object({
  numero: z.number().int().min(1),
  titulo: z.string(),
  autor: referenciaSchema,
  resumo_alteracao: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type VersaoConhecimentoDto = z.infer<typeof versaoConhecimentoSchema>;
export const versaoConhecimentoDetalheSchema = versaoConhecimentoSchema.extend({ corpo_html: z.string().nullable(), url: z.string().nullable(), anexo: arquivoConhecimentoSchema.nullable() });
export type VersaoConhecimentoDetalheDto = z.infer<typeof versaoConhecimentoDetalheSchema>;

const numeroVersao = z.coerce.number().int().min(1).max(100_000);
export const parametroVersaoSchema = z.object({ id: idSchema, numero: numeroVersao });
export const compararVersoesQuerySchema = z.object({ de: numeroVersao, ate: numeroVersao });
export const TipoDiferenca = { IGUAL: 'IGUAL', REMOVIDO: 'REMOVIDO', ADICIONADO: 'ADICIONADO' } as const;
export type TipoDiferenca = ValorDe<typeof TipoDiferenca>;
export const diferencaSchema = z.object({ tipo: z.enum(valoresEnum(TipoDiferenca)), texto: z.string() });
export type DiferencaDto = z.infer<typeof diferencaSchema>;
export const comparacaoVersoesSchema = z.object({
  de: versaoConhecimentoSchema,
  ate: versaoConhecimentoSchema,
  titulo_alterado: z.boolean(),
  arquivo_alterado: z.boolean(),
  /** Texto sem formatação, linha a linha. */
  linhas: z.array(diferencaSchema),
});
export type ComparacaoVersoesDto = z.infer<typeof comparacaoVersoesSchema>;

export const pontuacaoConhecimentoSchema = z.object({ usuario: referenciaSchema, pontos: z.number().int().min(0) });
export type PontuacaoConhecimentoDto = z.infer<typeof pontuacaoConhecimentoSchema>;
