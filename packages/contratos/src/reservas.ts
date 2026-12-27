/**
 * Contratos HTTP da Fase 2 — Reserva de recursos (RES).
 * JSON em snake_case; datas ISO 8601 UTC; horários do recurso em minutos desde 00:00 no fuso da unidade.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { FrequenciaRecorrencia, StatusReserva } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];
const minutosDoDia = z.coerce.number().int().min(0).max(1440);
const DIA_MS = 86_400_000;
const PERIODO_MAXIMO_DIAS = 366;

// ------------------------------------------------------------------ tipos e recursos
export const salvarTipoRecursoEntradaSchema = z
  .object({
    nome: z.string().trim().min(1).max(100),
    icone: z.string().trim().min(1).max(60),
    ordem: z.number().int().min(0).max(9999).default(0),
    /** RF-RES-15: exige registro de retirada e devolução. */
    controla_retirada: z.boolean().default(false),
  })
  .strict();
export type SalvarTipoRecursoEntrada = z.infer<typeof salvarTipoRecursoEntradaSchema>;

export const tipoRecursoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  icone: z.string(),
  ordem: z.number().int(),
  controla_retirada: z.boolean(),
});
export type TipoRecursoDto = z.infer<typeof tipoRecursoSchema>;

/** RN-RES-03/06: horários, dias, intervalo e antecedência são sempre configuração do recurso. */
export const salvarRecursoEntradaSchema = z
  .object({
    tipo_id: idSchema,
    unidade_id: idSchema.nullable().default(null),
    nome: z.string().trim().min(1).max(150),
    descricao: z.string().trim().max(2000).nullable().default(null),
    regras_uso: z.string().trim().max(4000).nullable().default(null),
    /** Anexo livre de imagem; ausente mantém a foto atual, `null` remove. */
    foto_anexo_id: idSchema.nullable().optional(),
    abertura_minutos: z.number().int().min(0).max(1439),
    fechamento_minutos: z.number().int().min(1).max(1440),
    intervalo_minutos: z.number().int().min(5).max(1440).default(30),
    /** 0 (domingo) a 6 (sábado). */
    dias_semana: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    antecedencia_minima_minutos: z.number().int().min(0).max(525_600).default(0),
    antecedencia_maxima_dias: z.number().int().min(1).max(730).nullable().default(null),
    ativo: z.boolean().default(true),
    /** Vazio = aprovação automática (RN-RES-02). */
    responsaveis_ids: z.array(idSchema).max(50).default([]),
  })
  .strict()
  .refine((v) => v.fechamento_minutos - v.abertura_minutos >= v.intervalo_minutos, {
    error: 'O período de funcionamento deve comportar ao menos um intervalo',
    path: ['fechamento_minutos'],
  });
export type SalvarRecursoEntrada = z.infer<typeof salvarRecursoEntradaSchema>;

export const recursoSchema = z.object({
  id: idSchema,
  tipo: tipoRecursoSchema,
  unidade: referenciaSchema.nullable(),
  nome: z.string(),
  descricao: z.string().nullable(),
  regras_uso: z.string().nullable(),
  tem_foto: z.boolean(),
  abertura_minutos: z.number().int(),
  fechamento_minutos: z.number().int(),
  intervalo_minutos: z.number().int(),
  dias_semana: z.array(z.number().int()),
  antecedencia_minima_minutos: z.number().int(),
  antecedencia_maxima_dias: z.number().int().nullable(),
  ativo: z.boolean(),
  responsaveis: z.array(referenciaSchema),
  exige_aprovacao: z.boolean(),
  /** O ator decide pedidos e registra retiradas deste recurso. */
  responsavel: z.boolean(),
});
export type RecursoDto = z.infer<typeof recursoSchema>;

/** RF-RES-02: com `data`, só recursos livres no dia; com início e fim, livres em todo o período. */
export const listarRecursosQuerySchema = paginacaoEntradaSchema
  .extend({
    tipo_id: idSchema.optional(),
    unidade_id: idSchema.optional(),
    busca: z.string().trim().min(1).max(100).optional(),
    data: z.iso.date().optional(),
    inicio_minutos: minutosDoDia.optional(),
    fim_minutos: minutosDoDia.optional(),
    /** Só para a gestão. */
    incluir_inativos: z.enum(['true', 'false']).transform((v) => v === 'true').default(false),
  })
  .refine((v) => (v.inicio_minutos === undefined) === (v.fim_minutos === undefined), { error: 'Informe início e fim', path: ['fim_minutos'] })
  .refine((v) => v.inicio_minutos === undefined || v.data !== undefined, { error: 'Informe a data', path: ['data'] })
  .refine((v) => v.inicio_minutos === undefined || v.fim_minutos === undefined || v.fim_minutos > v.inicio_minutos, {
    error: 'O fim deve ser posterior ao início',
    path: ['fim_minutos'],
  });
export type ListarRecursosQuery = z.infer<typeof listarRecursosQuerySchema>;

