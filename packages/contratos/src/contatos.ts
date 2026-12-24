/**
 * Contratos HTTP da Wave 07 — Contatos (CTT): guia de colaboradores e agenda externa.
 * Telefones/e-mails trafegam limpos (só dígitos / minúsculas); máscaras e links
 * mailto/tel/chat ficam no frontend.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, paginacaoMetaSchema, telefoneSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { FormatoExportacao } from './servicosComuns.js';

type ValorDe<T> = T[keyof T];

/** RF-CTT-02: Meu Departamento / Minha Unidade / Todos. */
export const EscopoContatos = { MEU_DEPARTAMENTO: 'MEU_DEPARTAMENTO', MINHA_UNIDADE: 'MINHA_UNIDADE', TODOS: 'TODOS' } as const;
export type EscopoContatos = ValorDe<typeof EscopoContatos>;

export const TipoContatoExterno = { CLIENTE: 'CLIENTE', FORNECEDOR: 'FORNECEDOR', OUTROS: 'OUTROS' } as const;
export type TipoContatoExterno = ValorDe<typeof TipoContatoExterno>;

export const MotivoDuplicidade = { EMAIL: 'EMAIL', TELEFONE: 'TELEFONE' } as const;
export type MotivoDuplicidade = ValorDe<typeof MotivoDuplicidade>;

const letraSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]$/, 'Informe uma letra de A a Z')
  .transform((v) => v.toUpperCase());
const textoFiltro = z.string().trim().min(1).max(150).optional();
const refSchema = z.object({ id: idSchema, nome: z.string() });

export const listarColaboradoresQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  escopo: z.enum(valoresEnum(EscopoContatos)).default(EscopoContatos.TODOS),
  letra: letraSchema.optional(),
  nome: textoFiltro,
  email: textoFiltro,
  palavra_chave: textoFiltro,
  cargo_id: idSchema.optional(),
  departamento_id: idSchema.optional(),
  unidade_id: idSchema.optional(),
});
export type ListarColaboradoresQuery = z.infer<typeof listarColaboradoresQuerySchema>;

/** RN-CTT-01: campos que o titular ocultou chegam `null`. */
export const colaboradorContatoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  ramal: z.string().nullable(),
  avatar_chave: z.string().nullable(),
  cargo: refSchema.nullable(),
  departamento: refSchema.nullable(),
  unidade: refSchema.nullable(),
});
export type ColaboradorContatoDto = z.infer<typeof colaboradorContatoSchema>;

/** RF-CTT-01: `letras` = iniciais com registro (as demais ficam desabilitadas na tela). */
export const listaColaboradoresSchema = z.object({
  itens: z.array(colaboradorContatoSchema),
  paginacao: paginacaoMetaSchema,
  letras: z.array(z.string()),
});
export type ListaColaboradoresDto = z.infer<typeof listaColaboradoresSchema>;

/** RF-CTT-04: resumo do painel lateral. */
export const colaboradorPainelSchema = colaboradorContatoSchema.extend({
  superior: refSchema.nullable(),
  aniversario: z.object({ dia: z.number().int(), mes: z.number().int() }).nullable(),
});
export type ColaboradorPainelDto = z.infer<typeof colaboradorPainelSchema>;

/** RN-CTT-03: dados complementares exigem finalidade registrada. */
export const dadosComplementaresSchema = z
  .object({
    aniversario: z.object({ dia: z.number().int().min(1).max(31), mes: z.number().int().min(1).max(12) }).optional(),
    redes_sociais: z.array(z.object({ rede: z.string().trim().min(1).max(40), endereco: z.string().trim().min(1).max(300) })).max(10).optional(),
    notas: z.string().trim().max(1000).optional(),
  })
  .strict();
export type DadosComplementaresDto = z.infer<typeof dadosComplementaresSchema>;

const opcional = (max: number) => z.string().trim().min(1).max(max).nullable().optional();

