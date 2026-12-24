import { pino, type LoggerOptions } from 'pino';

/**
 * Caminhos redigidos nos logs estruturados (RNF-OBS-01): senha, tokens, CPF,
 * e-mail e ficha médica nunca aparecem em texto claro.
 */
const CAMPOS_SENSIVEIS = [
  'senha',
  'senha_atual',
  'nova_senha',
  'password',
  'token',
  'access_token',
  'refresh_token',
  'cpf',
  'email',
  'ficha_medica',
  'segredo_mfa',
];

export const CAMINHOS_REDIGIDOS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  // O curinga do pino cobre um único nível: repete-se até a profundidade usada nos logs.
  ...CAMPOS_SENSIVEIS.flatMap((campo) => [campo, `*.${campo}`, `*.*.${campo}`]),
];

/** Requisição sem query string (termos de busca, `code` do SSO) nem IP. */
function serializarRequisicao(req: { method?: string; url?: string }): object {
  return { method: req.method, url: req.url?.split('?')[0] };
}

/**
 * Erro sem dados pessoais: mensagens do Prisma podem trazer valores das colunas e são omitidas
 * (ficam tipo, código e pilha); nas demais, e-mails e CPFs são mascarados.
 */
export function serializarErro(erro: unknown): object {
  if (!(erro instanceof Error)) return { type: typeof erro };
  const codigo: unknown = 'code' in erro ? erro.code : undefined;
  const mensagem = erro.name.startsWith('Prisma')
    ? undefined
    : erro.message.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[E-MAIL]').replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]');
  return {
    type: erro.name,
    ...(typeof codigo === 'string' ? { code: codigo } : {}),
    ...(mensagem === undefined ? {} : { message: mensagem }),
    stack: (erro.stack ?? '').split('\n').filter((linha) => /^\s+at /.test(linha)).join('\n'),
  };
}

export function opcoesLogger(nodeEnv: string): LoggerOptions {
  return {
    level: nodeEnv === 'production' ? 'info' : 'debug',
    redact: { paths: CAMINHOS_REDIGIDOS, censor: '[REDIGIDO]' },
    serializers: { req: serializarRequisicao, err: serializarErro },
    base: { servico: 'master-intra-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
  };
}

export function criarLogger(nodeEnv: string) {
  return pino(opcoesLogger(nodeEnv));
}
