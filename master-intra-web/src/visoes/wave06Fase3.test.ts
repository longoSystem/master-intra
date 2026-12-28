import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { AxiosError, AxiosHeaders } from 'axios';
import { NivelImpactoUrgencia, PrioridadeChamado, StatusChamado } from '@master-intra/contratos';
import { calcularNotaChecklist } from '@/composables/useAuditoriaInterna';
import { calcularSlaVisual } from '@/composables/useHelpDesk';
import { useHolerites } from '@/composables/useHolerites';
import { useQuadroRecrutamento } from '@/composables/useQuadroRecrutamento';
import { useAuthStore } from '@/stores/auth';
import DetalheHoleriteVisao from '@/visoes/holerites/DetalheHoleriteVisao.vue';
import BibliotecaVisao from '@/visoes/biblioteca/BibliotecaVisao.vue';
import HelpDeskVisao from '@/visoes/helpdesk/HelpDeskVisao.vue';
import * as holeritesApi from '@/servicos/holerites';
import * as recrutamentoApi from '@/servicos/recrutamento';
import * as helpdeskApi from '@/servicos/helpdesk';
import * as bibliotecaApi from '@/servicos/biblioteca';

vi.mock('@/servicos/holerites');
vi.mock('@/servicos/recrutamento');
vi.mock('@/servicos/helpdesk');
vi.mock('@/servicos/biblioteca');

function erroAxios(status: number, codigo: string): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError(codigo, String(status), undefined, undefined, {
    status,
    statusText: codigo,
    headers,
    config: { headers },
    data: { codigo, mensagem: codigo },
  });
}

