import { z } from 'zod';
import { FiltroAniversariantes, TipoMensagemAniversario, valoresEnum } from './enums.js';
import { referenciaSchema } from './perfil.js';

/** RF-ANI-01/02: `mes` obrigatório só no filtro POR_MES. */
export const listarAniversariantesQuerySchema = z
  .object({
    filtro: z.enum(valoresEnum(FiltroAniversariantes)).default(FiltroAniversariantes.HOJE),
    mes: z.coerce.number().int().min(1).max(12).optional(),
  })
  .refine((q) => q.filtro !== FiltroAniversariantes.POR_MES || q.mes !== undefined, { message: 'Informe o mês', path: ['mes'] });
export type ListarAniversariantesQuery = z.infer<typeof listarAniversariantesQuerySchema>;

const pessoaAniversarianteSchema = referenciaSchema.extend({
  unidade: z.string().nullable(),
  cargo: z.string().nullable(),
  departamento: z.string().nullable(),
});

/** RN-ANI-01: nunca ano de nascimento nem idade. */
export const aniversarianteSchema = z.object({
  usuario: pessoaAniversarianteSchema,
  dia: z.number().int().min(1).max(31),
  mes: z.number().int().min(1).max(12),
  hoje: z.boolean(),
});
export type AniversarianteDto = z.infer<typeof aniversarianteSchema>;

/** RF-ANI-04: tempo de casa (anos completos de empresa — não é idade). */
export const aniversarioEmpresaSchema = aniversarianteSchema.extend({ anos: z.number().int().min(1) });
export type AniversarioEmpresaDto = z.infer<typeof aniversarioEmpresaSchema>;

/** RF-ANI-05: aniversários de contatos externos (Wave 07, via port). */
export const aniversarioContatoSchema = z.object({
  contato: referenciaSchema.extend({ organizacao: z.string().nullable() }),
  dia: z.number().int().min(1).max(31),
  mes: z.number().int().min(1).max(12),
});
export type AniversarioContatoDto = z.infer<typeof aniversarioContatoSchema>;

/** RF-ANI-03: mensagem publicada na linha do tempo do homenageado. */
export const enviarMensagemAniversarioEntradaSchema = z.object({
  tipo: z.enum(valoresEnum(TipoMensagemAniversario)).default(TipoMensagemAniversario.ANIVERSARIO),
  texto: z.string().trim().min(2).max(1000),
});
export type EnviarMensagemAniversarioEntrada = z.infer<typeof enviarMensagemAniversarioEntradaSchema>;

export const mensagemAniversarioSchema = z.object({
  id: z.number().int().positive(),
  publicacao_id: z.number().int().positive(),
});
export type MensagemAniversarioDto = z.infer<typeof mensagemAniversarioSchema>;
