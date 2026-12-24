import { describe, expect, it, vi } from 'vitest';
import type { DepartamentoDto, ResultadoImportacao, SimulacaoImportacao } from '@master-intra/contratos';
import { rascunhoVazio, validarRascunho } from '@/composables/useFormularioCurriculo';
import { useImportacaoCsv, type DependenciasImportacao } from '@/composables/useImportacaoCsv';
import { secoesPermitidas } from '@/composables/useSecoesAdmin';
import { formatarDataCivil } from '@/utils/formatacao';
import { gerarPdfTexto } from '@/utils/pdfSimples';
import { idsDescendentes, montarLinhasArvore } from '@/visoes/estrutura/arvoreDepartamentos';
import { deRegra, novaCondicao, paraRegra } from '@/visoes/estrutura/regraSegmento';

const OBRIGATORIO = 'Campo obrigatório';

describe('currículo (RF-PER-10)', () => {
  it('exige nome e data no curso e aceita certificado anexo', () => {
    const vazio = validarRascunho(rascunhoVazio('CURSO_PALESTRA'), OBRIGATORIO);
    expect(vazio.ok).toBe(false);
    if (!vazio.ok) {
      expect(vazio.erros['nome']).toBe(OBRIGATORIO);
      expect(vazio.erros['data']).toBeDefined();
    }
    const ok = validarRascunho({ ...rascunhoVazio('CURSO_PALESTRA'), nome: 'Oficina de acessibilidade', data: '2026-03-10', certificado_anexo_id: 12 }, OBRIGATORIO);
    expect(ok.ok).toBe(true);
    if (ok.ok && ok.dados.tipo === 'CURSO_PALESTRA') expect(ok.dados.certificado_anexo_id).toBe(12);
  });

  it('rejeita experiência sem empresa', () => {
    const r = validarRascunho({ ...rascunhoVazio('EXPERIENCIA'), cargo: 'Analista', admissao: '2020-01-01' }, OBRIGATORIO);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros['empresa']).toBe(OBRIGATORIO);
  });
});

describe('importação CSV (RF-ADM-02/03)', () => {
  const simulacao: SimulacaoImportacao = {
    inclusoes: [{ linha: 2, email: 'ana@exemplo.test', nome: 'Ana Exemplo', campos_alterados: [] }],
    alteracoes: [{ linha: 3, email: 'bruno@exemplo.test', nome: 'Bruno Exemplo', campos_alterados: ['cargo_id'] }],
    inativacoes: [{ id: 9, nome: 'Carla Exemplo', email: 'carla@exemplo.test' }],
    erros: [],
    total_usuarios_ativos: 40,
    exige_segunda_aprovacao: false,
  };
  const aplicada: ResultadoImportacao = { status: 'APLICADA', incluidos: 1, alterados: 1, inativados: 1 };

  function montar(sim: SimulacaoImportacao) {
    const simular = vi.fn<DependenciasImportacao['simular']>().mockResolvedValue(sim);
    const aplicar = vi.fn<DependenciasImportacao['aplicar']>().mockResolvedValue(aplicada);
    return { imp: useImportacaoCsv({ simular, aplicar }), simular, aplicar };
  }

  it('simula antes de aplicar e mostra inclusões, alterações e inativações', async () => {
    const { imp, aplicar } = montar(simulacao);
    await imp.simular('sem arquivo');
    expect(imp.erro.value).toBe('sem arquivo');
    imp.csv.value = 'email;nome\nana@exemplo.test;Ana';
    await imp.simular('sem arquivo');
    expect(imp.passo.value).toBe('simulacao');
    expect(imp.simulacao.value?.inclusoes).toHaveLength(1);
    expect(imp.simulacao.value?.alteracoes).toHaveLength(1);
    expect(imp.simulacao.value?.inativacoes).toHaveLength(1);
    expect(imp.totalMudancas.value).toBe(3);
    expect(aplicar).not.toHaveBeenCalled();
    await imp.aplicar();
    expect(imp.passo.value).toBe('resultado');
  });

  it('bloqueia aplicação com erros de linha ou código de aprovação inválido', async () => {
    const { imp, aplicar } = montar({ ...simulacao, erros: [{ linha: 4, mensagens: ['E-mail inválido'] }] });
    imp.csv.value = 'x';
    await imp.simular('sem arquivo');
    expect(imp.podeAplicar.value).toBe(false);
    await imp.aplicar();
    expect(aplicar).not.toHaveBeenCalled();
    imp.codigoAprovacao.value = 'nao-e-uuid';
    expect(imp.codigoValido.value).toBe(false);
  });
});

