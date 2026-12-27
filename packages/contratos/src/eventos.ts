/**
 * Contratos HTTP da Fase 2 — Eventos e Sorteios (EVE).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { inscritosCongeladosSchema, registroSorteioSchema } from './definicoesFase2.js';
import { valoresEnum } from './enums.js';
import { SituacaoParticipacaoEvento, StatusSorteio } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];

/** RF-EVE-01: abas da listagem. */
export const SituacaoEvento = { PROXIMO: 'PROXIMO', EM_ANDAMENTO: 'EM_ANDAMENTO', REALIZADO: 'REALIZADO' } as const;
export type SituacaoEvento = ValorDe<typeof SituacaoEvento>;

/** RF-EVE-02: filtro rápido de período. */
export const PeriodoEventos = { HOJE: 'HOJE', ULTIMOS_7_DIAS: 'ULTIMOS_7_DIAS', ESTE_MES: 'ESTE_MES', MES: 'MES' } as const;
export type PeriodoEventos = ValorDe<typeof PeriodoEventos>;

export const RespostaEvento = { CONFIRMAR: 'CONFIRMAR', RECUSAR: 'RECUSAR' } as const;
export type RespostaEvento = ValorDe<typeof RespostaEvento>;

export const salvarEventoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao_html: z.string().max(50_000).nullable().optional(),
    local: z.string().trim().min(2).max(300),
    online: z.boolean().default(false),
    inicio_em: dataHoraIsoSchema,
    termino_em: dataHoraIsoSchema,
    vagas: z.number().int().min(1).max(100_000).nullable().optional(),
    permite_fotos: z.boolean().default(true),
    categoria_id: idSchema.nullable().optional(),
    /** Ausente mantém a capa; `null` remove. */
    capa_anexo_id: idSchema.nullable().optional(),
    regra: regraVisibilidadeSchema,
  })
  .strict()
  .refine((v) => new Date(v.termino_em).getTime() > new Date(v.inicio_em).getTime(), { error: 'O término deve ser posterior ao início', path: ['termino_em'] });
export type SalvarEventoEntrada = z.infer<typeof salvarEventoEntradaSchema>;

export const eventoResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  local: z.string(),
  online: z.boolean(),
  inicio_em: dataHoraIsoSchema,
  termino_em: dataHoraIsoSchema,
  situacao: z.enum(valoresEnum(SituacaoEvento)),
  categoria: referenciaSchema.nullable(),
  autor: referenciaSchema,
  possui_capa: z.boolean(),
  vagas: z.number().int().nullable(),
  confirmados: z.number().int().min(0),
  em_espera: z.number().int().min(0),
  minha_situacao: z.enum(valoresEnum(SituacaoParticipacaoEvento)).nullable(),
  /** Posição na lista de espera (1 = próximo a ser promovido). */
  minha_posicao_espera: z.number().int().min(1).nullable(),
});
export type EventoResumoDto = z.infer<typeof eventoResumoSchema>;

export const eventoDetalheSchema = eventoResumoSchema.extend({
  descricao_html: z.string().nullable(),
  permite_fotos: z.boolean(),
  regra: regraVisibilidadeSchema,
  pode_gerenciar: z.boolean(),
  pode_responder: z.boolean(),
  pode_enviar_fotos: z.boolean(),
});
export type EventoDetalheDto = z.infer<typeof eventoDetalheSchema>;

const mesSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use AAAA-MM');

export const listarEventosQuerySchema = paginacaoEntradaSchema
  .extend({
    situacao: z.enum(valoresEnum(SituacaoEvento)).optional(),
    periodo: z.enum(valoresEnum(PeriodoEventos)).optional(),
    mes: mesSchema.optional(),
    categoria_id: idSchema.optional(),
    busca: z.string().trim().min(1).max(150).optional(),
  })
  .refine((v) => (v.periodo === PeriodoEventos.MES) === (v.mes !== undefined), { error: 'Informe o mês somente com periodo=MES', path: ['mes'] });
export type ListarEventosQuery = z.infer<typeof listarEventosQuerySchema>;

export const responderEventoEntradaSchema = z.object({ resposta: z.enum(valoresEnum(RespostaEvento)) }).strict();
export type ResponderEventoEntrada = z.infer<typeof responderEventoEntradaSchema>;

