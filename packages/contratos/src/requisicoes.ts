/**
 * Contratos HTTP da Fase 2 — Requisições e construtor de fluxos (REQ).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { condicaoSchema, opcoesCampoSchema, regrasDesvioSchema } from './definicoesFase2.js';
import { valoresEnum } from './enums.js';
import { AcaoTramite, SensibilidadeFluxo, StatusRequisicao, StatusVersaoFluxo, TipoCampoFormulario, TipoResponsavelEtapa } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';
import { FormatoExportacao } from './servicosComuns.js';

type ValorDe<T> = T[keyof T];

const chaveSchema = z.string().regex(/^[a-z][a-z0-9_]{0,59}$/, 'Use letras minúsculas, números e _');
const semRepetir = <T>(itens: readonly T[], de: (item: T) => string | number): boolean => new Set(itens.map(de)).size === itens.length;

// ---------------------------------------------------------------------------
// Construtor de fluxos
// ---------------------------------------------------------------------------
export const salvarAreaFluxoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(100),
    descricao: z.string().trim().max(500).nullable().default(null),
    icone: z.string().trim().min(1).max(60).default('pasta'),
    ordem: z.number().int().min(0).max(9999).default(0),
  })
  .strict();
export type SalvarAreaFluxoEntrada = z.infer<typeof salvarAreaFluxoEntradaSchema>;

export const areaFluxoSchema = z.object({ id: idSchema, nome: z.string(), descricao: z.string().nullable(), icone: z.string(), ordem: z.number().int() });
export type AreaFluxoDto = z.infer<typeof areaFluxoSchema>;

export const salvarFluxoEntradaSchema = z
  .object({
    area_id: idSchema,
    gestor_id: idSchema,
    nome: z.string().trim().min(2).max(150),
    descricao: z.string().trim().max(2000).nullable().default(null),
    sensibilidade: z.enum(valoresEnum(SensibilidadeFluxo)).default(SensibilidadeFluxo.NENHUMA),
    permite_anexos: z.boolean().default(true),
    ativo: z.boolean().default(true),
    regra: regraVisibilidadeSchema,
  })
  .strict();
export type SalvarFluxoEntrada = z.infer<typeof salvarFluxoEntradaSchema>;

export const etapaFluxoEntradaSchema = z
  .object({
    chave: chaveSchema,
    nome: z.string().trim().min(2).max(150),
    descricao: z.string().trim().max(1000).nullable().default(null),
    tipo_responsavel: z.enum(valoresEnum(TipoResponsavelEtapa)),
    /** Usuário (PESSOA), segmento (GRUPO) ou cargo (CARGO); nulo em SUPERIOR. */
    responsavel_id: idSchema.nullable().default(null),
    prazo_horas_uteis: z.number().int().min(1).max(2000).nullable().default(null),
    regras_desvio: regrasDesvioSchema.default([]),
  })
  .strict()
  .refine((e) => (e.tipo_responsavel === TipoResponsavelEtapa.SUPERIOR) === (e.responsavel_id === null), {
    error: 'Informe o responsável, exceto quando for o superior imediato',
    path: ['responsavel_id'],
  });
export type EtapaFluxoEntrada = z.infer<typeof etapaFluxoEntradaSchema>;

export const campoFluxoEntradaSchema = z
  .object({
    chave: chaveSchema,
    rotulo: z.string().trim().min(1).max(200),
    tipo: z.enum(valoresEnum(TipoCampoFormulario)),
    obrigatorio: z.boolean().default(false),
    ajuda: z.string().trim().max(500).nullable().default(null),
    opcoes: opcoesCampoSchema.nullable().default(null),
    /** Só exibe o campo quando a condição sobre um campo anterior for verdadeira. */
    condicao_exibicao: condicaoSchema.nullable().default(null),
  })
  .strict();
export type CampoFluxoEntrada = z.infer<typeof campoFluxoEntradaSchema>;

/** A ordem de etapas e campos é a posição na lista. */
export const definicaoFluxoEntradaSchema = z
  .object({
    etapas: z.array(etapaFluxoEntradaSchema).max(50).refine((v) => semRepetir(v, (e) => e.chave), { error: 'Há chaves repetidas' }),
    campos: z.array(campoFluxoEntradaSchema).max(100).refine((v) => semRepetir(v, (c) => c.chave), { error: 'Há chaves repetidas' }),
  })
  .strict();
export type DefinicaoFluxoEntrada = z.infer<typeof definicaoFluxoEntradaSchema>;

