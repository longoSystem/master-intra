import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * HMAC-SHA256 com pepper para buscas por igualdade de dados cifrados (ex.: CPF — LAC-07).
 */
export function hmacComPepper(valor: string, pepper: string): string {
  return createHmac('sha256', pepper).update(valor, 'utf8').digest('hex');
}

/** Comparação em tempo constante de dois hashes hexadecimais. */
export function hashesIguais(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
