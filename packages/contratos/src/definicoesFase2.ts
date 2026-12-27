/**
 * Formatos das colunas JSONB da Fase 2. Quem grava valida com estes schemas;
 * quem lê pode confiar no tipo derivado.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { FormatoCurso, FrequenciaRecorrencia } from './enumsFase2.js';
import { jsonValorSchema } from './servicosComuns.js';

const chaveSchema = z.string().regex(/^[a-z][a-z0-9_]{0,59}$/, 'Use letras minúsculas, números e _');

// ---------------------------------------------------------------------------
// Recorrência (agenda, reservas e tarefas) — RRULE simplificada
// ---------------------------------------------------------------------------
export const recorrenciaSchema = z
  .object({
    frequencia: z.enum(valoresEnum(FrequenciaRecorrencia)),
    intervalo: z.number().int().min(1).max(99).default(1),
    /** 0 (domingo) a 6 (sábado); só na frequência semanal. */
    dias_semana: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    /** Último dia da série (inclusive), AAAA-MM-DD. */
    ate: z.iso.date().optional(),
    ocorrencias: z.number().int().min(1).max(366).optional(),
  })
  .strict()
  .refine((r) => r.dias_semana === undefined || r.frequencia === FrequenciaRecorrencia.SEMANAL, {
    error: 'dias_semana só se aplica à frequência semanal',
    path: ['dias_semana'],
  })
  .refine((r) => r.ate === undefined || r.ocorrencias === undefined, {
    error: 'Informe ate ou ocorrencias, não ambos',
    path: ['ocorrencias'],
  });
export type Recorrencia = z.infer<typeof recorrenciaSchema>;

// ---------------------------------------------------------------------------
// Requisições (REQ): condições, desvios e opções de campo
// ---------------------------------------------------------------------------
export const OperadorCondicao = {
  IGUAL: 'IGUAL',
  DIFERENTE: 'DIFERENTE',
  MAIOR: 'MAIOR',
  MAIOR_IGUAL: 'MAIOR_IGUAL',
  MENOR: 'MENOR',
  MENOR_IGUAL: 'MENOR_IGUAL',
  CONTEM: 'CONTEM',
} as const;
export type OperadorCondicao = (typeof OperadorCondicao)[keyof typeof OperadorCondicao];

/** `campo` é a chave de um campo do mesmo formulário (campos_formulario.condicao_exibicao). */
export const condicaoSchema = z
  .object({
    campo: chaveSchema,
    operador: z.enum(valoresEnum(OperadorCondicao)),
    valor: z.union([z.string().max(500), z.number(), z.boolean()]),
  })
  .strict();
export type Condicao = z.infer<typeof condicaoSchema>;

/**
 * etapas_fluxo.regras_desvio: a primeira regra cujas condições forem todas verdadeiras
 * define a próxima etapa; `etapa_destino` nulo conclui a requisição. Sem regra atendida,
 * segue para a próxima etapa pela ordem (RF-REQ-19).
 */
export const regrasDesvioSchema = z
  .array(z.object({ condicoes: z.array(condicaoSchema).min(1).max(10), etapa_destino: chaveSchema.nullable() }).strict())
  .max(20);
export type RegrasDesvio = z.infer<typeof regrasDesvioSchema>;

/** campos_formulario.opcoes (LISTA e MULTIPLA_ESCOLHA). */
export const opcoesCampoSchema = z
  .array(z.object({ valor: z.string().trim().min(1).max(100), rotulo: z.string().trim().min(1).max(200) }).strict())
  .min(1)
  .max(200);
export type OpcoesCampo = z.infer<typeof opcoesCampoSchema>;

// ---------------------------------------------------------------------------
// Sorteios (EVE)
// ---------------------------------------------------------------------------
/** sorteio_resultados.inscritos_congelados: IDs em ordem crescente (RN-EVE-01). */
export const inscritosCongeladosSchema = z.array(idSchema);
/** sorteio_resultados.registro_auditoria: extração de cada unidade de prêmio, na ordem. */
export const registroSorteioSchema = z.array(
  z
    .object({
      passo: z.number().int().min(1),
      premio_id: idSchema,
      unidade_premio: z.number().int().min(1),
      candidatos: z.number().int().min(0),
      /** Posição sorteada entre os candidatos restantes; nulos = prêmio não entregue. */
      indice: z.number().int().min(0).nullable(),
      usuario_id: idSchema.nullable(),
    })
    .strict(),
);
export type RegistroSorteio = z.infer<typeof registroSorteioSchema>;

// ---------------------------------------------------------------------------
// Capacitação (CAP)
// ---------------------------------------------------------------------------
/** certificados.curso_snapshot: o curso como era na emissão (RN-CAP-03). Sem nome do titular. */
export const cursoSnapshotSchema = z
  .object({
    curso_id: idSchema,
    titulo: z.string(),
    formato: z.enum(valoresEnum(FormatoCurso)),
    area: z.string(),
    instrutor: z.string().nullable(),
    carga_horaria_segundos: z.number().int().min(0).nullable(),
    concluido_em: dataHoraIsoSchema,
    nota: z.number().min(0).max(100).nullable(),
    segunda_pagina: z.string().nullable(),
  })
  .strict();
export type CursoSnapshot = z.infer<typeof cursoSnapshotSchema>;

/** tentativas_avaliacao.respostas: opções marcadas por questão. */
export const respostasAvaliacaoSchema = z.array(z.object({ questao_id: idSchema, opcoes: z.array(idSchema) }).strict());
export type RespostasAvaliacao = z.infer<typeof respostasAvaliacaoSchema>;

// ---------------------------------------------------------------------------
// Indicadores (IND) e API
// ---------------------------------------------------------------------------
/** relatorios_agendados.filtros */
export const filtrosRelatorioSchema = z
  .object({
    unidade_id: idSchema.optional(),
    departamento_id: idSchema.optional(),
    periodo_dias: z.number().int().min(1).max(366).optional(),
  })
  .strict();
export type FiltrosRelatorio = z.infer<typeof filtrosRelatorioSchema>;

/** entregas_webhook.carga: só identificadores e dados não sensíveis. */
export const cargaWebhookSchema = z.record(z.string(), jsonValorSchema);
export type CargaWebhook = z.infer<typeof cargaWebhookSchema>;
