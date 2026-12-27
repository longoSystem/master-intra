import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { SituacaoCampanha, type AnexoDto, type CampanhaDetalheDto } from '@master-intra/contratos';
import { useCalendarioAgenda } from '@/composables/useCalendarioAgenda';
import { useUploadMultiplo } from '@/composables/useUploadMultiplo';
import { useAuthStore } from '@/stores/auth';
import DetalheCampanhaVisao from '@/visoes/ideias/DetalheCampanhaVisao.vue';
import EventosVisao from '@/visoes/eventos/EventosVisao.vue';
import GaleriasVisao from '@/visoes/galerias/GaleriasVisao.vue';

const { mockListarEventos, mockListarAlbuns, mockListarCategoriasGaleria, mockBuscarCampanha, mockListarIdeias } = vi.hoisted(() => ({
  mockListarEventos: vi.fn(),
  mockListarAlbuns: vi.fn(),
  mockListarCategoriasGaleria: vi.fn(),
  mockBuscarCampanha: vi.fn(),
  mockListarIdeias: vi.fn(),
}));

vi.mock('@/servicos/eventos', () => ({
  listarEventos: mockListarEventos,
}));

vi.mock('@/servicos/noticias', () => ({
  listarCategorias: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/servicos/galerias', () => ({
  listarAlbuns: mockListarAlbuns,
  listarCategoriasGaleria: mockListarCategoriasGaleria,
  listarVideos: vi.fn().mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 20, total: 0, total_paginas: 0 } }),
}));

vi.mock('@/servicos/ideias', () => ({
  buscarCampanha: mockBuscarCampanha,
  listarIdeias: mockListarIdeias,
  encerrarCampanha: vi.fn(),
}));

function criarRoteadorTeste(inicial: string) {
  const Vazio = defineComponent({ template: '<div />' });
  const roteador = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/eventos', name: 'eventos', component: Vazio },
      { path: '/eventos/novo', name: 'evento-novo', component: Vazio },
      { path: '/eventos/sorteios', name: 'eventos-sorteios', component: Vazio },
      { path: '/eventos/participacoes', name: 'eventos-participacoes', component: Vazio },
      { path: '/eventos/:id', name: 'evento-detalhe', component: Vazio },
      { path: '/galerias', name: 'galerias', component: Vazio },
      { path: '/galerias/videos', name: 'galerias-videos', component: Vazio },
      { path: '/galerias/albuns/:id', name: 'galeria-album', component: Vazio },
      { path: '/galerias/configuracoes', name: 'galerias-configuracoes', component: Vazio },
      { path: '/ideias', name: 'ideias', component: Vazio },
      { path: '/ideias/campanhas/:id', name: 'ideia-campanha', component: Vazio },
      { path: '/ideias/:id', name: 'ideia-detalhe', component: Vazio },
      { path: '/nao-encontrado', name: 'nao-encontrado', component: Vazio },
    ],
  });
  void roteador.push(inicial);
  return roteador;
}

describe('useUploadMultiplo (RF-GAL-08)', () => {
  it('acompanha progresso e reenvia apenas os arquivos que falharam', async () => {
    let tentativasB = 0;
    const enviar = vi.fn(async (arquivo: File): Promise<AnexoDto> => {
      if (arquivo.name === 'b.jpg' && tentativasB === 0) {
        tentativasB++;
        throw new Error('Falha de rede');
      }
      return {
        id: arquivo.name === 'a.jpg' ? 10 : 20,
        recurso_tipo: null,
        recurso_id: null,
        nome_original: arquivo.name,
        mime_real: 'image/jpeg',
        tamanho_bytes: 1024,
        sha256: '0'.repeat(64),
        status_antivirus: 'LIMPO',
        criado_em: '2026-12-26T12:00:00.000Z',
      };
    });

    const upload = useUploadMultiplo(enviar);
    const f1 = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    const f2 = new File(['b'], 'b.jpg', { type: 'image/jpeg' });

    const ids1 = await upload.adicionarArquivos([f1, f2]);
    expect(ids1).toEqual([10]);
    expect(upload.concluidas.value).toBe(1);
    expect(upload.falhas.value).toBe(1);
    expect(upload.percentual.value).toBe(100);

    const ids2 = await upload.reenviarFalhas();
    expect(ids2).toEqual([20]);
    expect(upload.concluidas.value).toBe(2);
    expect(upload.falhas.value).toBe(0);
    expect(enviar).toHaveBeenCalledTimes(3);
  });
});