export const campoFormularioSchema = z.object({
  id: idSchema,
  chave: z.string(),
  rotulo: z.string(),
  tipo: z.enum(valoresEnum(TipoCampoFormulario)),
  obrigatorio: z.boolean(),
  ordem: z.number().int(),
  ajuda: z.string().nullable(),
  opcoes: opcoesCampoSchema.nullable(),
  condicao_exibicao: condicaoSchema.nullable(),
});
export type CampoFormularioDto = z.infer<typeof campoFormularioSchema>;

export const etapaFluxoSchema = z.object({
  id: idSchema,
  chave: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  ordem: z.number().int(),
  tipo_responsavel: z.enum(valoresEnum(TipoResponsavelEtapa)),
  /** Pessoa, segmento ou cargo; nulo = superior imediato do solicitante. */
  responsavel: referenciaSchema.nullable(),
  prazo_horas_uteis: z.number().int().nullable(),
  regras_desvio: regrasDesvioSchema,
});
export type EtapaFluxoDto = z.infer<typeof etapaFluxoSchema>;

export const versaoFluxoResumoSchema = z.object({
  id: idSchema,
  numero: z.number().int(),
  status: z.enum(valoresEnum(StatusVersaoFluxo)),
  criado_em: dataHoraIsoSchema,
  publicada_em: dataHoraIsoSchema.nullable(),
  publicada_por: referenciaSchema.nullable(),
});
export type VersaoFluxoResumoDto = z.infer<typeof versaoFluxoResumoSchema>;

export const versaoFluxoSchema = versaoFluxoResumoSchema.extend({ fluxo_id: idSchema, etapas: z.array(etapaFluxoSchema), campos: z.array(campoFormularioSchema) });
export type VersaoFluxoDto = z.infer<typeof versaoFluxoSchema>;

export const fluxoGestaoSchema = z.object({
  id: idSchema,
  area: referenciaSchema,
  gestor: referenciaSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  sensibilidade: z.enum(valoresEnum(SensibilidadeFluxo)),
  permite_anexos: z.boolean(),
  ativo: z.boolean(),
  regra: regraVisibilidadeSchema,
  versao_publicada: z.object({ id: idSchema, numero: z.number().int() }).nullable(),
  rascunho: z.object({ id: idSchema, numero: z.number().int() }).nullable(),
});
export type FluxoGestaoDto = z.infer<typeof fluxoGestaoSchema>;

/** Valor de resposta: texto, número, data AAAA-MM-DD, opção(ões), usuário ou anexos (IDs). */
export const valorRespostaSchema = z.union([z.string(), z.number(), z.array(z.string()), z.array(z.number())]);
export type ValorResposta = z.infer<typeof valorRespostaSchema>;
/** Por chave de campo; nulo ou ausente = sem resposta. */
export const respostasFormularioSchema = z.record(z.string(), valorRespostaSchema.nullable());
export type RespostasFormulario = z.infer<typeof respostasFormularioSchema>;

export const simularFluxoEntradaSchema = z.object({ versao_id: idSchema.optional(), respostas: respostasFormularioSchema }).strict();
export type SimularFluxoEntrada = z.infer<typeof simularFluxoEntradaSchema>;
export const simulacaoFluxoSchema = z.object({
  versao_id: idSchema,
  campos_visiveis: z.array(z.string()),
  /** Etapas percorridas se todas forem aprovadas. */
  caminho: z.array(z.object({ chave: z.string(), nome: z.string(), responsavel: referenciaSchema.nullable(), prazo_horas_uteis: z.number().int().nullable() })),
});
export type SimulacaoFluxoDto = z.infer<typeof simulacaoFluxoSchema>;

// ---------------------------------------------------------------------------
// Abertura
// ---------------------------------------------------------------------------
export const catalogoFluxosSchema = z.array(
  areaFluxoSchema.extend({ fluxos: z.array(z.object({ id: idSchema, nome: z.string(), descricao: z.string().nullable() })) }),
);
export type CatalogoFluxosDto = z.infer<typeof catalogoFluxosSchema>;

/** Formulário e "Saber mais sobre o fluxo" (RF-REQ-02/03). */
export const fluxoAberturaSchema = z.object({
  id: idSchema,
  area: referenciaSchema,
  gestor: referenciaSchema,
  nome: z.string(),
  descricao: z.string().nullable(),
  sensibilidade: z.enum(valoresEnum(SensibilidadeFluxo)),
  permite_anexos: z.boolean(),
  versao: z.number().int(),
  titulo_sugerido: z.string(),
  campos: z.array(campoFormularioSchema),
  etapas: z.array(etapaFluxoSchema.omit({ regras_desvio: true })),
});
export type FluxoAberturaDto = z.infer<typeof fluxoAberturaSchema>;

