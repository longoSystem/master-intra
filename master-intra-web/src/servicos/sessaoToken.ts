/** Access token mantido só em memória (nunca em localStorage/sessionStorage). */
let tokenAtual: string | null = null;
let expiraEm: number | null = null;

export function definirToken(token: string | null, expiraIso: string | null = null): void {
  tokenAtual = token;
  expiraEm = expiraIso ? new Date(expiraIso).getTime() : null;
}

export function obterToken(): string | null {
  return tokenAtual;
}

export function tokenExpiraEm(): number | null {
  return expiraEm;
}

export function limparToken(): void {
  tokenAtual = null;
  expiraEm = null;
}
