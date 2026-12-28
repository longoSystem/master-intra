import { describe, expect, it } from 'vitest';
import {
  AcaoPermissao,
  EscopoPermissao,
  FormatoImportacaoHolerite,
  ModuloCodigo,
  PerfilAcessoCodigo,
} from '@master-intra/contratos';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { criarAmbienteTeste } from '../../__testes__/memoria.js';
import { ParserHoleriteCsv, ParserHoleriteXml } from './parsers.js';

describe('ServicoHolerites — regras de negócio e segurança', () => {
  it('Parser CSV processa linhas válidas e isola inconsistências', () => {
    const parser = new ParserHoleriteCsv();
    const csv = [
      'identificador;matricula;nome_titular;salario_base;proventos;descontos',
      'ana@alfa.test;001;Ana Lima;5000.00;001:Salario:5000.00;101:INSS:500.00',
      'sem-salario@alfa.test;002;Sem Salario;abc;;',
    ].join('\n');

    const res = parser.parse(csv);
    expect(res.registros).toHaveLength(1);
    expect(res.registros[0]?.dados.valor_liquido).toBe(4500);
    expect(res.inconsistencias).toHaveLength(1);
    expect(res.inconsistencias[0]?.linha).toBe(3);
  });

  it('Parser XML bloqueia DTD e entidades externas (XXE)', () => {
    const parser = new ParserHoleriteXml();
    const xxe = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><holerites><holerite><identificador>&xxe;</identificador></holerite></holerites>`;
    expect(() => parser.parse(xxe)).toThrow(ErroValidacao);
  });

  it('Reimportação cria nova versão preservando a anterior e exige reautenticação após 15 minutos', async () => {
    const amb = criarAmbienteTeste();
    const emp = amb.banco.criarEmpresa('alfa');
    const rhId = amb.banco.criarUsuario(emp, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH], { nome: 'RH' });
    const anaId = amb.banco.criarUsuario(emp, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { nome: 'Ana', matricula: 'M001' });

    const atorRh = {
      usuarioId: rhId,
      empresaId: emp,
      sessaoId: 1,
      perfis: [{ perfilId: 1, codigo: PerfilAcessoCodigo.RH, nome: 'RH', modulo: null }],
      permissoes: [{ modulo: ModuloCodigo.HOL, recurso: 'GERAL', acao: AcaoPermissao.GERENCIAR, escopo: EscopoPermissao.TODOS }],
      exigeTrocaSenha: false,
    };

    const meta = { idRequisicao: 'req-1', ipHash: null };
    const tipos = await amb.servicos.fase3Pessoas.holerites.listarTipos(atorRh);
    const tipoId = tipos[0]!.id;

    // Importação v1
    const imp1 = await amb.servicos.fase3Pessoas.holerites.importar(
      atorRh,
      {
        tipo_holerite_id: tipoId,
        competencia: '2026-11',
        formato: FormatoImportacaoHolerite.CSV,
        conteudo: 'identificador;nome_titular;salario_base\nana@alfa.test;Ana;4000.00',
      },
      meta,
    );
    await amb.servicos.fase3Pessoas.holerites.publicarImportacao(atorRh, imp1.id, meta);

    // Reimportação v2
    const imp2 = await amb.servicos.fase3Pessoas.holerites.importar(
      atorRh,
      {
        tipo_holerite_id: tipoId,
        competencia: '2026-11',
        formato: FormatoImportacaoHolerite.CSV,
        conteudo: 'identificador;nome_titular;salario_base\nana@alfa.test;Ana;4200.00',
      },
      meta,
    );
    await amb.servicos.fase3Pessoas.holerites.publicarImportacao(atorRh, imp2.id, meta);

    const registrosAna = amb.fase3Pessoas.holerites.filter((h) => h.item.usuarioId === anaId).map((h) => h.item);
    expect(registrosAna).toHaveLength(2);
    expect(registrosAna[0]?.versao).toBe(1);
    expect(registrosAna[0]?.substituidoPorId).toBe(registrosAna[1]?.id);
    expect(registrosAna[1]?.versao).toBe(2);
    expect(registrosAna[1]?.substituidoPorId).toBeNull();
    // Dados em repouso passam pela porta de cifra (AES-256-GCM em produção; prefixo cifrado: no fake de teste)
    expect(registrosAna[1]?.dadosCifrados.toString('utf8')).toMatch(/^cifrado:/);

    // Login de Ana com mais de 15 minutos exige reautenticação (RN-HOL-02)
    const loginAna = await amb.servicos.auth.login(
      { empresa: 'alfa', email: 'ana@alfa.test', senha: 'Horizonte-Azul-2026!' },
      { idRequisicao: 'req-l', ipHash: null, dispositivo: 'vitest' },
    );
    if (loginAna.etapa !== 'AUTENTICADO') throw new Error(`Login inesperado: ${loginAna.etapa}`);
    const atorAna = await amb.servicos.auth.autenticar(loginAna.resposta.access_token);

    // Simula login realizado há 20 minutos (exige reautenticação — RN-HOL-02)
    const sessaoAna = amb.banco.sessoes.find((s) => s.id === atorAna.sessaoId);
    if (!sessaoAna) throw new Error('Sessão não encontrada');
    sessaoAna.criadoEm = new Date(amb.relogio.agora().getTime() - 20 * 60_000);
    await expect(
      amb.servicos.fase3Pessoas.holerites.obterHolerite(atorAna, registrosAna[1]!.id, undefined, meta),
    ).rejects.toBeInstanceOf(ErroProibido);

    const reauth = await amb.servicos.fase3Pessoas.holerites.reautenticar(atorAna, 'Horizonte-Azul-2026!', meta);
    const detalhe = await amb.servicos.fase3Pessoas.holerites.obterHolerite(
      atorAna,
      registrosAna[1]!.id,
      reauth.token_reautenticacao,
      meta,
    );
    expect(detalhe.dados.salario_base).toBe(4200);
    expect(detalhe.versao).toBe(2);
  });

  it('CA-07: Administrador geral é bloqueado mesmo se tentar acessar holerite de colaborador', async () => {
    const amb = criarAmbienteTeste();
    const emp = amb.banco.criarEmpresa('alfa');
    const rhId = amb.banco.criarUsuario(emp, 'rh@alfa.test', [PerfilAcessoCodigo.RH], { nome: 'RH' });
    const admId = amb.banco.criarUsuario(emp, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Admin' });
    const anaId = amb.banco.criarUsuario(emp, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { nome: 'Ana' });

    const atorRh = {
      usuarioId: rhId,
      empresaId: emp,
      sessaoId: 1,
      perfis: [{ perfilId: 1, codigo: PerfilAcessoCodigo.RH, nome: 'RH', modulo: null }],
      permissoes: [{ modulo: ModuloCodigo.HOL, recurso: 'GERAL', acao: AcaoPermissao.GERENCIAR, escopo: EscopoPermissao.TODOS }],
      exigeTrocaSenha: false,
    };
    const atorAdm = {
      usuarioId: admId,
      empresaId: emp,
      sessaoId: 2,
      perfis: [{ perfilId: 2, codigo: PerfilAcessoCodigo.ADMIN_GERAL, nome: 'Admin', modulo: null }],
      permissoes: [],
      exigeTrocaSenha: false,
    };

    const meta = { idRequisicao: 'req-2', ipHash: null };
    const tipos = await amb.servicos.fase3Pessoas.holerites.listarTipos(atorRh);
    const imp = await amb.servicos.fase3Pessoas.holerites.importar(
      atorRh,
      {
        tipo_holerite_id: tipos[0]!.id,
        competencia: '2026-11',
        formato: FormatoImportacaoHolerite.CSV,
        conteudo: 'identificador;nome_titular;salario_base\nana@alfa.test;Ana;3500.00',
      },
      meta,
    );
    await amb.servicos.fase3Pessoas.holerites.publicarImportacao(atorRh, imp.id, meta);
    const holeriteId = amb.fase3Pessoas.holerites.find((h) => h.item.usuarioId === anaId)!.item.id;

    await expect(
      amb.servicos.fase3Pessoas.holerites.obterHolerite(atorAdm, holeriteId, undefined, meta),
    ).rejects.toBeInstanceOf(ErroNaoEncontrado);
    expect(amb.auditoria.registros.some((r) => r.acao === 'holerite.acesso_negado' && r.atorId === admId)).toBe(true);
  });
});
