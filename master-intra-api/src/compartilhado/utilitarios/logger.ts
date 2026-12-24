import { pino, type LoggerOptions } from 'pino';

/**
 * Caminhos redigidos nos logs estruturados (RNF-OBS-01): senha, tokens, CPF,
 * e-mail e ficha médica nunca aparecem em texto claro.
 */
export const CAMINHOS_REDIGIDOS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.senha',
  '*.senha_atual',
  '*.nova_senha',
  '*.password',
  '*.token',
  '*.access_token',
  '*.refresh_token',
  '*.cpf',
  '*.email',
  '*.ficha_medica',
  '*.segredo_mfa',
];

export function opcoesLogger(nodeEnv: string): LoggerOptions {
  return {
    level: nodeEnv === 'production' ? 'info' : 'debug',
    redact: { paths: CAMINHOS_REDIGIDOS, censor: '[REDIGIDO]' },
    base: { servico: 'master-intra-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
  };
}

export function criarLogger(nodeEnv: string) {
  return pino(opcoesLogger(nodeEnv));
}
