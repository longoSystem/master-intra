import {
  PerfilAcessoCodigo,
  type AreaFluxoDto,
  type CaixasRequisicaoDto,
  type DelegacaoDto,
  type EtiquetaRequisicaoDto,
  type IndicadoresFluxoDto,
  type LinhaRelatorioFluxoDto,
  type MeuFluxoDto,
  type ProdutividadeFluxoDto,
  type RequisicaoDetalheDto,
  type RequisicaoResumoDto,
  type SimulacaoFluxoDto,
} from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, DEP_B, PUBLICO, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

const HORA = 60;
const DIA = 24 * HORA;
const PERIODO = 'de=2026-12-01&ate=2026-12-31';

describe('Rotas HTTP — requisições e construtor de fluxos', () => {
  let c: CenarioRotas;
  let admin: Cliente;
  let gestor: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;
  let areaId: number;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Davi Admin', departamento_id: DEP_A });
    [admin, gestor, ana, bia, caio] = [cliente('admin'), cliente('gestor'), cliente('ana'), cliente('bia'), cliente('caio')];
    areaId = (await ok(admin('POST', '/requisicoes/gestao/areas', { nome: 'Compras', descricao: null, icone: 'pasta', ordem: 1 }), 201)).json<AreaFluxoDto>().id;
  });
  afterEach(() => c.app.close());

  /** Entra no primeiro uso e de novo quando o relógio avança, pois a sessão expira com ele. */
  function cliente(usuario: string): Cliente {
    let sessao: { em: number; chamar: Cliente } | null = null;
    return async (...args) => {
      const em = c.amb.relogio.agora().getTime();
      if (sessao?.em !== em) sessao = { em, chamar: await c.entrar(usuario) };
      return sessao.chamar(...args);
    };
  }
  async function ok(chamada: ReturnType<Cliente>, status = 200) {
    const r = await chamada;
    expect(r.statusCode, r.body).toBe(status);
    return r;
  }
  const pessoa = (chave: string, responsavel_id: number, extra: Record<string, unknown> = {}) => ({ chave, nome: `Etapa ${chave}`, tipo_responsavel: 'PESSOA', responsavel_id, prazo_horas_uteis: 8, ...extra });
  const superior = (extra: Record<string, unknown> = {}) => ({ chave: 'chefia', nome: 'Chefia', tipo_responsavel: 'SUPERIOR', prazo_horas_uteis: 8, ...extra });
  const VALOR = { chave: 'valor', rotulo: 'Valor', tipo: 'MOEDA', obrigatorio: true };

  /** Fluxo gerido por Gabriel e já publicado. */
  async function publicar(etapas: Record<string, unknown>[], extra: Record<string, unknown> = {}, campos: Record<string, unknown>[] = [VALOR]): Promise<number> {
    const { id } = (await ok(admin('POST', '/requisicoes/gestao/fluxos', { area_id: areaId, gestor_id: c.ids.gestor, nome: 'Compra de material', regra: PUBLICO, ...extra }), 201)).json<{ id: number }>();
    await novaVersao(id, etapas, campos);
    return id;
  }
  async function novaVersao(id: number, etapas: Record<string, unknown>[], campos: Record<string, unknown>[] = [VALOR]) {
    await ok(gestor('PUT', `/requisicoes/gestao/fluxos/${id}/rascunho`, { etapas, campos }));
    await ok(gestor('POST', `/requisicoes/gestao/fluxos/${id}/publicar`));
  }
  const abrir = async (quem: Cliente, fluxo_id: number, extra: Record<string, unknown> = {}): Promise<RequisicaoDetalheDto> =>
    (await ok(quem('POST', '/requisicoes', { fluxo_id, titulo: 'Cadeiras', respostas: { valor: 100 }, anexo_ids: [], ...extra }), 201)).json();
  const tramitar = (quem: Cliente, id: number, acao: string, extra: Record<string, unknown> = {}) => quem('POST', `/requisicoes/${id}/tramites`, { acao, ...extra });
  const ver = async (quem: Cliente, id: number): Promise<RequisicaoDetalheDto> => (await ok(quem('GET', `/requisicoes/${id}`))).json();
  const caixa = async (quem: Cliente, query: string): Promise<number[]> => (await ok(quem('GET', `/requisicoes?${query}`))).json<{ itens: RequisicaoResumoDto[] }>().itens.map((r) => r.id);
  const avisos = (usuarioId: number, tipo: string) => c.amb.w04.dados.notificacoes.filter((n) => n.usuarioId === usuarioId && n.tipo === tipo).length;
  const escalonar = () => c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Requisicoes.prazos.escalonar(ctx, c.amb.relogio.agora()));

  describe('construtor de fluxos', () => {
    it('exige sessão e permissão, e valida a entrada', async () => {
      expect((await c.app.inject({ method: 'GET', url: '/api/v1/requisicoes' })).statusCode).toBe(401);
      await ok(ana('POST', '/requisicoes/gestao/areas', { nome: 'Outra', descricao: null, icone: 'pasta', ordem: 1 }), 403);
      await ok(admin('POST', '/requisicoes/gestao/fluxos', { nome: '' }), 400);
      const id = await publicar([superior()]);
      // Quem não gere o fluxo não descobre que ele existe na gestão (CA-04).
      await ok(ana('GET', `/requisicoes/gestao/fluxos/${id}/versoes`), 404);
      await ok(ana('PUT', `/requisicoes/gestao/fluxos/${id}/rascunho`, { etapas: [superior()], campos: [] }), 404);
      await ok(gestor('POST', `/requisicoes/gestao/fluxos/${id}/publicar`), 409);
      await ok(admin('DELETE', `/requisicoes/gestao/areas/${areaId}`), 409);
    });

    it('recusa definição incoerente', async () => {
      const id = await publicar([superior()]);
      const salvar = (etapas: Record<string, unknown>[], campos: Record<string, unknown>[] = [VALOR]) => gestor('PUT', `/requisicoes/gestao/fluxos/${id}/rascunho`, { etapas, campos });
      const desvio = (etapa_destino: string, campo = 'valor') => superior({ regras_desvio: [{ condicoes: [{ campo, operador: 'MAIOR', valor: 1 }], etapa_destino }] });
      await ok(salvar([], []));
      await ok(gestor('POST', `/requisicoes/gestao/fluxos/${id}/publicar`), 400);
      await ok(salvar([desvio('inexistente')]), 400);
      await ok(salvar([desvio('fim', 'inexistente'), pessoa('fim', c.ids.bia)]), 400);
      await ok(salvar([superior(), superior()]), 400);
      await ok(salvar([pessoa('a', 999_999)]), 400);
    });

    it('simula o caminho com respostas de exemplo sem gravar', async () => {
      const acima = { regras_desvio: [{ condicoes: [{ campo: 'valor', operador: 'MAIOR', valor: 1000 }], etapa_destino: 'c' }] };
      const id = await publicar([pessoa('a', c.ids.bia, acima), pessoa('b', c.ids.caio), pessoa('c', c.ids.com)]);
      const caminho = async (valor: number) => (await ok(gestor('POST', `/requisicoes/gestao/fluxos/${id}/simular`, { respostas: { valor } }))).json<SimulacaoFluxoDto>().caminho.map((e) => e.chave);
      expect(await caminho(5000)).toEqual(['a', 'c']);
      expect(await caminho(10)).toEqual(['a', 'b', 'c']);
      expect(c.amb.requisicoes.requisicoes).toHaveLength(0);
    });

    it('mostra no catálogo só fluxos publicados e visíveis, com a página "Saber mais"', async () => {
      const id = await publicar([superior()], { regra: regraDepartamento(DEP_B) });
      const catalogo = async (quem: Cliente) => (await ok(quem('GET', '/requisicoes/catalogo'))).body;
      expect(await catalogo(caio)).toContain('Compra de material');
      expect(await catalogo(ana)).not.toContain('Compra de material');
      expect((await ok(caio('GET', `/requisicoes/fluxos/${id}`))).body).toContain('Chefia');
      await ok(ana('GET', `/requisicoes/fluxos/${id}`), 404);
      await ok(ana('POST', '/requisicoes', { fluxo_id: id, respostas: { valor: 1 }, anexo_ids: [] }), 404);
    });
  });

  describe('CA-02: devolução, pausa do prazo e versão fixa', () => {
    it('devolver exige justificativa, pausa o prazo e o reenvio retoma o tempo restante', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia)]));
      expect(r.prazo_em).toBe('2026-12-23T21:00:00.000Z');
      c.amb.relogio.avancarMinutos(2 * HORA);

      await ok(tramitar(bia, r.id, 'DEVOLVER'), 400);
      await ok(tramitar(bia, r.id, 'DEVOLVER', { justificativa: '   ' }), 400);
      expect((await ver(bia, r.id)).status).toBe('EM_ANDAMENTO');

      await ok(tramitar(bia, r.id, 'DEVOLVER', { justificativa: 'Falta o orçamento' }));
      expect(await ver(ana, r.id)).toMatchObject({ status: 'DEVOLVIDA', prazo_pausado: true });
      expect(avisos(c.ids.ana, 'requisicao.devolvida')).toBe(1);

      // Um dia parada não consome prazo: das 8h restam 6h, contadas a partir das 11h de quinta.
      c.amb.relogio.avancarMinutos(DIA);
      await escalonar();
      expect(c.amb.requisicoes.tramites.some((t) => t.acao === 'ESCALONAR')).toBe(false);
      await ok(bia('PUT', `/requisicoes/${r.id}`, { titulo: 'Cadeiras', respostas: { valor: 1 }, anexo_ids: [], enviar: true }), 403);
      await ok(ana('PUT', `/requisicoes/${r.id}`, { titulo: 'Cadeiras', respostas: { valor: 120 }, anexo_ids: [], enviar: true }));
      expect(await ver(bia, r.id)).toMatchObject({ status: 'EM_ANDAMENTO', prazo_pausado: false, prazo_em: '2026-12-24T21:00:00.000Z', respostas: { valor: 120 } });
    });

    it('requisição aberta permanece na versão original após nova publicação', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      const antiga = await abrir(ana, fluxo);
      await novaVersao(fluxo, [pessoa('x', c.ids.caio), pessoa('y', c.ids.bia)]);
      const nova = await abrir(ana, fluxo);

      expect([antiga.versao, nova.versao]).toEqual([1, 2]);
      expect(nova.responsavel?.id).toBe(c.ids.caio);
      await ok(tramitar(bia, antiga.id, 'APROVAR'));
      const fim = await ver(ana, antiga.id);
      expect(fim).toMatchObject({ versao: 1, status: 'CONCLUIDA' });
      expect(fim.progresso.map((p) => p.nome)).toEqual(['Etapa a']);
    });
  });

  describe('tramitação', () => {
    it('percorre as etapas, audita, avisa e publica o evento de conclusão', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia), pessoa('b', c.ids.caio)]));
      await ok(tramitar(caio, r.id, 'APROVAR'), 404);
      await ok(tramitar(bia, r.id, 'APROVAR'));
      expect((await ver(caio, r.id)).progresso.map((p) => p.situacao)).toEqual(['CONCLUIDA', 'ATUAL']);
      await ok(tramitar(bia, r.id, 'APROVAR'), 403);
      await ok(tramitar(caio, r.id, 'APROVAR'));

      expect(await ver(ana, r.id)).toMatchObject({ status: 'CONCLUIDA', prazo_em: null });
      expect(c.amb.requisicoes.concluidas).toHaveLength(1);
      expect(c.amb.auditoria.acoes()).toEqual(expect.arrayContaining(['fluxo.versao.publicar', 'requisicao.enviar', 'requisicao.aprovar']));
      await ok(tramitar(caio, r.id, 'APROVAR'), 409);
    });

    it('aplica o desvio condicional', async () => {
      const acima = { regras_desvio: [{ condicoes: [{ campo: 'valor', operador: 'MAIOR', valor: 1000 }], etapa_destino: 'diretoria' }] };
      const fluxo = await publicar([pessoa('a', c.ids.bia, acima), pessoa('compras', c.ids.caio), pessoa('diretoria', c.ids.com)]);
      const cara = await abrir(ana, fluxo, { respostas: { valor: 5000 } });
      const barata = await abrir(ana, fluxo, { respostas: { valor: 10 } });
      await ok(tramitar(bia, cara.id, 'APROVAR'));
      await ok(tramitar(bia, barata.id, 'APROVAR'));
      const desviada = await ver(ana, cara.id);
      expect(desviada.etapa?.nome).toBe('Etapa diretoria');
      expect(desviada.progresso.map((p) => p.situacao)).toEqual(['CONCLUIDA', 'PULADA', 'ATUAL']);
      expect((await ver(ana, barata.id)).etapa?.nome).toBe('Etapa compras');
    });

    it('envia ao superior e, sem superior cadastrado, ao gestor do fluxo com aviso (RN-REQ-06)', async () => {
      const fluxo = await publicar([superior()]);
      c.amb.banco.usuario(c.ids.ana).superior_id = c.ids.bia;
      expect((await abrir(ana, fluxo)).responsavel?.id).toBe(c.ids.bia);

      const orfa = await abrir(caio, fluxo);
      expect(orfa.responsavel?.id).toBe(c.ids.gestor);
      expect(orfa.tramites.find((t) => t.acao === 'ENCAMINHAR')).toMatchObject({ ator: null, encaminhado_para: { id: c.ids.gestor } });
      expect(avisos(c.ids.gestor, 'requisicao.sem_responsavel')).toBe(1);
    });

    it('impede o solicitante de decidir a própria requisição, inclusive por delegação', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      const r = await abrir(ana, fluxo);
      await ok(tramitar(ana, r.id, 'APROVAR'), 403);
      await ok(bia('POST', '/requisicoes/delegacoes', { delegado_id: c.ids.ana, inicio_em: '2026-12-23T12:00:00Z', fim_em: '2026-12-30T12:00:00Z' }), 201);
      await ok(tramitar(ana, r.id, 'APROVAR'), 403);
      await ok(tramitar(bia, r.id, 'ENCAMINHAR', { encaminhado_para_id: c.ids.ana }), 400);
      // Etapa cujo responsável fixo é o próprio solicitante.
      expect((await abrir(bia, fluxo)).responsavel?.id).toBe(c.ids.gestor);
    });

    it('delega temporariamente e registra em nome de quem foi a decisão (RF-REQ-22)', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia), pessoa('b', c.ids.bia)]));
      await ok(caio('GET', `/requisicoes/${r.id}`), 404);
      const d = (await ok(bia('POST', '/requisicoes/delegacoes', { delegado_id: c.ids.caio, inicio_em: '2026-12-23T12:00:00Z', fim_em: '2026-12-30T12:00:00Z' }), 201)).json<DelegacaoDto>();
      await ok(tramitar(caio, r.id, 'APROVAR'));
      expect((await ver(ana, r.id)).tramites.find((t) => t.acao === 'APROVAR')).toMatchObject({ ator: { id: c.ids.caio }, delegado_de: { id: c.ids.bia } });
      await ok(bia('DELETE', `/requisicoes/delegacoes/${d.id}`), 204);
      await ok(tramitar(caio, r.id, 'APROVAR'), 403);
    });

    it('encaminha, comenta, reprova com justificativa e cancela', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      const r = await abrir(ana, fluxo);
      await ok(tramitar(bia, r.id, 'ENCAMINHAR', { encaminhado_para_id: c.ids.caio }));
      await ok(tramitar(ana, r.id, 'COMENTAR', { justificativa: 'É urgente' }));
      await ok(tramitar(caio, r.id, 'REPROVAR'), 400);
      await ok(tramitar(caio, r.id, 'REPROVAR', { justificativa: 'Sem verba' }));
      expect((await ver(ana, r.id)).status).toBe('REPROVADA');
      expect(c.amb.requisicoes.concluidas).toHaveLength(0);

      const outra = await abrir(ana, fluxo);
      await ok(tramitar(bia, outra.id, 'CANCELAR'), 409);
      await ok(tramitar(ana, outra.id, 'CANCELAR'));
      expect((await ver(ana, outra.id)).status).toBe('CANCELADA');
    });

    it('valida respostas no envio e aceita rascunho incompleto', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      await ok(ana('POST', '/requisicoes', { fluxo_id: fluxo, respostas: {}, anexo_ids: [] }), 400);
      await ok(ana('POST', '/requisicoes', { fluxo_id: fluxo, respostas: { valor: 'muito' }, anexo_ids: [] }), 400);
      const rascunho = await abrir(ana, fluxo, { respostas: {}, enviar: false });
      expect(rascunho.status).toBe('RASCUNHO');
      await ok(bia('GET', `/requisicoes/${rascunho.id}`), 404);
    });

    it('protege os anexos: só quem vê a requisição baixa', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)], { permite_anexos: true });
      await c.amb.w04.armazenamento.salvar('orcamento', Buffer.from('conteudo'), 'image/png');
      const anexo = c.amb.w05.criarImagem(c.empresa, c.ids.ana, 'orcamento');
      const alheio = c.amb.w05.criarImagem(c.empresa, c.ids.caio);
      await ok(ana('POST', '/requisicoes', { fluxo_id: fluxo, respostas: { valor: 1 }, anexo_ids: [alheio] }), 400);
      const r = await abrir(ana, fluxo, { anexo_ids: [anexo] });
      expect(r.anexos.map((a) => a.id)).toEqual([anexo]);
      await ok(bia('GET', `/requisicoes/${r.id}/anexos/${anexo}`));
      await ok(caio('GET', `/requisicoes/${r.id}/anexos/${anexo}`), 404);
    });
  });

  describe('prazos (RF-REQ-20, RF-REQ-07)', () => {
    it('escalona uma vez por prazo vencido e libera a decisão ao gestor do fluxo', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia)]));
      await ok(tramitar(gestor, r.id, 'APROVAR'), 403);
      c.amb.relogio.avancarMinutos(DIA);
      await escalonar();
      await escalonar();
      expect(c.amb.requisicoes.tramites.filter((t) => t.acao === 'ESCALONAR')).toHaveLength(1);
      expect(avisos(c.ids.gestor, 'requisicao.escalonada')).toBe(1);
      expect((await ver(bia, r.id)).atrasada).toBe(true);
      await ok(tramitar(gestor, r.id, 'APROVAR'));
    });

    it('lembra do prazo próximo e das requisições paradas', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia)]));
      const lembrar = () => {
        const agora = c.amb.relogio.agora();
        return c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Requisicoes.prazos.lembretes(ctx, agora, new Date(agora.getTime() + 86_400_000)));
      };
      expect(await lembrar()).toMatchObject([{ tipo: 'requisicao.prazo_proximo', destinatarios: [c.ids.bia] }]);
      await ok(tramitar(bia, r.id, 'DEVOLVER', { justificativa: 'Ajuste' }));
      expect(await lembrar()).toEqual([]);
      c.amb.relogio.avancarMinutos(6 * DIA);
      expect(await lembrar()).toMatchObject([{ tipo: 'requisicao.sem_atualizacao', destinatarios: [c.ids.ana] }]);
    });
  });

  describe('fluxos sensíveis (RN-REQ-04)', () => {
    it('cifra respostas e justificativas e restringe gestão e relatório', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)], { nome: 'Relato confidencial', sensibilidade: 'SAUDE' }, [{ chave: 'relato', rotulo: 'Relato', tipo: 'TEXTO', obrigatorio: true }]);
      const r = await abrir(ana, fluxo, { titulo: 'Relato', respostas: { relato: 'texto sigiloso' } });
      await ok(tramitar(bia, r.id, 'DEVOLVER', { justificativa: 'motivo sigiloso' }));

      const gravado = JSON.stringify(c.amb.requisicoes.respostas.map((x) => x.valor)) + JSON.stringify(c.amb.requisicoes.tramites.map((t) => t.justificativa ?? null));
      expect(gravado).not.toContain('sigiloso');
      expect(await ver(ana, r.id)).toMatchObject({ respostas: { relato: 'texto sigiloso' } });
      expect((await ver(ana, r.id)).tramites.at(-1)?.justificativa).toBe('motivo sigiloso');
      await ok(admin('GET', `/requisicoes/${r.id}`), 404);

      const [linha] = (await ok(gestor('GET', `/requisicoes/fluxos/${fluxo}/relatorio?${PERIODO}`))).json<{ itens: LinhaRelatorioFluxoDto[] }>().itens;
      expect(linha).toMatchObject({ restrito: true, titulo: null, solicitante: null, respostas: null });
    });
  });

  describe('caixas, etiquetas e relatórios', () => {
    it('separa entrada, saída e pendentes, filtra e ordena', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      const r1 = await abrir(ana, fluxo, { titulo: 'Cadeiras' });
      const r2 = await abrir(ana, fluxo, { titulo: 'Mesas' });
      expect(await caixa(ana, 'caixa=SAIDA&ordenar_por=numero&direcao=asc')).toEqual([r1.id, r2.id]);
      expect(await caixa(ana, 'caixa=SAIDA&ordenar_por=numero&direcao=desc&por_pagina=1&pagina=2')).toEqual([r1.id]);
      expect(await caixa(ana, 'caixa=ENTRADA')).toEqual([]);
      expect(await caixa(bia, 'caixa=PENDENTES&busca=mesa')).toEqual([r2.id]);
      expect(await caixa(caio, 'caixa=TODAS')).toEqual([]);
      await ok(bia('GET', '/requisicoes?ordenar_por=senha'), 400);

      await ok(tramitar(bia, r1.id, 'APROVAR'));
      expect(await caixa(bia, 'caixa=PENDENTES')).toEqual([r2.id]);
      expect(await caixa(bia, 'caixa=ENTRADA&situacao=ARQUIVADOS')).toEqual([r1.id]);
      expect((await ok(bia('GET', '/requisicoes/caixas'))).json<CaixasRequisicaoDto>()).toMatchObject({ entrada: 1, saida: 0, pendentes: 1 });
      c.amb.relogio.avancarMinutos(3 * DIA);
      expect(await caixa(ana, 'sem_atualizacao_dias=3')).toEqual([r2.id]);
      expect(await caixa(ana, 'sem_atualizacao_dias=4')).toEqual([]);
      expect((await ok(gestor('GET', '/requisicoes/meus-fluxos'))).json<MeuFluxoDto[]>()).toMatchObject([{ id: fluxo, gestor: true }]);
    });

    it('mantém etiquetas pessoais', async () => {
      const r = await abrir(ana, await publicar([pessoa('a', c.ids.bia)]));
      const etiqueta = (await ok(ana('POST', '/requisicoes/etiquetas', { nome: 'Urgente', cor: '#AA0000' }), 201)).json<EtiquetaRequisicaoDto>();
      await ok(ana('POST', '/requisicoes/etiquetas', { nome: 'X', cor: 'vermelho' }), 400);
      await ok(ana('PUT', `/requisicoes/${r.id}/etiquetas`, { etiqueta_ids: [etiqueta.id] }));
      expect(await caixa(ana, `etiqueta_id=${etiqueta.id}`)).toEqual([r.id]);
      expect((await ver(bia, r.id)).etiquetas).toEqual([]);
      await ok(bia('PUT', `/requisicoes/etiquetas/${etiqueta.id}`, { nome: 'Minha', cor: '#000000' }), 404);
    });

    it('entrega indicadores, produtividade e exportação só a quem gere o fluxo', async () => {
      const fluxo = await publicar([pessoa('a', c.ids.bia)]);
      const r = await abrir(ana, fluxo);
      await abrir(ana, fluxo);
      c.amb.relogio.avancarMinutos(2 * HORA);
      await ok(tramitar(bia, r.id, 'APROVAR'));
      const base = `/requisicoes/fluxos/${fluxo}`;
      expect((await ok(gestor('GET', `${base}/indicadores?${PERIODO}`))).json<IndicadoresFluxoDto>()).toMatchObject({ total: 2, atrasadas: 0, media_horas_conclusao: 2 });
      expect((await ok(gestor('GET', `${base}/produtividade?${PERIODO}`))).json<ProdutividadeFluxoDto>()).toMatchObject([{ responsavel: { id: c.ids.bia }, aprovadas: 1, media_horas_decisao: 2 }]);
      const xlsx = await ok(gestor('GET', `${base}/exportar?${PERIODO}`));
      expect(xlsx.rawPayload.subarray(0, 2).toString()).toBe('PK');
      expect(c.amb.auditoria.acoes()).toContain('fluxo.relatorio.exportar');
      await ok(ana('GET', `${base}/relatorio?${PERIODO}`), 404);
      await ok(gestor('GET', `${base}/relatorio?de=2026-12-31&ate=2026-12-01`), 400);
    });

    it('alimenta as pendências da página inicial (RF-INI-11)', async () => {
      await abrir(ana, await publicar([pessoa('a', c.ids.bia)]));
      expect((await ok(bia('GET', '/inicio/pendencias'))).body).toContain('/requisicoes');
      expect((await ok(caio('GET', '/inicio/pendencias'))).body).not.toContain('/requisicoes');
    });
  });
});
