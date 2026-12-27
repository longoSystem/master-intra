import { PerfilAcessoCodigo, type AreaConhecimentoDto, type ItemConhecimentoDetalheDto, type ItemConhecimentoResumoDto, type RespostaConhecimentoDto } from '@master-intra/contratos';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, DEP_B, PUBLICO, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

const DIA_MIN = 24 * 60;

describe('Rotas HTTP — base de conhecimento', () => {
  let c: CenarioRotas;
  let admin: Cliente;
  let gestor: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;
  let areaId: number;
  let assuntoId: number;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Davi Admin', departamento_id: DEP_A });
    [admin, gestor, ana, bia, caio] = (await Promise.all(['admin', 'gestor', 'ana', 'bia', 'caio'].map((u) => c.entrar(u)))) as [Cliente, Cliente, Cliente, Cliente, Cliente];
    areaId = (await admin('POST', '/conhecimento/areas', { nome: 'Operações', icone: 'pasta', ordem: 1 })).json<AreaConhecimentoDto>().id;
    assuntoId = (await admin('POST', '/conhecimento/assuntos', { nome: 'Processos', icone: 'livro', ordem: 1, especialistas_ids: [c.ids.bia] })).json<AreaConhecimentoDto>().id;
  });
  afterEach(() => c.app.close());

  const anexo = (usuarioId: number, chave?: string) => c.amb.w05.criarImagem(c.empresa, usuarioId, chave);
  const pergunta = (texto: string, extra: Record<string, unknown> = {}) => ({ tipo: 'PERGUNTA', pergunta: texto, palavras_relacionadas: ['reembolso'], nenhuma_solucao_serviu: false, regra: PUBLICO, ...extra });
  const artigo = (extra: Record<string, unknown> = {}) => ({ tipo: 'ARTIGO', titulo: 'Como pedir reembolso', assunto_id: assuntoId, area_id: areaId, corpo_html: '<p>Passo um</p>', anexos_ids: [], regra: PUBLICO, ...extra });
  const manual = (anexoId: number, extra: Record<string, unknown> = {}) => ({
    tipo: 'MANUAL', titulo: 'Manual de compras', assunto_id: assuntoId, area_id: areaId, anexo_id: anexoId, topicos: [{ titulo: 'Cotação', corpo_html: '<p>Três fornecedores</p>', arquivos_ids: [] }], regra: PUBLICO, ...extra,
  });
  async function criar(quem: Cliente, corpo: Record<string, unknown>): Promise<ItemConhecimentoDetalheDto> {
    const r = await quem('POST', '/conhecimento', corpo);
    expect(r.statusCode, r.body).toBe(201);
    return r.json<ItemConhecimentoDetalheDto>();
  }
  const listar = async (quem: Cliente, query = ''): Promise<number[]> => {
    const r = await quem('GET', `/conhecimento${query}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json<{ itens: ItemConhecimentoResumoDto[] }>().itens.map((i) => i.id);
  };
  const pontos = async (usuarioId: number): Promise<number> =>
    (await ana('GET', '/conhecimento/pontuacao')).json<{ itens: { usuario: { id: number }; pontos: number }[] }>().itens.find((p) => p.usuario.id === usuarioId)?.pontos ?? 0;

  it('exige sessão e permissão, e valida a entrada', async () => {
    expect((await c.app.inject({ method: 'GET', url: '/api/v1/conhecimento/inicio' })).statusCode).toBe(401);
    expect((await ana('POST', '/conhecimento/areas', { nome: 'Outra', icone: 'pasta', ordem: 1 })).statusCode).toBe(403);
    expect((await admin('POST', '/conhecimento/areas', { nome: 'Operações', icone: 'pasta', ordem: 2 })).statusCode).toBe(409);
    expect((await ana('POST', '/conhecimento', pergunta('Como peço reembolso?', { palavras_relacionadas: ['aaaaa', 'bbbbb', 'ccccc', 'ddddd'] }))).statusCode).toBe(400);
    expect((await ana('POST', '/conhecimento', artigo({ area_id: 999_999 }))).statusCode).toBe(400);
    expect((await ana('POST', '/conhecimento', artigo({ campo_estranho: 1 }))).statusCode).toBe(400);
  });

  it('RF-BAS-02 e RN-BAS-02: sugere antes de criar e registra que nenhuma solução serviu', async () => {
    const existente = await criar(bia, artigo());
    expect((await ana('GET', '/conhecimento/sugestoes?termo=pedir%20reembolso')).json()).toMatchObject({ itens: [{ id: existente.id }] });

    expect((await ana('POST', '/conhecimento', pergunta('Onde pedir reembolso de táxi?'))).statusCode).toBe(409);
    expect(c.amb.conhecimento.semSolucao).toHaveLength(0);
    const criada = await criar(ana, pergunta('Onde pedir reembolso de táxi?', { nenhuma_solucao_serviu: true }));
    expect(criada.pergunta).toBe('Onde pedir reembolso de táxi?');
    expect(c.amb.conhecimento.semSolucao).toMatchObject([{ usuarioId: c.ids.ana, totalSugestoes: 1 }]);
  });

  it('RF-BAS-05/06/14/15: respostas, melhor resposta, listas e pontuação', async () => {
    const p = await criar(ana, pergunta('Qual o prazo do reembolso?'));
    expect(await listar(bia, '?lista=NAO_RESPONDIDAS')).toEqual([p.id]);
    const responder = async (quem: Cliente, texto: string) => (await quem('POST', `/conhecimento/${p.id}/respostas`, { corpo_html: texto })).json<RespostaConhecimentoDto>().id;
    const r1 = await responder(bia, '<p>Dez dias</p><script>x()</script>');
    const r2 = await responder(caio, '<p>Quinze dias</p>');
    expect(await listar(bia, '?lista=NAO_RESPONDIDAS')).toEqual([]);
    expect(await listar(bia, '?lista=PERGUNTAS_QUE_RESPONDI')).toEqual([p.id]);
    expect(await listar(ana, '?lista=MINHAS_PERGUNTAS')).toEqual([p.id]);
    expect(await listar(bia, '?lista=MINHAS_PERGUNTAS')).toEqual([]);

    expect((await bia('POST', `/conhecimento/${p.id}/respostas/${r1}/melhor`)).statusCode).toBe(403);
    expect((await ana('POST', `/conhecimento/${p.id}/respostas/${r1}/melhor`)).statusCode).toBeLessThan(300);
    expect(await pontos(c.ids.bia)).toBe(13);
    expect((await ana('POST', `/conhecimento/${p.id}/respostas/${r2}/melhor`)).statusCode).toBeLessThan(300);
    expect([await pontos(c.ids.bia), await pontos(c.ids.caio)]).toEqual([3, 13]);

    const respostas = (await ana('GET', `/conhecimento/${p.id}/respostas`)).json<{ itens: RespostaConhecimentoDto[] }>().itens;
    expect(respostas.map((r) => [r.id, r.melhor])).toEqual([[r2, true], [r1, false]]);
    expect(respostas[1]?.corpo_html).not.toContain('script');

    expect((await caio('DELETE', `/conhecimento/${p.id}/respostas/${r2}`)).statusCode).toBe(204);
    expect(await pontos(c.ids.caio)).toBe(0);
    expect(c.amb.w04.dados.notificacoes.some((n) => n.usuarioId === c.ids.ana)).toBe(true);
  });

  it('CA-04 e RN-GER-02: item privado responde 404 e some de listas, sugestões, início e busca', async () => {
    const privado = await criar(ana, artigo({ regra: regraDepartamento(DEP_A) }));
    expect((await bia('GET', `/conhecimento/${privado.id}`)).statusCode).toBe(200);
    for (const [metodo, caminho] of [['GET', ''], ['GET', '/versoes'], ['GET', '/respostas'], ['GET', '/capa'], ['DELETE', '']] as const)
      expect((await caio(metodo, `/conhecimento/${privado.id}${caminho}`)).statusCode).toBe(404);
    expect(await listar(caio)).toEqual([]);
    expect(await listar(bia)).toEqual([privado.id]);
    expect((await caio('GET', '/conhecimento/sugestoes?termo=pedir%20reembolso')).json()).toEqual({ itens: [] });
    expect((await caio('GET', '/conhecimento/inicio')).json()).toMatchObject({ assuntos_populares: [], totais_por_tipo: [], recentes: [], mais_acessados: [] });
    expect((await bia('GET', '/conhecimento/inicio')).json()).toMatchObject({ assuntos_populares: [{ id: assuntoId, total: 1 }], totais_por_tipo: [{ tipo: 'ARTIGO', total: 1 }] });
    expect((await bia('PUT', `/conhecimento/${privado.id}`, artigo())).statusCode).toBe(403);
    // Compartilhar não amplia o público.
    expect((await ana('POST', '/conhecimento', pergunta('Dúvida só do setor A', { regra: regraDepartamento(DEP_A), compartilhado_com_ids: [c.ids.caio] }))).statusCode).toBe(400);
  });

  it('RF-INI-05: a base de conhecimento é um escopo da busca global, com visibilidade', async () => {
    const id = c.amb.w04.dados.criarConteudo(c.empresa, c.ids.ana, 'Política de férias', regraDepartamento(DEP_A), { tipo: 'ITEM_CONHECIMENTO' });
    expect((await bia('GET', '/busca?q=ferias')).body).toContain(`"id":${id}`);
    expect((await caio('GET', '/busca?q=ferias')).body).not.toContain('Política de férias');
  });

  it('RF-BAS-18: manual só vai ao ar com aprovação de outra pessoa', async () => {
    const m = await criar(gestor, manual(anexo(c.ids.gestor)));
    expect(m).toMatchObject({ status_aprovacao: 'EM_APROVACAO', publicado_em: null });
    expect((await ana('GET', `/conhecimento/${m.id}`)).statusCode).toBe(404);
    expect(await listar(ana)).toEqual([]);
    expect((await ana('POST', `/conhecimento/${m.id}/decisao`, { aprovar: true })).statusCode).toBe(403);
    expect((await gestor('POST', `/conhecimento/${m.id}/decisao`, { aprovar: true })).statusCode).toBe(403);

    expect(await listar(admin, '?lista=EM_APROVACAO')).toEqual([m.id]);
    expect((await admin('POST', `/conhecimento/${m.id}/decisao`, { aprovar: false })).statusCode).toBe(400);
    expect((await admin('POST', `/conhecimento/${m.id}/decisao`, { aprovar: false, motivo: 'Falta o fluxo' })).json()).toMatchObject({ status_aprovacao: 'DEVOLVIDO', motivo_devolucao: 'Falta o fluxo' });
    expect((await gestor('GET', '/conhecimento/pendencias')).body).toContain('Manual de compras');
    expect((await admin('POST', `/conhecimento/${m.id}/decisao`, { aprovar: true })).statusCode).toBe(409);

    const reenviado = await gestor('PUT', `/conhecimento/${m.id}`, manual(m.anexos[0]?.id ?? 0, { titulo: 'Manual de compras 2' }));
    expect(reenviado.json(), reenviado.body).toMatchObject({ status_aprovacao: 'EM_APROVACAO', versao_atual: 2 });
    expect((await admin('POST', `/conhecimento/${m.id}/decisao`, { aprovar: true })).json()).toMatchObject({ status_aprovacao: 'APROVADO', aprovado_por: { nome: 'Davi Admin' } });
    expect((await ana('GET', `/conhecimento/${m.id}`)).json()).toMatchObject({ titulo: 'Manual de compras 2', motivo_devolucao: null, topicos: [{ titulo: 'Cotação' }] });
    const tipos = c.amb.w04.dados.notificacoes.filter((n) => n.usuarioId === c.ids.gestor).map((n) => n.tipo);
    expect(tipos).toEqual(expect.arrayContaining(['conhecimento.devolvido', 'conhecimento.aprovado']));

    // Editar o que já foi aprovado exige nova aprovação.
    await gestor('PUT', `/conhecimento/${m.id}`, manual(m.anexos[0]?.id ?? 0));
    expect((await ana('GET', `/conhecimento/${m.id}`)).statusCode).toBe(404);
  });

  it('RF-BAS-17: guarda o histórico de versões e compara duas delas', async () => {
    const a = await criar(ana, artigo());
    const r = await ana('PUT', `/conhecimento/${a.id}`, artigo({ titulo: 'Reembolso passo a passo', corpo_html: '<p>Passo um</p><p>Passo dois</p>', resumo_alteracao: 'Inclui o passo dois' }));
    expect(r.json(), r.body).toMatchObject({ versao_atual: 2 });
    expect((await ana('PUT', `/conhecimento/${a.id}`, pergunta('Virou pergunta agora?'))).statusCode).toBe(400);

    expect((await ana('GET', `/conhecimento/${a.id}/versoes`)).json()).toMatchObject({ itens: [{ numero: 2, resumo_alteracao: 'Inclui o passo dois' }, { numero: 1, titulo: 'Como pedir reembolso' }], paginacao: { total: 2 } });
    expect((await ana('GET', `/conhecimento/${a.id}/versoes/1`)).json()).toMatchObject({ titulo: 'Como pedir reembolso', corpo_html: '<p>Passo um</p>' });
    expect((await ana('GET', `/conhecimento/${a.id}/versoes/comparacao?de=1&ate=2`)).json()).toMatchObject({
      titulo_alterado: true,
      arquivo_alterado: false,
      linhas: [{ tipo: 'IGUAL', texto: 'Passo um' }, { tipo: 'ADICIONADO', texto: 'Passo dois' }],
    });
    expect((await ana('GET', `/conhecimento/${a.id}/versoes/9`)).statusCode).toBe(404);
    expect((await bia('GET', `/conhecimento/${a.id}/versoes`)).statusCode).toBe(403);
  });

  it('RF-BAS-16 e RN-BAS-01: vencido ganha selo, segue acessível e avisa o autor até a revisão', async () => {
    expect((await ana('POST', '/conhecimento', artigo({ vence_em: '2026-12-01' }))).statusCode).toBe(400);
    const a = await criar(ana, artigo({ vence_em: '2026-12-26' }));
    expect(a.situacao_vencimento).toBe('A_VENCER');
    c.amb.relogio.avancarMinutos(5 * DIA_MIN);
    ana = await c.entrar('ana');
    bia = await c.entrar('bia');
    expect((await bia('GET', `/conhecimento/${a.id}`)).json()).toMatchObject({ situacao_vencimento: 'VENCIDO' });

    const lembretes = () => c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Conhecimento.conhecimento.lembretes(ctx, c.amb.relogio.agora(), new Date(c.amb.relogio.agora().getTime() + 30 * DIA_MIN * 60_000)));
    expect(await lembretes()).toMatchObject([{ destinatarios: [c.ids.ana] }]);
    expect((await ana('GET', '/conhecimento/pendencias')).json()).toHaveLength(1);
    expect((await bia('GET', '/conhecimento/pendencias')).json()).toEqual([]);

    expect((await bia('POST', `/conhecimento/${a.id}/revisao`, { vence_em: '2028-01-01' })).statusCode).toBe(403);
    expect((await ana('POST', `/conhecimento/${a.id}/revisao`, { vence_em: '2028-01-01' })).json()).toMatchObject({ situacao_vencimento: 'VIGENTE' });
    expect(await lembretes()).toEqual([]);
  });

  it('RF-BAS-10 e RN-BAS-03: host de vídeo e limite de upload vêm da configuração', async () => {
    const video = (url: string) => ({ tipo: 'VIDEO', titulo: 'Tour do sistema', assunto_id: assuntoId, area_id: areaId, url, regra: PUBLICO });
    expect((await ana('POST', '/conhecimento', video('https://videos.exemplo.test/1'))).statusCode).toBe(400);
    await criar(ana, video('https://www.youtube.com/watch?v=abcdefghijk'));

    const config = (await admin('GET', '/conhecimento/configuracao')).json<Record<string, unknown>>();
    expect((await ana('PUT', '/conhecimento/configuracao', config)).statusCode).toBe(403);
    expect((await admin('PUT', '/conhecimento/configuracao', { ...config, hosts_video: ['videos.exemplo.test'], limite_upload_mb: 1 })).statusCode).toBe(200);
    await criar(ana, video('https://videos.exemplo.test/1'));

    const grande = anexo(c.ids.ana);
    const guardado = c.amb.w04.dados.anexos.find((a) => a.id === grande);
    if (guardado) guardado.tamanho_bytes = 2 * 1_048_576;
    expect((await ana('POST', '/conhecimento', artigo({ anexos_ids: [grande] }))).statusCode).toBe(400);
    expect((await ana('POST', '/conhecimento', artigo({ anexos_ids: [anexo(c.ids.bia)] }))).statusCode).toBe(400);
  });

  it('RF-BAS-11: fluxo exige capa válida e anexo ou link, e passa por aprovação', async () => {
    const png = (largura: number) => sharp({ create: { width: largura, height: 10, channels: 3, background: '#336699' } }).png().toBuffer();
    await c.amb.w04.armazenamento.salvar('capa-ok', await png(20), 'image/png');
    await c.amb.w04.armazenamento.salvar('capa-grande', await png(2049), 'image/png');
    const fluxo = (extra: Record<string, unknown>) => ({ tipo: 'FLUXO', titulo: 'Fluxo de compras', assunto_id: assuntoId, area_id: areaId, url: 'https://fluxos.exemplo.test/1', regra: PUBLICO, ...extra });
    expect((await ana('POST', '/conhecimento', fluxo({}))).statusCode).toBe(400);
    expect((await ana('POST', '/conhecimento', fluxo({ capa_anexo_id: anexo(c.ids.ana, 'capa-grande') }))).statusCode).toBe(400);
    expect((await ana('POST', '/conhecimento', fluxo({ capa_anexo_id: anexo(c.ids.ana, 'capa-ok'), anexo_id: anexo(c.ids.ana) }))).statusCode).toBe(400);
    expect(await criar(ana, fluxo({ capa_anexo_id: anexo(c.ids.ana, 'capa-ok') }))).toMatchObject({ status_aprovacao: 'EM_APROVACAO', possui_capa: true });
  });

  it('audita as mutações sem gravar o conteúdo', async () => {
    const a = await criar(caio, artigo({ corpo_html: '<p>segredo-do-corpo</p>', regra: regraDepartamento(DEP_B) }));
    expect((await caio('DELETE', `/conhecimento/${a.id}`)).statusCode).toBe(204);
    expect((await caio('GET', `/conhecimento/${a.id}`)).statusCode).toBe(404);
    const registros = JSON.stringify(c.amb.auditoria.registros);
    expect(registros).toContain('conhecimento.excluir');
    expect(registros).not.toContain('segredo-do-corpo');
  });
});
