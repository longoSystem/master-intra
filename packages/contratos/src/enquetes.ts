/**
 * Contratos HTTP da Wave 07 — Enquetes e Quiz (ENQ).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { DirecaoOrdenacao, dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { TipoEnquete, valoresEnum } from './enums.js';
import { FormatoExportacao } from './servicosComuns.js';

type ValorDe<T> = T[keyof T];

export const SituacaoEnquete = { AGENDADA: 'AGENDADA', ABERTA: 'ABERTA', FECHADA: 'FECHADA' } as const;
export type SituacaoEnquete = ValorDe<typeof SituacaoEnquete>;

/** RF-ENQ-02: filtro Abertas / Fechadas / Todas. */
export const FiltroEnquetes = { ABERTAS: 'ABERTAS', FECHADAS: 'FECHADAS', TODAS: 'TODAS' } as const;
export type FiltroEnquetes = ValorDe<typeof FiltroEnquetes>;

const opcaoEntradaSchema = z.object({
  texto: z.string().trim().min(1).max(300),
  correta: z.boolean().default(false),
});

const perguntaEntradaSchema = z.object({
  texto: z.string().trim().min(3).max(500),
  opcoes: z.array(opcaoEntradaSchema).min(2).max(10),
});

/**
 * RF-ENQ-01/09: enquete tem exatamente 1 pergunta; quiz tem 1..50 perguntas, cada uma com
 * ao menos uma alternativa correta, e nunca é anônimo (precisa de pontuação/ranking).
 */
export const salvarEnqueteEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao: z.string().trim().max(2000).nullable().optional(),
    tipo: z.enum(valoresEnum(TipoEnquete)).default(TipoEnquete.ENQUETE),
    anonima: z.boolean().default(false),
    multipla_escolha: z.boolean().default(false),
    inicio_em: dataHoraIsoSchema.nullable().optional(),
    fim_em: dataHoraIsoSchema.nullable().optional(),
    resultado_visivel: z.boolean().default(true),
    regra: regraVisibilidadeSchema,
    perguntas: z.array(perguntaEntradaSchema).min(1).max(50),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.tipo === TipoEnquete.ENQUETE && v.perguntas.length !== 1)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['perguntas'], message: 'A enquete deve ter exatamente uma pergunta' });
    if (v.tipo === TipoEnquete.QUIZ) {
      if (v.anonima) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['anonima'], message: 'O quiz não pode ser anônimo' });
      v.perguntas.forEach((p, i) => {
        if (!p.opcoes.some((o) => o.correta))
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['perguntas', i, 'opcoes'], message: 'Marque ao menos uma alternativa correta' });
      });
    }
    if (v.inicio_em && v.fim_em && new Date(v.fim_em).getTime() <= new Date(v.inicio_em).getTime())
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fim_em'], message: 'O fim deve ser posterior ao início' });
  });
export type SalvarEnqueteEntrada = z.infer<typeof salvarEnqueteEntradaSchema>;

const pessoaSchema = z.object({ id: idSchema, nome: z.string() });

export const enqueteResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  tipo: z.enum(valoresEnum(TipoEnquete)),
  situacao: z.enum(valoresEnum(SituacaoEnquete)),
  anonima: z.boolean(),
  multipla_escolha: z.boolean(),
  inicio_em: dataHoraIsoSchema,
  fim_em: dataHoraIsoSchema.nullable(),
  autor: pessoaSchema,
  total_participantes: z.number().int().min(0),
  ja_participou: z.boolean(),
  publicacao_id: idSchema.nullable(),
});
export type EnqueteResumoDto = z.infer<typeof enqueteResumoSchema>;

export const enqueteOpcaoSchema = z.object({
  id: idSchema,
  texto: z.string(),
  ordem: z.number().int(),
  /** Quiz: só exposto ao gestor/autor, a quem já respondeu ou após o encerramento. */
  correta: z.boolean().nullable(),
});
export const enquetePerguntaSchema = z.object({ id: idSchema, texto: z.string(), ordem: z.number().int(), opcoes: z.array(enqueteOpcaoSchema) });