export const participanteEventoSchema = z.object({
  usuario: referenciaSchema,
  situacao: z.enum(valoresEnum(SituacaoParticipacaoEvento)),
  posicao_espera: z.number().int().min(1).nullable(),
  respondido_em: dataHoraIsoSchema,
});
export type ParticipanteEventoDto = z.infer<typeof participanteEventoSchema>;

export const listarParticipantesQuerySchema = paginacaoEntradaSchema.extend({
  /** Recusas e lista de espera só são visíveis a quem gerencia o evento. */
  situacao: z.enum(valoresEnum(SituacaoParticipacaoEvento)).default(SituacaoParticipacaoEvento.CONFIRMADO),
});
export type ListarParticipantesQuery = z.infer<typeof listarParticipantesQuerySchema>;

// ------------------------------------------------------------------ sorteios

export const premioSorteioEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(200),
    descricao: z.string().trim().max(500).nullable().optional(),
    quantidade: z.number().int().min(1).max(1000).default(1),
  })
  .strict();

export const salvarSorteioEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao_html: z.string().max(50_000).nullable().optional(),
    capa_anexo_id: idSchema.nullable().optional(),
    evento_id: idSchema.nullable().optional(),
    inscricoes_ate: dataHoraIsoSchema,
    sorteio_em: dataHoraIsoSchema,
    premios: z.array(premioSorteioEntradaSchema).min(1).max(50),
    regra: regraVisibilidadeSchema,
  })
  .strict()
  .refine((v) => new Date(v.sorteio_em).getTime() > new Date(v.inscricoes_ate).getTime(), {
    error: 'O sorteio deve ocorrer depois do fim das inscrições',
    path: ['sorteio_em'],
  });
export type SalvarSorteioEntrada = z.infer<typeof salvarSorteioEntradaSchema>;

export const sorteioResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  evento_id: idSchema.nullable(),
  inscricoes_ate: dataHoraIsoSchema,
  sorteio_em: dataHoraIsoSchema,
  status: z.enum(valoresEnum(StatusSorteio)),
  autor: referenciaSchema,
  possui_capa: z.boolean(),
  quantidade_premios: z.number().int().min(0),
  total_inscritos: z.number().int().min(0),
  inscrito: z.boolean(),
  /** Nome do prêmio ganho pelo próprio usuário (RF-EVE-11). */
  premio_ganho: z.string().nullable(),
});
export type SorteioResumoDto = z.infer<typeof sorteioResumoSchema>;

export const ganhadorSorteioSchema = z.object({
  premio_id: idSchema,
  premio_nome: z.string(),
  unidade_premio: z.number().int().min(1),
  /** `null` = prêmio não entregue por falta de inscritos (RN-EVE-03). */
  usuario: referenciaSchema.nullable(),
});

export const resultadoSorteioSchema = z.object({
  executado_em: dataHoraIsoSchema,
  executado_por: referenciaSchema,
  algoritmo: z.string(),
  inscritos_hash: z.string(),
  total_inscritos: z.number().int().min(0),
  ganhadores: z.array(ganhadorSorteioSchema),
});
export type ResultadoSorteioDto = z.infer<typeof resultadoSorteioSchema>;

export const sorteioDetalheSchema = sorteioResumoSchema.extend({
  descricao_html: z.string().nullable(),
  premios: z.array(z.object({ id: idSchema, nome: z.string(), descricao: z.string().nullable(), quantidade: z.number().int(), ordem: z.number().int() })),
  regra: regraVisibilidadeSchema,
  pode_gerenciar: z.boolean(),
  pode_inscrever: z.boolean(),
  resultado: resultadoSorteioSchema.nullable(),
});
export type SorteioDetalheDto = z.infer<typeof sorteioDetalheSchema>;

/** RN-EVE-01: trilha completa, só para quem gerencia o sorteio. */
export const auditoriaSorteioSchema = resultadoSorteioSchema.extend({
  inscritos_congelados: inscritosCongeladosSchema,
  registro_auditoria: registroSorteioSchema,
});
export type AuditoriaSorteioDto = z.infer<typeof auditoriaSorteioSchema>;

export const listarSorteiosQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusSorteio)).optional(),
  evento_id: idSchema.optional(),
  busca: z.string().trim().min(1).max(150).optional(),
});
export type ListarSorteiosQuery = z.infer<typeof listarSorteiosQuerySchema>;
