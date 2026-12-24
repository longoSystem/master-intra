import { z } from 'zod';
import { dataHoraIsoSchema, idSchema } from './comum.js';
import { GrupoMenuInicio, ModuloCodigo, PlataformaAplicativo, TipoPainelInicio, TipoPendencia, valoresEnum } from './enums.js';
import { referenciaSchema } from './perfil.js';

/** RF-INI-01..03: menu agrupado, montado por permissões + configuração do admin. */
export const itemMenuInicioSchema = z.object({
  codigo: z.enum(valoresEnum(ModuloCodigo)),
  rotulo: z.string(),
  icone: z.string(),
  cor: z.string(),
  ordem: z.number().int(),
});
export const grupoMenuInicioSchema = z.object({
  grupo: z.enum(valoresEnum(GrupoMenuInicio)),
  modulos: z.array(itemMenuInicioSchema),
});
export type GrupoMenuInicioDto = z.infer<typeof grupoMenuInicioSchema>;

/** RF-INI-07: painéis configuráveis (coluna e ordem). */
export const painelInicioSchema = z.object({
  tipo: z.enum(valoresEnum(TipoPainelInicio)),
  coluna: z.number().int().min(1).max(3),
  ordem: z.number().int().min(0).max(99),
  ativo: z.boolean(),
});
export type PainelInicioDto = z.infer<typeof painelInicioSchema>;

export const salvarPaineisInicioEntradaSchema = z.object({
  colunas: z.number().int().min(1).max(3),
  paineis: z
    .array(painelInicioSchema)
    .max(20)
    .refine((p) => new Set(p.map((x) => x.tipo)).size === p.length, { message: 'Painel repetido' }),
});
export type SalvarPaineisInicioEntrada = z.infer<typeof salvarPaineisInicioEntradaSchema>;
export const paineisInicioSchema = salvarPaineisInicioEntradaSchema;
export type PaineisInicioDto = SalvarPaineisInicioEntrada;

/** RF-INI-09: atividade recente de colegas (filtrada por visibilidade). */
export const atividadeRecenteSchema = z.object({
  tipo: z.literal('PUBLICACAO'),
  publicacao_id: idSchema,
  autor: referenciaSchema,
  resumo: z.string(),
  quando: dataHoraIsoSchema,
});
export type AtividadeRecenteDto = z.infer<typeof atividadeRecenteSchema>;

export const atividadesQuerySchema = z.object({ limite: z.coerce.number().int().min(1).max(30).default(10) });
export type AtividadesQuery = z.infer<typeof atividadesQuerySchema>;

/** RF-INI-11: "Minhas pendências" (provedores extensíveis nas Fases 2/3). */
export const pendenciaSchema = z.object({
  tipo: z.enum(valoresEnum(TipoPendencia)),
  id: idSchema,
  titulo: z.string(),
  prazo: dataHoraIsoSchema.nullable(),
  link: z.string(),
});
export type PendenciaDto = z.infer<typeof pendenciaSchema>;

/** RF-INI-12: links dos aplicativos móveis. */
export const linkAplicativoSchema = z.object({
  plataforma: z.enum(valoresEnum(PlataformaAplicativo)),
  url: z.string().trim().url().max(500),
});
export type LinkAplicativoDto = z.infer<typeof linkAplicativoSchema>;
export const salvarLinksAplicativoEntradaSchema = z.object({
  links: z
    .array(linkAplicativoSchema)
    .max(2)
    .refine((l) => new Set(l.map((x) => x.plataforma)).size === l.length, { message: 'Plataforma repetida' }),
});
export type SalvarLinksAplicativoEntrada = z.infer<typeof salvarLinksAplicativoEntradaSchema>;
