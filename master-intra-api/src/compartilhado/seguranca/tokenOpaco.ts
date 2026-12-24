import { createHmac, randomBytes } from 'node:crypto';
import type { Id } from '@master-intra/contratos';

/**
 * Token opaco `<empresaId>.<aleatório base64url>`: o prefixo permite aplicar o contexto
 * RLS da empresa antes da busca; só o HMAC do token inteiro é persistido.
 */
export function gerarTokenOpaco(empresaId: Id, bytes = 32): string {
  return `${empresaId}.${randomBytes(bytes).toString('base64url')}`;
}

export function empresaDoTokenOpaco(token: string): Id | null {
  const correspondencia = /^(\d{1,10})\.([A-Za-z0-9_-]{20,})$/.exec(token);
  if (!correspondencia) return null;
  const empresaId = Number(correspondencia[1]);
  return Number.isSafeInteger(empresaId) && empresaId > 0 ? empresaId : null;
}

export function hashTokenOpaco(token: string, segredo: string): string {
  return createHmac('sha256', segredo).update(token, 'utf8').digest('hex');
}
