import { z } from 'zod';
import { CanalNotificacao, ModuloCodigo, valoresEnum } from './enums.js';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, paginacaoMetaSchema } from './comum.js';

/** Notificação in-app (RF-NOT-01..05); `quantidade` > 1 indica agrupamento (RF-NOT-08). */
export const notificacaoSchema = z.object({
  id: idSchema,
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  tipo: z.string(),
  titulo: z.string(),
  texto: z.string().nullable(),
  link: z.string().nullable(),
  quantidade: z.number().int().min(1),
  lida: z.boolean(),
  lida_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type NotificacaoDto = z.infer<typeof notificacaoSchema>;

export const listarNotificacoesQuerySchema = paginacaoEntradaSchema.extend({
  modulo: z.enum(valoresEnum(ModuloCodigo)).optional(),
  nao_lidas: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
export type ListarNotificacoesQuery = z.infer<typeof listarNotificacoesQuerySchema>;

export const listaNotificacoesSchema = z.object({
  itens: z.array(notificacaoSchema),
  paginacao: paginacaoMetaSchema,
  nao_lidas: z.number().int().min(0),
});
export type ListaNotificacoesDto = z.infer<typeof listaNotificacoesSchema>;

export const marcarTodasEntradaSchema = z.object({ modulo: z.enum(valoresEnum(ModuloCodigo)).optional() }).default({});
export const marcarTodasRespostaSchema = z.object({ atualizadas: z.number().int().min(0) });

/** Preferências por módulo × canal (RF-NOT-06); avisos obrigatórios não podem ser desligados (RN-NOT-02). */
export const preferenciaNotificacaoSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  canal: z.enum(valoresEnum(CanalNotificacao)),
  ativo: z.boolean(),
  obrigatoria: z.boolean(),
});
export type PreferenciaNotificacaoDto = z.infer<typeof preferenciaNotificacaoSchema>;

export const salvarPreferenciasEntradaSchema = z.object({
  preferencias: z
    .array(
      z.object({
        modulo: z.enum(valoresEnum(ModuloCodigo)),
        canal: z.enum(valoresEnum(CanalNotificacao)),
        ativo: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
});
export type SalvarPreferenciasEntrada = z.infer<typeof salvarPreferenciasEntradaSchema>;

/** Contadores da página inicial (RN-INI-02): só itens que o usuário pode abrir e que pedem ação. */
export const contadoresInicioSchema = z.object({
  avisos: z.number().int().min(0),
  agenda: z.number().int().min(0),
  notificacoes: z.number().int().min(0),
});
export type ContadoresInicioDto = z.infer<typeof contadoresInicioSchema>;