// ------------------------------------------------------------------ calendário e horários
export const SituacaoDiaRecurso = { DISPONIVEL: 'DISPONIVEL', PARCIAL: 'PARCIAL', INDISPONIVEL: 'INDISPONIVEL' } as const;
export type SituacaoDiaRecurso = ValorDe<typeof SituacaoDiaRecurso>;

export const calendarioRecursoQuerySchema = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use AAAA-MM') });
export type CalendarioRecursoQuery = z.infer<typeof calendarioRecursoQuerySchema>;
export const diaRecursoSchema = z.object({ data: z.string(), situacao: z.enum(valoresEnum(SituacaoDiaRecurso)) });
export type DiaRecursoDto = z.infer<typeof diaRecursoSchema>;

export const horariosRecursoQuerySchema = z.object({ data: z.iso.date() });
export const horarioRecursoSchema = z.object({
  inicio_minutos: z.number().int(),
  fim_minutos: z.number().int(),
  inicio_em: dataHoraIsoSchema,
  fim_em: dataHoraIsoSchema,
  disponivel: z.boolean(),
  reserva: z
    .object({
      id: idSchema,
      solicitante: referenciaSchema,
      status: z.enum(valoresEnum(StatusReserva)),
      finalidade: z.string(),
      observacoes: z.string().nullable(),
    })
    .nullable(),
});
export type HorarioRecursoDto = z.infer<typeof horarioRecursoSchema>;

// ------------------------------------------------------------------ reserva
/** RF-RES-07: diária, semanal ou mensal, sempre com data final. */
export const repeticaoReservaSchema = z
  .object({
    frequencia: z.enum([FrequenciaRecorrencia.DIARIA, FrequenciaRecorrencia.SEMANAL, FrequenciaRecorrencia.MENSAL]),
    intervalo: z.number().int().min(1).max(12).default(1),
    dias_semana: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    ate: z.iso.date(),
  })
  .strict()
  .refine((r) => r.dias_semana === undefined || r.frequencia === FrequenciaRecorrencia.SEMANAL, {
    error: 'dias_semana só se aplica à frequência semanal',
    path: ['dias_semana'],
  });

const horarioEscolhido = {
  recurso_id: idSchema,
  data: z.iso.date(),
  /** Início de cada horário escolhido, em minutos (grade do recurso). */
  horarios: z.array(z.number().int().min(0).max(1439)).min(1).max(288),
  repeticao: repeticaoReservaSchema.nullable().default(null),
};
export const verificarReservaEntradaSchema = z.object(horarioEscolhido).strict();
export type VerificarReservaEntrada = z.infer<typeof verificarReservaEntradaSchema>;

export const criarReservaEntradaSchema = z
  .object({
    ...horarioEscolhido,
    finalidade: z.string().trim().min(1).max(300),
    observacoes: z.string().trim().max(2000).nullable().default(null),
    anexo_id: idSchema.nullable().default(null),
    /** RN-RES-05: o usuário decidiu seguir só com as datas livres. */
    somente_livres: z.boolean().default(false),
  })
  .strict();
export type CriarReservaEntrada = z.infer<typeof criarReservaEntradaSchema>;

export const MotivoConflitoReserva = {
  OCUPADO: 'OCUPADO',
  FORA_DO_FUNCIONAMENTO: 'FORA_DO_FUNCIONAMENTO',
  FORA_DA_ANTECEDENCIA: 'FORA_DA_ANTECEDENCIA',
} as const;
export type MotivoConflitoReserva = ValorDe<typeof MotivoConflitoReserva>;

export const conflitoReservaSchema = z.object({ data: z.string(), motivo: z.enum(valoresEnum(MotivoConflitoReserva)) });
export type ConflitoReservaDto = z.infer<typeof conflitoReservaSchema>;

/** RF-RES-09: resumo exibido antes de confirmar. */
export const revisaoReservaSchema = z.object({
  recurso: referenciaSchema,
  exige_aprovacao: z.boolean(),
  regras_uso: z.string().nullable(),
  datas_livres: z.array(z.string()),
  conflitos: z.array(conflitoReservaSchema),
});
export type RevisaoReservaDto = z.infer<typeof revisaoReservaSchema>;

export const retiradaSchema = z.object({
  retirado_por: referenciaSchema,
  retirado_em: dataHoraIsoSchema,
  estado_retirada: z.string().nullable(),
  quilometragem_retirada: z.number().int().nullable(),
  recebido_por: referenciaSchema.nullable(),
  devolvido_em: dataHoraIsoSchema.nullable(),
  estado_devolucao: z.string().nullable(),
  quilometragem_devolucao: z.number().int().nullable(),
});
export type RetiradaDto = z.infer<typeof retiradaSchema>;

