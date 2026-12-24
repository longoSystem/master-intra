import { z } from 'zod';
import {
  BaseLegalLgpd,
  GravidadeIncidente,
  ModuloCodigo,
  StatusIncidenteLgpd,
  StatusSolicitacaoLgpd,
  TipoSolicitacaoLgpd,
  valoresEnum,
} from './enums.js';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema } from './comum.js';

/** Prazo legal de resposta ao titular (RN-LGP-02 / CA-08). */
export const PRAZO_RESPOSTA_LGPD_DIAS = 15;

// ---------------------------------------------------------------------------
// Operações de tratamento (RF-LGP-02) — registro por módulo
// ---------------------------------------------------------------------------
export const operacaoTratamentoSchema = z.object({
  id: idSchema,
  modulo: z.enum(valoresEnum(ModuloCodigo)).nullable(),
  tratamento: z.string(),
  finalidade: z.string(),
  base_legal: z.enum(valoresEnum(BaseLegalLgpd)),
  dados_tratados: z.string(),
  retencao: z.string(),
  ativo: z.boolean(),
});
export type OperacaoTratamentoDto = z.infer<typeof operacaoTratamentoSchema>;

export const salvarOperacaoTratamentoEntradaSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)).nullish(),
  tratamento: z.string().trim().min(3).max(150),
  finalidade: z.string().trim().min(3).max(500),
  base_legal: z.enum(valoresEnum(BaseLegalLgpd)),
  dados_tratados: z.string().trim().min(3).max(500),
  retencao: z.string().trim().min(2).max(150),
  ativo: z.boolean().default(true),
});
export type SalvarOperacaoTratamentoEntrada = z.infer<typeof salvarOperacaoTratamentoEntradaSchema>;

/** Política de privacidade vigente + transparência das operações (RF-LGP-01). */
export const politicaPrivacidadeSchema = z.object({
  politica: z
    .object({ versao: z.number().int(), titulo: z.string(), conteudo_html: z.string(), vigente_desde: dataHoraIsoSchema })
    .nullable(),
  operacoes_tratamento: z.array(operacaoTratamentoSchema),
});
export type PoliticaPrivacidadeDto = z.infer<typeof politicaPrivacidadeSchema>;

// ---------------------------------------------------------------------------
// Solicitações do titular (RF-LGP-04, RN-LGP-02, CA-08)
// ---------------------------------------------------------------------------
export const solicitacaoLgpdSchema = z.object({
  id: idSchema,
  protocolo: z.string(),
  titular_id: idSchema,
  tipo: z.enum(valoresEnum(TipoSolicitacaoLgpd)),
  status: z.enum(valoresEnum(StatusSolicitacaoLgpd)),
  descricao: z.string().nullable(),
  prazo_em: dataHoraIsoSchema,
  atrasada: z.boolean(),
  respondida_em: dataHoraIsoSchema.nullable(),
  resposta: z.string().nullable(),
  responsavel_id: idSchema.nullable(),
  criado_em: dataHoraIsoSchema,
});
export type SolicitacaoLgpdDto = z.infer<typeof solicitacaoLgpdSchema>;

export const criarSolicitacaoLgpdEntradaSchema = z.object({
  tipo: z.enum(valoresEnum(TipoSolicitacaoLgpd)),
  descricao: z.string().trim().max(2000).nullish(),
});
export type CriarSolicitacaoLgpdEntrada = z.infer<typeof criarSolicitacaoLgpdEntradaSchema>;

