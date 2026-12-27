import type { Id } from '@master-intra/contratos';

const JANELA_MS = 60_000;

/** RN-API-04: janela fixa de um minuto por credencial, em memória (por processo da API). */
export class LimitadorPorMinuto {
  private readonly janelas = new Map<Id, { inicio: number; usadas: number }>();

  /** `null` quando a chamada cabe no limite; senão, os segundos até a próxima janela. */
  consumir(credencialId: Id, limite: number, agora: Date): number | null {
    const instante = agora.getTime();
    let janela = this.janelas.get(credencialId);
    if (!janela || instante - janela.inicio >= JANELA_MS) {
      janela = { inicio: instante, usadas: 0 };
      this.janelas.set(credencialId, janela);
    }
    if (janela.usadas >= limite) return Math.ceil((janela.inicio + JANELA_MS - instante) / 1000);
    janela.usadas += 1;
    return null;
  }
}
