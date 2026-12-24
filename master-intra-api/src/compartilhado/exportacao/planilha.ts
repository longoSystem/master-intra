import ExcelJS from 'exceljs';
import type { FormatoExportacao } from '@master-intra/contratos';

export type CelulaPlanilha = string | number | boolean | Date | null;

export interface ColunaPlanilha<T> {
  titulo: string;
  valor: (linha: T) => CelulaPlanilha;
  largura?: number;
}

/**
 * Mitiga injeção de fórmula (CSV/XLSX injection): textos iniciados por `=`, `+`, `-`, `@`,
 * TAB ou CR recebem o prefixo `'` e são tratados como texto pela planilha.
 */
export function neutralizarFormula(valor: CelulaPlanilha): CelulaPlanilha {
  if (typeof valor !== 'string') return valor;
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
}

export interface ArquivoExportado {
  conteudo: Buffer;
  tipoMime: string;
  extensao: FormatoExportacao;
}

function celulaCsv(valor: CelulaPlanilha): string {
  const neutro = neutralizarFormula(valor);
  const texto = neutro === null ? '' : neutro instanceof Date ? neutro.toISOString() : String(neutro);
  return /[";\n\r,]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Exportação de listagens (RF-GER-09) via exceljs; toda célula passa por `neutralizarFormula`. */
export async function exportarPlanilha<T>(
  formato: FormatoExportacao,
  nomeAba: string,
  colunas: readonly ColunaPlanilha<T>[],
  linhas: readonly T[],
): Promise<ArquivoExportado> {
  if (formato === 'csv') {
    const corpo = [colunas.map((c) => celulaCsv(c.titulo)), ...linhas.map((l) => colunas.map((c) => celulaCsv(c.valor(l))))]
      .map((cols) => cols.join(';'))
      .join('\r\n');
    return { conteudo: Buffer.from(`\uFEFF${corpo}`, 'utf8'), tipoMime: 'text/csv; charset=utf-8', extensao: 'csv' };
  }
  const livro = new ExcelJS.Workbook();
  const aba = livro.addWorksheet(nomeAba.slice(0, 31));
  aba.columns = colunas.map((c) => ({ header: String(neutralizarFormula(c.titulo)), width: c.largura ?? 20 }));
  for (const linha of linhas) aba.addRow(colunas.map((c) => neutralizarFormula(c.valor(linha))));
  aba.getRow(1).font = { bold: true };
  const dados = await livro.xlsx.writeBuffer();
  return {
    conteudo: Buffer.from(dados),
    tipoMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extensao: 'xlsx',
  };
}
