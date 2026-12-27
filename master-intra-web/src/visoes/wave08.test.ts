import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import {
  FormatoCurso,
  GrupoCurso,
  LocalCurso,
  SituacaoMatricula,
  SituacaoVencimento,
  StatusAprovacaoConhecimento,
  TipoItemConhecimento,
  Visibilidade,
  VisibilidadeCurso,
  type CursoDetalheDto,
  type InicioConhecimentoDto,
  type ItemConhecimentoResumoDto,
  type PainelCapacitacaoDto,
  type VerificacaoCertificadoDto,
} from '@master-intra/contratos';
import { certificadoDisponivel, validarCursoRapido } from '@/composables/useCapacitacao';
import { usePerguntaConhecimento } from '@/composables/usePerguntaConhecimento';
import { useAuthStore } from '@/stores/auth';
import CapacitacaoVisao from '@/visoes/capacitacao/CapacitacaoVisao.vue';
import VerificarCertificadoVisao from '@/visoes/capacitacao/VerificarCertificadoVisao.vue';
import ConhecimentoVisao from '@/visoes/conhecimento/ConhecimentoVisao.vue';

const {
  mockSugerirConhecimento,
  mockBuscarInicioConhecimento,
  mockListarAssuntosConhecimento,
  mockListarPendenciasConhecimento,
  mockBuscarPainelCapacitacao,
  mockListarAreasCapacitacao,
  mockListarCursos,
  mockVerificarCertificadoPublico,
} = vi.hoisted(() => ({
  mockSugerirConhecimento: vi.fn(),
  mockBuscarInicioConhecimento: vi.fn(),
  mockListarAssuntosConhecimento: vi.fn(),
  mockListarPendenciasConhecimento: vi.fn(),
  mockBuscarPainelCapacitacao: vi.fn(),
  mockListarAreasCapacitacao: vi.fn(),
  mockListarCursos: vi.fn(),
  mockVerificarCertificadoPublico: vi.fn(),
}));

vi.mock('@/servicos/conhecimento', () => ({
  sugerirConhecimento: mockSugerirConhecimento,
  buscarInicioConhecimento: mockBuscarInicioConhecimento,
  listarAssuntosConhecimento: mockListarAssuntosConhecimento,
  listarPendenciasConhecimento: mockListarPendenciasConhecimento,
  listarConhecimento: vi.fn().mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 20, total: 0, total_paginas: 0 } }),
  listarPontuacaoConhecimento: vi.fn().mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 20, total: 0, total_paginas: 0 } }),
  criarConhecimento: vi.fn(),
}));

vi.mock('@/servicos/capacitacao', () => ({
  buscarPainelCapacitacao: mockBuscarPainelCapacitacao,
  listarAreasCapacitacao: mockListarAreasCapacitacao,
  listarCursos: mockListarCursos,
  verificarCertificadoPublico: mockVerificarCertificadoPublico,
}));

function criarRoteadorTeste(inicial: string) {
  const Vazio = defineComponent({ template: '<div />' });
  const roteador = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'inicio', component: Vazio },
      { path: '/base-conhecimento', name: 'conhecimento', component: Vazio },
      { path: '/base-conhecimento/:id', name: 'conhecimento-detalhe', component: Vazio },
      { path: '/base-conhecimento/configuracoes', name: 'conhecimento-configuracoes', component: Vazio },
      { path: '/capacitacao', name: 'capacitacao', component: Vazio },
      { path: '/capacitacao/trilhas', name: 'capacitacao-trilhas', component: Vazio },
      { path: '/capacitacao/certificados', name: 'capacitacao-certificados', component: Vazio },
      { path: '/capacitacao/equipe', name: 'capacitacao-equipe', component: Vazio },
      { path: '/capacitacao/configuracoes', name: 'capacitacao-configuracoes', component: Vazio },
      { path: '/capacitacao/cursos/:id', name: 'capacitacao-curso', component: Vazio },
      { path: '/verificar-certificado/:codigo?', name: 'verificar-certificado', component: Vazio },
    ],
  });
  void roteador.push(inicial);
  return roteador;
}

