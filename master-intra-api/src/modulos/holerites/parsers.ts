import {
  dadosHoleriteSchema,
  FormatoImportacaoHolerite,
  type InconsistenciaHoleriteDto,
  type RubricaHoleriteDto,
} from '@master-intra/contratos';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import type { HoleriteParser, RegistroParseadoHolerite, ResultadoParseHolerite } from './ports.js';

function dividirLinhaCsv(linha: string, separador: string): string[] {
  const resultado: string[] = [];
  let atual = '';
  let emAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (emAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        emAspas = !emAspas;
      }
    } else if (ch === separador && !emAspas) {
      resultado.push(atual.trim());
      atual = '';
    } else {
      atual += ch;
    }
  }
  resultado.push(atual.trim());
  return resultado;
}

function numero(valor: string | undefined): number | null {
  if (!valor) return null;
  const limpo = valor.replace(/\s+/g, '').replace(',', '.');
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

function parseRubricas(bruto: string | undefined): RubricaHoleriteDto[] {
  if (!bruto || bruto.trim() === '') return [];
  const itens: RubricaHoleriteDto[] = [];
  for (const parte of bruto.split('|')) {
    const [codigo, descricao, valorBruto] = parte.split(':').map((s) => s.trim());
    const val = numero(valorBruto);
    if (!codigo || !descricao || val === null || val < 0) {
      throw new Error(`Rubrica inválida: "${parte}"`);
    }
    itens.push({ codigo, descricao, valor: val });
  }
  return itens;
}

/** Parser CSV para importação em lote de holerites (decisão 13.9). */
export class ParserHoleriteCsv implements HoleriteParser {
  readonly formato = FormatoImportacaoHolerite.CSV;

  parse(conteudo: string): ResultadoParseHolerite {
    const linhas = conteudo
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (linhas.length < 2) {
      throw new ErroValidacao('O CSV deve conter cabeçalho e ao menos uma linha de dados.');
    }

    const cabecalhoLinha = linhas[0] ?? '';
    const separador = cabecalhoLinha.includes(';') ? ';' : ',';
    const colunas = dividirLinhaCsv(cabecalhoLinha, separador).map((c) => c.toLowerCase());
    const idx = (nome: string) => colunas.indexOf(nome);

    const iIdentificador = idx('identificador');
    const iNome = idx('nome_titular');
    const iSalario = idx('salario_base');
    if (iIdentificador < 0 || iNome < 0 || iSalario < 0) {
      throw new ErroValidacao('Cabeçalho CSV inválido. Colunas obrigatórias: identificador, nome_titular, salario_base.');
    }

    const registros: RegistroParseadoHolerite[] = [];
    const inconsistencias: InconsistenciaHoleriteDto[] = [];

    for (let i = 1; i < linhas.length; i++) {
      const numeroLinha = i + 1;
      const campos = dividirLinhaCsv(linhas[i] ?? '', separador);
      const cel = (nome: string): string | undefined => {
        const pos = idx(nome);
        return pos >= 0 ? campos[pos] : undefined;
      };
      const identificador = cel('identificador') ?? '';
      try {
        if (!identificador) throw new Error('Identificador ausente.');
        const salarioBase = numero(cel('salario_base'));
        if (salarioBase === null || salarioBase < 0) throw new Error('Salário base inválido.');

        const proventos = parseRubricas(cel('proventos'));
        const descontos = parseRubricas(cel('descontos'));
        const totalProventos =
          numero(cel('total_proventos')) ??
          (proventos.length > 0 ? proventos.reduce((acc, r) => acc + r.valor, 0) : salarioBase);
        const totalDescontos =
          numero(cel('total_descontos')) ??
          descontos.reduce((acc, r) => acc + r.valor, 0);
        const valorLiquido = numero(cel('valor_liquido')) ?? Math.round((totalProventos - totalDescontos) * 100) / 100;

        const dados = dadosHoleriteSchema.parse({
          matricula: cel('matricula') || null,
          nome_titular: cel('nome_titular') ?? '',
          salario_base: salarioBase,
          proventos,
          descontos,
          total_proventos: totalProventos,
          total_descontos: totalDescontos,
          valor_liquido: valorLiquido,
          observacoes: cel('observacoes') || null,
        });
        registros.push({ linha: numeroLinha, identificador, dados });
      } catch (erro) {
        inconsistencias.push({
          linha: numeroLinha,
          identificador: identificador || null,
          motivo: erro instanceof Error ? erro.message : 'Linha inválida.',
        });
      }
    }

    return { registros, inconsistencias };
  }
}

const PADRAO_XXE = /<!\s*(DOCTYPE|ENTITY)\b/i;

/**
 * Parser XML seguro (decisão 13.9): bloqueia explicitamente DTD e entidades externas (XXE)
 * antes de qualquer leitura de elementos.
 */
export class ParserHoleriteXml implements HoleriteParser {
  readonly formato = FormatoImportacaoHolerite.XML;

  parse(conteudo: string): ResultadoParseHolerite {
    if (PADRAO_XXE.test(conteudo)) {
      throw new ErroValidacao('XML com DTD ou entidades externas não é permitido.');
    }
    const blocos = [...conteudo.matchAll(/<holerite>([\s\S]*?)<\/holerite>/gi)];
    if (blocos.length === 0) {
      throw new ErroValidacao('Nenhum elemento <holerite> encontrado no XML.');
    }

    const extrairTag = (xml: string, tag: string): string | undefined => {
      const match = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(xml);
      return match?.[1]?.trim();
    };

    const registros: RegistroParseadoHolerite[] = [];
    const inconsistencias: InconsistenciaHoleriteDto[] = [];

    blocos.forEach((bloco, i) => {
      const linha = i + 1;
      const corpo = bloco[1] ?? '';
      const identificador = extrairTag(corpo, 'identificador') ?? '';
      try {
        if (!identificador) throw new Error('Identificador ausente.');
        const salarioBase = numero(extrairTag(corpo, 'salario_base'));
        if (salarioBase === null || salarioBase < 0) throw new Error('Salário base inválido.');
        const totalProventos = numero(extrairTag(corpo, 'total_proventos')) ?? salarioBase;
        const totalDescontos = numero(extrairTag(corpo, 'total_descontos')) ?? 0;
        const valorLiquido = numero(extrairTag(corpo, 'valor_liquido')) ?? Math.round((totalProventos - totalDescontos) * 100) / 100;

        const dados = dadosHoleriteSchema.parse({
          matricula: extrairTag(corpo, 'matricula') || null,
          nome_titular: extrairTag(corpo, 'nome_titular') ?? '',
          salario_base: salarioBase,
          proventos: [],
          descontos: [],
          total_proventos: totalProventos,
          total_descontos: totalDescontos,
          valor_liquido: valorLiquido,
          observacoes: extrairTag(corpo, 'observacoes') || null,
        });
        registros.push({ linha, identificador, dados });
      } catch (erro) {
        inconsistencias.push({
          linha,
          identificador: identificador || null,
          motivo: erro instanceof Error ? erro.message : 'Elemento XML inválido.',
        });
      }
    });

    return { registros, inconsistencias };
  }
}
