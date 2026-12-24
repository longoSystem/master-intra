import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';
import { z } from 'zod';
import { ErroNaoAutenticado, ErroServicoIndisponivel } from '../../../compartilhado/erros/index.js';
import type { ProvedorOidc } from '../ports.js';

export interface ConfiguracaoOidc {
  emissor: string;
  clienteId: string;
  clienteSegredo: string;
  urlRetorno: string;
}

const descobertaSchema = z.object({
  issuer: z.string(),
  authorization_endpoint: z.string().url(),
  token_endpoint: z.string().url(),
  jwks_uri: z.string().url(),
});
const respostaTokenSchema = z.object({ id_token: z.string() });
const jwkSchema = z.object({ kid: z.string().optional(), kty: z.string(), n: z.string().optional(), e: z.string().optional() }).passthrough();
const jwksSchema = z.object({ keys: z.array(jwkSchema) });
const cabecalhoSchema = z.object({ alg: z.literal('RS256'), kid: z.string().optional() });
const claimsSchema = z.object({
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  nonce: z.string(),
  email: z.string().email(),
  email_verified: z.boolean().optional(),
});

function decodificarParte(parte: string | undefined): unknown {
  if (!parte) throw new ErroNaoAutenticado();
  return JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'));
}

/**
 * Adapter OIDC (Authorization Code) com descoberta, troca de código e validação do
 * `id_token` (RS256 via JWKS, iss/aud/exp/nonce). Registrado só com OIDC_ENABLED=true.
 */
export class ProvedorOidcPadrao implements ProvedorOidc {
  private descoberta: Promise<z.infer<typeof descobertaSchema>> | null = null;

  constructor(private readonly config: ConfiguracaoOidc) {}

  private async obterJson(url: string, init?: RequestInit): Promise<unknown> {
    const resposta = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
    if (!resposta.ok) throw new ErroServicoIndisponivel('O provedor de login corporativo não respondeu.');
    return resposta.json();
  }

  private metadados(): Promise<z.infer<typeof descobertaSchema>> {
    this.descoberta ??= this.obterJson(`${this.config.emissor.replace(/\/$/, '')}/.well-known/openid-configuration`)
      .then((json) => descobertaSchema.parse(json))
      .catch((erro: unknown) => {
        this.descoberta = null;
        throw erro;
      });
    return this.descoberta;
  }

  async urlAutorizacao(estado: string, nonce: string): Promise<string> {
    const { authorization_endpoint } = await this.metadados();
    const url = new URL(authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clienteId,
      redirect_uri: this.config.urlRetorno,
      scope: 'openid email profile',
      state: estado,
      nonce,
    }).toString();
    return url.toString();
  }

  async trocarCodigo(codigo: string, nonce: string): Promise<{ email: string; emailVerificado: boolean }> {
    const meta = await this.metadados();
    const tokens = respostaTokenSchema.parse(
      await this.obterJson(meta.token_endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: codigo,
          redirect_uri: this.config.urlRetorno,
          client_id: this.config.clienteId,
          client_secret: this.config.clienteSegredo,
        }).toString(),
      }),
    );
    const [h, c, assinatura] = tokens.id_token.split('.');
    const cabecalho = cabecalhoSchema.parse(decodificarParte(h));
    const { keys } = jwksSchema.parse(await this.obterJson(meta.jwks_uri));
    const jwk = keys.find((k) => k.kty === 'RSA' && (cabecalho.kid === undefined || k.kid === cabecalho.kid));
    if (!jwk || !assinatura) throw new ErroNaoAutenticado();
    const chave = createPublicKey({ key: jwk as JsonWebKey, format: 'jwk' });
    if (!verify('RSA-SHA256', Buffer.from(`${h}.${c}`), chave, Buffer.from(assinatura, 'base64url'))) throw new ErroNaoAutenticado();
    const claims = claimsSchema.parse(decodificarParte(c));
    const audiencias = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== meta.issuer || !audiencias.includes(this.config.clienteId) || claims.nonce !== nonce || claims.exp * 1000 < Date.now()) {
      throw new ErroNaoAutenticado();
    }
    return { email: claims.email.toLowerCase(), emailVerificado: claims.email_verified === true };
  }
}
