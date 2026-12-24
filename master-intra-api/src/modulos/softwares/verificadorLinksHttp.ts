import type { PoliticaUrl } from './politicaUrl.js';
import type { ResultadoVerificacaoLink, VerificadorLinks } from './ports.js';

/**
 * RF-SOF-07 (anti-SSRF): HEAD com timeout curto, `redirect: 'manual'` e o destino de um
 * redirecionamento só é aceito (sem segui-lo) se também passar pela política de URL.
 */
export class VerificadorLinksHttp implements VerificadorLinks {
  constructor(
    private readonly politica: PoliticaUrl,
    private readonly timeoutMs: number,
  ) {}

  async verificar(url: string): Promise<ResultadoVerificacaoLink> {
    if (this.politica.validar(url) === null) return { ok: false, status: null };
    const controle = new AbortController();
    const temporizador = setTimeout(() => controle.abort(), this.timeoutMs);
    try {
      const resposta = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: controle.signal });
      const status = resposta.status;
      if (status >= 300 && status < 400) {
        const destino = resposta.headers.get('location');
        const absoluto = destino ? new URL(destino, url).toString() : null;
        return { ok: absoluto !== null && this.politica.validar(absoluto) !== null, status };
      }
      // Alguns servidores não implementam HEAD: 405 não indica link quebrado.
      return { ok: status < 400 || status === 405, status };
    } catch {
      return { ok: false, status: null };
    } finally {
      clearTimeout(temporizador);
    }
  }
}