const formularioRequisicao = {
  /** Ausente = nome do fluxo e do solicitante. */
  titulo: z.string().trim().min(3).max(200).optional(),
  observacoes_html: z.string().max(50_000).nullable().default(null),
  respostas: respostasFormularioSchema.default({}),
  anexo_ids: z.array(idSchema).max(20).default([]),
  /** `false` grava só o rascunho (ou o ajuste), sem enviar. */
  enviar: z.boolean().default(true),
};
export const abrirRequisicaoEntradaSchema = z.object({ fluxo_id: idSchema, ...formularioRequisicao }).strict();
export type AbrirRequisicaoEntrada = z.infer<typeof abrirRequisicaoEntradaSchema>;
/** Rascunho ou requisição devolvida; com `enviar`, envia ou reenvia para a mesma etapa. */
export const editarRequisicaoEntradaSchema = z.object(formularioRequisicao).strict();
export type EditarRequisicaoEntrada = z.infer<typeof editarRequisicaoEntradaSchema>;

// ---------------------------------------------------------------------------
// Tramitação
// ---------------------------------------------------------------------------
const textoTramite = z.string().trim().max(2000);
const textoObrigatorio = textoTramite.min(1, 'Informe a justificativa');
export const tramitarRequisicaoEntradaSchema = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal(AcaoTramite.APROVAR), justificativa: textoTramite.optional() }).strict(),
  z.object({ acao: z.literal(AcaoTramite.REPROVAR), justificativa: textoObrigatorio }).strict(),
  z.object({ acao: z.literal(AcaoTramite.DEVOLVER), justificativa: textoObrigatorio }).strict(),
  z.object({ acao: z.literal(AcaoTramite.ENCAMINHAR), encaminhado_para_id: idSchema, justificativa: textoTramite.optional() }).strict(),
  z.object({ acao: z.literal(AcaoTramite.COMENTAR), justificativa: textoTramite.min(1, 'Informe o comentário') }).strict(),
  z.object({ acao: z.literal(AcaoTramite.CANCELAR), justificativa: textoTramite.optional() }).strict(),
  z.object({ acao: z.literal(AcaoTramite.ARQUIVAR) }).strict(),
]);
export type TramitarRequisicaoEntrada = z.infer<typeof tramitarRequisicaoEntradaSchema>;

export const SituacaoEtapa = { CONCLUIDA: 'CONCLUIDA', ATUAL: 'ATUAL', REPROVADA: 'REPROVADA', PULADA: 'PULADA', PENDENTE: 'PENDENTE' } as const;
export type SituacaoEtapa = ValorDe<typeof SituacaoEtapa>;

export const etiquetaRequisicaoSchema = z.object({ id: idSchema, nome: z.string(), cor: z.string() });
export type EtiquetaRequisicaoDto = z.infer<typeof etiquetaRequisicaoSchema>;

export const requisicaoResumoSchema = z.object({
  id: idSchema,
  numero: z.number().int(),
  titulo: z.string(),
  fluxo: referenciaSchema,
  versao: z.number().int(),
  status: z.enum(valoresEnum(StatusRequisicao)),
  solicitante: referenciaSchema,
  /** Pessoa responsável; em etapa de grupo ou cargo, nulo (ver `responsavel_etapa`). */
  responsavel: referenciaSchema.nullable(),
  /** Nome do grupo ou cargo da etapa atual, quando não há pessoa definida. */
  responsavel_etapa: z.string().nullable(),
  etapa: referenciaSchema.nullable(),
  progresso: z.array(z.object({ id: idSchema, nome: z.string(), ordem: z.number().int(), situacao: z.enum(valoresEnum(SituacaoEtapa)) })),
  prazo_em: dataHoraIsoSchema.nullable(),
  prazo_pausado: z.boolean(),
  atrasada: z.boolean(),
  criado_em: dataHoraIsoSchema,
  enviada_em: dataHoraIsoSchema.nullable(),
  ultima_movimentacao_em: dataHoraIsoSchema,
  concluida_em: dataHoraIsoSchema.nullable(),
  /** Dias corridos sem movimentação; nulo quando encerrada (RF-REQ-07). */
  dias_sem_atualizacao: z.number().int().nullable(),
  etiquetas: z.array(etiquetaRequisicaoSchema),
  acoes: z.array(z.enum(valoresEnum(AcaoTramite))),
});
export type RequisicaoResumoDto = z.infer<typeof requisicaoResumoSchema>;

