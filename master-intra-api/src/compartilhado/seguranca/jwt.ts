import { createHmac, timingSafeEqual } from 'node:crypto';

/** Claims aceitos nos tokens emitidos pela API (valores primitivos apenas). */
export type ClaimsJwt = Record<string, string | number | boolean>;

function base64Url(dados: Buffer | string): string {
  return Buffer.from(dados).toString('base64url');
}

function assinatura(conteudo: string, segredo: string): string {
  return createHmac('sha256', segredo).update(conteudo).digest('base64url');
}

const CABECALHO = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));

/** Emite um JWT HS256 com `iat`/`exp` (segundos). */
export function assinarJwt(claims: ClaimsJwt, segredo: string, validadeSegundos: number, agora: Date): string {
  const iat = Math.floor(agora.getTime() / 1000);
  const corpo = base64Url(JSON.stringify({ ...claims, iat, exp: iat + validadeSegundos }));
  return `${CABECALHO}.${corpo}.${assinatura(`${CABECALHO}.${corpo}`, segredo)}`;
}

function ehClaims(valor: unknown): valor is ClaimsJwt {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
  return Object.values(valor).every((v) => ['string', 'number', 'boolean'].includes(typeof v));
}

/** Verifica assinatura (tempo constante), algoritmo fixo e expiração. Retorna `null` se inválido. */
export function verificarJwt(token: string, segredo: string, agora: Date): ClaimsJwt | null {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [cabecalho = '', corpo = '', recebida = ''] = partes;
  if (cabecalho !== CABECALHO) return null;
  const esperada = Buffer.from(assinatura(`${cabecalho}.${corpo}`, segredo));
  const obtida = Buffer.from(recebida);
  if (esperada.length !== obtida.length || !timingSafeEqual(esperada, obtida)) return null;
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!ehClaims(claims)) return null;
  const exp = claims['exp'];
  if (typeof exp !== 'number' || exp <= Math.floor(agora.getTime() / 1000)) return null;
  return claims;
}
