import { config as carregarDotenv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const booleano = z.enum(['true', 'false']).transform((v) => v === 'true');
const inteiroPositivo = z.coerce.number().int().positive();
const textoOpcional = z.string().trim().optional().transform((v) => (v ? v : undefined));
const urlPostgres = z
  .string()
  .regex(/^postgresql:\/\//, 'Deve iniciar com postgresql://');
const hex64 = z.string().regex(/^[0-9a-fA-F]{64}$/, 'Deve conter 64 caracteres hexadecimais (32 bytes)');

export const ambienteSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: inteiroPositivo.default(3333),
    DATABASE_URL: urlPostgres,
    DATABASE_MIGRATION_URL: urlPostgres.optional(),
    API_PUBLIC_URL: textoOpcional,
    WEB_PUBLIC_URL: textoOpcional,
    CORS_ALLOWED_ORIGINS: z.string().default(''),
    TRUST_PROXY: booleano.prefault('false'),
    APP_TIMEZONE_DEFAULT: z.string().default('America/Sao_Paulo'),

    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    SESSION_IDLE_MINUTES_ADMIN: inteiroPositivo.default(30),
    SESSION_IDLE_MINUTES_DEFAULT: inteiroPositivo.default(480),
    LOGIN_MAX_FAILED_ATTEMPTS: inteiroPositivo.default(5),
    LOGIN_LOCK_MINUTES: inteiroPositivo.default(15),
    PASSWORD_RESET_TTL_MINUTES: inteiroPositivo.default(30),
    MFA_ISSUER: z.string().default('MasterIntra'),

    FIELD_ENCRYPTION_KEY: hex64,
    HASH_PEPPER: z.string().min(32),

    OIDC_ENABLED: booleano.prefault('false'),
    OIDC_ISSUER_URL: textoOpcional,
    OIDC_CLIENT_ID: textoOpcional,
    OIDC_CLIENT_SECRET: textoOpcional,
    OIDC_REDIRECT_URI: textoOpcional,

    SMTP_HOST: textoOpcional,
    SMTP_PORT: z.coerce.number().int().positive().optional().or(z.literal('').transform(() => undefined)),
    SMTP_USER: textoOpcional,
    SMTP_PASS: textoOpcional,
    EMAIL_FROM: textoOpcional,
    SMTP_USE_MAILPIT: booleano.prefault('false'),

    STORAGE_DRIVER: z.enum(['local_private']).default('local_private'),
    STORAGE_LOCAL_DIR: z.string().default('./.private-storage'),
    UPLOAD_MAX_MB: inteiroPositivo.default(20),
    UPLOAD_ALLOWED_EXTENSIONS: z
      .string()
      .default('pdf,png,jpg,jpeg,webp,docx,xlsx,pptx,txt,csv,mp4')
      .transform((v) => v.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
    ANTIVIRUS_DRIVER: z.enum(['none', 'clamav']).default('none'),
    CLAMAV_HOST: textoOpcional,
    CLAMAV_PORT: z.coerce.number().int().positive().optional().or(z.literal('').transform(() => undefined)),
    WORKER_ENABLED: booleano.prefault('true'),
    WORKER_INTERVAL_MS: inteiroPositivo.min(1000).default(30_000),
    /** RN-SOF-01: hosts internos (intranet) liberados para HTTP; demais URLs só HTTPS. */
    SOFTWARE_HOSTS_INTERNOS: z
      .string()
      .default('')
      .transform((v) => v.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)),
    SOFTWARE_LINK_TIMEOUT_MS: inteiroPositivo.min(500).max(30_000).default(5_000),
  })
  .superRefine((env, ctx) => {
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET deve ser diferente de JWT_ACCESS_SECRET',
      });
    }
    if (env.OIDC_ENABLED) {
      for (const chave of ['OIDC_ISSUER_URL', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_REDIRECT_URI'] as const) {
        if (!env[chave]) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [chave], message: 'Obrigatório quando OIDC_ENABLED=true' });
        }
      }
    }
  });

export type Ambiente = z.infer<typeof ambienteSchema>;

/** Caminho do `.env` da raiz do monorepo (mesma profundidade em `src/` e `dist/`). */
export const caminhoEnvRaiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env');

/**
 * Valida as variáveis de ambiente. Nunca inclui valores na mensagem de erro, apenas nomes de chaves.
 */
export function validarAmbiente(origem: NodeJS.ProcessEnv): Ambiente {
  const resultado = ambienteSchema.safeParse(origem);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuração de ambiente inválida — ${problemas}`);
  }
  return resultado.data;
}

/** Carrega o `.env` da raiz (sem sobrescrever variáveis já definidas) e valida. */
export function carregarAmbiente(): Ambiente {
  carregarDotenv({ path: caminhoEnvRaiz, quiet: true });
  return validarAmbiente(process.env);
}