describe('Wave 06 Fase 3 — Holerite, Recrutamento, Help Desk, Biblioteca e Auditoria Interna', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('CA-07: abrir holerite de outra pessoa (404) exibe tela de não encontrado', async () => {
    vi.mocked(holeritesApi.obterHolerite).mockRejectedValueOnce(erroAxios(404, 'NAO_ENCONTRADO'));

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/holerites', component: { template: '<div />' } },
        { path: '/holerites/:id', component: DetalheHoleriteVisao },
      ],
    });
    await router.push('/holerites/999');
    await router.isReady();

    const wrapper = mount(DetalheHoleriteVisao, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Não encontramos o que você procura');
  });

  it('RN-HOL-02: holerite inicia com valores mascarados e exige reautenticação quando API retorna 401', async () => {
    vi.mocked(holeritesApi.obterHolerite)
      .mockRejectedValueOnce(erroAxios(401, 'REAUTENTICACAO_NECESSARIA'))
      .mockResolvedValueOnce({
        id: 10,
        usuario_id: 1,
        tipo_holerite_id: 1,
        tipo_codigo: 'MENSAL',
        tipo_nome: 'Mensal',
        competencia: '2026-12',
        versao: 1,
        publicado: true,
        publicado_em: '2026-12-05T10:00:00.000Z',
        ciente: false,
        ciente_em: null,
        divergencias_abertas: 0,
        dados: {
          matricula: '123',
          nome_titular: 'Colaborador Teste',
          salario_base: 5000,
          proventos: [{ codigo: '001', descricao: 'Salário', valor: 5000 }],
          descontos: [{ codigo: '101', descricao: 'INSS', valor: 500 }],
          total_proventos: 5000,
          total_descontos: 500,
          valor_liquido: 4500,
        },
        divergencias: [],
      });
    vi.mocked(holeritesApi.reautenticarHolerite).mockResolvedValueOnce({
      token_reautenticacao: 'tok-mem',
      expira_em: '2026-12-27T21:00:00.000Z',
    });

    const hol = useHolerites();
    await hol.abrirHolerite(10);
    expect(hol.exigeReautenticacao.value).toBe(true);
    expect(hol.revelarValores.value).toBe(false);

    const ok = await hol.confirmarIdentidade('SenhaForte123!', 10);
    expect(ok).toBe(true);
    expect(hol.exigeReautenticacao.value).toBe(false);
    expect(hol.holeriteAtual.value?.dados.valor_liquido).toBe(4500);
    expect(hol.revelarValores.value).toBe(false);
  });

  it('RF-REC-05: quadro de recrutamento permite mover candidato entre etapas por teclado', async () => {
    vi.mocked(recrutamentoApi.obterVaga).mockResolvedValueOnce({
      id: 1,
      titulo: 'Dev Fullstack',
      descricao_html: 'Vaga interna',
      requisitos_html: null,
      tipo_divulgacao: 'INTERNA',
      departamento_id: null,
      cargo_id: null,
      unidade_id: null,
      gestor_id: 2,
      status: 'ABERTA',
      etapa_visivel_gestor_ordem: 2,
      publicada_em: '2026-12-01T10:00:00.000Z',
      encerrada_em: null,
      criado_em: '2026-12-01T10:00:00.000Z',
      etapas: [
        { id: 10, vaga_id: 1, nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: true },
        { id: 11, vaga_id: 1, nome: 'Entrevista', ordem: 2, sigilosa_gestor_atual: false },
      ],
    });
    vi.mocked(recrutamentoApi.obterQuadroVaga).mockResolvedValueOnce({
      vaga_id: 1,
      titulo: 'Dev Fullstack',
      colunas: [
        {
          etapa: { id: 10, vaga_id: 1, nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: true },
          candidaturas: [
            {
              id: 50,
              vaga_id: 1,
              etapa_id: 10,
              etapa_nome: 'Triagem',
              etapa_ordem: 1,
              candidato_id: null,
              usuario_id: 3,
              nome_candidato: 'Candidato A',
              email_candidato: null,
              interna: true,
              sigilosa: true,
              status: 'ATIVA',
              curriculo_resumo: null,
              criado_em: '2026-12-02T10:00:00.000Z',
              atualizado_em: '2026-12-02T10:00:00.000Z',
            },
          ],
        },
        {
          etapa: { id: 11, vaga_id: 1, nome: 'Entrevista', ordem: 2, sigilosa_gestor_atual: false },
          candidaturas: [],
        },
      ],
    });
    vi.mocked(recrutamentoApi.moverEtapaCandidatura).mockResolvedValueOnce({
      id: 50,
      vaga_id: 1,
      etapa_id: 11,
      etapa_nome: 'Entrevista',
      etapa_ordem: 2,
      candidato_id: null,
      usuario_id: 3,
      nome_candidato: 'Candidato A',
      email_candidato: null,
      interna: true,
      sigilosa: false,
      status: 'ATIVA',
      curriculo_resumo: null,
      criado_em: '2026-12-02T10:00:00.000Z',
      atualizado_em: '2026-12-03T10:00:00.000Z',
    });

    const rec = useQuadroRecrutamento();
    await rec.carregarDetalheVaga(1, true);
    const moveu = await rec.moverCandidaturaPorTeclado(50, 'proxima');
    expect(moveu).toBe(true);
    expect(rec.quadro.value?.colunas[0]?.candidaturas).toHaveLength(0);
    expect(rec.quadro.value?.colunas[1]?.candidaturas).toHaveLength(1);
  });

  it('RF-HLP-03 / fail-closed: calcula SLA visual com texto e exibe 404 se Help Desk estiver desligado', async () => {
    const sla = calcularSlaVisual(
      {
        id: 1,
        numero: 100,
        solicitante_id: 1,
        solicitante_nome: 'Pessoa',
        grupo_id: 1,
        grupo_nome: 'TI',
        categoria_id: 1,
        categoria_nome: 'Acesso',
        atendente_id: null,
        atendente_nome: null,
        titulo: 'Sem acesso',
        descricao_html: 'Detalhes',
        impacto: NivelImpactoUrgencia.MEDIO,
        urgencia: NivelImpactoUrgencia.MEDIO,
        prioridade: PrioridadeChamado.MEDIA,
        status: StatusChamado.AGUARDANDO_SOLICITANTE,
        sla_resposta_ate: '2026-12-27T21:00:00.000Z',
        sla_solucao_ate: '2026-12-28T21:00:00.000Z',
        primeira_resposta_em: null,
        pausado_em: '2026-12-27T20:00:00.000Z',
        tempo_pausado_segundos: 0,
        resolvido_em: null,
        encerrado_em: null,
        criado_em: '2026-12-27T19:00:00.000Z',
      },
      new Date('2026-12-27T20:10:00.000Z'),
    );
    expect(sla.texto).toBe('SLA pausado');

    vi.mocked(helpdeskApi.listarGruposHelpDesk).mockRejectedValueOnce(erroAxios(404, 'NAO_ENCONTRADO'));
    vi.mocked(helpdeskApi.listarCategoriasHelpDesk).mockRejectedValueOnce(erroAxios(404, 'NAO_ENCONTRADO'));

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/help-desk', component: HelpDeskVisao },
      ],
    });
    await router.push('/help-desk');
    await router.isReady();

    const wrapper = mount(HelpDeskVisao, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.text()).toContain('Não encontramos o que você procura');
  });

  it('RF-BIB-02 / permissões: Biblioteca renderiza estado vazio e oculta botão Adicionar sem GERENCIAR', async () => {
    vi.mocked(bibliotecaApi.listarObras).mockResolvedValueOnce({
      itens: [],
      paginacao: { pagina: 1, por_pagina: 20, total: 0, faixa_inicio: 0, faixa_fim: 0 },
    });
    vi.mocked(bibliotecaApi.listarEmprestimos).mockResolvedValueOnce({
      itens: [],
      paginacao: { pagina: 1, por_pagina: 20, total: 0, faixa_inicio: 0, faixa_fim: 0 },
    });
    vi.mocked(bibliotecaApi.listarMinhasReservas).mockResolvedValueOnce([]);
    vi.mocked(bibliotecaApi.obterRegrasBiblioteca).mockResolvedValueOnce({
      limite_itens: 2,
      dias_emprestimo: 15,
      max_renovacoes: 1,
    });

    const auth = useAuthStore();
    auth.eu = {
      usuario: {
        id: 1,
        empresa_id: 1,
        nome: 'Leitor',
        email: 'leitor@empresa.com',
        situacao: 'ATIVO',
        mfa_ativo: false,
        exige_troca_senha: false,
      },
      permissoes: [{ modulo: 'BIB', recurso: 'BIB', acao: 'VISUALIZAR', escopo: 'TODOS' }],
      perfis: [],
      modulos: [],
    };

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/biblioteca', component: BibliotecaVisao },
      ],
    });
    await router.push('/biblioteca');
    await router.isReady();

    const wrapper = mount(BibliotecaVisao, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Nenhuma obra encontrada no acervo.');
    expect(wrapper.text()).not.toContain('Cadastrar obra');
  });

  it('RF-AUD-03: calcula nota ponderada do checklist corretamente', () => {
    const nota = calcularNotaChecklist(
      {
        id: 1,
        nome: 'ISO 9001',
        descricao: null,
        ativo: true,
        perguntas: [
          { id: 1, modelo_id: 1, texto: 'P1', peso: 3, ordem: 1 },
          { id: 2, modelo_id: 1, texto: 'P2', peso: 1, ordem: 2 },
        ],
      },
      [
        { pergunta_id: 1, conforme: true },
        { pergunta_id: 2, conforme: false },
      ],
    );
    expect(nota).toBe(75);
  });
});
