/**
 * Contratos HTTP da Fase 2 — API pública de integração (API).
 * JSON em snake_case; datas ISO 8601 UTC; segredos só aparecem na criação ou renovação.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { cargaWebhookSchema } from './definicoesFase2.js';
import { valoresEnum } from './enums.js';
import { EscopoApi, EventoWebhook, StatusEntregaWebhook } from './enumsFase2.js';
import { atualizarUsuarioEntradaSchema, erroLinhaImportacaoSchema, importacaoEntradaSchema } from './usuarios.js';

type ValorDe<T> = T[keyof T];
const escopo = z.enum(valoresEnum(EscopoApi));
const escopos = z.array(escopo).min(1).refine((v) => new Set(v).size === v.length, 'Não repita escopos');
const evento = z.enum(valoresEnum(EventoWebhook));

/** Nome do evento enviado ao destino (`USUARIO_CRIADO` → `usuario.criado`). */
export function nomeEventoWebhook(codigo: EventoWebhook): string {
  return codigo.toLowerCase().replace('_', '.');
}

// ------------------------------------------------------------------ credenciais (RF-API-01/07)
export const criarCredencialEntradaSchema = z
  .object({
    nome: z.string().trim().min(3).max(150),
    escopos,
    limite_por_minuto: z.number().int().min(1).max(1000).default(100),
    expira_em: dataHoraIsoSchema.nullable().default(null),
  })
  .strict();
export type CriarCredencialEntrada = z.infer<typeof criarCredencialEntradaSchema>;
/** Renovar troca o segredo, invalida os tokens emitidos e define a nova expiração. */
export const renovarCredencialEntradaSchema = z.object({ expira_em: dataHoraIsoSchema.nullable().default(null) }).strict();
export type RenovarCredencialEntrada = z.infer<typeof renovarCredencialEntradaSchema>;

export const credencialApiSchema = z.object({
  id: idSchema,
  nome: z.string(),
  client_id: z.string(),
  escopos: z.array(escopo),
  limite_por_minuto: z.number().int(),
  expira_em: dataHoraIsoSchema.nullable(),
  revogada_em: dataHoraIsoSchema.nullable(),
  ultimo_uso_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type CredencialApiDto = z.infer<typeof credencialApiSchema>;
export const credencialComSegredoSchema = credencialApiSchema.extend({ client_secret: z.string() });
export type CredencialComSegredoDto = z.infer<typeof credencialComSegredoSchema>;

// ------------------------------------------------------------------ OAuth 2.0 client credentials (RN-API-01)
/** Aceita `client_id`/`client_secret` no corpo ou no cabeçalho Basic. */
export const tokenIntegracaoEntradaSchema = z.object({
  grant_type: z.literal('client_credentials'),
  client_id: z.string().max(100).optional(),
  client_secret: z.string().max(200).optional(),
  scope: z.string().max(500).optional(),
});
export type TokenIntegracaoEntrada = z.infer<typeof tokenIntegracaoEntradaSchema>;
export const tokenIntegracaoSchema = z.object({
  access_token: z.string(),
  token_type: z.literal('Bearer'),
  expires_in: z.number().int(),
  scope: z.string(),
});
export type TokenIntegracaoDto = z.infer<typeof tokenIntegracaoSchema>;

/** RN-API-02: obrigatório em toda escrita de integração. */
export const cabecalhosIdempotenciaSchema = z.object({ 'idempotency-key': z.string().trim().min(8).max(128) });

// ------------------------------------------------------------------ recursos de integração
/** Não altera perfis de acesso nem unidades adicionais: isso é feito na administração. */
export const atualizarUsuarioIntegracaoEntradaSchema = atualizarUsuarioEntradaSchema.omit({ unidades_acesso: true, externo: true }).strict();
export type AtualizarUsuarioIntegracaoEntrada = z.infer<typeof atualizarUsuarioIntegracaoEntradaSchema>;

export const importacaoIntegracaoEntradaSchema = importacaoEntradaSchema;

export const SituacaoImportacaoApi = {
  PROCESSANDO: 'PROCESSANDO',
  CONCLUIDA: 'CONCLUIDA',
  /** Há linhas inválidas: nada foi aplicado. */
  REJEITADA: 'REJEITADA',
  AGUARDANDO_APROVACAO: 'AGUARDANDO_APROVACAO',
} as const;
export type SituacaoImportacaoApi = ValorDe<typeof SituacaoImportacaoApi>;
export const protocoloImportacaoSchema = z.object({
  protocolo: idSchema,
  situacao: z.enum(valoresEnum(SituacaoImportacaoApi)),
});
export type ProtocoloImportacaoDto = z.infer<typeof protocoloImportacaoSchema>;
export const resultadoImportacaoApiSchema = protocoloImportacaoSchema.extend({
  incluidos: z.number().int(),
  alterados: z.number().int(),
  inativados: z.number().int(),
  /** Preenchido em AGUARDANDO_APROVACAO: outro administrador conclui na tela de importação (RN-ADM-03). */
  aprovacao_id: z.string().nullable(),
  linhas: z.array(erroLinhaImportacaoSchema.extend({ resultado: z.enum(['INCLUIDA', 'ALTERADA', 'ERRO']) })),
});
export type ResultadoImportacaoApiDto = z.infer<typeof resultadoImportacaoApiSchema>;

// ------------------------------------------------------------------ webhooks (RF-API-06/08)
export const salvarWebhookEntradaSchema = z
  .object({
    nome: z.string().trim().min(3).max(150),
    url: z.url({ protocol: /^https$/, error: 'Informe um endereço https' }).max(500),
    eventos: z.array(evento).min(1).refine((v) => new Set(v).size === v.length, 'Não repita eventos'),
    ativo: z.boolean().default(true),
  })
  .strict();
export type SalvarWebhookEntrada = z.infer<typeof salvarWebhookEntradaSchema>;
export const webhookSchema = z.object({
  id: idSchema,
  nome: z.string(),
  url: z.string(),
  eventos: z.array(evento),
  ativo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type WebhookDto = z.infer<typeof webhookSchema>;
export const webhookComSegredoSchema = webhookSchema.extend({ segredo: z.string() });
export type WebhookComSegredoDto = z.infer<typeof webhookComSegredoSchema>;

export const listarEntregasQuerySchema = paginacaoEntradaSchema.extend({
  webhook_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusEntregaWebhook)).optional(),
});
export type ListarEntregasQuery = z.infer<typeof listarEntregasQuerySchema>;
export const entregaWebhookSchema = z.object({
  id: idSchema,
  webhook_id: idSchema,
  evento,
  evento_uuid: z.string(),
  carga: cargaWebhookSchema,
  status: z.enum(valoresEnum(StatusEntregaWebhook)),
  tentativas: z.number().int(),
  proxima_tentativa_em: dataHoraIsoSchema.nullable(),
  ultimo_status_http: z.number().int().nullable(),
  ultimo_erro: z.string().nullable(),
  entregue_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type EntregaWebhookDto = z.infer<typeof entregaWebhookSchema>;

export const listarChamadasQuerySchema = paginacaoEntradaSchema.extend({
  credencial_id: idSchema.optional(),
  somente_erros: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
export type ListarChamadasQuery = z.infer<typeof listarChamadasQuerySchema>;
export const chamadaApiSchema = z.object({
  id: idSchema,
  credencial_id: idSchema.nullable(),
  metodo: z.string(),
  rota: z.string(),
  status_http: z.number().int(),
  duracao_ms: z.number().int(),
  erro_codigo: z.string().nullable(),
  id_requisicao: z.string().nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ChamadaApiDto = z.infer<typeof chamadaApiSchema>;