export const reservaSchema = z.object({
  id: idSchema,
  recurso: referenciaSchema,
  tipo: referenciaSchema,
  solicitante: referenciaSchema,
  finalidade: z.string(),
  observacoes: z.string().nullable(),
  tem_anexo: z.boolean(),
  status: z.enum(valoresEnum(StatusReserva)),
  expira_em: dataHoraIsoSchema.nullable(),
  serie_id: z.string().nullable(),
  horarios: z.array(z.object({ inicio_em: dataHoraIsoSchema, fim_em: dataHoraIsoSchema })),
  decidido_por: referenciaSchema.nullable(),
  decidido_em: dataHoraIsoSchema.nullable(),
  motivo_decisao: z.string().nullable(),
  cancelada_em: dataHoraIsoSchema.nullable(),
  controla_retirada: z.boolean(),
  retirada: retiradaSchema.nullable(),
  criado_em: dataHoraIsoSchema,
  pode_cancelar: z.boolean(),
  pode_decidir: z.boolean(),
});
export type ReservaDto = z.infer<typeof reservaSchema>;

export const reservasCriadasSchema = z.object({ reservas: z.array(reservaSchema), conflitos: z.array(conflitoReservaSchema) });
export type ReservasCriadasDto = z.infer<typeof reservasCriadasSchema>;

export const EscopoListaReserva = { MINHAS: 'MINHAS', A_DECIDIR: 'A_DECIDIR', RESPONSAVEL: 'RESPONSAVEL' } as const;
export type EscopoListaReserva = ValorDe<typeof EscopoListaReserva>;

export const listarReservasQuerySchema = paginacaoEntradaSchema.extend({
  escopo: z.enum(valoresEnum(EscopoListaReserva)).default(EscopoListaReserva.MINHAS),
  status: z.enum(valoresEnum(StatusReserva)).optional(),
  recurso_id: idSchema.optional(),
  de: z.iso.date().optional(),
  ate: z.iso.date().optional(),
  direcao: ordenacaoSchema.shape.direcao,
});
export type ListarReservasQuery = z.infer<typeof listarReservasQuerySchema>;

/** RF-RES-03: total de reservas vigentes do usuário. */
export const totaisReservasSchema = z.object({
  vigentes: z.number().int(),
  por_status: z.array(z.object({ status: z.enum(valoresEnum(StatusReserva)), total: z.number().int() })),
});
export type TotaisReservasDto = z.infer<typeof totaisReservasSchema>;

export const decidirReservaEntradaSchema = z
  .object({ aprovar: z.boolean(), motivo: z.string().trim().min(1).max(1000).nullable().default(null) })
  .strict()
  .refine((v) => v.aprovar || v.motivo !== null, { error: 'Informe o motivo da rejeição', path: ['motivo'] });
export type DecidirReservaEntrada = z.infer<typeof decidirReservaEntradaSchema>;

export const cancelarReservaEntradaSchema = z.object({ toda_serie: z.boolean().default(false) }).strict();
export type CancelarReservaEntrada = z.infer<typeof cancelarReservaEntradaSchema>;

/** Mesmo corpo para retirada e devolução. */
export const registrarRetiradaEntradaSchema = z
  .object({
    estado: z.string().trim().min(1).max(1000).nullable().default(null),
    quilometragem: z.number().int().min(0).max(9_999_999).nullable().default(null),
  })
  .strict();
export type RegistrarRetiradaEntrada = z.infer<typeof registrarRetiradaEntradaSchema>;

// ------------------------------------------------------------------ painel e relatório
const periodo = { de: z.iso.date(), ate: z.iso.date(), recurso_id: idSchema.optional(), tipo_id: idSchema.optional() };
const periodoValido = (v: { de: string; ate: string }): boolean => {
  const dias = (Date.parse(v.ate) - Date.parse(v.de)) / DIA_MS;
  return dias >= 0 && dias <= PERIODO_MAXIMO_DIAS;
};
const erroPeriodo = { error: `Período inválido ou maior que ${PERIODO_MAXIMO_DIAS} dias`, path: ['ate'] };
export const painelReservasQuerySchema = z.object(periodo).refine(periodoValido, erroPeriodo);
export type PainelReservasQuery = z.infer<typeof painelReservasQuerySchema>;
export const exportarReservasQuerySchema = z.object({ ...periodo, formato: z.enum(['csv', 'xlsx']).default('xlsx') }).refine(periodoValido, erroPeriodo);

export const usoRecursoSchema = z.object({
  recurso: referenciaSchema,
  tipo: z.string(),
  reservas: z.number().int(),
  minutos_reservados: z.number().int(),
  canceladas: z.number().int(),
  rejeitadas: z.number().int(),
  expiradas: z.number().int(),
});
export type UsoRecursoDto = z.infer<typeof usoRecursoSchema>;

export const painelReservasSchema = z.object({
  aguardando: z.number().int(),
  aprovadas: z.number().int(),
  utilizadas: z.number().int(),
  minutos_reservados: z.number().int(),
  recursos: z.array(usoRecursoSchema),
});
export type PainelReservasDto = z.infer<typeof painelReservasSchema>;
