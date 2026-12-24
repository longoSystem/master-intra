import { PerfilAcessoCodigo, TipoUnidade, type Id } from '@master-intra/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLIENTE_TESTE, criarAmbienteTeste, unidadeMatriz, type AmbienteTeste } from '../../__testes__/memoria.js';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { avaliarRegra } from './avaliadorRegra.js';

describe('ServicoEstrutura — unidades', () => {
  let amb: AmbienteTeste;
  let empresa: Id;
  let ator: UsuarioAutenticado;

  beforeEach(() => {
    amb = criarAmbienteTeste();
    empresa = amb.banco.criarEmpresa('alfa', 2);
    const admin = amb.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
    ator = { usuarioId: admin, empresaId: empresa, sessaoId: 1, exigeTrocaSenha: false, ...amb.banco.autorizacao(empresa, admin) };
  });

  it('cria matriz e filial; filial exige matriz ativa', async () => {
    const matriz = await amb.servicos.estrutura.criarUnidade(ator, { tipo: TipoUnidade.MATRIZ, nome: 'Sede' }, CLIENTE_TESTE);
    await expect(
      amb.servicos.estrutura.criarUnidade(ator, { tipo: TipoUnidade.FILIAL, nome: 'Filial sem matriz' }, CLIENTE_TESTE),
    ).rejects.toBeInstanceOf(ErroValidacao);
    const filial = await amb.servicos.estrutura.criarUnidade(ator, { tipo: TipoUnidade.FILIAL, matriz_id: matriz.id, nome: 'Filial Sul' }, CLIENTE_TESTE);
    expect(filial.matriz_id).toBe(matriz.id);
    expect(amb.auditoria.acoes()).toContain('UNIDADE_CRIADA');
  });

  it('retorna conflito ao exceder o limite de unidades ativas (inclusive ao reativar)', async () => {
    const sede = unidadeMatriz(amb.banco, empresa);
    const segunda = unidadeMatriz(amb.banco, empresa, 'Segunda');
    await expect(
      amb.servicos.estrutura.criarUnidade(ator, { tipo: TipoUnidade.MATRIZ, nome: 'Terceira' }, CLIENTE_TESTE),
    ).rejects.toThrow(ErroConflito);
    await amb.servicos.estrutura.definirAtivo(ator, 'unidades', segunda, false, CLIENTE_TESTE);
    await amb.servicos.estrutura.criarUnidade(ator, { tipo: TipoUnidade.MATRIZ, nome: 'Terceira' }, CLIENTE_TESTE);
    await expect(amb.servicos.estrutura.definirAtivo(ator, 'unidades', segunda, true, CLIENTE_TESTE)).rejects.toThrow(ErroConflito);
    expect(sede).toBeGreaterThan(0);
  });

  it('bloqueia exclusão com pessoas vinculadas e isola por empresa', async () => {
    const sede = unidadeMatriz(amb.banco, empresa);
    amb.banco.criarUsuario(empresa, 'lotado@alfa.test', undefined, { unidade_id: sede, unidadesAcesso: [sede] });
    await expect(amb.servicos.estrutura.excluir(ator, 'unidades', sede, CLIENTE_TESTE)).rejects.toThrow(/Inative em vez de excluir/);

    const outra = amb.banco.criarEmpresa('beta');
    const unidadeDeOutra = unidadeMatriz(amb.banco, outra);
    await expect(amb.servicos.estrutura.obterUnidade(ator, unidadeDeOutra)).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });
});

describe('avaliarRegra (segmentos por regra)', () => {
  const agora = new Date('2026-12-23T00:00:00.000Z');
  const pessoa = {
    id: 1,
    nome: 'Pessoa',
    email: 'p@alfa.test',
    unidadeId: 10,
    departamentoId: 20,
    cargoId: 30,
    admissao: new Date('2026-12-01T00:00:00.000Z'),
    perfilIds: [5],
  };

  it('aplica E entre condições e OU entre os ids de cada condição', () => {
    expect(avaliarRegra({ condicoes: [{ campo: 'UNIDADE', ids: [10, 11] }, { campo: 'CARGO', ids: [30] }] }, pessoa, agora)).toBe(true);
    expect(avaliarRegra({ condicoes: [{ campo: 'UNIDADE', ids: [10] }, { campo: 'DEPARTAMENTO', ids: [99] }] }, pessoa, agora)).toBe(false);
  });

  it('avalia admissão por período relativo', () => {
    expect(avaliarRegra({ condicoes: [{ campo: 'ADMISSAO', ultimos_dias: 30 }] }, pessoa, agora)).toBe(true);
    expect(avaliarRegra({ condicoes: [{ campo: 'ADMISSAO', ultimos_dias: 7 }] }, pessoa, agora)).toBe(false);
  });
});
