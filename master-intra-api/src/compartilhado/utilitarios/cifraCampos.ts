import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { CifraCampos } from '../ports/index.js';

const ALGORITMO = 'aes-256-gcm';
const VERSAO = 'v1';
const TAMANHO_IV = 12;

/**
 * Cifra de campos sensíveis (RNF-SEG-05 / LAC-07) com AES-256-GCM.
 * Formato: `v1:<iv base64>:<tag base64>:<cifrado base64>`.
 */
export class CifraCamposAesGcm implements CifraCampos {
  private readonly chave: Buffer;

  constructor(chaveHex: string) {
    const chave = Buffer.from(chaveHex, 'hex');
    if (chave.length !== 32) throw new Error('A chave de cifra deve ter 32 bytes.');
    this.chave = chave;
  }

  cifrar(textoPuro: string): string {
    const iv = randomBytes(TAMANHO_IV);
    const cifra = createCipheriv(ALGORITMO, this.chave, iv);
    const cifrado = Buffer.concat([cifra.update(textoPuro, 'utf8'), cifra.final()]);
    const tag = cifra.getAuthTag();
    return [VERSAO, iv.toString('base64'), tag.toString('base64'), cifrado.toString('base64')].join(':');
  }

  decifrar(textoCifrado: string): string {
    const [versao, ivB64, tagB64, dadosB64] = textoCifrado.split(':');
    if (versao !== VERSAO || !ivB64 || !tagB64 || dadosB64 === undefined) {
      throw new Error('Formato de valor cifrado inválido.');
    }
    const decifra = createDecipheriv(ALGORITMO, this.chave, Buffer.from(ivB64, 'base64'));
    decifra.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decifra.update(Buffer.from(dadosB64, 'base64')), decifra.final()]).toString('utf8');
  }
}
