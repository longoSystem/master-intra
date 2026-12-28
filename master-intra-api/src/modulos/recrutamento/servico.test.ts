import { describe, expect, it } from 'vitest';
import {
  AcaoPermissao,
  EscopoPermissao,
  ModuloCodigo,
  PerfilAcessoCodigo,
  StatusVaga,
  TipoDivulgacaoVaga,
} from '@master-intra/contratos';
import { criarAmbienteTeste } from '../../__testes__/memoria.js';

describe('ServicoRecrutamento — sigilo e retenção LGPD', () => {
  it('Candidatura interna é sigilosa para o gestor atual até a etapa definida pelo RH (RN-REC-01)', async () => {
    const amb = criarAmbienteTeste();
    const emp = amb.banco.criarEmpresa('alfa');
    const rhId = amb.banco.criarUsuario(emp, 'rh@alfa.test', [PerfilAcessoCodigo.RH], { nome: 'RH' });
    const gestorAtualId = amb.banco.criarUsuario(emp, 'gestor@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.GESTOR], { nome: 'Gestor Atual' });
    const anaId = amb.banco.criarUsuario(emp, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { nome: 'Ana', superior_id: gestorAtualId });

    const atorRh = {
      usuarioId: rhId,
      empresaId: emp,
      sessaoId: 1,
      perfis: [{ perfilId: 1, codigo: PerfilAcessoCodigo.RH, nome: 'RH', modulo: null }],
      permissoes: [{ modulo: ModuloCodigo.REC, recurso: 'GERAL', acao: AcaoPermissao.GERENCIAR, escopo: EscopoPermissao.TODOS }],
      exigeTrocaSenha: false,
    };
    const atorGestor = {
      usuarioId: gestorAtualId,
      empresaId: emp,
      sessaoId: 2,
      perfis: [{ perfilId: 2, codigo: PerfilAcessoCodigo.GESTOR, nome: 'Gestor', modulo: null }],
      permissoes: [{ modulo: ModuloCodigo.REC, recurso: 'GERAL', acao: AcaoPermissao.VISUALIZAR, escopo: EscopoPermissao.TODOS }],
      exigeTrocaSenha: false,
    };
    const atorAna = {
      usuarioId: anaId,
      empresaId: emp,
      sessaoId: 3,
      perfis: [{ perfilId: 3, codigo: PerfilAcessoCodigo.COLABORADOR, nome: 'Colab', modulo: null }],
      permissoes: [],
      exigeTrocaSenha: false,
    };

    const meta = { idRequisicao: 'req-rec', ipHash: null };
    const rec = amb.servicos.fase3Pessoas.recrutamento;

    const vaga = await rec.criarVaga(
      atorRh,
      {
        titulo: 'Analista Sênior',
        descricao_html: '<p>Vaga interna</p>',
        tipo_divulgacao: TipoDivulgacaoVaga.INTERNA,
        etapa_visivel_gestor_ordem: 2,
        etapas: [
          { nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: true },
          { nome: 'Entrevista Gestor', ordem: 2, sigilosa_gestor_atual: false },
        ],
      },
      meta,
    );
    await rec.atualizarVaga(atorRh, vaga.id, { status: StatusVaga.ABERTA }, meta);

    const cand = await rec.candidatarInternamente(atorAna, vaga.id, meta);
    expect(cand.sigilosa).toBe(true);

    // Gestor atual de Ana não vê a candidatura na etapa 1
    const listaGestor1 = await rec.listarCandidaturasDaVaga(atorGestor, vaga.id, { pagina: 1, por_pagina: 20 });
    expect(listaGestor1.itens).toHaveLength(0);

    // RH vê normalmente
    const listaRh = await rec.listarCandidaturasDaVaga(atorRh, vaga.id, { pagina: 1, por_pagina: 20 });
    expect(listaRh.itens).toHaveLength(1);

    // RH move para etapa 2 (não sigilosa)
    const etapa2 = vaga.etapas.find((e) => e.ordem === 2)!;
    const movida = await rec.moverEtapaCandidatura(atorRh, cand.id, { etapa_id: etapa2.id }, meta);
    expect(movida.sigilosa).toBe(false);

    // Agora o gestor atual passa a enxergar
    const listaGestor2 = await rec.listarCandidaturasDaVaga(atorGestor, vaga.id, { pagina: 1, por_pagina: 20 });
    expect(listaGestor2.itens).toHaveLength(1);
  });

  it('Currículo externo é eliminado após 12 meses, salvo renovação (RN-REC-02)', async () => {
    const amb = criarAmbienteTeste();
    const emp = amb.banco.criarEmpresa('alfa');
    const rhId = amb.banco.criarUsuario(emp, 'rh@alfa.test', [PerfilAcessoCodigo.RH], { nome: 'RH' });
    const atorRh = {
      usuarioId: rhId,
      empresaId: emp,
      sessaoId: 1,
      perfis: [{ perfilId: 1, codigo: PerfilAcessoCodigo.RH, nome: 'RH', modulo: null }],
      permissoes: [{ modulo: ModuloCodigo.REC, recurso: 'GERAL', acao: AcaoPermissao.GERENCIAR, escopo: EscopoPermissao.TODOS }],
      exigeTrocaSenha: false,
    };

    const meta = { idRequisicao: 'req-lgpd', ipHash: null };
    const rec = amb.servicos.fase3Pessoas.recrutamento;

    const c1 = await rec.cadastrarCandidatoExterno(
      atorRh,
      { nome: 'Candidato Um', email: 'um@externo.test', aceite_privacidade: true },
      meta,
    );
    const c2 = await rec.cadastrarCandidatoExterno(
      atorRh,
      { nome: 'Candidato Dois', email: 'dois@externo.test', aceite_privacidade: true },
      meta,
    );

    // Avança 6 meses e renova apenas c2
    amb.relogio.avancarMinutos(185 * 1440);
    await rec.renovarPrivacidadeCandidato(atorRh, c2.id, meta);

    // Avança mais 7 meses (13 meses desde o cadastro inicial)
    amb.relogio.avancarMinutos(210 * 1440);
    const removidos = await amb.uow.executar(emp, (ctx) => rec.descartarCandidatosExpirados(ctx, amb.relogio.agora()));
    expect(removidos).toBe(1);

    const restantes = await rec.listarCandidatos(atorRh, { pagina: 1, por_pagina: 20 });
    expect(restantes.itens.map((c) => c.id)).toEqual([c2.id]);
    expect(restantes.itens.some((c) => c.id === c1.id)).toBe(false);
  });
});
