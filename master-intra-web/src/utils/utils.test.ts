import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { formatarContador, formatarRelativo, iniciais, mascarar, somenteDigitos } from '@/utils/formatacao';
import { CONTRASTE_MINIMO, hexParaRgb, razaoContraste, variaveisTema } from '@/utils/tema';
import { empresaDoSubdominio, lerCodigoLembrado } from '@/utils/empresa';
import { avaliarSenha, usePoliticaSenha } from '@/composables/usePoliticaSenha';

describe('formatacao', () => {
  it('limita contadores em 99+ (RN-INI-02)', () => {
    expect(formatarContador(0)).toBe('0');
    expect(formatarContador(7)).toBe('7');
    expect(formatarContador(99)).toBe('99');
    expect(formatarContador(100)).toBe('99+');
  });

  it('aplica máscaras só na tela e extrai dígitos', () => {
    expect(mascarar('12345678901', 'CPF')).toBe('123.456.789-01');
    expect(somenteDigitos('(11) 98765-4321')).toBe('11987654321');
  });

  it('gera iniciais e tempo relativo', () => {
    expect(iniciais('Maria Clara Souza')).toBe('MS');
    expect(iniciais('  ')).toBe('?');
    const agora = new Date('2026-01-10T12:00:00Z');
    expect(formatarRelativo('2026-01-10T11:55:00Z', agora)).toContain('5');
  });
});

describe('tema', () => {
  it('corrige cor primária sem contraste AA com o branco', () => {
    const vars = variaveisTema({ corPrimaria: '#FFE066', corDestaque: '#0D9488' });
    const [r, g, b] = (vars['--cor-primaria'] ?? '').split(' ').map(Number) as [number, number, number];
    expect(razaoContraste({ r, g, b }, { r: 255, g: 255, b: 255 })).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
  });

  it('rejeita hexadecimal inválido', () => {
    expect(hexParaRgb('zzz')).toBeNull();
    expect(hexParaRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
  });
});

describe('empresa', () => {
  it('lê o código pelo subdomínio, ignorando IP e localhost', () => {
    expect(empresaDoSubdominio('alfa.intranet.com.br')).toBe('alfa');
    expect(empresaDoSubdominio('www.intranet.com.br')).toBeNull();
    expect(empresaDoSubdominio('localhost')).toBeNull();
    expect(empresaDoSubdominio('192.168.0.1')).toBeNull();
  });

  it('só aceita código lembrado válido', () => {
    expect(lerCodigoLembrado({ getItem: () => 'empresa-demo' })).toBe('empresa-demo');
    expect(lerCodigoLembrado({ getItem: () => null })).toBeNull();
  });
});

describe('política de senha', () => {
  it('exige ao menos 12 caracteres', () => {
    expect(avaliarSenha('Curta1!').valida).toBe(false);
    expect(avaliarSenha('umasenhalonga').valida).toBe(true);
  });

  it('é reativa via composable', () => {
    const senha = ref('');
    const { avaliacao } = usePoliticaSenha(senha);
    expect(avaliacao.value.nivel).toBe(0);
    senha.value = 'Senha-Forte-2026!';
    expect(avaliacao.value.valida).toBe(true);
    expect(avaliacao.value.nivel).toBeGreaterThanOrEqual(3);
  });
});
