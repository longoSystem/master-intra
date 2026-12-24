/** RN-SOF-01: só HTTPS, ou HTTP para hosts internos explicitamente autorizados por configuração. */
export interface PoliticaUrl {
  /** Devolve a URL normalizada ou `null` quando não autorizada. */
  validar(url: string): string | null;
}

export function criarPoliticaUrl(hostsInternos: readonly string[]): PoliticaUrl {
  const internos = new Set(hostsInternos.map((h) => h.trim().toLowerCase()).filter((h) => h !== ''));
  return {
    validar(bruta) {
      let url: URL;
      try {
        url = new URL(bruta);
      } catch {
        return null;
      }
      if (url.username !== '' || url.password !== '') return null;
      const host = url.hostname.toLowerCase();
      if (url.protocol === 'https:') return url.toString();
      if (url.protocol === 'http:' && internos.has(host)) return url.toString();
      return null;
    },
  };
}
