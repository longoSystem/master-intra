import { describe, expect, it } from 'vitest';
import { compararTextos, corpoDaVersao, situacaoVencimento } from './regras.js';

describe('Regras da base de conhecimento', () => {
  it('RF-BAS-16: o dia do vencimento ainda vale; o aviso começa 30 dias antes', () => {
    const agora = new Date('2026-12-23T12:00:00.000Z');
    expect(situacaoVencimento(null, agora)).toBe('SEM_VENCIMENTO');
    expect(situacaoVencimento('2026-12-22', agora)).toBe('VENCIDO');
    expect(situacaoVencimento('2026-12-23', agora)).toBe('A_VENCER');
    expect(situacaoVencimento('2027-01-22', agora)).toBe('A_VENCER');
    expect(situacaoVencimento('2027-01-23', agora)).toBe('VIGENTE');
  });

  it('RF-BAS-17: compara linha a linha, preservando o que não mudou', () => {
    expect(compararTextos('<p>um</p><p>dois</p><p>três</p>', '<p>um</p><p>2</p><p>três</p><p>quatro</p>')).toEqual([
      { tipo: 'IGUAL', texto: 'um' },
      { tipo: 'REMOVIDO', texto: 'dois' },
      { tipo: 'ADICIONADO', texto: '2' },
      { tipo: 'IGUAL', texto: 'três' },
      { tipo: 'ADICIONADO', texto: 'quatro' },
    ]);
    expect(compararTextos(null, null)).toEqual([]);
  });

  it('a versão do manual reúne descrição, tópicos e nomes de arquivos escapados', () => {
    const arquivo = { id: 1, nome: '<b>.pdf', tipoMime: 'application/pdf', tamanhoBytes: 1 };
    expect(corpoDaVersao('<p>a</p>', [{ titulo: 'T & U', corpoHtml: null, arquivos: [arquivo] }])).toBe('<p>a</p><h2>T &amp; U</h2><ul><li>&lt;b&gt;.pdf</li></ul>');
  });
});