const resumoExemplo: ItemConhecimentoResumoDto = {
  id: 1,
  tipo: TipoItemConhecimento.ARTIGO,
  titulo: 'Como solicitar reembolso',
  pergunta: null,
  autor: { id: 10, nome: 'Ana Souza' },
  assunto: { id: 1, nome: 'Financeiro' },
  area: { id: 1, nome: 'Operações' },
  palavras_relacionadas: [],
  status_aprovacao: StatusAprovacaoConhecimento.NAO_REQUERIDA,
  situacao_vencimento: SituacaoVencimento.VIGENTE,
  vence_em: null,
  possui_capa: false,
  total_respostas: 0,
  possui_melhor_resposta: false,
  total_visualizacoes: 12,
  arquivado: false,
  publicado_em: '2026-12-20T12:00:00.000Z',
  criado_em: '2026-12-20T12:00:00.000Z',
};

describe('usePerguntaConhecimento (RF-BAS-02/03, RN-BAS-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exige confirmação das sugestões antes de avançar para etapa 2 e valida palavras relacionadas', async () => {
    mockSugerirConhecimento.mockResolvedValue({ itens: [resumoExemplo] });

    const fluxo = usePerguntaConhecimento();
    fluxo.pergunta.value = 'Como funciona o reembolso de viagem?';
    await fluxo.atualizarSugestoes(fluxo.pergunta.value);

    expect(fluxo.sugestoes.value).toHaveLength(1);
    expect(fluxo.precisaConfirmarSugestoes.value).toBe(true);
    expect(fluxo.avancarEtapa()).toBe(false);
    expect(fluxo.erro.value).toBeTruthy();

    fluxo.confirmarNenhumaSolucao();
    expect(fluxo.avancarEtapa()).toBe(true);
    expect(fluxo.etapa.value).toBe(2);

    expect(fluxo.adicionarPalavra('abc')).toBe(false);
    expect(fluxo.adicionarPalavra('reembolso')).toBe(true);
    expect(fluxo.adicionarPalavra('Reembolso')).toBe(false);
    expect(fluxo.adicionarPalavra('viagem')).toBe(true);
    expect(fluxo.adicionarPalavra('despesas')).toBe(true);
    expect(fluxo.adicionarPalavra('extra')).toBe(false);

    const entrada = fluxo.montarEntrada();
    expect(entrada).not.toBeNull();
    expect(entrada?.tipo).toBe(TipoItemConhecimento.PERGUNTA);
  });
});

describe('ConhecimentoVisao (RF-BAS-01/14/15)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('renderiza botões conforme permissão e estado vazio quando não há recentes', async () => {
    const auth = useAuthStore();
    auth.eu = {
      usuario: {
        id: 1,
        empresa_id: 1,
        nome: 'Juliano',
        email: 'juliano@exemplo.test',
        situacao: 'ATIVO',
        exige_troca_senha: false,
        mfa_ativo: false,
      },
      permissoes: [{ modulo: 'BAS', recurso: 'BAS', acao: 'VISUALIZAR', escopo: 'TODOS' }],
      perfis: [],
      modulos: [],
    };

    const inicioVazio: InicioConhecimentoDto = {
      assuntos_populares: [],
      totais_por_tipo: [{ tipo: TipoItemConhecimento.PERGUNTA, total: 0 }],
      recentes: [],
      mais_acessados: [],
      meus_pontos: 15,
    };
    mockBuscarInicioConhecimento.mockResolvedValue(inicioVazio);
    mockListarAssuntosConhecimento.mockResolvedValue([]);
    mockListarPendenciasConhecimento.mockResolvedValue([]);

    const roteador = criarRoteadorTeste('/base-conhecimento');
    await roteador.isReady();

    const wrapper = mount(ConhecimentoVisao, { global: { plugins: [roteador] } });
    await flushPromises();

    expect(wrapper.text()).toContain('15 pt(s)');
    expect(wrapper.text()).toContain('Nenhum conteúdo encontrado para esta seleção.');
    expect(wrapper.text()).not.toContain('Configurações');
    expect(wrapper.text()).not.toContain('Adicionar');
  });
});