export const listarSolicitacoesLgpdQuerySchema = paginacaoEntradaSchema.extend({
  status: z.enum(valoresEnum(StatusSolicitacaoLgpd)).optional(),
  tipo: z.enum(valoresEnum(TipoSolicitacaoLgpd)).optional(),
  atrasadas: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
export type ListarSolicitacoesLgpdQuery = z.infer<typeof listarSolicitacoesLgpdQuerySchema>;

export const atualizarSolicitacaoLgpdEntradaSchema = z
  .object({
    status: z.enum(valoresEnum(StatusSolicitacaoLgpd)).optional(),
    responsavel_id: idSchema.nullish(),
    resposta: z.string().trim().min(3).max(5000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo');
export type AtualizarSolicitacaoLgpdEntrada = z.infer<typeof atualizarSolicitacaoLgpdEntradaSchema>;

// ---------------------------------------------------------------------------
// Consentimentos (RF-LGP-03)
// ---------------------------------------------------------------------------
export const consentimentoSchema = z.object({
  base_legal_id: idSchema,
  tratamento: z.string(),
  finalidade: z.string(),
  concedido: z.boolean(),
  versao_texto: z.string().nullable(),
  concedido_em: dataHoraIsoSchema.nullable(),
  revogado_em: dataHoraIsoSchema.nullable(),
});
export type ConsentimentoDto = z.infer<typeof consentimentoSchema>;

export const registrarConsentimentoEntradaSchema = z.object({
  base_legal_id: idSchema,
  concedido: z.boolean(),
  versao_texto: z.string().trim().max(20).nullish(),
});
export type RegistrarConsentimentoEntrada = z.infer<typeof registrarConsentimentoEntradaSchema>;

// ---------------------------------------------------------------------------
// Portabilidade: exportação JSON dos dados do titular (RF-LGP-05)
// ---------------------------------------------------------------------------
export const exportacaoDadosTitularSchema = z.object({
  gerado_em: dataHoraIsoSchema,
  titular: z.object({
    id: idSchema,
    nome: z.string(),
    email: z.string(),
    telefone: z.string().nullable(),
    ramal: z.string().nullable(),
    matricula: z.string().nullable(),
    nascimento: z.string().nullable(),
    admissao: z.string().nullable(),
  }),
  consentimentos: z.array(consentimentoSchema),
  solicitacoes: z.array(solicitacaoLgpdSchema),
  comentarios: z.array(z.object({ id: idSchema, conteudo_id: idSchema, texto: z.string(), criado_em: dataHoraIsoSchema })),
  notificacoes_total: z.number().int().min(0),
});
export type ExportacaoDadosTitularDto = z.infer<typeof exportacaoDadosTitularSchema>;

// ---------------------------------------------------------------------------
// Anonimização / exclusão (RF-LGP-06) — respeita a guarda legal
// ---------------------------------------------------------------------------
export const ModoEliminacaoLgpd = { ANONIMIZAR: 'ANONIMIZAR', EXCLUIR: 'EXCLUIR' } as const;
export type ModoEliminacaoLgpd = (typeof ModoEliminacaoLgpd)[keyof typeof ModoEliminacaoLgpd];

export const eliminarTitularEntradaSchema = z.object({
  modo: z.enum(valoresEnum(ModoEliminacaoLgpd)),
  solicitacao_id: idSchema.nullish(),
  confirmar: z.literal(true),
});
export type EliminarTitularEntrada = z.infer<typeof eliminarTitularEntradaSchema>;

export const resultadoEliminacaoSchema = z.object({
  usuario_id: idSchema,
  modo: z.enum(valoresEnum(ModoEliminacaoLgpd)),
  /** Registros mantidos por obrigação legal (ex.: auditoria append-only). */
  mantidos_por_obrigacao_legal: z.array(z.string()),
  executado_em: dataHoraIsoSchema,
});
export type ResultadoEliminacaoDto = z.infer<typeof resultadoEliminacaoSchema>;

/** Nome exibido no lugar do autor anonimizado (RF-LGP-06). */
export const NOME_USUARIO_REMOVIDO = 'Usuário removido';

// ---------------------------------------------------------------------------
// Prazos de guarda com descarte agendado (RF-LGP-07)
// ---------------------------------------------------------------------------
export const CategoriaGuarda = {
  NOTIFICACOES: 'NOTIFICACOES',
  RASCUNHOS: 'RASCUNHOS',
  ANEXOS_EXCLUIDOS: 'ANEXOS_EXCLUIDOS',
} as const;
export type CategoriaGuarda = (typeof CategoriaGuarda)[keyof typeof CategoriaGuarda];

export const prazosGuardaSchema = z.object({
  itens: z
    .array(z.object({ categoria: z.enum(valoresEnum(CategoriaGuarda)), dias: z.number().int().min(30).max(3650) }))
    .max(20),
});
export type PrazosGuardaDto = z.infer<typeof prazosGuardaSchema>;

// ---------------------------------------------------------------------------
// Incidentes (RF-LGP-08)
// ---------------------------------------------------------------------------
export const incidenteLgpdSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao: z.string(),
  gravidade: z.enum(valoresEnum(GravidadeIncidente)),
  status: z.enum(valoresEnum(StatusIncidenteLgpd)),
  detectado_em: dataHoraIsoSchema,
  comunicado_anpd_em: dataHoraIsoSchema.nullable(),
  encerrado_em: dataHoraIsoSchema.nullable(),
  registrado_por_id: idSchema,
  criado_em: dataHoraIsoSchema,
});
export type IncidenteLgpdDto = z.infer<typeof incidenteLgpdSchema>;

export const criarIncidenteLgpdEntradaSchema = z.object({
  titulo: z.string().trim().min(3).max(200),
  descricao: z.string().trim().min(3).max(10000),
  gravidade: z.enum(valoresEnum(GravidadeIncidente)),
  detectado_em: dataHoraIsoSchema,
});
export type CriarIncidenteLgpdEntrada = z.infer<typeof criarIncidenteLgpdEntradaSchema>;

export const atualizarIncidenteLgpdEntradaSchema = z
  .object({
    status: z.enum(valoresEnum(StatusIncidenteLgpd)).optional(),
    gravidade: z.enum(valoresEnum(GravidadeIncidente)).optional(),
    descricao: z.string().trim().min(3).max(10000).optional(),
    comunicado_anpd_em: dataHoraIsoSchema.nullish(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo');
export type AtualizarIncidenteLgpdEntrada = z.infer<typeof atualizarIncidenteLgpdEntradaSchema>;
