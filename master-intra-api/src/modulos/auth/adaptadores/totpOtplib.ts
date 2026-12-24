import * as otplib from 'otplib';
import type { ServicoTotp } from '../ports.js';

/** TOTP RFC 6238 (6 dígitos, janela de ±1 passo de 30 s). */
export class TotpOtplib implements ServicoTotp {
  private readonly autenticador = otplib.authenticator.clone({ window: 1, digits: 6, step: 30 });

  gerarSegredo(): string {
    return this.autenticador.generateSecret(20);
  }

  uri(conta: string, emissor: string, segredo: string): string {
    return this.autenticador.keyuri(conta, emissor, segredo);
  }

  verificar(codigo: string, segredo: string): boolean {
    try {
      return this.autenticador.check(codigo, segredo);
    } catch {
      return false;
    }
  }
}
