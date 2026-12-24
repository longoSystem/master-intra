import * as argon2 from 'argon2';
import type { HasherSenha } from '../ports.js';

/** Argon2id (OWASP: m=19 MiB, t=2, p=1). */
export class HasherArgon2 implements HasherSenha {
  gerar(senha: string): Promise<string> {
    return argon2.hash(senha, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  }

  async verificar(hash: string, senha: string): Promise<boolean> {
    if (!hash.startsWith('$argon2')) return false;
    try {
      return await argon2.verify(hash, senha);
    } catch {
      return false;
    }
  }
}
