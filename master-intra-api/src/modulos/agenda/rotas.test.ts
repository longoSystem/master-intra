import type { CompromissoDetalheDto, Id, OcorrenciaDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { TAREFA_RESERVA_CANCELADA, TAREFA_RESERVA_CONFIRMADA } from './integracoes.js';

const JANELA = 'de=2026-12-28T00:00:00.000Z&ate=2027-01-30T00:00:00.000Z';

describe('Rotas HTTP — agenda', () => {
  let c: CenarioRotas;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    ana = await c.entrar('ana');
    bia = await c.entrar('bia');
    caio = await c.entrar('caio');
  });
  afterEach(() => c.app.close());

  async function criar(extra: Record<string, unknown> = {}): Promise<Id> {
    const r = await ana('POST', '/agenda/eventos', {
      titulo: 'Conversa sigilosa',
      local: 'Sala 7',
      inicio_em: '2026-12-28T13:00:00.000Z',
      termino_em: '2026-12-28T14:00:00.000Z',
      ...extra,
    });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<CompromissoDetalheDto>().id;
  }
  const contador = async (quem: Cliente) => (await quem('GET', '/inicio/contadores')).json<{ agenda: number }>().agenda;

  it('RN-AGE-01: a disponibilidade alheia traz só períodos ocupados, mesclados, sem título nem participantes', async () => {
    const id = await criar({ convidados_ids: [c.ids.bia] });
    await criar({ titulo: 'Segundo assunto', inicio_em: '2026-12-28T13:30:00.000Z', termino_em: '2026-12-28T15:00:00.000Z' });
    const r = await caio('GET', `/agenda/disponibilidade/${c.ids.ana}?${JANELA}`);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ usuario_id: c.ids.ana, ocupado: [{ inicio_em: '2026-12-28T13:00:00.000Z', termino_em: '2026-12-28T15:00:00.000Z' }] });
    for (const segredo of ['sigilosa', 'Segundo', 'Sala 7', 'Bia', 'Ana']) expect(r.body).not.toContain(segredo);
    expect((await caio('GET', `/agenda/eventos/${id}`)).statusCode).toBe(404);
    expect((await caio('GET', `/agenda?${JANELA}`)).json()).toEqual([]);
  });

  it('RF-INI-04: convite pendente entra no contador do cabeçalho e sai ao ser respondido', async () => {
    const id = await criar({ convidados_ids: [c.ids.bia] });
    expect(await contador(bia)).toBe(1);
    expect(await contador(ana)).toBe(0);
    expect((await bia('GET', '/agenda/convites')).json()).toHaveLength(1);
    expect((await caio('POST', `/agenda/eventos/${id}/resposta`, { situacao: 'ACEITO' })).statusCode).toBe(404);
    expect((await bia('POST', `/agenda/eventos/${id}/resposta`, { situacao: 'RECUSADO' })).statusCode).toBe(200);
    expect(await contador(bia)).toBe(0);
    expect((await bia('GET', `/agenda?${JANELA}`)).json()).toEqual([]);
    expect((await ana('GET', `/agenda/eventos/${id}`)).json()).toMatchObject({ convidados: [{ situacao: 'RECUSADO' }] });
    expect([403, 404]).toContain((await bia('DELETE', `/agenda/eventos/${id}`)).statusCode);
  });

  it('expande a recorrência semanal e valida o corpo', async () => {
    await criar({ recorrencia: { frequencia: 'SEMANAL', intervalo: 1, ocorrencias: 4 } });
    const itens = (await ana('GET', `/agenda?${JANELA}`)).json<OcorrenciaDto[]>();
    expect(itens.map((o) => o.inicio_em.slice(0, 10))).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']);
    expect(itens.every((o) => o.recorrente)).toBe(true);
    expect((await ana('POST', '/agenda/eventos', { titulo: 'x', inicio_em: '2026-12-28T13:00:00.000Z', termino_em: '2026-12-28T12:00:00.000Z' })).statusCode).toBe(400);
    expect((await ana('GET', '/agenda?de=2026-01-01T00:00:00.000Z&ate=2026-12-31T00:00:00.000Z')).statusCode).toBe(400);
  });

  it('RN-AGE-02: anotações são visíveis só para quem as escreveu', async () => {
    const r = await ana('POST', '/agenda/anotacoes', { titulo: 'Rascunho', corpo_html: '<p>oi</p><script>x</script>', etiquetas: ['pessoal'] });
    expect(r.statusCode).toBe(201);
    const { id, corpo_html } = r.json<{ id: Id; corpo_html: string }>();
    expect(corpo_html).not.toContain('script');
    expect((await bia('GET', `/agenda/anotacoes/${id}`)).statusCode).toBe(404);
    expect((await bia('PUT', `/agenda/anotacoes/${id}`, { titulo: 'Invadida' })).statusCode).toBe(404);
    expect((await bia('DELETE', `/agenda/anotacoes/${id}`)).statusCode).toBe(404);
    expect((await bia('GET', '/agenda/anotacoes')).json()).toMatchObject({ paginacao: { total: 0 } });
    expect((await ana('GET', '/agenda/anotacoes?etiqueta=pessoal')).json()).toMatchObject({ paginacao: { total: 1 } });
  });

  it('RN-AGE-03: reserva confirmada entra na agenda sem duplicar e o cancelamento a retira', async () => {
    const enfileirar = (tipo: string, carga: { [k: string]: string | number | null | number[] }) =>
      c.amb.uow.executar(c.empresa, (ctx) => c.amb.w04.fila.enfileirar(ctx, { tipo, carga }));
    const reserva = { reserva_id: 55, titulo: 'Sala Azul', local: 'Sala Azul', inicio_em: '2026-12-29T12:00:00.000Z', termino_em: '2026-12-29T13:00:00.000Z' };
    const titulos = async (quem: Cliente) => (await quem('GET', `/agenda?${JANELA}`)).json<OcorrenciaDto[]>().map((o) => `${o.origem}:${o.titulo}`);

    await enfileirar(TAREFA_RESERVA_CONFIRMADA, { ...reserva, participantes_ids: [c.ids.ana, c.ids.bia] });
    await enfileirar(TAREFA_RESERVA_CONFIRMADA, { ...reserva, participantes_ids: [c.ids.ana] });
    await c.processarFila();
    expect(await titulos(ana)).toEqual(['RESERVA:Sala Azul']);
    expect(await titulos(bia)).toEqual([]);

    await enfileirar(TAREFA_RESERVA_CANCELADA, { reserva_id: 55 });
    await c.processarFila();
    expect(await titulos(ana)).toEqual([]);
  });
});
