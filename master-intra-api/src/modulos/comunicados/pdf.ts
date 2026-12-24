import PDFDocument from 'pdfkit';
import type { ComunicadoRegistro, DestinatarioRegistro, EventoRegistro, PosicionamentoRegistro } from './ports.js';
import { textoDeHtml } from './regras.js';

export interface DadosPdfComunicado {
  comunicado: ComunicadoRegistro;
  destinatarios: readonly DestinatarioRegistro[];
  posicionamentos: readonly PosicionamentoRegistro[];
  eventos: readonly EventoRegistro[];
  geradoEm: Date;
}

const data = (d: Date | null): string => (d === null ? '-' : d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC');

/** PDF de evidência do comunicado (RF-COM-17): conteúdo, situação por destinatário, posicionamentos e histórico. */
export function gerarPdfComunicado(dados: DadosPdfComunicado): Promise<Buffer> {
  const { comunicado: c } = dados;
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Comunicado ${c.numero}` } });
    const partes: Buffer[] = [];
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    const secao = (titulo: string): void => {
      doc.moveDown().font('Helvetica-Bold').fontSize(12).text(titulo).font('Helvetica').fontSize(10);
    };

    doc.font('Helvetica-Bold').fontSize(16).text(`Comunicado nº ${c.numero}`);
    doc.fontSize(13).text(c.assunto);
    doc.font('Helvetica').fontSize(10).moveDown(0.5);
    doc.text(`Emissor: ${c.emissorNome}`);
    doc.text(`Finalidade: ${c.finalidadeNome}`);
    doc.text(`Status: ${c.status}${c.motivoConclusao ? ` (${c.motivoConclusao})` : ''}`);
    doc.text(`Enviado em: ${data(c.enviadoEm)}   Limite de retorno: ${data(c.limiteRetorno)}   Concluído em: ${data(c.concluidoEm)}`);
    if (c.comunicadoOrigemId !== null) doc.text(`Correção do comunicado id ${c.comunicadoOrigemId}`);

    secao('Conteúdo');
    doc.text(textoDeHtml(c.corpoHtml));

    secao(`Destinatários (${dados.destinatarios.length})`);
    for (const d of dados.destinatarios) {
      doc.text(`${d.usuarioNome} — ${d.papel} — ${d.situacao} — lido: ${data(d.lidoEm)} — respondido: ${data(d.respondidoEm)}`);
    }

    secao('Posicionamentos');
    if (dados.posicionamentos.length === 0) doc.text('Nenhum.');
    for (const p of dados.posicionamentos) {
      const conteudo = [p.respostaRapida, p.texto].filter((v): v is string => v !== null).join(' — ');
      doc.text(`${data(p.criadoEm)} ${p.autorNome} [${p.tipo}${p.foraDoPrazo ? ', fora do prazo' : ''}] ${conteudo}`);
    }

    secao('Histórico');
    for (const e of dados.eventos) doc.text(`${data(e.ocorridoEm)} ${e.tipo}${e.atorNome ? ` — ${e.atorNome}` : ''}`);

    doc.moveDown().fontSize(8).text(`Gerado em ${data(dados.geradoEm)}`);
    doc.end();
  });
}