describe('useCalendarioAgenda (RF-AGE-01/02/08)', () => {
  it('navega por teclado entre dias e filtra feriados recorrentes', () => {
    const cal = useCalendarioAgenda(new Date(2026, 11, 23, 10, 0));
    expect(cal.diaFocado.value).toBe('2026-12-23');

    cal.moverFocoTeclado('ArrowRight');
    expect(cal.diaFocado.value).toBe('2026-12-24');

    cal.moverFocoTeclado('ArrowDown');
    expect(cal.diaFocado.value).toBe('2026-12-31');

    cal.moverFocoTeclado('Home');
    expect(cal.diaFocado.value).toBe('2026-12-27');

    const feriados = [{ id: 1, nome: 'Natal', data: '2020-12-25', recorrente_anual: true, unidade: null }];
    expect(cal.feriadosDoDia(feriados, '2026-12-25')).toHaveLength(1);
    expect(cal.feriadosDoDia(feriados, '2026-12-26')).toHaveLength(0);
  });
});

describe('Wave 07 — Permissões, estados vazios e bloqueio fora do período', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('desabilita envio de ideia quando a campanha está encerrada (RF-IDE-02)', async () => {
    const auth = useAuthStore();
    auth.eu = {
      usuario: {
        id: 1,
        nome: 'Pessoa Teste',
        email: 'pessoa@teste.invalid',
        empresa_id: 1,
        situacao: 'ATIVO',
        exige_troca_senha: false,
        mfa_ativo: false,
      },
      permissoes: [
        { modulo: 'IDE', recurso: 'ideias', acao: 'VISUALIZAR', escopo: 'TODOS' },
        { modulo: 'IDE', recurso: 'ideias', acao: 'CRIAR', escopo: 'TODOS' },
      ],
      perfis: [],
      modulos: [],
    };

    const campanhaEncerrada: CampanhaDetalheDto = {
      id: 5,
      titulo: 'Campanha Encerrada',
      descricao_html: '<p>Descrição</p>',
      inicio_em: '2026-01-01T00:00:00.000Z',
      termino_em: '2026-01-31T23:59:59.000Z',
      situacao: SituacaoCampanha.ENCERRADA,
      responsavel: { id: 2, nome: 'Gestora' },
      total_ideias: 0,
      aceita_anonimo: true,
      premiacao: null,
      criterios: [{ id: 1, nome: 'Impacto', descricao: null, peso: 1, ordem: 1 }],
      regra: { visibilidade: 'PUBLICO', criterios: [] },
      pode_gerenciar: false,
      pode_avaliar: false,
      pode_enviar: false,
    };
    mockBuscarCampanha.mockResolvedValue(campanhaEncerrada);
    mockListarIdeias.mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 30, total: 0, total_paginas: 0 } });

    const roteador = criarRoteadorTeste('/ideias/campanhas/5');
    await roteador.isReady();
    const wrapper = mount(DetalheCampanhaVisao, { global: { plugins: [roteador] } });
    await flushPromises();

    const botaoEnviar = wrapper.findAll('button').find((b) => b.text().includes('Enviar ideia'));
    expect(botaoEnviar?.attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Envio indisponível fora do período da campanha.');
  });

  it('exibe estado vazio e oculta botão Adicionar sem permissão CRIAR em Eventos e Galerias', async () => {
    const auth = useAuthStore();
    auth.eu = {
      usuario: {
        id: 1,
        nome: 'Colaborador',
        email: 'colab@teste.invalid',
        empresa_id: 1,
        situacao: 'ATIVO',
        exige_troca_senha: false,
        mfa_ativo: false,
      },
      permissoes: [
        { modulo: 'EVE', recurso: 'eventos', acao: 'VISUALIZAR', escopo: 'TODOS' },
        { modulo: 'GAL', recurso: 'galerias', acao: 'VISUALIZAR', escopo: 'TODOS' },
      ],
      perfis: [],
      modulos: [],
    };

    mockListarEventos.mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 12, total: 0, total_paginas: 0 } });
    mockListarAlbuns.mockResolvedValue({ itens: [], paginacao: { pagina: 1, por_pagina: 24, total: 0, total_paginas: 0 } });
    mockListarCategoriasGaleria.mockResolvedValue([]);

    const rEv = criarRoteadorTeste('/eventos');
    await rEv.isReady();
    const wEv = mount(EventosVisao, { global: { plugins: [rEv] } });
    await flushPromises();
    expect(wEv.text()).toContain('Nenhum evento encontrado.');
    expect(wEv.text()).not.toContain('Novo evento');

    const rGal = criarRoteadorTeste('/galerias');
    await rGal.isReady();
    const wGal = mount(GaleriasVisao, { global: { plugins: [rGal] } });
    await flushPromises();
    expect(wGal.text()).toContain('Nenhum álbum de fotos encontrado.');
    expect(wGal.text()).not.toContain('Novo álbum');
  });
});
