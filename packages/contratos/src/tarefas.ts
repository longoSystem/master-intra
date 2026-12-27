/**
 * Contratos HTTP da Fase 2 — Tarefas (TAR).
 * JSON em snake_case; datas ISO 8601 UTC; durações em minutos; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema } from './comum.js';
import { recorrenciaSchema } from './definicoesFase2.js';
import { StatusAntivirus, valoresEnum } from './enums.js';
import { PrioridadeTarefa, SituacaoTarefa, StatusAreaTarefa, TipoAreaTarefa, TipoAtividadeArea } from './enumsFase2.js';
import { referenciaSchema } from './perfil.js';

type ValorDe<T> = T[keyof T];
const booleanoQuery = z.enum(['true', 'false']).transform((v) => v === 'true');
const prioridade = z.enum(valoresEnum(PrioridadeTarefa));
const situacao = z.enum(valoresEnum(SituacaoTarefa));

// ------------------------------------------------------------------ áreas e projetos
export const salvarAreaTarefaEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoAreaTarefa)).default(TipoAreaTarefa.AREA),
    nome: z.string().trim().min(1).max(150),
    descricao: z.string().trim().max(2000).nullable().default(null),
    responsavel_id: idSchema,
    status: z.enum(valoresEnum(StatusAreaTarefa)).default(StatusAreaTarefa.ATIVA),
    inicio_em: z.iso.date().nullable().default(null),
    termino_em: z.iso.date().nullable().default(null),
    horas_estimadas: z.number().min(0).max(999_999).nullable().default(null),
    participantes_ids: z.array(idSchema).max(500).default([]),
  })
  .strict()
  .refine((v) => v.inicio_em === null || v.termino_em === null || v.termino_em >= v.inicio_em, {
    error: 'O término deve ser igual ou posterior ao início',
    path: ['termino_em'],
  });
export type SalvarAreaTarefaEntrada = z.infer<typeof salvarAreaTarefaEntradaSchema>;

export const totaisAreaTarefaSchema = z.object({
  a_fazer: z.number().int(),
  em_andamento: z.number().int(),
  concluidas: z.number().int(),
  vencidas: z.number().int(),
  nao_atribuidas: z.number().int(),
  arquivadas: z.number().int(),
});
export type TotaisAreaTarefaDto = z.infer<typeof totaisAreaTarefaSchema>;

export const areaTarefaSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoAreaTarefa)),
  nome: z.string(),
  descricao: z.string().nullable(),
  responsavel: referenciaSchema,
  status: z.enum(valoresEnum(StatusAreaTarefa)),
  inicio_em: z.string().nullable(),
  termino_em: z.string().nullable(),
  horas_estimadas: z.number().nullable(),
  /** RN-TAR-03: soma dos registros de horas das tarefas. */
  minutos_executados: z.number().int(),
  participantes: z.array(referenciaSchema),
  totais: totaisAreaTarefaSchema,
  pode_gerenciar: z.boolean(),
});
export type AreaTarefaDto = z.infer<typeof areaTarefaSchema>;

export const listarAreasTarefaQuerySchema = paginacaoEntradaSchema.extend({
  tipo: z.enum(valoresEnum(TipoAreaTarefa)).optional(),
  status: z.enum(valoresEnum(StatusAreaTarefa)).optional(),
  busca: z.string().trim().min(1).max(100).optional(),
});
export type ListarAreasTarefaQuery = z.infer<typeof listarAreasTarefaQuerySchema>;

export const atividadeAreaSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoAtividadeArea)),
  ator: referenciaSchema.nullable(),
  tarefa: z.object({ id: idSchema, titulo: z.string() }).nullable(),
  /** Situação nova, minutos registrados ou pessoa envolvida, conforme o tipo. */
  detalhe: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type AtividadeAreaDto = z.infer<typeof atividadeAreaSchema>;