describe('seções do admin por permissão', () => {
  it('VISUALIZAR vê só usuários; GERENCIAR vê tudo; sem ADM nada', () => {
    expect(secoesPermitidas((m, a) => m === 'ADM' && a === 'VISUALIZAR')).toEqual(['usuarios']);
    expect(secoesPermitidas((m, a) => m === 'ADM' && a === 'GERENCIAR')).toHaveLength(8);
    expect(secoesPermitidas(() => false)).toEqual([]);
  });
});

describe('árvore de departamentos (RF-EST-02)', () => {
  const dep = (id: number, nome: string, superior_id: number | null): DepartamentoDto => ({
    id,
    nome,
    sigla: null,
    superior_id,
    responsavel_id: null,
    ativo: true,
    criado_em: '2026-01-01T00:00:00.000Z',
  });
  const deps = [dep(1, 'Diretoria', null), dep(2, 'Tecnologia', 1), dep(3, 'Infraestrutura', 2), dep(4, 'Financeiro', null)];

  it('mostra só raízes recolhidas e expande sob demanda', () => {
    expect(montarLinhasArvore(deps, new Set()).map((l) => l.departamento.id)).toEqual([1, 4]);
    expect(montarLinhasArvore(deps, new Set([1])).map((l) => [l.departamento.id, l.nivel])).toEqual([[1, 0], [2, 1], [4, 0]]);
  });

  it('busca revela ancestrais e ignora acentos', () => {
    expect(montarLinhasArvore(deps, new Set(), 'infraestrutura').map((l) => l.departamento.id)).toEqual([1, 2, 3]);
  });

  it('impede escolher a si mesmo ou descendente como superior', () => {
    expect([...idsDescendentes(deps, 1)].sort()).toEqual([1, 2, 3]);
  });
});

describe('regra de segmento (RF-EST-06)', () => {
  it('só converte quando todos os critérios estão completos', () => {
    expect(paraRegra([novaCondicao('UNIDADE')])).toBeNull();
    expect(paraRegra([novaCondicao('ADMISSAO')])).toBeNull();
    const regra = paraRegra([{ ...novaCondicao('CARGO'), ids: [3, 5] }, { ...novaCondicao('ADMISSAO'), ultimos_dias: 30 }]);
    expect(regra?.condicoes).toEqual([{ campo: 'CARGO', ids: [3, 5] }, { campo: 'ADMISSAO', ultimos_dias: 30 }]);
    expect(deRegra(regra)).toHaveLength(2);
  });
});

describe('utilitários da Wave 09', () => {
  it('formata data civil sem fuso', () => {
    expect(formatarDataCivil('2026-12-23')).toBe('23/12/2026');
    expect(formatarDataCivil(null)).toBe('');
  });

  it('gera PDF válido', async () => {
    const pdf = gerarPdfTexto([{ texto: 'Quadro organizacional', negrito: true }, { texto: 'Pessoa Exemplo', recuo: 12 }], 'Quadro');
    expect(pdf.type).toBe('application/pdf');
    const texto = await new Promise<string>((resolver) => {
      const leitor = new FileReader();
      leitor.onload = () => resolver(String(leitor.result));
      leitor.readAsText(pdf);
    });
    expect(texto.startsWith('%PDF-')).toBe(true);
  });
});
