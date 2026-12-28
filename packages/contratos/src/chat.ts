import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';
import { valoresEnum } from './enums.js';
import { StatusPresencaChat, TipoConversa, TipoEventoChatWs } from './enumsFase3.js';
import { referenciaSchema } from './perfil.js';

/** Mensagem exibida quando uma mensagem é apagada (RN-CHT-02). */
export const MARCA_MENSAGEM_REMOVIDA = 'mensagem removida';

export const participanteConversaSchema = z.object({
  usuario: referenciaSchema,
  admin: z.boolean(),
  entrou_em: dataHoraIsoSchema,
  saiu_em: dataHoraIsoSchema.nullable(),
  presenca: z.enum(valoresEnum(StatusPresencaChat)).optional(),
});
export type ParticipanteConversaDto = z.infer<typeof participanteConversaSchema>;

export const conversaResumoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoConversa)),
  titulo: z.string().nullable(),
  criado_por_id: idSchema,
  participantes: z.array(participanteConversaSchema),
  ultima_mensagem_em: dataHoraIsoSchema.nullable(),
  nao_lidas: z.number().int().min(0),
  criado_em: dataHoraIsoSchema,
});
export type ConversaResumoDto = z.infer<typeof conversaResumoSchema>;

export const criarConversaEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoConversa)),
    titulo: z.string().trim().min(1).max(150).nullable().optional(),
    participantes_ids: z.array(idSchema).min(1).max(100),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.tipo === TipoConversa.INDIVIDUAL && v.participantes_ids.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['participantes_ids'],
        message: 'Conversa individual exige exatamente 1 destinatário',
      });
    }
    if (v.tipo === TipoConversa.GRUPO && !v.titulo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['titulo'],
        message: 'Grupo exige título',
      });
    }
  });
export type CriarConversaEntrada = z.infer<typeof criarConversaEntradaSchema>;

export const atualizarGrupoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(1).max(150),
  })
  .strict();
export type AtualizarGrupoEntrada = z.infer<typeof atualizarGrupoEntradaSchema>;

export const gerenciarParticipanteEntradaSchema = z
  .object({
    usuario_id: idSchema,
    admin: z.boolean().default(false),
  })
  .strict();
export type GerenciarParticipanteEntrada = z.infer<typeof gerenciarParticipanteEntradaSchema>;

export const reciboMensagemSchema = z.object({
  usuario_id: idSchema,
  entregue_em: dataHoraIsoSchema.nullable(),
  lida_em: dataHoraIsoSchema.nullable(),
});
export type ReciboMensagemDto = z.infer<typeof reciboMensagemSchema>;

export const mensagemChatSchema = z.object({
  id: idSchema,
  conversa_id: idSchema,
  autor: referenciaSchema,
  conteudo_texto: z.string().nullable(),
  resposta_a_id: idSchema.nullable(),
  anexo_id: idSchema.nullable(),
  removida: z.boolean(),
  removida_em: dataHoraIsoSchema.nullable(),
  recibos: z.array(reciboMensagemSchema),
  criado_em: dataHoraIsoSchema,
});
export type MensagemChatDto = z.infer<typeof mensagemChatSchema>;

export const enviarMensagemEntradaSchema = z
  .object({
    conteudo_texto: z.string().trim().min(1).max(4000).nullable().optional(),
    resposta_a_id: idSchema.nullable().optional(),
    anexo_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.conteudo_texto || v.anexo_id), {
    message: 'Informe texto ou anexo para enviar a mensagem',
  });
export type EnviarMensagemEntrada = z.infer<typeof enviarMensagemEntradaSchema>;

export const listarMensagensQuerySchema = paginacaoEntradaSchema.extend({
  apos_id: idSchema.optional(),
});
export type ListarMensagensQuery = z.infer<typeof listarMensagensQuerySchema>;

export const buscarMensagensQuerySchema = paginacaoEntradaSchema.extend({
  termo: z.string().trim().min(2).max(120),
  conversa_id: idSchema.optional(),
});
export type BuscarMensagensQuery = z.infer<typeof buscarMensagensQuerySchema>;

export const confirmarLeituraEntradaSchema = z
  .object({
    ate_mensagem_id: idSchema,
  })
  .strict();
export type ConfirmarLeituraEntrada = z.infer<typeof confirmarLeituraEntradaSchema>;

export const atualizarPresencaEntradaSchema = z
  .object({
    status: z.enum(valoresEnum(StatusPresencaChat)),
  })
  .strict();