export const salvarContatoExternoEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoContatoExterno)).default(TipoContatoExterno.OUTROS),
    nome: z.string().trim().min(2).max(150),
    organizacao: opcional(150),
    cargo: opcional(100),
    email: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
    telefone: telefoneSchema.nullable().optional(),
    celular: telefoneSchema.nullable().optional(),
    ramal: z.string().regex(/^\d{1,10}$/).nullable().optional(),
    endereco: opcional(300),
    cidade: opcional(120),
    estado: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((v) => v.toUpperCase()).nullable().optional(),
    observacoes: opcional(2000),
    etiquetas: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
    dados_complementares: dadosComplementaresSchema.nullable().optional(),
    finalidade_complementares: z.string().trim().min(5).max(300).nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const temComplementares = v.dados_complementares != null && Object.keys(v.dados_complementares).length > 0;
    if (temComplementares && !v.finalidade_complementares)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['finalidade_complementares'], message: 'Informe a finalidade dos dados complementares' });
  });
export type SalvarContatoExternoEntrada = z.infer<typeof salvarContatoExternoEntradaSchema>;

export const contatoExternoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoContatoExterno)),
  nome: z.string(),
  organizacao: z.string().nullable(),
  cargo: z.string().nullable(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  celular: z.string().nullable(),
  ramal: z.string().nullable(),
  endereco: z.string().nullable(),
  cidade: z.string().nullable(),
  estado: z.string().nullable(),
  observacoes: z.string().nullable(),
  etiquetas: z.array(z.string()),
  dados_complementares: dadosComplementaresSchema.nullable(),
  finalidade_complementares: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type ContatoExternoDto = z.infer<typeof contatoExternoSchema>;

export const duplicidadeContatoSchema = z.object({ contato_id: idSchema, nome: z.string(), motivo: z.enum(valoresEnum(MotivoDuplicidade)) });
export type DuplicidadeContatoDto = z.infer<typeof duplicidadeContatoSchema>;

/** RF-CTT-08: o contato é salvo e o alerta de possível duplicidade acompanha a resposta. */
export const contatoExternoSalvoSchema = z.object({ contato: contatoExternoSchema, duplicados: z.array(duplicidadeContatoSchema) });
export type ContatoExternoSalvoDto = z.infer<typeof contatoExternoSalvoSchema>;

export const listarContatosExternosQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  tipo: z.enum(valoresEnum(TipoContatoExterno)).optional(),
  letra: letraSchema.optional(),
  busca: textoFiltro,
  etiqueta: z.string().trim().min(1).max(60).optional(),
});
export type ListarContatosExternosQuery = z.infer<typeof listarContatosExternosQuerySchema>;

/** Importação CSV (`;` ou `,`): cabeçalho tipo,nome,organizacao,cargo,email,telefone,celular,ramal,cidade,estado,observacoes,etiquetas. */
export const importarContatosEntradaSchema = z
  .object({
    csv: z.string().min(1).max(5_000_000),
    /** `false` (padrão): linhas com possível duplicidade não são importadas, só alertadas. */
    importar_duplicados: z.boolean().default(false),
  })
  .strict();
export type ImportarContatosEntrada = z.infer<typeof importarContatosEntradaSchema>;

export const resultadoImportacaoContatosSchema = z.object({
  importados: z.number().int().min(0),
  invalidos: z.array(z.object({ linha: z.number().int().min(1), erros: z.array(z.string()) })),
  duplicados: z.array(duplicidadeContatoSchema.extend({ linha: z.number().int().min(1), importado: z.boolean() })),
});
export type ResultadoImportacaoContatosDto = z.infer<typeof resultadoImportacaoContatosSchema>;

export const exportarContatosQuerySchema = z.object({
  formato: z.enum(valoresEnum(FormatoExportacao)).default('xlsx'),
  tipo: z.enum(valoresEnum(TipoContatoExterno)).optional(),
});
export type ExportarContatosQuery = z.infer<typeof exportarContatosQuerySchema>;
