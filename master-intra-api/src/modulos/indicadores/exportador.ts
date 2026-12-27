import { FormatoExportacao, FormatoRelatorio, type PainelIndicadoresDto } from '@master-intra/contratos';
import PDFDocument from 'pdfkit';
import { exportarPlanilha } from '../../compartilhado/exportacao/planilha.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';

function gerarPdfIndicadores(titulo: string, painel: PainelIndicadoresDto): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: titulo } });
    const partes: Buffer[] = [];
    doc.on('data', (p: Buffer) => partes.push(p));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(18).text(titulo);
    doc
      .moveDown(0.5)
      .font('Helvetica')
      .fontSize(10)
      .text(`Escopo: ${painel.escopo} | Período: ${painel.de} a ${painel.ate}`)
      .text(`Atualizado em: ${painel.atualizado_em ?? 'Não agregado'}`);

    doc.moveDown(1);
    for (const ind of painel.indicadores) {
      const valorTexto = ind.suprimido ? 'Suprimido (grupo < 5 pessoas)' : String(ind.valor ?? 0);
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(`${ind.tipo}: ${valorTexto}`)
        .font('Helvetica')
        .fontSize(9)
        .text(`Tamanho do grupo: ${ind.tamanho_grupo ?? 'N/A'} | Pontos na série: ${ind.serie.length}`)
        .moveDown(0.5);
    }
    doc.end();
  });
}

/** Exportação de indicadores em XLSX ou PDF (RF-IND-07). */
export async function exportarIndicadores(formato: FormatoRelatorio, titulo: string, painel: PainelIndicadoresDto): Promise<ArquivoParaDownload> {
  if (formato === FormatoRelatorio.XLSX) {
    const planilha = await exportarPlanilha(
      FormatoExportacao.XLSX,
      'Indicadores',
      [
        { titulo: 'Indicador', valor: (i) => i.tipo },
        { titulo: 'Valor', valor: (i) => (i.suprimido ? 'Suprimido (<5)' : i.valor) },
        { titulo: 'Tamanho do grupo', valor: (i) => i.tamanho_grupo },
        { titulo: 'Suprimido', valor: (i) => (i.suprimido ? 'Sim' : 'Não') },
        { titulo: 'Período início', valor: () => painel.de },
        { titulo: 'Período fim', valor: () => painel.ate },
      ],
      painel.indicadores,
    );
    return { nome: `indicadores.${planilha.extensao}`, tipoMime: planilha.tipoMime, conteudo: planilha.conteudo };
  }
  return { nome: 'indicadores.pdf', tipoMime: 'application/pdf', conteudo: await gerarPdfIndicadores(titulo, painel) };
}
