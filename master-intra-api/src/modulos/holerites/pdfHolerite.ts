import PDFDocument from 'pdfkit';
import type { DadosHoleriteDto } from '@master-intra/contratos';
import type { GeradorPdfHolerite } from './ports.js';

function formatarMoeda(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

/** Geração de PDF do holerite (RF-HOL-02) via pdfkit. */
export class GeradorPdfHoleritePdfKit implements GeradorPdfHolerite {
  gerar(entrada: {
    competencia: string;
    tipoNome: string;
    versao: number;
    dados: DadosHoleriteDto;
  }): Promise<Buffer> {
    return new Promise((resolver, rejeitar) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const pedacos: Buffer[] = [];
      doc.on('data', (p: Buffer) => pedacos.push(p));
      doc.on('end', () => resolver(Buffer.concat(pedacos)));
      doc.on('error', rejeitar);

      doc.fontSize(16).text('Demonstrativo de Pagamento', { align: 'left' });
      doc.moveDown(0.5);
      doc.fontSize(10).text(`Competência: ${entrada.competencia} | Tipo: ${entrada.tipoNome} | Versão: ${entrada.versao}`);
      doc.text(`Colaborador: ${entrada.dados.nome_titular}${entrada.dados.matricula ? ` (Matrícula: ${entrada.dados.matricula})` : ''}`);
      doc.text(`Salário base: R$ ${formatarMoeda(entrada.dados.salario_base)}`);
      doc.moveDown();

      doc.fontSize(12).text('Proventos');
      doc.fontSize(10);
      for (const p of entrada.dados.proventos) {
        doc.text(`- ${p.codigo} | ${p.descricao}: R$ ${formatarMoeda(p.valor)}`);
      }
      doc.text(`Total de proventos: R$ ${formatarMoeda(entrada.dados.total_proventos)}`);
      doc.moveDown();

      doc.fontSize(12).text('Descontos');
      doc.fontSize(10);
      for (const d of entrada.dados.descontos) {
        doc.text(`- ${d.codigo} | ${d.descricao}: R$ ${formatarMoeda(d.valor)}`);
      }
      doc.text(`Total de descontos: R$ ${formatarMoeda(entrada.dados.total_descontos)}`);
      doc.moveDown();

      doc.fontSize(13).text(`Valor líquido: R$ ${formatarMoeda(entrada.dados.valor_liquido)}`);
      if (entrada.dados.observacoes) {
        doc.moveDown();
        doc.fontSize(9).text(`Observações: ${entrada.dados.observacoes}`);
      }

      doc.end();
    });
  }
}