export const tramiteSchema = z.object({
  id: idSchema,
  acao: z.enum(valoresEnum(AcaoTramite)),
  etapa: referenciaSchema.nullable(),
  /** Nulo = sistema. */
  ator: referenciaSchema.nullable(),
  delegado_de: referenciaSchema.nullable(),
  encaminhado_para: referenciaSchema.nullable(),
  justificativa: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type TramiteDto = z.infer<typeof tramiteSchema>;

export const requisicaoDetalheSchema = requisicaoResumoSchema.extend({
  sensibilidade: z.enum(valoresEnum(SensibilidadeFluxo)),
  permite_anexos: z.boolean(),
  observacoes_html: z.string().nullable(),
  campos: z.array(campoFormularioSchema),
  respostas: respostasFormularioSchema,
  anexos: z.array(z.object({ id: idSchema, nome: z.string(), tipo_mime: z.string(), tamanho_bytes: z.number().int() })),
  tramites: z.array(tramiteSchema),
});
export type RequisicaoDetalheDto = z.infer<typeof requisicaoDetalheSchema>;

// ---------------------------------------------------------------------------
// Caixas, listagem e etiquetas
// ---------------------------------------------------------------------------
/**
 * ENTRADA: aguardam minha decisão ou já passaram por mim. SAIDA: abertas por mim.
 * PENDENTES: aguardam uma ação minha (decidir ou ajustar). TODAS: todas a que tenho acesso.
 */
export const CaixaRequisicao = { ENTRADA: 'ENTRADA', SAIDA: 'SAIDA', PENDENTES: 'PENDENTES', TODAS: 'TODAS' } as const;
export type CaixaRequisicao = ValorDe<typeof CaixaRequisicao>;
/** ARQUIVADOS reúne as encerradas (concluída, reprovada, cancelada e arquivada). */
export const SituacaoListaRequisicao = { EM_ANDAMENTO: 'EM_ANDAMENTO', ARQUIVADOS: 'ARQUIVADOS', TODOS: 'TODOS' } as const;
export type SituacaoListaRequisicao = ValorDe<typeof SituacaoListaRequisicao>;

export const listarRequisicoesQuerySchema = paginacaoEntradaSchema.extend({
  ...ordenacaoSchema.shape,
  direcao: ordenacaoSchema.shape.direcao.unwrap().default('desc'),
  caixa: z.enum(valoresEnum(CaixaRequisicao)).default(CaixaRequisicao.TODAS),
  situacao: z.enum(valoresEnum(SituacaoListaRequisicao)).default(SituacaoListaRequisicao.EM_ANDAMENTO),
  status: z.enum(valoresEnum(StatusRequisicao)).optional(),
  fluxo_id: z.coerce.number().int().positive().optional(),
  etiqueta_id: z.coerce.number().int().positive().optional(),
  sem_atualizacao_dias: z.coerce.number().int().min(1).max(3650).optional(),
  busca: z.string().trim().min(1).max(100).optional(),
});
export type ListarRequisicoesQuery = z.infer<typeof listarRequisicoesQuerySchema>;

/** Quantidades em andamento por caixa. */
export const caixasRequisicaoSchema = z.object({ entrada: z.number().int(), saida: z.number().int(), pendentes: z.number().int(), todas: z.number().int() });
export type CaixasRequisicaoDto = z.infer<typeof caixasRequisicaoSchema>;

export const meuFluxoSchema = z.object({ id: idSchema, nome: z.string(), gestor: z.boolean(), total: z.number().int(), em_andamento: z.number().int() });
export type MeuFluxoDto = z.infer<typeof meuFluxoSchema>;

export const indicadoresRequisicoesSchema = z.object({
  atribuidas_a_mim: z.number().int(),
  pendentes: z.number().int(),
  todas: z.number().int(),
  por_fluxo: z.array(z.object({ fluxo: referenciaSchema, total: z.number().int(), em_andamento: z.number().int() })),
});
export type IndicadoresRequisicoesDto = z.infer<typeof indicadoresRequisicoesSchema>;

export const salvarEtiquetaRequisicaoEntradaSchema = z
  .object({ nome: z.string().trim().min(1).max(60), cor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use o formato #RRGGBB') })
  .strict();
export type SalvarEtiquetaRequisicaoEntrada = z.infer<typeof salvarEtiquetaRequisicaoEntradaSchema>;
export const etiquetarRequisicaoEntradaSchema = z.object({ etiqueta_ids: z.array(idSchema).max(20) }).strict();

// ---------------------------------------------------------------------------
// Delegação temporária (RF-REQ-22)
// ---------------------------------------------------------------------------
export const criarDelegacaoEntradaSchema = z
  .object({
    delegado_id: idSchema,
    /** Nulo = todos os fluxos. */
    fluxo_id: idSchema.nullable().default(null),
    inicio_em: dataHoraIsoSchema,
    fim_em: dataHoraIsoSchema,
    motivo: z.string().trim().max(300).nullable().default(null),
  })
  .strict()
  .refine((v) => new Date(v.fim_em).getTime() > new Date(v.inicio_em).getTime(), { error: 'O fim deve ser posterior ao início', path: ['fim_em'] });
export type CriarDelegacaoEntrada = z.infer<typeof criarDelegacaoEntradaSchema>;
export const delegacaoSchema = z.object({
  id: idSchema,
  delegante: referenciaSchema,
  delegado: referenciaSchema,
  fluxo: referenciaSchema.nullable(),
  inicio_em: dataHoraIsoSchema,
  fim_em: dataHoraIsoSchema,
  motivo: z.string().nullable(),
  revogada_em: dataHoraIsoSchema.nullable(),
});
export type DelegacaoDto = z.infer<typeof delegacaoSchema>;

// ---------------------------------------------------------------------------
// Relatório, indicadores e produtividade por fluxo (RF-REQ-10/11)
// ---------------------------------------------------------------------------
const DIAS_MAXIMOS_RELATORIO = 366;
const periodo = { de: z.iso.date(), ate: z.iso.date() };
const periodoValido = (v: { de: string; ate: string }): boolean => {
  const dias = (Date.parse(v.ate) - Date.parse(v.de)) / 86_400_000;
  return dias >= 0 && dias <= DIAS_MAXIMOS_RELATORIO;
};
const erroPeriodo = { error: `Informe um período de até ${DIAS_MAXIMOS_RELATORIO} dias`, path: ['ate'] };
/** Dias civis inclusivos da abertura. */
export const periodoFluxoQuerySchema = z.object(periodo).refine(periodoValido, erroPeriodo);
export type PeriodoFluxoQuery = z.infer<typeof periodoFluxoQuerySchema>;
export const relatorioFluxoQuerySchema = paginacaoEntradaSchema.extend(periodo).refine(periodoValido, erroPeriodo);
export type RelatorioFluxoQuery = z.infer<typeof relatorioFluxoQuerySchema>;
export const exportarFluxoQuerySchema = z.object({ ...periodo, formato: z.enum(valoresEnum(FormatoExportacao)).default(FormatoExportacao.XLSX) }).refine(periodoValido, erroPeriodo);
export type ExportarFluxoQuery = z.infer<typeof exportarFluxoQuerySchema>;

export const linhaRelatorioFluxoSchema = z.object({
  id: idSchema,
  numero: z.number().int(),
  /** Fluxo sensível: título, solicitante e respostas não são devolvidos (RN-REQ-04). */
  restrito: z.boolean(),
  titulo: z.string().nullable(),
  solicitante: referenciaSchema.nullable(),
  status: z.enum(valoresEnum(StatusRequisicao)),
  etapa: z.string().nullable(),
  prazo_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
  concluida_em: dataHoraIsoSchema.nullable(),
  respostas: respostasFormularioSchema.nullable(),
});
export type LinhaRelatorioFluxoDto = z.infer<typeof linhaRelatorioFluxoSchema>;

export const indicadoresFluxoSchema = z.object({
  total: z.number().int(),
  atrasadas: z.number().int(),
  por_status: z.array(z.object({ status: z.enum(valoresEnum(StatusRequisicao)), total: z.number().int() })),
  por_etapa: z.array(z.object({ etapa: z.string(), total: z.number().int() })),
  /** Horas corridas entre o envio e a conclusão; nulo sem conclusões. */
  media_horas_conclusao: z.number().nullable(),
});
export type IndicadoresFluxoDto = z.infer<typeof indicadoresFluxoSchema>;

export const produtividadeFluxoSchema = z.array(
  z.object({
    responsavel: referenciaSchema,
    aprovadas: z.number().int(),
    reprovadas: z.number().int(),
    devolvidas: z.number().int(),
    encaminhadas: z.number().int(),
    /** Horas corridas entre receber e decidir. */
    media_horas_decisao: z.number(),
  }),
);
export type ProdutividadeFluxoDto = z.infer<typeof produtividadeFluxoSchema>;