export type AtualizarPresencaEntrada = z.infer<typeof atualizarPresencaEntradaSchema>;

export const presencaUsuarioSchema = z.object({
  usuario_id: idSchema,
  status: z.enum(valoresEnum(StatusPresencaChat)),
  atualizado_em: dataHoraIsoSchema,
});
export type PresencaUsuarioDto = z.infer<typeof presencaUsuarioSchema>;

/** RN-CHT-01: acesso por auditoria exige motivo e dupla autorização (segundo autorizador). */
export const auditoriaConversaEntradaSchema = z
  .object({
    motivo: z.string().trim().min(10).max(500),
    segundo_autorizador_id: idSchema,
    codigo_autorizacao: z.string().trim().min(4).max(120),
  })
  .strict();
export type AuditoriaConversaEntrada = z.infer<typeof auditoriaConversaEntradaSchema>;

export const auditoriaConversaRespostaSchema = z.object({
  conversa: conversaResumoSchema,
  mensagens: z.array(mensagemChatSchema),
  motivo_registrado: z.string(),
});
export type AuditoriaConversaResposta = z.infer<typeof auditoriaConversaRespostaSchema>;

// ---------------------------------------------------------------------------
// Reuniões Online (RF-CHT-07/08, RN-CHT-03)
// ---------------------------------------------------------------------------

const urlHttpsSchema = z
  .string()
  .trim()
  .url('URL inválida')
  .max(500)
  .refine((u) => u.toLowerCase().startsWith('https://'), 'URL da reunião deve usar protocolo https://');

export const criarReuniaoOnlineEntradaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(200),
    provedor: z.string().trim().min(2).max(60).default('LINK_CONFIGURAVEL'),
    url_externa: urlHttpsSchema.optional(),
    conversa_id: idSchema.nullable().optional(),
    agenda_evento_id: idSchema.nullable().optional(),
    participantes_ids: z.array(idSchema).max(100).default([]),
    inicio_em: dataHoraIsoSchema,
    termino_em: dataHoraIsoSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => !v.termino_em || Date.parse(v.termino_em) > Date.parse(v.inicio_em), {
    message: 'Término deve ser posterior ao início',
    path: ['termino_em'],
  });
export type CriarReuniaoOnlineEntrada = z.infer<typeof criarReuniaoOnlineEntradaSchema>;

export const reuniaoOnlineSchema = z.object({
  id: idSchema,
  conversa_id: idSchema.nullable(),
  agenda_evento_id: idSchema.nullable(),
  criado_por_id: idSchema,
  titulo: z.string(),
  provedor: z.string(),
  url_externa: z.string(),
  inicio_em: dataHoraIsoSchema,
  termino_em: dataHoraIsoSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type ReuniaoOnlineDto = z.infer<typeof reuniaoOnlineSchema>;

// ---------------------------------------------------------------------------
// Eventos WebSocket tipados (sem `any`)
// ---------------------------------------------------------------------------

export const eventoChatWsSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal(TipoEventoChatWs.MENSAGEM_ENVIADA),
    conversa_id: idSchema,
    mensagem: mensagemChatSchema,
  }),
  z.object({
    tipo: z.literal(TipoEventoChatWs.MENSAGEM_REMOVIDA),
    conversa_id: idSchema,
    mensagem_id: idSchema,
    removida_em: dataHoraIsoSchema,
  }),
  z.object({
    tipo: z.literal(TipoEventoChatWs.MENSAGEM_ENTREGUE),
    conversa_id: idSchema,
    mensagem_id: idSchema,
    usuario_id: idSchema,
    entregue_em: dataHoraIsoSchema,
  }),
  z.object({
    tipo: z.literal(TipoEventoChatWs.MENSAGEM_LIDA),
    conversa_id: idSchema,
    ate_mensagem_id: idSchema,
    usuario_id: idSchema,
    lida_em: dataHoraIsoSchema,
  }),
  z.object({
    tipo: z.literal(TipoEventoChatWs.PRESENCA_ATUALIZADA),
    usuario_id: idSchema,
    status: z.enum(valoresEnum(StatusPresencaChat)),
    atualizado_em: dataHoraIsoSchema,
  }),
  z.object({
    tipo: z.literal(TipoEventoChatWs.PARTICIPANTE_ALTERADO),
    conversa_id: idSchema,
    usuario_id: idSchema,
    acao: z.enum(['ENTROU', 'SAIU', 'ADMIN_ALTERADO']),
  }),
]);
export type EventoChatWs = z.infer<typeof eventoChatWsSchema>;