export const enqueteDetalheSchema = enqueteResumoSchema.extend({
  descricao: z.string().nullable(),
  resultado_visivel: z.boolean(),
  regra: regraVisibilidadeSchema,
  perguntas: z.array(enquetePerguntaSchema),
  /** Opções escolhidas pelo próprio usuário (sempre vazio em enquete anônima — LAC-12). */
  minhas_opcoes_ids: z.array(idSchema),
  pode_gerenciar: z.boolean(),
  pode_votar: z.boolean(),
  possui_votos: z.boolean(),
});
export type EnqueteDetalheDto = z.infer<typeof enqueteDetalheSchema>;

export const listarEnquetesQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  direcao: z.enum(valoresEnum(DirecaoOrdenacao)).default('desc'),
  filtro: z.enum(valoresEnum(FiltroEnquetes)).default(FiltroEnquetes.ABERTAS),
  tipo: z.enum(valoresEnum(TipoEnquete)).optional(),
  busca: z.string().trim().min(1).max(150).optional(),
  publicacao_id: idSchema.optional(),
});
export type ListarEnquetesQuery = z.infer<typeof listarEnquetesQuerySchema>;

/** RF-ENQ-03: um voto por usuário; `opcao_ids` cobre todas as perguntas. */
export const votarEnqueteEntradaSchema = z.object({ opcao_ids: z.array(idSchema).min(1).max(500) }).strict();
export type VotarEnqueteEntrada = z.infer<typeof votarEnqueteEntradaSchema>;

export const pontuacaoQuizSchema = z.object({ acertos: z.number().int().min(0), total: z.number().int().min(0), percentual: z.number().min(0).max(100) });
export type PontuacaoQuizDto = z.infer<typeof pontuacaoQuizSchema>;

export const votoRegistradoSchema = z.object({ participou_em: dataHoraIsoSchema, pontuacao: pontuacaoQuizSchema.nullable() });
export type VotoRegistradoDto = z.infer<typeof votoRegistradoSchema>;

export const resultadoOpcaoSchema = z.object({
  id: idSchema,
  texto: z.string(),
  votos: z.number().int().min(0),
  percentual: z.number().min(0).max(100),
  correta: z.boolean().nullable(),
});
export const resultadoSegmentoSchema = z.object({
  departamento: pessoaSchema.nullable(),
  participantes: z.number().int().min(0),
  opcoes: z.array(z.object({ opcao_id: idSchema, votos: z.number().int().min(0) })),
});

/** RF-ENQ-05 / RN-ENQ-03: segmentação só existe em enquete identificada (anônima nunca liga pessoa e voto). */
export const resultadoEnqueteSchema = z.object({
  enquete_id: idSchema,
  total_participantes: z.number().int().min(0),
  perguntas: z.array(z.object({ id: idSchema, texto: z.string(), total_votos: z.number().int().min(0), opcoes: z.array(resultadoOpcaoSchema) })),
  segmentado: z.boolean(),
  segmentos: z.array(resultadoSegmentoSchema),
});
export type ResultadoEnqueteDto = z.infer<typeof resultadoEnqueteSchema>;

export const rankingQuizSchema = z.object({
  enquete_id: idSchema,
  total_perguntas: z.number().int().min(0),
  itens: z.array(
    z.object({
      posicao: z.number().int().min(1),
      usuario: pessoaSchema,
      acertos: z.number().int().min(0),
      percentual: z.number().min(0).max(100),
      respondido_em: dataHoraIsoSchema,
    }),
  ),
});
export type RankingQuizDto = z.infer<typeof rankingQuizSchema>;

export const exportarResultadoEnqueteQuerySchema = z.object({ formato: z.enum(valoresEnum(FormatoExportacao)).default('xlsx') });
export type ExportarResultadoEnqueteQuery = z.infer<typeof exportarResultadoEnqueteQuerySchema>;
