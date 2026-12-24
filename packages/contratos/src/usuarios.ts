import { z } from 'zod';
import { SituacaoUsuario, valoresEnum } from './enums.js';
import { cpfSchema, dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, telefoneSchema } from './comum.js';
import { emailSchema } from './auth.js';

const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');

/** Dados limpos (sem máscara). CPF só aparece no detalhe, para quem gerencia usuários. */
export const usuarioSchema = z.object({
  id: idSchema,
  nome: z.string(),
  email: z.string(),
  matricula: z.string().nullable(),
  nascimento: dataSchema.nullable(),
  admissao: dataSchema.nullable(),
  situacao: z.enum(valoresEnum(SituacaoUsuario)),
  superior_id: idSchema.nullable(),
  unidade_id: idSchema.nullable(),
  departamento_id: idSchema.nullable(),
  cargo_id: idSchema.nullable(),
  ramal: z.string().nullable(),
  telefone: z.string().nullable(),
  externo: z.boolean(),
  desligado_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type UsuarioDto = z.infer<typeof usuarioSchema>;

export const usuarioDetalheSchema = usuarioSchema.extend({
  cpf: z.string().nullable(),
  unidades_acesso: z.array(idSchema),
});
export type UsuarioDetalheDto = z.infer<typeof usuarioDetalheSchema>;

export const listarUsuariosQuerySchema = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  busca: z.string().trim().max(150).optional(),
  situacao: z.enum(valoresEnum(SituacaoUsuario)).optional(),
  unidade_id: idSchema.optional(),
  departamento_id: idSchema.optional(),
  cargo_id: idSchema.optional(),
});
export type ListarUsuariosQuery = z.infer<typeof listarUsuariosQuerySchema>;

const camposUsuario = {
  nome: z.string().trim().min(2).max(150),
  email: emailSchema,
  cpf: cpfSchema.nullish(),
  matricula: z.string().trim().min(1).max(40).nullish(),
  nascimento: dataSchema.nullish(),
  admissao: dataSchema.nullish(),
  superior_id: idSchema.nullish(),
  unidade_id: idSchema.nullish(),
  departamento_id: idSchema.nullish(),
  cargo_id: idSchema.nullish(),
  ramal: z.string().trim().max(20).nullish(),
  telefone: telefoneSchema.nullish(),
  externo: z.boolean().optional(),
  unidades_acesso: z.array(idSchema).max(1000).optional(),
};

/** RF-ADM-01 — só nome e e-mail obrigatórios (RNF-PRI-02). */
export const criarUsuarioEntradaSchema = z
  .object({ ...camposUsuario, perfil_ids: z.array(idSchema).max(20).optional() })
  .strict();
export type CriarUsuarioEntrada = z.infer<typeof criarUsuarioEntradaSchema>;

export const atualizarUsuarioEntradaSchema = z
  .object(camposUsuario)
  .partial()
  .extend({ vigente_desde: dataSchema.optional() })
  .strict();
export type AtualizarUsuarioEntrada = z.infer<typeof atualizarUsuarioEntradaSchema>;

export const movimentacaoSchema = z.object({
  id: idSchema,
  cargo_id: idSchema.nullable(),
  departamento_id: idSchema.nullable(),
  unidade_id: idSchema.nullable(),
  superior_id: idSchema.nullable(),
  vigente_desde: dataSchema,
  vigente_ate: dataSchema.nullable(),
});
export type MovimentacaoDto = z.infer<typeof movimentacaoSchema>;

// ---------------------------------------------------------------------------
// Importação CSV (RF-ADM-02/03, RN-ADM-03)
// ---------------------------------------------------------------------------
export const ChaveImportacao = { EMAIL: 'EMAIL', CPF: 'CPF', MATRICULA: 'MATRICULA' } as const;
export type ChaveImportacao = (typeof ChaveImportacao)[keyof typeof ChaveImportacao];

export const importacaoEntradaSchema = z
  .object({
    csv: z.string().min(1).max(5_000_000),
    chave: z.enum(valoresEnum(ChaveImportacao)).default('EMAIL'),
    inativar_ausentes: z.boolean().default(false),
  })
  .strict();
export type ImportacaoEntrada = z.infer<typeof importacaoEntradaSchema>;

export const aplicarImportacaoEntradaSchema = importacaoEntradaSchema
  .extend({ aprovacao_id: z.string().uuid().optional() })
  .strict();
export type AplicarImportacaoEntrada = z.infer<typeof aplicarImportacaoEntradaSchema>;

export const linhaImportacaoSchema = z.object({
  linha: z.number().int().min(1),
  email: z.string(),
  nome: z.string(),
  campos_alterados: z.array(z.string()),
});

export const erroLinhaImportacaoSchema = z.object({
  linha: z.number().int().min(1),
  mensagens: z.array(z.string()),
});

export const simulacaoImportacaoSchema = z.object({
  inclusoes: z.array(linhaImportacaoSchema),
  alteracoes: z.array(linhaImportacaoSchema),
  inativacoes: z.array(z.object({ id: idSchema, nome: z.string(), email: z.string() })),
  erros: z.array(erroLinhaImportacaoSchema),
  total_usuarios_ativos: z.number().int().min(0),
  exige_segunda_aprovacao: z.boolean(),
});
export type SimulacaoImportacao = z.infer<typeof simulacaoImportacaoSchema>;

export const resultadoImportacaoSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('APLICADA'),
    incluidos: z.number().int(),
    alterados: z.number().int(),
    inativados: z.number().int(),
  }),
  z.object({
    status: z.literal('AGUARDANDO_SEGUNDA_APROVACAO'),
    aprovacao_id: z.string().uuid(),
    mensagem: z.string(),
  }),
]);
export type ResultadoImportacao = z.infer<typeof resultadoImportacaoSchema>;

/** RF-ADM-10 — transferência de atividades. */
export const transferirAtividadesEntradaSchema = z.object({ destino_id: idSchema }).strict();
export type TransferirAtividadesEntrada = z.infer<typeof transferirAtividadesEntradaSchema>;

export const resultadoTransferenciaSchema = z.object({
  itens: z.array(z.object({ tipo: z.string(), quantidade: z.number().int().min(0) })),
});
export type ResultadoTransferencia = z.infer<typeof resultadoTransferenciaSchema>;
