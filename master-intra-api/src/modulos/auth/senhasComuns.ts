/**
 * Lista embutida de senhas comuns/vazadas (amostra curada, comparação em minúsculas).
 * Complementa o tamanho mínimo de 12 caracteres (política de senha — RNF-SEG).
 */
export const SENHAS_COMUNS: ReadonlySet<string> = new Set([
  '123456789012', '1234567890123', '12345678901234', '123456123456', '111111111111', '000000000000',
  '123123123123', '121212121212', '112233445566', '987654321098', '098765432109', '147258369147',
  'qwertyuiopas', 'qwertyuiop12', 'qwerty123456', 'qwertyqwerty', 'asdfghjklçç1', 'asdfasdfasdf',
  'zxcvbnmzxcvb', '1q2w3e4r5t6y', '1qaz2wsx3edc', 'q1w2e3r4t5y6', 'qazwsxedcrfv', 'password1234',
  'password123!', 'passwordpassword', 'passw0rd1234', 'senha1234567', 'senha123senha', 'senhasenha12',
  'minhasenha123', 'minhasenha12', 'mudar123mudar', 'mudarsenha12', 'trocarsenha1', 'trocar123456',
  'admin1234567', 'administrador', 'administrator', 'admin@123456', 'adminadmin12', 'root12345678',
  'welcome12345', 'bemvindo1234', 'bemvindo@123', 'iloveyou1234', 'teamo1234567', 'letmein12345',
  'abc123abc123', 'abcdef123456', 'abcd12345678', 'abcdefghijkl', 'aaaaaaaaaaaa', 'aaaaaa111111',
  'brasil123456', 'brasil@12345', 'flamengo1234', 'corinthians1', 'palmeiras123', 'saopaulo1234',
  'vasco1234567', 'gremio123456', 'santos123456', 'cruzeiro1234', 'botafogo1234', 'futebol12345',
  'changeme1234', 'default12345', 'master123456', 'intranet1234', 'intranet@123', 'empresa12345',
  'empresa@2024', 'empresa@2025', 'empresa@2026', 'verao2024!!!', 'inverno2025!', 'janeiro2026!',
  'dragon123456', 'monkey123456', 'sunshine1234', 'princess1234', 'football1234', 'baseball1234',
  'superman1234', 'batman123456', 'trustno11234', 'starwars1234', 'whatever1234', 'jesus1234567',
  'deusefiel123', 'deus12345678', 'familia12345', 'amor12345678', 'felicidade12', 'mariana12345',
]);

export function senhaComum(senha: string): boolean {
  return SENHAS_COMUNS.has(senha.toLowerCase());
}
