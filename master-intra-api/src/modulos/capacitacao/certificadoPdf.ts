import PDFDocument from 'pdfkit';
import { diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import type { CertificadoRegistro } from './ports.js';

const dataBr = (iso: string): string => diaLocal(new Date(iso)).split('-').reverse().join('/');

function duracao(segundos: number): string {
  const minutos = Math.round(segundos / 60);
  const [h, m] = [Math.floor(minutos / 60), minutos % 60];
  return [h > 0 ? `${h} h` : '', m > 0 ? `${m} min` : ''].filter(Boolean).join(' ') || '1 min';
}

/** Certificado (RF-CAP-07): dados do curso sempre do snapshot (RN-CAP-03); segunda página opcional. */
export function gerarPdfCertificado(c: CertificadoRegistro): Promise<Buffer> {
  const s = c.snapshot;
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 60, info: { Title: `Certificado - ${s.titulo}` } });
    const partes: Buffer[] = [];
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    const centro = { align: 'center' } as const;
    doc.moveDown(3).font('Helvetica-Bold').fontSize(30).text('Certificado de conclusão', centro);
    doc.moveDown(1.5).font('Helvetica').fontSize(14).text('Certificamos que', centro);
    doc.moveDown(0.5).font('Helvetica-Bold').fontSize(22).text(c.titular, centro);
    doc.moveDown(0.5).font('Helvetica').fontSize(14).text('concluiu o curso', centro);
    doc.moveDown(0.5).font('Helvetica-Bold').fontSize(18).text(s.titulo, centro);
    doc.moveDown(1).font('Helvetica').fontSize(12);
    doc.text([`Área: ${s.area}`, ...(s.carga_horaria_segundos === null ? [] : [`Carga horária: ${duracao(s.carga_horaria_segundos)}`]), `Concluído em ${dataBr(s.concluido_em)}`].join('   |   '), centro);
    if (s.instrutor !== null) doc.moveDown(0.5).text(`Instrutor: ${s.instrutor}`, centro);
    doc.moveDown(2).fontSize(9).text(`Emitido em ${dataBr(c.emitidoEm.toISOString())}`, centro).text(`Código de verificação: ${c.codigo}`, centro);

    if (s.segunda_pagina !== null) {
      doc.addPage().font('Helvetica-Bold').fontSize(16).text('Conteúdo do curso');
      doc.moveDown().font('Helvetica').fontSize(11).text(s.segunda_pagina);
    }
    doc.end();
  });
}
