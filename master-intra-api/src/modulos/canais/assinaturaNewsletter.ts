import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Id } from '@master-intra/contratos';

function hmacBase64Url(dados: string, segredo: string): string {
  return createHmac('sha256', segredo).update(dados).digest('base64url');
}

function compararSeguro(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Gera token assinado para tracking de abertura/clique da newsletter.
 * Para cliques, inclui o hash da URL de destino para impedir open redirect.
 */
export function assinarTokenNewsletter(
  dados: { empresaId: Id; newsletterId: Id; envioId: Id; urlDestino?: string },
  segredo: string,
): string {
  const urlHash = dados.urlDestino ? hmacBase64Url(dados.urlDestino, segredo).slice(0, 16) : '';
  const corpo = `${dados.empresaId}.${dados.newsletterId}.${dados.envioId}.${urlHash}`;
  const sig = hmacBase64Url(corpo, segredo);
  return Buffer.from(`${corpo}.${sig}`, 'utf8').toString('base64url');
}

export function verificarTokenNewsletter(
  token: string,
  segredo: string,
  urlDestinoEsperada?: string,
): { empresaId: Id; newsletterId: Id; envioId: Id } | null {
  try {
    const decodificado = Buffer.from(token, 'base64url').toString('utf8');
    const partes = decodificado.split('.');
    if (partes.length !== 5) return null;
    const [empStr, newsStr, envioStr, urlHash, sig] = partes;
    if (!empStr || !newsStr || !envioStr || sig === undefined || urlHash === undefined) return null;

    const corpo = `${empStr}.${newsStr}.${envioStr}.${urlHash}`;
    const esperado = hmacBase64Url(corpo, segredo);
    if (!compararSeguro(sig, esperado)) return null;

    if (urlDestinoEsperada !== undefined) {
      const hashEsperado = hmacBase64Url(urlDestinoEsperada, segredo).slice(0, 16);
      if (!compararSeguro(urlHash, hashEsperado)) return null;
    }

    const empresaId = Number(empStr);
    const newsletterId = Number(newsStr);
    const envioId = Number(envioStr);
    if (!Number.isInteger(empresaId) || empresaId <= 0) return null;
    if (!Number.isInteger(newsletterId) || newsletterId <= 0) return null;
    if (!Number.isInteger(envioId) || envioId <= 0) return null;

    return { empresaId, newsletterId, envioId };
  } catch {
    return null;
  }
}

export function assinarTokenDispositivoTv(empresaId: Id, tvLocalId: Id, segredo: string): string {
  const corpo = `tv.${empresaId}.${tvLocalId}`;
  const sig = hmacBase64Url(corpo, segredo);
  return Buffer.from(`${corpo}.${sig}`, 'utf8').toString('base64url');
}

export function verificarTokenDispositivoTv(token: string, segredo: string): { empresaId: Id; tvLocalId: Id } | null {
  try {
    const decodificado = Buffer.from(token, 'base64url').toString('utf8');
    const partes = decodificado.split('.');
    if (partes.length !== 4 || partes[0] !== 'tv') return null;
    const [, empStr, localStr, sig] = partes;
    if (!empStr || !localStr || !sig) return null;
    const corpo = `tv.${empStr}.${localStr}`;
    const esperado = hmacBase64Url(corpo, segredo);
    if (!compararSeguro(sig, esperado)) return null;

    const empresaId = Number(empStr);
    const tvLocalId = Number(localStr);
    if (!Number.isInteger(empresaId) || empresaId <= 0) return null;
    if (!Number.isInteger(tvLocalId) || tvLocalId <= 0) return null;
    return { empresaId, tvLocalId };
  } catch {
    return null;
  }
}
