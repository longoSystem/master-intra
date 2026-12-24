import { createHash } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import { ErroValidacao } from '../erros/index.js';

/** Extensões cujo conteúdo é texto puro (sem assinatura binária): MIME derivado da extensão. */
const MIME_TEXTO: Readonly<Record<string, string>> = { txt: 'text/plain', csv: 'text/csv' };

/** Extensões equivalentes aceitas para a mesma assinatura detectada. */
const EXTENSOES_EQUIVALENTES: Readonly<Record<string, readonly string[]>> = { jpg: ['jpg', 'jpeg'], jpeg: ['jpg', 'jpeg'] };

export interface ArquivoValidado {
  extensao: string;
  mimeReal: string;
  sha256: string;
  tamanhoBytes: number;
}

export interface RegrasUpload {
  extensoesPermitidas: readonly string[];
  tamanhoMaximoBytes: number;
}

export function extensaoDe(nome: string): string {
  const partes = nome.toLowerCase().split('.');
  return partes.length > 1 ? (partes.at(-1) ?? '') : '';
}

function pareceTexto(conteudo: Buffer): boolean {
  const amostra = conteudo.subarray(0, 8192);
  return !amostra.includes(0);
}

/**
 * Valida o upload pelo CONTEÚDO real (magic bytes via `file-type`), não pelo nome nem pelo
 * Content-Type do cliente: extensão permitida + MIME real compatível + tamanho + SHA-256.
 */
export async function validarArquivo(nomeOriginal: string, conteudo: Buffer, regras: RegrasUpload): Promise<ArquivoValidado> {
  const extensao = extensaoDe(nomeOriginal);
  if (!extensao || !regras.extensoesPermitidas.includes(extensao)) {
    throw new ErroValidacao('Tipo de arquivo não permitido.', { arquivo: [`Extensões aceitas: ${regras.extensoesPermitidas.join(', ')}`] });
  }
  if (conteudo.length === 0) throw new ErroValidacao('O arquivo está vazio.');
  if (conteudo.length > regras.tamanhoMaximoBytes) throw new ErroValidacao('O arquivo excede o tamanho máximo permitido.');

  const detectado = await fileTypeFromBuffer(conteudo);
  let mimeReal: string;
  const mimeTexto = MIME_TEXTO[extensao];
  if (mimeTexto !== undefined) {
    if (detectado !== undefined || !pareceTexto(conteudo)) {
      throw new ErroValidacao('O conteúdo do arquivo não corresponde à extensão informada.');
    }
    mimeReal = mimeTexto;
  } else {
    const aceitas = EXTENSOES_EQUIVALENTES[extensao] ?? [extensao];
    if (detectado === undefined || !aceitas.includes(detectado.ext)) {
      throw new ErroValidacao('O conteúdo do arquivo não corresponde à extensão informada.');
    }
    mimeReal = detectado.mime;
  }
  return {
    extensao,
    mimeReal,
    sha256: createHash('sha256').update(conteudo).digest('hex'),
    tamanhoBytes: conteudo.length,
  };
}

/** Content-Disposition seguro (RFC 6266/5987): nome ASCII saneado + filename* UTF-8. */
export function contentDispositionSeguro(nomeOriginal: string, inline = false): string {
  const base = nomeOriginal.replace(/[\r\n"\\/]/g, '_').slice(0, 200) || 'arquivo';
  const ascii = base.normalize('NFKD').replace(/[^\x20-\x7e]/g, '_');
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(base)}`;
}
