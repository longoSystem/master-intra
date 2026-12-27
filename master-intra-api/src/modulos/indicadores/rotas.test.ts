import {
  EscopoIndicador,
  FormatoRelatorio,
  FrequenciaRecorrencia,
  ModuloCodigo,
  PerfilAcessoCodigo,
  TipoIndicador,
} from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, DEP_A, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';

describe('rotas de indicadores e relatórios (IND)', () => {
  let c: CenarioRotas;
  let adm: Cliente;
  let gestor: Cliente;
  let ana: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Alda Admin', departamento_id: DEP_A });
    [adm, gestor, ana] = [await c.entrar('adm'), await c.entrar('gestor'), await c.entrar('ana')];
  });

  afterEach(() => c.app.close());

  it('RN-IND-01/02/03: suprime grupo < 5, exibe consolidado >= 5 e restringe gestor à própria equipe', async () => {
    // Cenário inicial tem 6 pessoas na empresa (com, gestor, ana, bia, caio, adm), mas equipe do gestor tem 0 subordinados
    await c.amb.servicos.fase2Pessoas.indicadores.registrarAcesso(c.empresa, c.ids.ana, ModuloCodigo.COM, null, DEP_A);
    await c.amb.uow.executar(c.empresa, (ctx) =>
      c.amb.servicos.fase2Pessoas.indicadores.agregar(ctx, new Date('2026-12-23T12:00:00.000Z')),
    );

    // Admin vê CONSOLIDADO (>= 5 pessoas -> não suprimido) e atualizado_em preenchido
    const painelAdm = await adm('GET', '/indicadores/painel');
    expect(painelAdm.statusCode, painelAdm.body).toBe(200);
    const bodyAdm = painelAdm.json<{ escopo: string; atualizado_em: string | null; indicadores: Array<{ tipo: string; suprimido: boolean; valor: number | null }> }>();
    expect(bodyAdm.escopo).toBe(EscopoIndicador.CONSOLIDADO);
    expect(bodyAdm.atualizado_em).not.toBeNull();
    expect(bodyAdm.indicadores[0]?.suprimido).toBe(false);
    expect(bodyAdm.indicadores[0]?.valor).toBeGreaterThanOrEqual(1);

    // Gestor vê EQUIPE (< 5 subordinados -> suprimido: true, valor: null)
    const painelGestor = await gestor('GET', '/indicadores/painel');
    expect(painelGestor.statusCode).toBe(200);
    const bodyGestor = painelGestor.json<{ escopo: string; indicadores: Array<{ suprimido: boolean; valor: number | null }> }>();
    expect(bodyGestor.escopo).toBe(EscopoIndicador.EQUIPE);
    expect(bodyGestor.indicadores[0]).toMatchObject({ suprimido: true, valor: null });

    // Gestor não acessa indicadores de perfil do RH (403)
    expect((await gestor('GET', '/indicadores/perfil')).statusCode).toBe(403);
    expect((await adm('GET', '/indicadores/perfil')).statusCode).toBe(200);
  });

  it('RF-IND-07/08: exporta XLSX/PDF e agenda relatório por e-mail', async () => {
    const xlsx = await adm('GET', '/indicadores/exportar?formato=XLSX');
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.rawPayload.subarray(0, 2).toString('utf8')).toBe('PK');

    const pdf = await adm('GET', '/indicadores/exportar?formato=PDF');
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.subarray(0, 4).toString('utf8')).toBe('%PDF');

    const rel = await adm('POST', '/indicadores/relatorios', {
      nome: 'Resumo semanal',
      tipo: TipoIndicador.ACESSOS,
      formato: FormatoRelatorio.PDF,
      frequencia: FrequenciaRecorrencia.SEMANAL,
      proximo_envio_em: '2026-12-23T10:00:00.000Z',
      destinatarios_ids: [c.ids.ana],
    });
    expect(rel.statusCode, rel.body).toBe(201);

    await c.amb.uow.executar(c.empresa, (ctx) =>
      c.amb.servicos.fase2Pessoas.indicadores.enviarAgendados(ctx, new Date('2026-12-23T12:00:00.000Z')),
    );
    expect(c.amb.email.enviadas.some((e) => e.assunto.includes('Resumo semanal'))).toBe(true);
  });

  it('bloqueia colaborador sem permissão (403) e período inválido (400)', async () => {
    expect((await ana('GET', '/indicadores/painel')).statusCode).toBe(403);
    expect((await adm('GET', '/indicadores/painel?de=2026-12-30&ate=2026-12-01')).statusCode).toBe(400);
  });
});
