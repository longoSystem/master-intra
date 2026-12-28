/** RF-EXT-07: port plugável para verificação de captcha em formulários públicos. */
export interface CaptchaVerifier {
  verificar(token: string | undefined, ip?: string): Promise<boolean>;
}

/** Adaptador nulo exclusivo para desenvolvimento/testes (nunca usar em produção). */
export class CaptchaNuloDev implements CaptchaVerifier {
  async verificar(): Promise<boolean> {
    return true;
  }
}

/** Adaptador fail-closed para produção quando nenhum provedor real está configurado. */
export class CaptchaFailClosedProducao implements CaptchaVerifier {
  async verificar(): Promise<boolean> {
    return false;
  }
}

export function criarCaptchaPadrao(nodeEnv: 'development' | 'test' | 'production'): CaptchaVerifier {
  return nodeEnv === 'production' ? new CaptchaFailClosedProducao() : new CaptchaNuloDev();
}