// ------------------------------------------------------------------ tarefas
const camposTarefa = {
  titulo: z.string().trim().min(1).max(200),
  descricao_html: z.string().max(50_000).nullable().default(null),
  area_id: idSchema.nullable().default(null),
  responsavel_id: idSchema.nullable().default(null),
  prioridade: prioridade.default(PrioridadeTarefa.MEDIA),
  estimativa_minutos: z.number().int().min(0).max(5_999_940).nullable().default(null),
  entrega_em: z.iso.date().nullable().default(null),
  etiquetas: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  /** RF-TAR-03: impede novos anexos na tarefa. */
  bloquear_anexos: z.boolean().default(false),
  recorrencia: recorrenciaSchema.nullable().default(null),
};
const recorrenciaComPrazo = (v: { recorrencia: unknown; entrega_em: string | null }): boolean => v.recorrencia === null || v.entrega_em !== null;
const erroRecorrencia = { error: 'A tarefa recorrente precisa de data de entrega', path: ['entrega_em'] };

export const criarTarefaEntradaSchema = z
  .object({ ...camposTarefa, anexos_ids: z.array(idSchema).max(20).default([]) })
  .strict()
  .refine(recorrenciaComPrazo, erroRecorrencia);
export type CriarTarefaEntrada = z.infer<typeof criarTarefaEntradaSchema>;
export const editarTarefaEntradaSchema = z.object(camposTarefa).strict().refine(recorrenciaComPrazo, erroRecorrencia);
export type EditarTarefaEntrada = z.infer<typeof editarTarefaEntradaSchema>;

export const CaixaTarefa = { ENTRADA: 'ENTRADA', SAIDA: 'SAIDA', VENCIDAS: 'VENCIDAS', TODAS: 'TODAS' } as const;
export type CaixaTarefa = ValorDe<typeof CaixaTarefa>;
export const PeriodoTarefa = { HOJE: 'HOJE', SEMANA: 'SEMANA', TODAS: 'TODAS' } as const;
export type PeriodoTarefa = ValorDe<typeof PeriodoTarefa>;

const filtrosTarefa = {
  caixa: z.enum(valoresEnum(CaixaTarefa)).default(CaixaTarefa.ENTRADA),
  /** RF-TAR-04: pela data de entrega. */
  periodo: z.enum(valoresEnum(PeriodoTarefa)).default(PeriodoTarefa.TODAS),
  /** Ausente = todas menos as arquivadas. */
  situacao: situacao.optional(),
  prioridade: prioridade.optional(),
  area_id: idSchema.optional(),
  responsavel_id: idSchema.optional(),
  etiqueta: z.string().trim().min(1).max(60).optional(),
  busca: z.string().trim().min(1).max(100).optional(),
  nao_atribuidas: booleanoQuery.default(false),
  vencidas: booleanoQuery.default(false),
};
export const listarTarefasQuerySchema = paginacaoEntradaSchema.extend({ ...filtrosTarefa, ...ordenacaoSchema.shape });
export type ListarTarefasQuery = z.infer<typeof listarTarefasQuerySchema>;
export const exportarTarefasQuerySchema = z.object({ ...filtrosTarefa, formato: z.enum(['csv', 'xlsx']).default('xlsx') });
export type ExportarTarefasQuery = z.infer<typeof exportarTarefasQuerySchema>;

export const tarefaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  area: referenciaSchema.nullable(),
  criador: referenciaSchema,
  responsavel: referenciaSchema.nullable(),
  prioridade,
  situacao,
  /** RN-TAR-01: derivada da entrega; nunca gravada. */
  vencida: z.boolean(),
  estimativa_minutos: z.number().int().nullable(),
  minutos_executados: z.number().int(),
  entrega_em: z.string().nullable(),
  etiquetas: z.array(z.string()),
  recorrente: z.boolean(),
  ordem: z.number().int(),
  concluida_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type TarefaDto = z.infer<typeof tarefaSchema>;

export const subtarefaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  responsavel: referenciaSchema.nullable(),
  concluida_em: dataHoraIsoSchema.nullable(),
  ordem: z.number().int(),
});
export type SubtarefaDto = z.infer<typeof subtarefaSchema>;
export const checklistItemSchema = z.object({ id: idSchema, texto: z.string(), concluido_em: dataHoraIsoSchema.nullable(), ordem: z.number().int() });
export const checklistSchema = z.object({ id: idSchema, titulo: z.string(), ordem: z.number().int(), itens: z.array(checklistItemSchema) });
export type ChecklistDto = z.infer<typeof checklistSchema>;

