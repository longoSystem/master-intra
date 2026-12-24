import { AcaoPermissao, ModuloCodigo, PerfilAcessoCodigo, type Id } from '@master-intra/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import { BancoMemoria, RelacoesMemoria } from '../../__testes__/memoria.js';
import { RECURSO_FICHA_MEDICA, VerificadorPermissao, type SujeitoPermissao } from './verificadorPermissao.js';

describe('VerificadorPermissao (matriz 3.3)', () => {
  let banco: BancoMemoria;
  let verificador: VerificadorPermissao;
  let empresa: Id;
  let gestor: Id;
  let liderado: Id;
  let colega: Id;
  let admin: Id;

  const sujeito = (usuarioId: Id): SujeitoPermissao => ({ usuarioId, empresaId: empresa, ...banco.autorizacao(empresa, usuarioId) });

  beforeEach(() => {
    banco = new BancoMemoria();
    verificador = new VerificadorPermissao(new RelacoesMemoria(banco));
    empresa = banco.criarEmpresa('alfa');
    gestor = banco.criarUsuario(empresa, 'gestor@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.GESTOR]);
    liderado = banco.criarUsuario(empresa, 'liderado@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { superior_id: gestor });
    colega = banco.criarUsuario(empresa, 'colega@alfa.test');
    admin = banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL]);
  });

  it('ficha médica: só o titular ou quem possui concessão (nem o admin geral)', async () => {
    const ficha = (dono: Id) => ({ nome: RECURSO_FICHA_MEDICA, donoId: dono });
    expect(await verificador.pode(sujeito(liderado), ModuloCodigo.PER, AcaoPermissao.VISUALIZAR, ficha(liderado))).toBe(true);
    expect(await verificador.pode(sujeito(admin), ModuloCodigo.PER, AcaoPermissao.VISUALIZAR, ficha(liderado))).toBe(false);
    expect(await verificador.pode(sujeito(gestor), ModuloCodigo.PER, AcaoPermissao.VISUALIZAR, ficha(liderado))).toBe(false);
    expect(verificador.podeNoModulo(sujeito(admin), ModuloCodigo.PER, AcaoPermissao.GERENCIAR, RECURSO_FICHA_MEDICA)).toBe(false);

    banco.concessoesFicha.push({ empresaId: empresa, titularId: liderado, autorizadoId: colega });
    expect(await verificador.pode(sujeito(colega), ModuloCodigo.PER, AcaoPermissao.VISUALIZAR, ficha(liderado))).toBe(true);
  });

  it('holerite: admin geral não acessa; colaborador vê apenas os próprios', async () => {
    expect(verificador.podeNoModulo(sujeito(admin), ModuloCodigo.HOL, AcaoPermissao.GERENCIAR)).toBe(false);
    expect(await verificador.pode(sujeito(admin), ModuloCodigo.HOL, AcaoPermissao.VISUALIZAR, { donoId: liderado })).toBe(false);
    expect(await verificador.pode(sujeito(liderado), ModuloCodigo.HOL, AcaoPermissao.VISUALIZAR, { donoId: liderado })).toBe(true);
    expect(await verificador.pode(sujeito(liderado), ModuloCodigo.HOL, AcaoPermissao.VISUALIZAR, { donoId: colega })).toBe(false);
    // "P" sem objeto não escala para visualizar o módulo inteiro
    expect(verificador.podeNoModulo(sujeito(liderado), ModuloCodigo.HOL, AcaoPermissao.VISUALIZAR)).toBe(false);
  });

  it('escopo EQUIPE cobre subordinados (recursivo) e não colegas', async () => {
    const neto = banco.criarUsuario(empresa, 'neto@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { superior_id: liderado });
    const pode = (alvo: Id) => verificador.pode(sujeito(gestor), ModuloCodigo.ADM, AcaoPermissao.VISUALIZAR, { nome: 'USUARIOS', donoId: alvo });
    expect(await pode(liderado)).toBe(true);
    expect(await pode(neto)).toBe(true);
    expect(await pode(colega)).toBe(false);
  });

  it('ADMIN_MODULO gerencia apenas o módulo administrado', () => {
    banco.atribuir(empresa, colega, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.EST);
    expect(verificador.podeNoModulo(sujeito(colega), ModuloCodigo.EST, AcaoPermissao.GERENCIAR)).toBe(true);
    expect(verificador.podeNoModulo(sujeito(colega), ModuloCodigo.ADM, AcaoPermissao.GERENCIAR, 'USUARIOS')).toBe(false);
  });
});
