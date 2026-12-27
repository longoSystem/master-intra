import type { AuditoriaSorteioDto, EventoDetalheDto, Id, SorteioDetalheDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, PUBLICO, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

const evento = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Encontro de fim de ano',
  local: 'Auditório',
  inicio_em: '2026-12-28T17:00:00.000Z',
  termino_em: '2026-12-28T20:00:00.000Z',
  regra: PUBLICO,
  ...extra,
});
const sorteio = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Sorteio de brindes',
  inscricoes_ate: '2026-12-24T12:00:00.000Z',
  sorteio_em: '2026-12-25T12:00:00.000Z',
  premios: [{ nome: 'Caneca', quantidade: 2 }, { nome: 'Mochila' }],
  regra: PUBLICO,
  ...extra,
});

describe('Rotas HTTP — eventos e sorteios', () => {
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

  async function criarEvento(extra: Record<string, unknown> = {}): Promise<Id> {
    const r = await com('POST', '/eventos', evento(extra));
    expect(r.statusCode, r.body).toBe(201);
    return r.json<EventoDetalheDto>().id;
  }
  async function responder(quem: Cliente, id: Id, resposta: 'CONFIRMAR' | 'RECUSAR'): Promise<EventoDetalheDto> {
    const r = await quem('POST', `/eventos/${id}/participacao`, { resposta });
    expect(r.statusCode, r.body).toBe(200);
    return r.json<EventoDetalheDto>();
  }
  async function criarSorteio(extra: Record<string, unknown> = {}): Promise<Id> {
    const r = await com('POST', '/eventos/sorteios', sorteio(extra));
    expect(r.statusCode, r.body).toBe(201);
    return r.json<SorteioDetalheDto>().id;
  }
  const naAgenda = async (quem: Cliente) =>
    (await quem('GET', '/agenda?de=2026-12-28T00:00:00.000Z&ate=2026-12-29T00:00:00.000Z')).json<{ titulo: string; origem: string }[]>();

  it('RF-EVE-05/06: vaga esgotada leva à lista de espera e a desistência promove o primeiro da fila', async () => {
    const id = await criarEvento({ vagas: 1 });
    expect((await responder(ana, id, 'CONFIRMAR')).minha_situacao).toBe('CONFIRMADO');
    expect(await responder(bia, id, 'CONFIRMAR')).toMatchObject({ minha_situacao: 'LISTA_ESPERA', minha_posicao_espera: 1 });
    expect(await responder(caio, id, 'CONFIRMAR')).toMatchObject({ minha_situacao: 'LISTA_ESPERA', minha_posicao_espera: 2, confirmados: 1, em_espera: 2 });
    // Reconfirmar não perde o lugar na fila.
    expect((await responder(bia, id, 'CONFIRMAR')).minha_posicao_espera).toBe(1);
    expect(await naAgenda(bia)).toEqual([]);

    await responder(ana, id, 'RECUSAR');

    expect((await bia('GET', `/eventos/${id}`)).json()).toMatchObject({ minha_situacao: 'CONFIRMADO', confirmados: 1, em_espera: 1 });
    expect((await caio('GET', `/eventos/${id}`)).json()).toMatchObject({ minha_situacao: 'LISTA_ESPERA', minha_posicao_espera: 1 });
    expect(await naAgenda(bia)).toMatchObject([{ titulo: 'Encontro de fim de ano', origem: 'EVENTO' }]);
    expect(await naAgenda(ana)).toEqual([]);
    expect(c.amb.w04.dados.notificacoes.filter((n) => n.tipo === 'evento.promovido').map((n) => n.usuarioId)).toEqual([c.ids.bia]);
  });

  it('RF-EVE-06: aumentar as vagas promove na ordem da fila', async () => {
    const id = await criarEvento({ vagas: 1 });
    for (const quem of [ana, bia, caio]) await responder(quem, id, 'CONFIRMAR');
    expect((await com('PUT', `/eventos/${id}`, evento({ vagas: 2 }))).statusCode).toBe(200);
    expect((await bia('GET', `/eventos/${id}`)).json()).toMatchObject({ minha_situacao: 'CONFIRMADO' });
    expect((await caio('GET', `/eventos/${id}`)).json()).toMatchObject({ minha_situacao: 'LISTA_ESPERA' });
  });

  it('respeita visibilidade (404), permissão de criação e validação (400)', async () => {
    const id = await criarEvento({ regra: regraDepartamento(DEP_A) });
    expect((await ana('GET', `/eventos/${id}`)).statusCode).toBe(200);
    expect((await caio('GET', `/eventos/${id}`)).statusCode).toBe(404);
    expect((await caio('POST', `/eventos/${id}/participacao`, { resposta: 'CONFIRMAR' })).statusCode).toBe(404);
    expect((await caio('GET', '/eventos')).json()).toMatchObject({ itens: [], paginacao: { total: 0 } });
    expect([403, 404]).toContain((await ana('POST', '/eventos', evento())).statusCode);
    expect([403, 404]).toContain((await ana('PUT', `/eventos/${id}`, evento())).statusCode);
    expect((await com('POST', '/eventos', evento({ termino_em: '2026-12-28T10:00:00.000Z' }))).statusCode).toBe(400);
    expect((await c.app.inject({ method: 'GET', url: '/api/v1/eventos' })).statusCode).toBe(401);
  });

  it('RF-EVE-01/11: separa por situação e lista as minhas participações', async () => {
    const id = await criarEvento();
    await responder(ana, id, 'CONFIRMAR');
    const total = async (caminho: string) => (await ana('GET', caminho)).json<{ paginacao: { total: number } }>().paginacao.total;
    expect(await total('/eventos?situacao=PROXIMO')).toBe(1);
    expect(await total('/eventos?situacao=REALIZADO')).toBe(0);
    expect(await total('/eventos/minhas-participacoes')).toBe(1);
    c.amb.relogio.avancarMinutos(6 * 24 * 60);
    const nova = await c.entrar('ana');
    expect((await nova('GET', '/eventos?situacao=REALIZADO')).json()).toMatchObject({ paginacao: { total: 1 } });
    expect((await nova('POST', `/eventos/${id}/participacao`, { resposta: 'RECUSAR' })).statusCode).toBe(409);
  });

  it('RN-EVE-02: inscrição é única por pessoa e só dentro do prazo', async () => {
    const id = await criarSorteio();
    expect((await ana('POST', `/eventos/sorteios/${id}/inscricao`)).statusCode).toBeLessThan(300);
    await ana('POST', `/eventos/sorteios/${id}/inscricao`);
    expect(c.amb.f2.inscricoes.map((i) => i.usuarioId)).toEqual([c.ids.ana]);
    expect((await ana('GET', '/eventos/sorteios/minhas-participacoes')).json()).toMatchObject({ paginacao: { total: 1 } });
    c.amb.relogio.avancarMinutos(24 * 60);
    expect((await (await c.entrar('bia'))('POST', `/eventos/sorteios/${id}/inscricao`)).statusCode).toBe(409);
  });

  it('RF-EVE-09/12: menos inscritos que prêmios, resultado auditável e divulgado no feed com a capa', async () => {
    const chave = `anexos/${c.empresa}/capa.png`;
    const capa = c.amb.w05.criarImagem(c.empresa, c.ids.com, chave);
    await c.amb.w04.armazenamento.salvar(chave, Buffer.from('conteudo-da-capa'), 'image/png');
    const id = await criarSorteio({ capa_anexo_id: capa });
    for (const quem of [ana, bia]) await quem('POST', `/eventos/sorteios/${id}/inscricao`);
    expect((await com('POST', `/eventos/sorteios/${id}/executar`)).statusCode).toBe(409);

    c.amb.relogio.avancarMinutos(2 * 24 * 60);
    com = await c.entrar('com');
    ana = await c.entrar('ana');
    expect([403, 404]).toContain((await ana('POST', `/eventos/sorteios/${id}/executar`)).statusCode);
    const r = await com('POST', `/eventos/sorteios/${id}/executar`);
    expect(r.statusCode, r.body).toBe(200);
    expect((await com('POST', `/eventos/sorteios/${id}/executar`)).statusCode).toBe(409);

    const auditoria = (await com('GET', `/eventos/sorteios/${id}/auditoria`)).json<AuditoriaSorteioDto>();
    expect(auditoria.inscritos_congelados).toEqual([c.ids.ana, c.ids.bia].sort((a, b) => a - b));
    const ganhadores = auditoria.registro_auditoria.map((p) => p.usuario_id);
    expect(ganhadores).toHaveLength(3);
    expect(new Set(ganhadores.slice(0, 2))).toEqual(new Set([c.ids.ana, c.ids.bia]));
    expect(ganhadores[2]).toBeNull();
    expect([403, 404]).toContain((await ana('GET', `/eventos/sorteios/${id}/auditoria`)).statusCode);

    const publicacoes = c.amb.w06.publicacoes.filter((p) => p.chave === `sorteio:${id}:resultado`);
    expect(publicacoes).toHaveLength(1);
    const copia = c.amb.w04.dados.anexos.find((a) => a.recurso_tipo === 'PUBLICACAO_SOCIAL' && a.recurso_id === publicacoes[0]?.reg.id);
    expect(copia?.chave).not.toBe(chave);
    expect((await c.amb.w04.armazenamento.ler(copia?.chave ?? '')).toString()).toBe('conteudo-da-capa');
  });
});
