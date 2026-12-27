import type { FastifyReply } from 'fastify';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import type { ArquivoParaDownload } from './servicoAnexos.js';

export function enviarArquivo(res: FastifyReply, arquivo: ArquivoParaDownload): FastifyReply {
  return res
    .header('Content-Type', arquivo.tipoMime)
    .header('Content-Disposition', contentDispositionSeguro(arquivo.nome, true))
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, no-store')
    .send(arquivo.conteudo);
}
