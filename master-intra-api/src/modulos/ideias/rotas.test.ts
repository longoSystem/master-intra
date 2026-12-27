import type { CampanhaDetalheDto, Id, IdeiaDetalheDto, IdeiaEnviadaDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, PUBLICO, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

describe('Rotas HTTP — caixa de ideias', () => {
  let c: CenarioRotas;
  let com: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    com = await c.entrar('com');
    ana = await c.entrar('ana');
    bia = await c.entrar('bia');
    caio = await c.entrar('caio');
  });
  afterEach(() => c.app.close());

  async function criarCampanha(extra: Record<string, unknown> = {}): Promise<CampanhaDetalheDto> {
    const r = await com('POST', '/ideias/campanhas', {
      titulo: 'Menos papel',
      inicio_em: '2026-12-23T12:00:00.000Z',
      termino_em: '2026-12-30T12:00:00.000Z',
      criterios: [{ nome: 'Impacto', peso: 3 }, { nome: 'Esforço', peso: 1 }],
      regra: PUBLICO,
      ...extra,
    });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<CampanhaDetalheDto>();
  }
  const enviar = (quem: Cliente, campanha: Id, extra: Record<string, unknown> = {}) =>
    quem('POST', `/ideias/campanhas/${campanha}/ideias`, { titulo: 'Assinatura digital', descricao_html: '<p>Adotar em contratos</p>', ...extra });
  const idDa = async (r: ReturnType<typeof enviar>) => (await r).json<IdeiaEnviadaDto>().id;

  it('RN-IDE-01: envio, voto e comentário só durante a campanha', async () => {
    const futura = await criarCampanha({ inicio_em: '2026-12-26T12:00:00.000Z' });
    expect((await enviar(ana, futura.id)).statusCode).toBe(409);

    const aberta = await criarCampanha();
    const id = await idDa(enviar(ana, aberta.id));
    await bia('POST', `/ideias/${id}/voto`);
    expect((await bia('POST', `/ideias/${id}/voto`)).json()).toMatchObject({ total_votos: 1, votei: true });
    expect((await bia('POST', `/ideias/${id}/comentarios`, { texto: 'Apoio' })).statusCode).toBe(201);

    expect((await com('POST', `/ideias/campanhas/${aberta.id}/encerrar`)).statusCode).toBe(200);
    expect((await enviar(ana, aberta.id)).statusCode).toBe(409);
    expect((await caio('POST', `/ideias/${id}/voto`)).statusCode).toBe(409);
    expect((await bia('POST', `/ideias/${id}/comentarios`, { texto: 'Tarde' })).statusCode).toBe(409);
  });

  it('RF-IDE-05..08 e RN-IDE-02: avalia por critérios, exige retorno, premia e converte em tarefa', async () => {
    const campanha = await criarCampanha();
    const id = await idDa(enviar(ana, campanha.id));
    const notas = campanha.criterios.map((k, i) => ({ criterio_id: k.id, nota: i === 0 ? 10 : 6 }));
    expect([403, 404]).toContain((await bia('PUT', `/ideias/${id}/avaliacao`, { notas })).statusCode);
    expect((await com('PUT', `/ideias/${id}/avaliacao`, { notas: notas.slice(0, 1) })).statusCode).toBe(400);
    expect((await com('PUT', `/ideias/${id}/avaliacao`, { notas })).json()).toMatchObject({ situacao: 'EM_AVALIACAO', nota_media: 9 });

    expect((await com('POST', `/ideias/${id}/situacao`, { situacao: 'APROVADA' })).statusCode).toBe(400);
    expect((await com('POST', `/ideias/${id}/situacao`, { situacao: 'APROVADA', mensagem: 'Vamos adotar' })).statusCode).toBe(200);
    expect((await ana('GET', `/ideias/${id}`)).json<IdeiaDetalheDto>().retornos).toMatchObject([{ situacao: 'APROVADA', mensagem: 'Vamos adotar' }]);
    const outra = (await bia('GET', `/ideias/${id}`)).json<IdeiaDetalheDto>();
    expect(outra).toMatchObject({ retornos: [], nota_media: null });
    expect(c.amb.w04.dados.notificacoes.some((n) => n.usuarioId === c.ids.ana && n.tipo.startsWith('ideia.'))).toBe(true);

    const premio = { premio: 'Vale-livro', mensagem: 'Parabéns!' };
    expect((await com('POST', `/ideias/${id}/premio`, premio)).json()).toMatchObject({ situacao: 'PREMIADA', premio: 'Vale-livro' });
    expect((await com('POST', `/ideias/${id}/premio`, premio)).statusCode).toBe(409);

    // RF-IDE-08: a ideia vira tarefa do módulo TAR, uma única vez.
    const convertida = await com('POST', `/ideias/${id}/tarefa`, { responsavel_id: c.ids.bia });
    expect(convertida.statusCode, convertida.body).toBe(200);
    const [tarefa] = c.amb.operacional.tarefas;
    expect(tarefa).toMatchObject({ responsavelId: c.ids.bia });
    expect((await com('GET', `/ideias/${id}`)).json()).toMatchObject({ tarefa_id: tarefa?.id });
    expect((await com('POST', `/ideias/${id}/tarefa`, { responsavel_id: c.ids.bia })).statusCode).toBe(409);
  });

  it('RF-IDE-09: ideia anônima não guarda o autor e é acompanhada só pelo código', async () => {
    const semAnonimo = await criarCampanha();
    expect((await enviar(ana, semAnonimo.id, { anonima: true })).statusCode).toBeGreaterThanOrEqual(400);

    const campanha = await criarCampanha({ aceita_anonimo: true });
    const auditoriaAntes = c.amb.auditoria.registros.length;
    const r = await enviar(ana, campanha.id, { anonima: true });
    expect(r.statusCode, r.body).toBe(201);
    const { id, codigo_acompanhamento: codigo } = r.json<IdeiaEnviadaDto>();
    const guardada = c.amb.f2.ideias.find((i) => i.id === id);
    expect(guardada?.autorId).toBeNull();
    expect(guardada?.codigoHash).not.toBe(codigo);
    expect(JSON.stringify(c.amb.auditoria.registros.slice(auditoriaAntes))).not.toContain(`"usuarioId":${c.ids.ana}`);
    expect((await com('GET', `/ideias/${id}`)).json()).toMatchObject({ autor: null, anonima: true });

    await com('POST', `/ideias/${id}/situacao`, { situacao: 'RECUSADA', mensagem: 'Já existe algo parecido' });
    expect((await ana('POST', '/ideias/acompanhamento', { codigo })).json()).toMatchObject({ situacao: 'RECUSADA', retornos: [{ mensagem: 'Já existe algo parecido' }] });
    expect((await ana('POST', '/ideias/acompanhamento', { codigo: 'x'.repeat(40) })).statusCode).toBe(404);
  });

  it('campanha restrita responde 404 fora do público e a criação exige permissão', async () => {
    const campanha = await criarCampanha({ regra: regraDepartamento(DEP_A) });
    const id = await idDa(enviar(ana, campanha.id));
    expect((await caio('GET', `/ideias/campanhas/${campanha.id}`)).statusCode).toBe(404);
    expect((await caio('GET', `/ideias/${id}`)).statusCode).toBe(404);
    expect((await enviar(caio, campanha.id)).statusCode).toBe(404);
    expect((await caio('GET', '/ideias')).json()).toMatchObject({ paginacao: { total: 0 } });
    expect((await ana('GET', '/ideias?minhas=true')).json()).toMatchObject({ paginacao: { total: 1 } });
    expect([403, 404]).toContain(
      (await ana('POST', '/ideias/campanhas', { titulo: 'Minha', inicio_em: '2026-12-23T12:00:00.000Z', termino_em: '2026-12-30T12:00:00.000Z', criterios: [{ nome: 'Impacto', peso: 1 }], regra: PUBLICO })).statusCode,
    );
  });
});
