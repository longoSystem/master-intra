import PDFDocument from 'pdfkit';
import { paraLocal } from '../../compartilhado/utilitarios/fuso.js';
import type { AssinaturaRegistro } from './ports.js';

const dataHora = (d: Date): string => {
  const [dia = '', hora = ''] = paraLocal(d).toISOString().split('T');
  return `${dia.split('-').reverse().join('/')} às ${hora.slice(0, 8)}`;
};

/** Comprovante de assinatura eletrônica simples (RF-DOC-07, RN-DOC-04). */
export function gerarComprovante(a: AssinaturaRegistro): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 60, info: { Title: `Comprovante de assinatura - ${a.documento.nome}` } });
    const partes: Buffer[] = [];
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    const campo = (rotulo: string, valor: string): void => {
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10).text(rotulo).font('Helvetica').fontSize(12).text(valor);
    };
    doc.font('Helvetica-Bold').fontSize(20).text('Comprovante de assinatura');
    campo('Documento', a.documento.nome);
    campo('Versão', String(a.versaoNumero));
    campo('Assinado por', a.signatario.nome);
    campo('Data e hora (Brasília)', dataHora(a.assinadaEm));
    campo('Hash SHA-256 do documento', a.hashDocumento);
    campo('Código de verificação', a.codigoVerificacao);
    if (a.desatualizada) campo('Observação', 'Esta assinatura se refere a uma versão anterior do documento.');
    doc.moveDown(2).fontSize(9).text('Assinatura eletrônica simples, válida para ciência e aceite de políticas internas da empresa.');
    doc.end();
  });
}
