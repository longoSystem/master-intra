import { z } from 'zod';
import { AcaoPermissao, EscopoPermissao, ModuloCodigo, valoresEnum } from './enums.js';
import { idSchema } from './comum.js';

export const permissaoCatalogoSchema = z.object({
  codigo: z.string(),
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  recurso: z.string(),
  acao: z.enum(valoresEnum(AcaoPermissao)),
  escopo: z.enum(valoresEnum(EscopoPermissao)),
  descricao: z.string(),
});
export type PermissaoCatalogoDto = z.infer<typeof permissaoCatalogoSchema>;

export const perfilAcessoSchema = z.object({
  id: idSchema,
  codigo: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  sistema: z.boolean(),
  ativo: z.boolean(),
  permissoes: z.array(z.string()),
});
export type PerfilAcessoDto = z.infer<typeof perfilAcessoSchema>;

const codigoPerfilSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9_]{2,59}$/, 'Use letras maiúsculas, números e _');

/** RF-ADM-04/05: perfil personalizado com a lista de códigos de permissão. */
export const criarPerfilEntradaSchema = z
  .object({
    codigo: codigoPerfilSchema,
    nome: z.string().trim().min(2).max(100),
    descricao: z.string().trim().max(255).nullish(),
    permissoes: z.array(z.string().max(120)).max(500).default([]),
  })
  .strict();
export type CriarPerfilEntrada = z.infer<typeof criarPerfilEntradaSchema>;

export const atualizarPerfilEntradaSchema = criarPerfilEntradaSchema.omit({ codigo: true }).partial().strict();
export type AtualizarPerfilEntrada = z.infer<typeof atualizarPerfilEntradaSchema>;

/** Atribui um perfil a um usuário; `modulo` só para administrador de módulo (RF-ADM-05). */
export const atribuirPerfilEntradaSchema = z
  .object({
    perfil_id: idSchema,
    modulo: z.enum(valoresEnum(ModuloCodigo)).nullish(),
  })
  .strict();
export type AtribuirPerfilEntrada = z.infer<typeof atribuirPerfilEntradaSchema>;

export const usuarioPerfilSchema = z.object({
  id: idSchema,
  usuario_id: idSchema,
  perfil_id: idSchema,
  codigo: z.string(),
  nome: z.string(),
  modulo: z.enum(valoresEnum(ModuloCodigo)).nullable(),
});
export type UsuarioPerfilDto = z.infer<typeof usuarioPerfilSchema>;
