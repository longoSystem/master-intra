import { PerfilAcessoCodigo, SituacaoUsuario, type Id } from '@master-intra/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLIENTE_TESTE, criarAmbienteTeste, type AmbienteTeste } from '../../__testes__/memoria.js';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { lerCsv } from './importacaoCsv.js';
import type { ServicoUsuarios } from './servico.js';

const CPF_VALIDO = '52998224725';

describe('ServicoUsuarios', () => {
  let amb: AmbienteTeste;
  let servico: ServicoUsuarios;
  let empresa: Id;
  let admin: Id;
  let admin2: Id;

  const ator = (usuarioId: Id): UsuarioAutenticado => ({
    usuarioId,
    empresaId: empresa,
    sessaoId: 1,
    exigeTrocaSenha: false,
    ...amb.banco.autorizacao(empresa, usuarioId),
  });

  beforeEach(() => {
    amb = criarAmbienteTeste();
    servico = amb.servicos.usuarios;
    empresa = amb.banco.criarEmpresa('alfa');
    admin = amb.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
    admin2 = amb.banco.criarUsuario(empresa, 'admin2@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
  });

  it('cria usuário com CPF cifrado + hash, audita e devolve CPF limpo apenas a quem gerencia', async () => {
    const criado = await servico.criar(ator(admin), { nome: 'Carla Souza', email: 'carla@alfa.test', cpf: CPF_VALIDO }, CLIENTE_TESTE);
    const registro = amb.banco.usuario(criado.id);
    expect(registro.cpfCifrado).not.toBe(CPF_VALIDO);
    expect(registro.cpfHash).toMatch(/^[0-9a-f]{64}$/);
    expect(criado.cpf).toBe(CPF_VALIDO);
    expect(amb.auditoria.acoes()).toContain('USUARIO_CRIADO');

    const colaborador = amb.banco.criarUsuario(empresa, 'leitor@alfa.test', [PerfilAcessoCodigo.COLABORADOR]);
    expect((await servico.obter(ator(colaborador), criado.id)).cpf).toBeNull();
    await expect(servico.criar(ator(admin), { nome: 'Outra', email: 'carla@alfa.test' }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);
  });

  it('impede ciclo na hierarquia de superiores e registra movimentação', async () => {
    const chefe = amb.banco.criarUsuario(empresa, 'chefe@alfa.test');
    const sub = amb.banco.criarUsuario(empresa, 'sub@alfa.test', undefined, { superior_id: chefe });
    await expect(servico.atualizar(ator(admin), chefe, { superior_id: sub }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);
    await expect(servico.atualizar(ator(admin), chefe, { superior_id: chefe }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
    await servico.atualizar(ator(admin), sub, { superior_id: admin2 }, CLIENTE_TESTE);
    expect(await servico.movimentacoes(ator(admin), sub)).toHaveLength(1);
  });

  it('inativar revoga sessões e concessões de ficha; protege o último admin geral (RN-ADM-01)', async () => {
    const alvo = amb.banco.criarUsuario(empresa, 'alvo@alfa.test');
    amb.banco.sessoes.push({
      id: 9001, empresaId: empresa, usuarioId: alvo, familiaId: 'f', dispositivo: null, refreshHash: 'x',
      criadoEm: new Date(), ultimoUsoEm: new Date(), expiraEm: new Date('2030-01-01'), revogadaEm: null, motivo: null,
    });
    amb.banco.concessoesFicha.push({ empresaId: empresa, titularId: alvo, autorizadoId: admin });
    await servico.inativar(ator(admin), alvo, CLIENTE_TESTE);
    expect(amb.banco.usuario(alvo).situacao).toBe(SituacaoUsuario.INATIVO);
    expect(amb.banco.sessoes.find((s) => s.id === 9001)?.revogadaEm).toBeInstanceOf(Date);
    expect(amb.banco.concessoesFicha).toHaveLength(0);
    expect(amb.uow.chamadas.at(-1)?.opcoes?.escopoAmpliado).toEqual(['sessoes']);

    await expect(servico.inativar(ator(admin), admin, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);
    await servico.inativar(ator(admin), admin2, CLIENTE_TESTE);
    const terceiro = amb.banco.criarUsuario(empresa, 'gerente@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
    amb.banco.usuario(admin).situacao = SituacaoUsuario.INATIVO;
    await expect(servico.inativar(ator(admin), terceiro, CLIENTE_TESTE)).rejects.toThrow(/administrador geral/);
  });

  describe('importação CSV', () => {
    beforeEach(() => {
      for (let i = 0; i < 8; i++) amb.banco.criarUsuario(empresa, `p${i}@alfa.test`);
    });

    const csvSem = (ausentes: number) =>
      ['nome;email', 'Admin;admin@alfa.test', 'Admin Dois;admin2@alfa.test', 'Nova Pessoa;nova@alfa.test']
        .concat(Array.from({ length: 8 - ausentes }, (_, i) => `Pessoa;p${i}@alfa.test`))
        .join('\n');

    it('valida linhas e detecta duplicidades', () => {
      const { linhas, erros } = lerCsv('nome,email\nOk,ok@a.test\nX,nao-e-email');
      expect(linhas).toHaveLength(1);
      expect(erros[0]?.linha).toBe(3);
    });

    it('simula inclusões e inativações sem alterar dados', async () => {
      const sim = await servico.simularImportacao(ator(admin), { csv: csvSem(1), chave: 'EMAIL', inativar_ausentes: true });
      expect(sim.inclusoes).toHaveLength(1);
      expect(sim.inativacoes).toHaveLength(1);
      expect(sim.exige_segunda_aprovacao).toBe(false);
      expect(amb.banco.usuarios.some((u) => u.email === 'nova@alfa.test')).toBe(false);
    });

    it('inativar mais de 10% exige segunda aprovação de OUTRO administrador com o mesmo arquivo', async () => {
      const entrada = { csv: csvSem(3), chave: 'EMAIL' as const, inativar_ausentes: true };
      const pendente = await servico.aplicarImportacao(ator(admin), entrada, CLIENTE_TESTE);
      expect(pendente.status).toBe('AGUARDANDO_SEGUNDA_APROVACAO');
      if (pendente.status !== 'AGUARDANDO_SEGUNDA_APROVACAO') return;
      expect(amb.banco.usuarios.filter((u) => u.situacao === SituacaoUsuario.INATIVO)).toHaveLength(0);

      const aprovacao = { ...entrada, aprovacao_id: pendente.aprovacao_id };
      await expect(servico.aplicarImportacao(ator(admin), aprovacao, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroProibido);
      await expect(
        servico.aplicarImportacao(ator(admin2), { ...aprovacao, csv: csvSem(4) }, CLIENTE_TESTE),
      ).rejects.toBeInstanceOf(ErroConflito);
      const aplicada = await servico.aplicarImportacao(ator(admin2), aprovacao, CLIENTE_TESTE);
      expect(aplicada).toMatchObject({ status: 'APLICADA', incluidos: 1, inativados: 3 });
      expect(amb.banco.usuarios.filter((u) => u.situacao === SituacaoUsuario.INATIVO)).toHaveLength(3);
      expect(amb.auditoria.acoes()).toContain('IMPORTACAO_USUARIOS_APLICADA');
    });
  });
});
