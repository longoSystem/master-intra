/**
 * Gerador mínimo de PDF de texto (Helvetica, WinAnsi), sem dependências externas.
 * Usado na exportação do quadro organizacional (RF-PER-12).
 */
export interface LinhaPdf {
  readonly texto: string;
  readonly tamanho?: number;
  readonly negrito?: boolean;
  readonly recuo?: number;
}

const LARGURA = 595.28;
const ALTURA = 841.89;
const MARGEM = 50;

function escaparTexto(texto: string): string {
  return texto.replace(/[\\()]/g, (c) => `\\${c}`);
}

/** Converte para Latin-1 (WinAnsi); caracteres fora da faixa viram "?". */
function paraLatin1(texto: string): Uint8Array {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    bytes[i] = codigo <= 0xff ? codigo : 0x3f;
  }
  return bytes;
}

function quebrar(texto: string, tamanho: number, recuo: number): string[] {
  const maxCaracteres = Math.max(10, Math.floor((LARGURA - 2 * MARGEM - recuo) / (tamanho * 0.5)));
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    const candidata = atual ? `${atual} ${palavra}` : palavra;
    if (candidata.length > maxCaracteres && atual) {
      linhas.push(atual);
      atual = palavra;
    } else {
      atual = candidata;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length > 0 ? linhas : [''];
}

function paginar(linhas: readonly LinhaPdf[]): string[] {
  const paginas: string[] = [];
  let conteudo: string[] = [];
  let y = ALTURA - MARGEM;
  for (const linha of linhas) {
    const tamanho = linha.tamanho ?? 11;
    const recuo = linha.recuo ?? 0;
    for (const trecho of quebrar(linha.texto, tamanho, recuo)) {
      if (y - tamanho < MARGEM) {
        paginas.push(conteudo.join('\n'));
        conteudo = [];
        y = ALTURA - MARGEM;
      }
      y -= tamanho * 1.45;
      const fonte = linha.negrito ? 'F2' : 'F1';
      conteudo.push(`BT /${fonte} ${tamanho} Tf ${(MARGEM + recuo).toFixed(2)} ${y.toFixed(2)} Td (${escaparTexto(trecho)}) Tj ET`);
    }
  }
  paginas.push(conteudo.join('\n'));
  return paginas;
}

export function gerarPdfTexto(linhas: readonly LinhaPdf[], titulo: string): Blob {
  const paginas = paginar(linhas);
  const objetos: string[] = [];
  const idPaginas = 2;
  const idFonte = 3;
  const idFonteNegrito = 4;
  objetos[1] = `<< /Type /Catalog /Pages ${idPaginas} 0 R >>`;
  objetos[idFonte] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objetos[idFonteNegrito] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const filhos: number[] = [];
  paginas.forEach((conteudo, indice) => {
    const idPagina = 5 + indice * 2;
    const idConteudo = idPagina + 1;
    filhos.push(idPagina);
    objetos[idPagina] =
      `<< /Type /Page /Parent ${idPaginas} 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] ` +
      `/Resources << /Font << /F1 ${idFonte} 0 R /F2 ${idFonteNegrito} 0 R >> >> /Contents ${idConteudo} 0 R >>`;
    objetos[idConteudo] = `<< /Length ${paraLatin1(conteudo).length} >>\nstream\n${conteudo}\nendstream`;
  });
  objetos[idPaginas] = `<< /Type /Pages /Kids [${filhos.map((f) => `${f} 0 R`).join(' ')}] /Count ${filhos.length} >>`;
  const idInfo = objetos.length;
  objetos[idInfo] = `<< /Title (${escaparTexto(titulo)}) /Producer (MasterIntra) >>`;

  let saida = '%PDF-1.4\n';
  const deslocamentos: number[] = [];
  for (let id = 1; id < objetos.length; id += 1) {
    deslocamentos[id] = paraLatin1(saida).length;
    saida += `${id} 0 obj\n${objetos[id] ?? 'null'}\nendobj\n`;
  }
  const inicioXref = paraLatin1(saida).length;
  saida += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objetos.length; id += 1) saida += `${String(deslocamentos[id] ?? 0).padStart(10, '0')} 00000 n \n`;
  saida += `trailer\n<< /Size ${objetos.length} /Root 1 0 R /Info ${idInfo} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  const bytes = paraLatin1(saida);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
