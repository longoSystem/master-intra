import { z } from 'zod';
import {
  AcaoPermissao,
  EscopoPermissao,
  ModuloCodigo,
  SituacaoUsuario,
  TipoTermo,
  valoresEnum,
} from './enums.js';
import { dataHoraIsoSchema, idSchema } from './comum.js';

/** Slug/código da empresa (tenant) — mesmo formato de `empresa_identificadores.slug`. */
export const slugEmpresaSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/, 'Código da empresa inválido');

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** RN-AUT-04: mínimo de 12 caracteres (a lista de senhas comuns é verificada na API). */
export const SENHA_TAMANHO_MINIMO = 12;
export const novaSenhaSchema = z.string().min(SENHA_TAMANHO_MINIMO).max(128);

export const codigoMfaSchema = z.string().regex(/^\d{6}$/, 'Informe os 6 dígitos do código');

export const EtapaLogin = {
  AUTENTICADO: 'AUTENTICADO',
  MFA_REQUERIDO: 'MFA_REQUERIDO',
} as const;
export type EtapaLogin = (typeof EtapaLogin)[keyof typeof EtapaLogin];

export const loginEntradaSchema = z
  .object({
    empresa: slugEmpresaSchema,
    email: emailSchema,
    senha: z.string().min(1).max(128),
  })
  .strict();
export type LoginEntrada = z.infer<typeof loginEntradaSchema>;

export const tokenAcessoSchema = z.object({
  access_token: z.string(),
  tipo_token: z.literal('Bearer'),
  expira_em: dataHoraIsoSchema,
  exige_troca_senha: z.boolean(),
  termos_pendentes: z.boolean(),
});
export type TokenAcesso = z.infer<typeof tokenAcessoSchema>;

export const loginRespostaSchema = z.discriminatedUnion('etapa', [
  tokenAcessoSchema.extend({ etapa: z.literal(EtapaLogin.AUTENTICADO) }),
  z.object({ etapa: z.literal(EtapaLogin.MFA_REQUERIDO), desafio_mfa: z.string() }),
]);
export type LoginResposta = z.infer<typeof loginRespostaSchema>;

export const loginMfaEntradaSchema = z
  .object({ desafio_mfa: z.string().min(10).max(2048), codigo: codigoMfaSchema })
  .strict();
export type LoginMfaEntrada = z.infer<typeof loginMfaEntradaSchema>;

export const sessaoRespostaSchema = z.object({
  id: idSchema,
  dispositivo: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
  ultimo_uso_em: dataHoraIsoSchema,
  expira_em: dataHoraIsoSchema,
  atual: z.boolean(),
});
export type SessaoResposta = z.infer<typeof sessaoRespostaSchema>;

export const esqueciSenhaEntradaSchema = z.object({ empresa: slugEmpresaSchema, email: emailSchema }).strict();
export type EsqueciSenhaEntrada = z.infer<typeof esqueciSenhaEntradaSchema>;

export const redefinirSenhaEntradaSchema = z
  .object({ token: z.string().min(20).max(256), nova_senha: novaSenhaSchema })
  .strict();
export type RedefinirSenhaEntrada = z.infer<typeof redefinirSenhaEntradaSchema>;

export const trocarSenhaEntradaSchema = z
  .object({ senha_atual: z.string().min(1).max(128), nova_senha: novaSenhaSchema })
  .strict();
export type TrocarSenhaEntrada = z.infer<typeof trocarSenhaEntradaSchema>;

export const mfaAtivarRespostaSchema = z.object({ segredo: z.string(), uri_otpauth: z.string() });
export type MfaAtivarResposta = z.infer<typeof mfaAtivarRespostaSchema>;

export const mfaConfirmarEntradaSchema = z.object({ codigo: codigoMfaSchema }).strict();
export type MfaConfirmarEntrada = z.infer<typeof mfaConfirmarEntradaSchema>;

export const mensagemRespostaSchema = z.object({ mensagem: z.string() });
export type MensagemResposta = z.infer<typeof mensagemRespostaSchema>;

export const permissaoEfetivaSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  recurso: z.string(),
  acao: z.enum(valoresEnum(AcaoPermissao)),
  escopo: z.enum(valoresEnum(EscopoPermissao)),
});
export type PermissaoEfetivaDto = z.infer<typeof permissaoEfetivaSchema>;

export const perfilAtribuidoSchema = z.object({
  perfil_id: idSchema,
  codigo: z.string(),
  nome: z.string(),
  modulo: z.enum(valoresEnum(ModuloCodigo)).nullable(),
});
export type PerfilAtribuidoDto = z.infer<typeof perfilAtribuidoSchema>;

export const moduloMenuSchema = z.object({
  codigo: z.enum(valoresEnum(ModuloCodigo)),
  rotulo: z.string(),
  icone: z.string(),
  cor: z.string(),
  ordem: z.number().int(),
});
export type ModuloMenu = z.infer<typeof moduloMenuSchema>;

/** GET /auth/eu — perfil, permissões efetivas e módulos do menu (RF-INI-03). */
export const euRespostaSchema = z.object({
  usuario: z.object({
    id: idSchema,
    empresa_id: idSchema,
    nome: z.string(),
    email: z.string(),
    situacao: z.enum(valoresEnum(SituacaoUsuario)),
    mfa_ativo: z.boolean(),
    exige_troca_senha: z.boolean(),
  }),
  perfis: z.array(perfilAtribuidoSchema),
  permissoes: z.array(permissaoEfetivaSchema),
  modulos: z.array(moduloMenuSchema),
});
export type EuResposta = z.infer<typeof euRespostaSchema>;

export const termoPendenteSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoTermo)),
  versao: z.number().int().positive(),
  titulo: z.string(),
  conteudo_html: z.string(),
  vigente_desde: dataHoraIsoSchema,
});
export type TermoPendente = z.infer<typeof termoPendenteSchema>;

export const aceitarTermosEntradaSchema = z
  .object({ termo_versao_ids: z.array(idSchema).min(1).max(10) })
  .strict();
export type AceitarTermosEntrada = z.infer<typeof aceitarTermosEntradaSchema>;

/** GET /publico/empresas/:slug/login-config (RF-AUT-09). */
export const loginConfigRespostaSchema = z.object({
  empresa: z.object({
    nome_exibicao: z.string(),
    logo_chave: z.string().nullable(),
    cor_primaria: z.string(),
    cor_destaque: z.string(),
  }),
  banners: z.array(
    z.object({
      id: idSchema,
      titulo: z.string(),
      imagem_chave: z.string(),
      link: z.string().nullable(),
      ordem: z.number().int(),
    }),
  ),
  sso_habilitado: z.boolean(),
});
export type LoginConfigResposta = z.infer<typeof loginConfigRespostaSchema>;