describe('Capacitação regras e visões (RF-CAP-01/04/08, RN-CAP-01)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('valida curso rápido e libera certificado apenas após 100% e aprovação', () => {
    const erroLink = validarCursoRapido({
      nome: 'Segurança da Informação',
      areaId: 1,
      inicioEm: '2026-12-28T10:00:00.000Z',
      cargaHorariaSegundos: 3600,
      local: LocalCurso.ONLINE,
      link: 'http://inseguro.test',
      visibilidade: VisibilidadeCurso.PUBLICA,
      regra: { visibilidade: Visibilidade.PUBLICO, criterios: [] },
      convidadosIds: [],
      certificadoHabilitado: true,
      certificadoSegundaPagina: false,
      certificadoDescricao: '',
    });
    expect(erroLink).toContain('HTTPS');

    const baseCurso: Pick<CursoDetalheDto, 'certificado_habilitado' | 'certificado_id' | 'matricula' | 'avaliacao'> = {
      certificado_habilitado: true,
      certificado_id: 99,
      matricula: {
        situacao: SituacaoMatricula.EM_ANDAMENTO,
        progresso: 80,
        obrigatoria: false,
        prazo_em: null,
        vencida: false,
        iniciado_em: '2026-12-20T10:00:00.000Z',
        concluido_em: null,
      },
      avaliacao: {
        titulo: 'Prova',
        nota_minima: 70,
        max_tentativas: 3,
        tentativas_usadas: 1,
        melhor_nota: 60,
        aprovado: false,
      },
    };
    expect(certificadoDisponivel(baseCurso)).toBe(false);

    expect(
      certificadoDisponivel({
        ...baseCurso,
        matricula: { ...baseCurso.matricula!, situacao: SituacaoMatricula.CONCLUIDO, progresso: 100 },
        avaliacao: { ...baseCurso.avaliacao!, melhor_nota: 85, aprovado: true },
      }),
    ).toBe(true);
  });

  it('renderiza painel de capacitação com contadores e estado vazio', async () => {
    const auth = useAuthStore();
    auth.eu = {
      usuario: {
        id: 1,
        empresa_id: 1,
        nome: 'Juliano',
        email: 'juliano@exemplo.test',
        situacao: 'ATIVO',
        exige_troca_senha: false,
        mfa_ativo: false,
      },
      permissoes: [{ modulo: 'CAP', recurso: 'CAP', acao: 'GERENCIAR', escopo: 'TODOS' }],
      perfis: [],
      modulos: [],
    };

    const painel: PainelCapacitacaoDto = {
      grupos: [
        { grupo: GrupoCurso.PENDENTES, total: 2, itens: [] },
        { grupo: GrupoCurso.INICIADOS, total: 1, itens: [] },
        { grupo: GrupoCurso.OBRIGATORIOS, total: 1, itens: [] },
        { grupo: GrupoCurso.CONCLUIDOS, total: 3, itens: [] },
        { grupo: GrupoCurso.RAPIDOS, total: 0, itens: [] },
      ],
    };
    mockBuscarPainelCapacitacao.mockResolvedValue(painel);
    mockListarAreasCapacitacao.mockResolvedValue([{ id: 1, nome: 'Tecnologia', icone: 'code', ordem: 0 }]);
    mockListarCursos.mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 50, total: 0, total_paginas: 0 } });

    const roteador = criarRoteadorTeste('/capacitacao');
    await roteador.isReady();

    const wrapper = mount(CapacitacaoVisao, { global: { plugins: [roteador] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Adicionar');
    expect(wrapper.text()).toContain('Configurações');
    expect(wrapper.text()).toContain('Nenhum curso encontrado para este filtro.');
  });

  it('exibe verificação pública de certificado sem expor dados pessoais além das iniciais', async () => {
    const verificacao: VerificacaoCertificadoDto = {
      curso: 'Onboarding Corporativo',
      carga_horaria_segundos: 7200,
      concluido_em: '2026-12-20T12:00:00.000Z',
      emitido_em: '2026-12-20T12:05:00.000Z',
      titular_iniciais: 'J. L.',
    };
    mockVerificarCertificadoPublico.mockResolvedValue(verificacao);

    const roteador = criarRoteadorTeste('/verificar-certificado/CERTIFICADO-VALIDO-1234567890');
    await roteador.isReady();

    const wrapper = mount(VerificarCertificadoVisao, { global: { plugins: [roteador] } });
    await flushPromises();

    expect(mockVerificarCertificadoPublico).toHaveBeenCalledWith('CERTIFICADO-VALIDO-1234567890');
    expect(wrapper.text()).toContain('Certificado autêntico');
    expect(wrapper.text()).toContain('Onboarding Corporativo');
    expect(wrapper.text()).toContain('J. L.');
    expect(wrapper.text()).toContain('2h');
  });
});
