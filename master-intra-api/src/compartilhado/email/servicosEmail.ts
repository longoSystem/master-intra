import nodemailer, { type Transporter } from 'nodemailer';
import type { MensagemEmail, ServicoEmail } from '../ports/index.js';

export interface ConfiguracaoSmtp {
  host: string;
  porta: number;
  usuario?: string | undefined;
  senha?: string | undefined;
  remetente: string;
}

/** Adaptador SMTP (nodemailer). Credenciais vêm apenas do ambiente. */
export class ServicoEmailSmtp implements ServicoEmail {
  private readonly transporte: Transporter;

  constructor(private readonly config: ConfiguracaoSmtp) {
    this.transporte = nodemailer.createTransport({
      host: config.host,
      port: config.porta,
      secure: config.porta === 465,
      ...(config.usuario ? { auth: { user: config.usuario, pass: config.senha ?? '' } } : {}),
    });
  }

  async enviar(mensagem: MensagemEmail): Promise<void> {
    await this.transporte.sendMail({
      from: this.config.remetente,
      to: mensagem.para,
      subject: mensagem.assunto,
      html: mensagem.html,
      text: mensagem.texto,
    });
  }
}

/** Fallback sem SMTP configurado: descarta a mensagem (nunca registra conteúdo/tokens). */
export class ServicoEmailDescartavel implements ServicoEmail {
  readonly enviadas: MensagemEmail[] = [];
  constructor(private readonly guardarEmMemoria = false) {}

  async enviar(mensagem: MensagemEmail): Promise<void> {
    if (this.guardarEmMemoria) this.enviadas.push(mensagem);
  }
}
