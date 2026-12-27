import type { AreaTarefaDto, AtividadeAreaDto, QuadroTarefasDto, TarefaDetalheDto, TarefaDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';

const HOJE = '2026-12-23';
const ONTEM = '2026-12-22';

describe('rotas de tarefas', () => {
  let c: CenarioRotas;
  let gestor: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    [gestor, ana, bia, caio] = [await c.entrar('gestor'), await c.entrar('ana'), await c.entrar('bia'), await c.entrar('caio')];
  });
  afterEach(() => c.app.close());

  const criar = async (cliente: Cliente, extra: Record<string, unknown> = {}): Promise<TarefaDetalheDto> => {
    const r = await cliente('POST', '/tarefas', { titulo: 'Revisar contrato', ...extra });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<TarefaDetalheDto>();
  };
  const criarArea = async (extra: Record<string, unknown> = {}): Promise<AreaTarefaDto> => {
    const r = await gestor('POST', '/tarefas/areas', { nome: 'Projeto Aurora', tipo: 'PROJETO', responsavel_id: c.ids.gestor, participantes_ids: [c.ids.ana, c.ids.bia], ...extra });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<AreaTarefaDto>();
  };
  const listar = async (cliente: Cliente, filtro: string) => (await cliente('GET', `/tarefas?${filtro}`)).json<{ itens: TarefaDto[] }>().itens;
  const situacao = (cliente: Cliente, id: number, para: string, posicao?: number) =>
    cliente('POST', `/tarefas/${id}/situacao`, posicao === undefined ? { situacao: para } : { situacao: para, posicao });

  it('RF-TAR-01/04 e RN-TAR-01: caixas, vencidas e filtros combinados', async () => {
    const atrasada = await criar(ana, { responsavel_id: c.ids.bia, entrega_em: ONTEM, prioridade: 'ALTA', etiquetas: ['jurídico'] });
    await criar(ana, { titulo: 'Hoje', responsavel_id: c.ids.bia, entrega_em: HOJE });
    expect((await listar(bia, 'caixa=ENTRADA')).length).toBe(2);
    expect(await listar(ana, 'caixa=ENTRADA')).toHaveLength(0);
    expect(await listar(ana, 'caixa=SAIDA')).toHaveLength(2);
    expect(await listar(bia, 'caixa=VENCIDAS')).toMatchObject([{ id: atrasada.id, vencida: true }]);
    expect(await listar(bia, 'periodo=HOJE')).toMatchObject([{ titulo: 'Hoje', vencida: false }]);
    expect(await listar(bia, 'prioridade=ALTA&etiqueta=jur%C3%ADdico&busca=contrato')).toHaveLength(1);
    expect(await listar(bia, 'prioridade=BAIXA&etiqueta=jur%C3%ADdico')).toHaveLength(0);
    expect((await bia('GET', '/tarefas/resumo')).json()).toMatchObject({ entrada: 2, saida: 0, vencidas: 1 });
    expect((await bia('GET', '/tarefas?caixa=OUTRA')).statusCode).toBe(400);
  });

  it('CA-04: tarefa de terceiros responde 404 e entrada inválida 400', async () => {
    const { id } = await criar(ana, { responsavel_id: c.ids.bia });
    for (const [metodo, caminho, corpo] of [
      ['GET', '', undefined],
      ['GET', '/comentarios', undefined],
      ['POST', '/comentarios', { texto: 'oi' }],
      ['POST', '/situacao', { situacao: 'CONCLUIDA' }],
      ['DELETE', '', undefined],
    ] as const) {
      expect((await caio(metodo, `/tarefas/${id}${caminho}`, corpo)).statusCode, `${metodo} ${caminho}`).toBe(404);
    }
    expect((await bia('DELETE', `/tarefas/${id}`)).statusCode).toBe(403);
    expect((await ana('POST', '/tarefas', { titulo: ' ' })).statusCode).toBe(400);
    expect((await ana('POST', '/tarefas', { titulo: 'x', recorrencia: { frequencia: 'DIARIA', intervalo: 1 } })).statusCode).toBe(400);
    expect((await ana('POST', '/tarefas', { titulo: 'x', responsavel_id: 999_999 })).statusCode).toBe(400);
  });

  it('RF-TAR-10: conclusão avisa o criador, que reabre ou aceita', async () => {
    const { id } = await criar(ana, { responsavel_id: c.ids.bia });
    const avisos = (usuarioId: number) => c.amb.w04.dados.notificacoes.filter((n) => n.usuarioId === usuarioId && n.tipo.startsWith('tarefa')).length;
    expect(avisos(c.ids.bia)).toBe(1);
    const antes = avisos(c.ids.ana);
    expect((await situacao(bia, id, 'CONCLUIDA')).statusCode).toBe(200);
    expect(avisos(c.ids.ana)).toBe(antes + 1);
    expect((await situacao(bia, id, 'ARQUIVADA')).statusCode).toBe(403);
    expect((await situacao(ana, id, 'EM_ANDAMENTO')).json()).toMatchObject({ situacao: 'EM_ANDAMENTO', concluida_em: null });
    expect((await situacao(ana, id, 'ARQUIVADA')).statusCode).toBe(409);
    await situacao(bia, id, 'CONCLUIDA');
    expect((await situacao(ana, id, 'ARQUIVADA')).statusCode).toBe(200);
    expect(await listar(bia, 'caixa=ENTRADA')).toHaveLength(0);
  });

  it('RN-TAR-02/03: só participantes veem a área; totais, horas e atividades vêm das tarefas', async () => {
    const area = await criarArea();
    expect((await caio('GET', `/tarefas/areas/${area.id}`)).statusCode).toBe(404);
    // Na entrada, a área oculta responde como a inexistente.
    const recusa = async (area_id: number) => {
      const resposta = await caio('POST', '/tarefas', { titulo: 'x', area_id });
      return [resposta.statusCode, resposta.json<{ detalhes?: unknown }>().detalhes];
    };
    expect(await recusa(area.id)).toEqual(await recusa(999_999));
    expect((await recusa(area.id))[0]).toBe(400);
    expect((await ana('POST', '/tarefas/areas', { nome: 'X', responsavel_id: c.ids.ana })).statusCode).toBe(403);
    expect((await ana('PUT', `/tarefas/areas/${area.id}`, { nome: 'X', responsavel_id: c.ids.ana })).statusCode).toBe(403);

    const livre = await criar(ana, { area_id: area.id, entrega_em: ONTEM });
    expect((await gestor('POST', `/tarefas/${livre.id}/atribuir`, { responsavel_id: c.ids.caio })).statusCode).toBe(400);
    expect((await bia('POST', `/tarefas/${livre.id}/assumir`)).json()).toMatchObject({ responsavel: { id: c.ids.bia } });
    expect((await gestor('POST', `/tarefas/${livre.id}/assumir`)).statusCode).toBe(409);
    expect((await bia('POST', `/tarefas/${livre.id}/horas`, { data: HOJE, minutos: 90 })).statusCode).toBe(201);
    expect((await bia('POST', `/tarefas/${livre.id}/horas`, { data: HOJE, minutos: 0 })).statusCode).toBe(400);
    expect((await ana('GET', `/tarefas/areas/${area.id}`)).json()).toMatchObject({ minutos_executados: 90, totais: { a_fazer: 1, vencidas: 1, nao_atribuidas: 0 }, pode_gerenciar: false });
    const atividades = (await ana('GET', `/tarefas/areas/${area.id}/atividades`)).json<{ itens: AtividadeAreaDto[] }>().itens;
    expect(atividades.length).toBeGreaterThanOrEqual(3);
    expect(atividades.some((a) => a.detalhe === '90')).toBe(true);
  });

  it('RF-TAR-11: o quadro persiste coluna e ordem', async () => {
    const area = await criarArea();
    const ids: number[] = [];
    for (const titulo of ['A', 'B', 'C']) ids.push((await criar(ana, { titulo, area_id: area.id })).id);
    const coluna = async (s: string) =>
      (await ana('GET', `/tarefas/quadro?area_id=${area.id}`)).json<QuadroTarefasDto>().find((x) => x.situacao === s)!.tarefas.map((t) => t.titulo);
    expect(await coluna('A_FAZER')).toEqual(['C', 'B', 'A']); // novas entram no topo
    expect((await situacao(ana, ids[0]!, 'A_FAZER', 0)).statusCode).toBe(200);
    expect(await coluna('A_FAZER')).toEqual(['A', 'C', 'B']);
    await situacao(ana, ids[0]!, 'EM_ANDAMENTO', 0);
    await situacao(ana, ids[1]!, 'EM_ANDAMENTO', 0);
    expect(await coluna('EM_ANDAMENTO')).toEqual(['B', 'A']);
    expect(await coluna('A_FAZER')).toEqual(['C']);
  });

  it('RF-TAR-12: subtarefas, checklists e comentários', async () => {
    const { id } = await criar(ana, { responsavel_id: c.ids.bia });
    const sub = (await ana('POST', `/tarefas/${id}/subtarefas`, { titulo: 'Coletar assinaturas' })).json<TarefaDetalheDto>();
    const subId = sub.subtarefas[0]!.id;
    expect((await bia('PUT', `/tarefas/${id}/subtarefas/${subId}`, { titulo: 'Coletar assinaturas', concluida: true })).json<TarefaDetalheDto>().subtarefas[0]!.concluida_em).not.toBeNull();
    const lista = (await ana('POST', `/tarefas/${id}/checklists`, { titulo: 'Conferir', itens: [{ texto: 'CNPJ' }, { texto: 'Datas' }] })).json<TarefaDetalheDto>().checklists[0]!;
    const salva = (await bia('PUT', `/tarefas/${id}/checklists/${lista.id}`, { titulo: 'Conferir', itens: [{ id: lista.itens[0]!.id, texto: 'CNPJ', concluido: true }] })).json<TarefaDetalheDto>().checklists[0]!;
    expect(salva.itens).toMatchObject([{ id: lista.itens[0]!.id, texto: 'CNPJ' }]);
    expect(salva.itens[0]!.concluido_em).not.toBeNull();
    expect((await bia('POST', `/tarefas/${id}/comentarios`, { texto: 'Falta um dado' })).statusCode).toBe(201);
    expect((await ana('GET', `/tarefas/${id}/comentarios`)).json()).toMatchObject({ itens: [{ texto: 'Falta um dado', autor: { id: c.ids.bia } }] });
    expect((await ana('DELETE', `/tarefas/${id}/subtarefas/999999`)).statusCode).toBe(404);
  });

  it('RF-TAR-13: concluir a recorrente cria a próxima, uma única vez', async () => {
    const { id } = await criar(ana, { responsavel_id: c.ids.bia, entrega_em: HOJE, recorrencia: { frequencia: 'DIARIA', intervalo: 1, ocorrencias: 2 } });
    await situacao(bia, id, 'CONCLUIDA');
    await situacao(ana, id, 'EM_ANDAMENTO');
    await situacao(bia, id, 'CONCLUIDA');
    const abertas = await listar(bia, 'situacao=A_FAZER');
    expect(abertas).toMatchObject([{ entrega_em: '2026-12-24' }]);
    await situacao(bia, abertas[0]!.id, 'CONCLUIDA');
    expect(await listar(bia, 'situacao=A_FAZER')).toHaveLength(0);
  });

  it('RF-TAR-14 e RF-INI-11: exporta o que o ator vê e aponta pendências', async () => {
    await criar(ana, { titulo: 'Segredo da Ana' });
    await criar(ana, { titulo: 'Para a Bia', responsavel_id: c.ids.bia, entrega_em: HOJE });
    const csv = await bia('GET', '/tarefas/exportar?caixa=TODAS&formato=csv');
    expect(csv.statusCode).toBe(200);
    expect(csv.body).toContain('Para a Bia');
    expect(csv.body).not.toContain('Segredo da Ana');
    const pendencias = await bia('GET', '/inicio/pendencias');
    expect(pendencias.statusCode, pendencias.body).toBe(200);
    expect(pendencias.json()).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'TAREFA', titulo: 'Para a Bia' })]));
  });

  it('RF-NOT-08: lembra o responsável da entrega de amanhã ou vencida', async () => {
    await criar(ana, { titulo: 'Amanhã', responsavel_id: c.ids.bia, entrega_em: '2026-12-24' });
    await criar(ana, { titulo: 'Distante', responsavel_id: c.ids.bia, entrega_em: '2027-01-20' });
    const itens = await c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Operacional.tarefas.lembretes(ctx, c.amb.relogio.agora(), new Date('2026-12-24T12:00:00.000Z')));
    expect(itens).toHaveLength(1);
    expect(JSON.stringify(itens)).toContain('Amanhã');
  });
});