export const anexoTarefaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  mime: z.string(),
  tamanho_bytes: z.number().int(),
  status_antivirus: z.enum(valoresEnum(StatusAntivirus)),
});
export type AnexoTarefaDto = z.infer<typeof anexoTarefaSchema>;

export const tarefaDetalheSchema = tarefaSchema.extend({
  descricao_html: z.string().nullable(),
  bloquear_anexos: z.boolean(),
  recorrencia: recorrenciaSchema.nullable(),
  subtarefas: z.array(subtarefaSchema),
  checklists: z.array(checklistSchema),
  anexos: z.array(anexoTarefaSchema),
  pode_editar: z.boolean(),
  pode_executar: z.boolean(),
  pode_assumir: z.boolean(),
});
export type TarefaDetalheDto = z.infer<typeof tarefaDetalheSchema>;

/** RF-TAR-01/05: totais e dados do gráfico. */
export const resumoTarefasSchema = z.object({
  entrada: z.number().int(),
  saida: z.number().int(),
  vencidas: z.number().int(),
  todas: z.number().int(),
  por_situacao: z.array(z.object({ situacao, total: z.number().int() })),
  por_prioridade: z.array(z.object({ prioridade, total: z.number().int() })),
});
export type ResumoTarefasDto = z.infer<typeof resumoTarefasSchema>;

export const quadroTarefasQuerySchema = z.object({ area_id: idSchema.optional() });
export const quadroTarefasSchema = z.array(z.object({ situacao, tarefas: z.array(tarefaSchema) }));
export type QuadroTarefasDto = z.infer<typeof quadroTarefasSchema>;

/** RF-TAR-10/11: muda a situação e, com `posicao`, a ordem na coluna do quadro (0 = topo). */
export const moverTarefaEntradaSchema = z.object({ situacao, posicao: z.number().int().min(0).max(100_000).optional() }).strict();
export type MoverTarefaEntrada = z.infer<typeof moverTarefaEntradaSchema>;
export const atribuirTarefaEntradaSchema = z.object({ responsavel_id: idSchema.nullable() }).strict();

export const comentarTarefaEntradaSchema = z.object({ texto: z.string().trim().min(1).max(2000) }).strict();
export const comentarioTarefaSchema = z.object({ id: idSchema, autor: referenciaSchema, texto: z.string(), criado_em: dataHoraIsoSchema });
export type ComentarioTarefaDto = z.infer<typeof comentarioTarefaSchema>;

export const registrarHorasEntradaSchema = z
  .object({ data: z.iso.date(), minutos: z.number().int().min(1).max(1440), descricao: z.string().trim().min(1).max(500).nullable().default(null) })
  .strict();
export type RegistrarHorasEntrada = z.infer<typeof registrarHorasEntradaSchema>;
export const registroHorasSchema = z.object({
  id: idSchema,
  usuario: referenciaSchema,
  data: z.string(),
  minutos: z.number().int(),
  descricao: z.string().nullable(),
});
export type RegistroHorasDto = z.infer<typeof registroHorasSchema>;

export const salvarSubtarefaEntradaSchema = z
  .object({ titulo: z.string().trim().min(1).max(200), responsavel_id: idSchema.nullable().default(null), concluida: z.boolean().default(false) })
  .strict();
export type SalvarSubtarefaEntrada = z.infer<typeof salvarSubtarefaEntradaSchema>;

/** A lista enviada substitui a atual; itens com `id` são preservados. */
export const salvarChecklistEntradaSchema = z
  .object({
    titulo: z.string().trim().min(1).max(150),
    itens: z.array(z.object({ id: idSchema.optional(), texto: z.string().trim().min(1).max(300), concluido: z.boolean().default(false) }).strict()).max(200).default([]),
  })
  .strict();
export type SalvarChecklistEntrada = z.infer<typeof salvarChecklistEntradaSchema>;
export const anexarTarefaEntradaSchema = z.object({ anexos_ids: z.array(idSchema).min(1).max(20) }).strict();
