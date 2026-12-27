import {
  PerfilAcessoCodigo,
  StatusExecucaoAutomacao,
  TipoAutomacaoPublicacao,
} from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, DEP_A, PUBLICO, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';

describe('rotas e regras de campanhas automáticas (CPA)', () => {
  let c: CenarioRotas;
  let com: Cliente;
  let ana: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    [com, ana] = [await c.entrar('com'), await c.entrar('ana')];
  });

  afterEach(() => c.app.close());

  it('RF-CPA-01..07 + RN-CPA-01/02: cria automação, pré-visualiza, bloqueia rebaixamento e garante idempotência', async () => {
    // Cria automação de mudança de função
    const aut = await com('POST', '/campanhas/automacoes', {
      tipo: TipoAutomacaoPublicacao.MUDANCA_FUNCAO,
      nome: 'Promoção',
      regra: PUBLICO,
      horario_minutos: 480,
      marcos_anos: [],
      modelo_titulo: 'Parabéns {{nome}}!',
      modelo_html: '<p>Novo cargo: {{cargo}}</p>',
    });
    expect(aut.statusCode, aut.body).toBe(201);
    const autId = aut.json<{ id: number }>().id;

    // Pré-visualização (RF-CPA-07)
    const previa = await com('POST', `/campanhas/automacoes/${autId}/previa`, { usuario_id: c.ids.ana });
    expect(previa.statusCode, previa.body).toBe(200);
    expect(previa.json<{ titulo: string }>().titulo).toContain('Ana Lima');

    // RN-CPA-01: rebaixamento (nível anterior maior que o novo) nunca gera publicação
    c.amb.pessoas.mudancas.push({
      id: 1,
      empresaId: c.empresa,
      usuarioId: c.ids.ana,
      dia: '2026-12-23',
      cargo: { id: 10, nome: 'Assistente', nivel: '1' },
      anterior: { id: 11, nome: 'Coordenador', nivel: '3' },
    });
    // Promoção válida para Bia (cargo atual da pessoa deve bater com a movimentação)
    const biaUser = c.amb.banco.usuarios.find((u) => u.id === c.ids.bia);
    if (biaUser) biaUser.cargo_id = 12;
    c.amb.pessoas.mudancas.push({
      id: 2,
      empresaId: c.empresa,
      usuarioId: c.ids.bia,
      dia: '2026-12-23',
      cargo: { id: 12, nome: 'Analista Sênior', nivel: '4' },
      anterior: { id: 13, nome: 'Analista Pleno', nivel: '2' },
    });

    await c.amb.uow.executar(c.empresa, (ctx) =>
      c.amb.servicos.fase2Pessoas.campanhas.rotina(ctx, new Date('2026-12-23T15:00:00.000Z')),
    );

    const execs1 = await com('GET', '/campanhas/execucoes');
    expect(execs1.statusCode).toBe(200);
    const itens1 = execs1.json<{ itens: Array<{ usuario: { id: number } | null; status: string; motivo: string | null }> }>().itens;
    // Apenas Bia foi publicada (Ana foi bloqueada por RN-CPA-01)
    expect(itens1.filter((e) => e.status === StatusExecucaoAutomacao.PUBLICADA), JSON.stringify(itens1)).toHaveLength(1);
    expect(itens1.find((e) => e.status === StatusExecucaoAutomacao.PUBLICADA)?.usuario?.id).toBe(c.ids.bia);

    // RN-CPA-02: rodar novamente no mesmo período não duplica
    await c.amb.uow.executar(c.empresa, (ctx) =>
      c.amb.servicos.fase2Pessoas.campanhas.rotina(ctx, new Date('2026-12-23T16:00:00.000Z')),
    );
    const execs2 = await com('GET', '/campanhas/execucoes');
    expect(execs2.json<{ itens: Array<{ status: string }> }>().itens.filter((e) => e.status === StatusExecucaoAutomacao.PUBLICADA)).toHaveLength(1);
  });

  it('RF-CPA-03/04: lista e adota campanhas prontas do calendário', async () => {
    const prontas = await com('GET', '/campanhas/prontas');
    expect(prontas.statusCode).toBe(200);
    const codigos = prontas.json<Array<{ codigo: string }>>().map((p) => p.codigo);
    expect(codigos.length).toBeGreaterThan(0);

    const adotar = await com('POST', '/campanhas/prontas/adotar', { codigos: [codigos[0]] });
    expect(adotar.statusCode, adotar.body).toBe(200);

    const cal = await com('GET', '/campanhas/calendario');
    expect(cal.json<{ paginacao: { total: number } }>().paginacao.total).toBe(1);
  });

  it('bloqueia usuário sem permissão (403) e entrada inválida (400)', async () => {
    expect((await ana('GET', '/campanhas/automacoes')).statusCode).toBe(403);
    expect((await com('POST', '/campanhas/automacoes', { nome: '' })).statusCode).toBe(400);
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Admin', departamento_id: DEP_A });
    const adm = await c.entrar('adm');
    expect((await adm('GET', '/campanhas/automacoes')).statusCode).toBe(200);
  });
});
