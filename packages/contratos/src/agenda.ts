/**
 * Contratos HTTP da Fase 2 — Agenda (AGE).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { recorrenciaSchema } from './definicoesFase2.js';
import { valoresEnum } from './enums.js';
import { OrigemAgendaEvento, SituacaoConvite } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];
const DIA_MS = 86_400_000;

export const salvarCompromissoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(1).max(200),
    descricao_html: z.string().max(50_000).nullable().optional(),
    local: z.string().trim().max(300).nullable().optional(),
    inicio_em: dataHoraIsoSchema,
    /** Ausente = 1 hora após o início. */
    termino_em: dataHoraIsoSchema.optional(),
    dia_inteiro: z.boolean().default(false),
    recorrencia: recorrenciaSchema.nullable().optional(),
    /** Antecedência em minutos; ausente ou `null` = sem lembrete. */
    lembrete_minutos: z.number().int().min(0).max(40_320).nullable().optional(),
    convidados_ids: z.array(idSchema).max(200).default([]),
  })
  .strict()
  .refine((v) => v.termino_em === undefined || new Date(v.termino_em).getTime() > new Date(v.inicio_em).getTime(), {
    error: 'O término deve ser posterior ao início',
    path: ['termino_em'],
  });
export type SalvarCompromissoEntrada = z.infer<typeof salvarCompromissoEntradaSchema>;

export const convidadoSchema = z.object({ usuario: referenciaSchema, situacao: z.enum(valoresEnum(SituacaoConvite)), respondido_em: dataHoraIsoSchema.nullable() });

export const compromissoDetalheSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao_html: z.string().nullable(),
  local: z.string().nullable(),
  inicio_em: dataHoraIsoSchema,
  termino_em: dataHoraIsoSchema,
  dia_inteiro: z.boolean(),
  recorrencia: recorrenciaSchema.nullable(),
  lembrete_minutos: z.number().int().nullable(),
  origem: z.enum(valoresEnum(OrigemAgendaEvento)),
  organizador: referenciaSchema,
  /** `null` para o organizador. */
  minha_situacao: z.enum(valoresEnum(SituacaoConvite)).nullable(),
  convidados: z.array(convidadoSchema),
  pode_editar: z.boolean(),
});
export type CompromissoDetalheDto = z.infer<typeof compromissoDetalheSchema>;

/** Uma ocorrência no calendário (séries recorrentes já expandidas). */
export const ocorrenciaSchema = compromissoDetalheSchema.pick({
  id: true,
  titulo: true,
  local: true,
  inicio_em: true,
  termino_em: true,
  dia_inteiro: true,
  origem: true,
  organizador: true,
  minha_situacao: true,
}).extend({ recorrente: z.boolean() });
export type OcorrenciaDto = z.infer<typeof ocorrenciaSchema>;

/** Intervalo obrigatório [de, ate), limitado para conter a expansão de séries. */
function intervalo(maxDias: number) {
  return z
    .object({ de: dataHoraIsoSchema, ate: dataHoraIsoSchema })
    .refine((v) => new Date(v.ate).getTime() > new Date(v.de).getTime(), { error: 'O fim deve ser posterior ao início', path: ['ate'] })
    .refine((v) => new Date(v.ate).getTime() - new Date(v.de).getTime() <= maxDias * DIA_MS, { error: `Consulte no máximo ${maxDias} dias`, path: ['ate'] });
}
export const intervaloAgendaQuerySchema = intervalo(100);
export type IntervaloAgendaQuery = z.infer<typeof intervaloAgendaQuerySchema>;
export const intervaloRelatorioAgendaQuerySchema = intervalo(366);

export const responderConviteEntradaSchema = z.object({ situacao: z.enum([SituacaoConvite.ACEITO, SituacaoConvite.RECUSADO]) }).strict();
export type ResponderConviteEntrada = z.infer<typeof responderConviteEntradaSchema>;

/** RN-AGE-01: só períodos ocupados, já mesclados; nunca título, participantes ou quantidade. */
export const disponibilidadeSchema = z
  .object({ usuario_id: idSchema, ocupado: z.array(z.object({ inicio_em: dataHoraIsoSchema, termino_em: dataHoraIsoSchema }).strict()) })
  .strict();
export type DisponibilidadeDto = z.infer<typeof disponibilidadeSchema>;

export const relatorioAgendaSchema = z.object({
  total_ocorrencias: z.number().int().min(0),
  minutos_ocupados: z.number().int().min(0),
  por_origem: z.object({ MANUAL: z.number().int(), RESERVA: z.number().int(), EVENTO: z.number().int() }),
  como_organizador: z.number().int().min(0),
  como_convidado: z.number().int().min(0),
  convites_pendentes: z.number().int().min(0),
});
export type RelatorioAgendaDto = z.infer<typeof relatorioAgendaSchema>;

// ------------------------------------------------------------------ anotações (RN-AGE-02)

export const salvarAnotacaoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(1).max(200),
    corpo_html: z.string().max(100_000).nullable().optional(),
    etiquetas: z
      .array(z.string().trim().min(1).max(60))
      .max(20)
      .default([])
      .transform((v) => [...new Set(v)]),
  })
  .strict();
export type SalvarAnotacaoEntrada = z.infer<typeof salvarAnotacaoEntradaSchema>;
export const anotacaoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  corpo_html: z.string().nullable(),
  etiquetas: z.array(z.string()),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type AnotacaoDto = z.infer<typeof anotacaoSchema>;
export const listarAnotacoesQuerySchema = paginacaoEntradaSchema.extend({
  etiqueta: z.string().trim().min(1).max(60).optional(),
  busca: z.string().trim().min(1).max(150).optional(),
});
export type ListarAnotacoesQuery = z.infer<typeof listarAnotacoesQuerySchema>;

// ------------------------------------------------------------------ feriados (RF-AGE-08)

export const salvarFeriadoEntradaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    data: z.iso.date(),
    recorrente_anual: z.boolean().default(false),
    /** `null` = todas as unidades. */
    unidade_id: idSchema.nullable().default(null),
  })
  .strict();
export type SalvarFeriadoEntrada = z.infer<typeof salvarFeriadoEntradaSchema>;
export const feriadoSchema = z.object({ id: idSchema, nome: z.string(), data: z.iso.date(), recorrente_anual: z.boolean(), unidade: referenciaSchema.nullable() });
export type FeriadoDto = z.infer<typeof feriadoSchema>;

// ------------------------------------------------------------------ sincronização externa (RF-AGE-11)

export const ProvedorAgendaExterna = { GOOGLE: 'GOOGLE', MICROSOFT: 'MICROSOFT' } as const;
export type ProvedorAgendaExterna = ValorDe<typeof ProvedorAgendaExterna>;
export const situacaoSincronizacaoSchema = z.array(z.object({ provedor: z.enum(valoresEnum(ProvedorAgendaExterna)), disponivel: z.boolean() }));
export type SituacaoSincronizacaoDto = z.infer<typeof situacaoSincronizacaoSchema>;
