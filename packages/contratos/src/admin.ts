import { z } from 'zod';
import { AreaModulo, ModuloCodigo, valoresEnum } from './enums.js';
import { idSchema } from './comum.js';

const corHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB');
const icone = z.string().trim().regex(/^[a-z0-9-]{1,60}$/);

// ---------------------------------------------------------------------------
// Módulos ativos e menu (RF-ADM-01/02)
// ---------------------------------------------------------------------------
export const moduloMenuAdminSchema = z.object({
  codigo: z.enum(valoresEnum(ModuloCodigo)),
  nome_padrao: z.string(),
  area: z.enum(valoresEnum(AreaModulo)),
  fase: z.number().int(),
  ativo: z.boolean(),
  rotulo: z.string(),
  icone: z.string(),
  cor: z.string(),
  ordem: z.number().int(),
  grupo: z.string().nullable(),
});
export type ModuloMenuAdminDto = z.infer<typeof moduloMenuAdminSchema>;

export const salvarMenuEntradaSchema = z.object({
  modulos: z
    .array(
      z.object({
        codigo: z.enum(valoresEnum(ModuloCodigo)),
        ativo: z.boolean(),
        rotulo: z.string().trim().min(2).max(60),
        icone,
        cor: corHex,
        ordem: z.number().int().min(0).max(999),
        grupo: z.string().trim().min(2).max(60).nullish(),
      }),
    )
    .min(1)
    .max(40),
});
export type SalvarMenuEntrada = z.infer<typeof salvarMenuEntradaSchema>;

// ---------------------------------------------------------------------------
// Identidade visual (RF-ADM-03)
// ---------------------------------------------------------------------------
export const SlotImagemIdentidade = { LOGO: 'LOGO', FUNDO_LOGIN: 'FUNDO_LOGIN', ICONE: 'ICONE' } as const;
export type SlotImagemIdentidade = (typeof SlotImagemIdentidade)[keyof typeof SlotImagemIdentidade];

export const identidadeVisualSchema = z.object({
  nome_exibicao: z.string(),
  cor_primaria: z.string(),
  cor_destaque: z.string(),
  imagens: z.object({ LOGO: z.boolean(), FUNDO_LOGIN: z.boolean(), ICONE: z.boolean() }),
});
export type IdentidadeVisualDto = z.infer<typeof identidadeVisualSchema>;

export const salvarIdentidadeEntradaSchema = z.object({
  nome_exibicao: z.string().trim().min(2).max(100),
  cor_primaria: corHex,
  cor_destaque: corHex,
});
export type SalvarIdentidadeEntrada = z.infer<typeof salvarIdentidadeEntradaSchema>;

export const slotImagemParamsSchema = z.object({ slot: z.enum(valoresEnum(SlotImagemIdentidade)) });

/** Chaves internas de armazenamento das imagens (parâmetro IMAGENS_IDENTIDADE). */
export const imagensIdentidadeSchema = z.object({
  FUNDO_LOGIN: z.string().nullable().default(null),
  ICONE: z.string().nullable().default(null),
});
export type ImagensIdentidade = z.infer<typeof imagensIdentidadeSchema>;

// ---------------------------------------------------------------------------
// Segurança (RF-ADM-04)
// ---------------------------------------------------------------------------
export const configuracaoSegurancaSchema = z.object({
  sessao_inatividade_minutos: z.number().int().min(5).max(720),
  senha_tamanho_minimo: z.number().int().min(8).max(128),
  senha_expira_dias: z.number().int().min(30).max(730).nullable(),
  tentativas_bloqueio: z.number().int().min(3).max(20),
  mfa_obrigatorio_administradores: z.boolean(),
});
export type ConfiguracaoSegurancaDto = z.infer<typeof configuracaoSegurancaSchema>;

// ---------------------------------------------------------------------------
// Servidor de e-mail (RF-ADM-05) — senha somente escrita, guardada cifrada
// ---------------------------------------------------------------------------
export const servidorEmailSchema = z.object({
  host: z.string(),
  porta: z.number().int(),
  seguro: z.boolean(),
  usuario: z.string().nullable(),
  remetente: z.string(),
  senha_definida: z.boolean(),
});
export type ServidorEmailDto = z.infer<typeof servidorEmailSchema>;

export const salvarServidorEmailEntradaSchema = z.object({
  host: z.string().trim().min(3).max(255).regex(/^[a-zA-Z0-9.-]+$/),
  porta: z.number().int().min(1).max(65535),
  seguro: z.boolean(),
  usuario: z.string().trim().max(255).nullish(),
  /** Omitida = mantém a atual; `null` = remove. Nunca é devolvida. */
  senha: z.string().min(1).max(255).nullish(),
  remetente: z.string().trim().email().max(255),
});
export type SalvarServidorEmailEntrada = z.infer<typeof salvarServidorEmailEntradaSchema>;

// ---------------------------------------------------------------------------
// Modelos de mensagem (RF-ADM-06)
// ---------------------------------------------------------------------------
export const modelosMensagemSchema = z.object({
  modelos: z
    .array(
      z.object({
        codigo: z.string().regex(/^[A-Z][A-Z0-9_]{1,59}$/),
        assunto: z.string().trim().min(2).max(200),
        corpo_html: z.string().max(50000),
      }),
    )
    .max(100),
});
export type ModelosMensagemDto = z.infer<typeof modelosMensagemSchema>;

// ---------------------------------------------------------------------------
// Feriados (RF-ADM-07)
// ---------------------------------------------------------------------------
export const feriadosSchema = z.object({
  feriados: z
    .array(
      z.object({
        data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        nome: z.string().trim().min(2).max(100),
        unidade_id: idSchema.nullable().default(null),
      }),
    )
    .max(500),
});
export type FeriadosDto = z.infer<typeof feriadosSchema>;

// ---------------------------------------------------------------------------
// Avisos obrigatórios (RN-NOT-02): módulos cujas notificações não podem ser desligadas
// ---------------------------------------------------------------------------
export const avisosObrigatoriosSchema = z.object({ modulos: z.array(z.enum(valoresEnum(ModuloCodigo))).max(40) });
export type AvisosObrigatoriosDto = z.infer<typeof avisosObrigatoriosSchema>;

// ---------------------------------------------------------------------------
// Armazenamento usado por módulo (RF-ADM-08)
// ---------------------------------------------------------------------------
export const armazenamentoModuloSchema = z.object({
  modulo: z.enum(valoresEnum(ModuloCodigo)),
  arquivos: z.number().int().min(0),
  bytes: z.number().int().min(0),
});
export type ArmazenamentoModuloDto = z.infer<typeof armazenamentoModuloSchema>;
