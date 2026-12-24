import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { ptBR } from '@/i18n/pt-BR';
import BarraFiltrosEstrutura from '@/visoes/estrutura/BarraFiltrosEstrutura.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';
import MeuCargoVisao from '@/visoes/estrutura/MeuCargoVisao.vue';
import FichaMedicaColegaVisao from '@/visoes/perfil/FichaMedicaColegaVisao.vue';

const substituir = vi.fn();
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ params: { usuarioId: '77' }, query: {} }),
  useRouter: () => ({ replace: substituir, push: vi.fn() }),
}));

const buscarFichaColega = vi.fn();
vi.mock('@/servicos/perfil', () => ({ buscarFichaColega: (id: number) => buscarFichaColega(id) }));

const buscarMeuCargo = vi.fn();
vi.mock('@/servicos/estrutura', () => ({ buscarMeuCargo: () => buscarMeuCargo() }));

beforeEach(() => {
  setActivePinia(createPinia());
  substituir.mockReset();
});

describe('renderização por permissão', () => {
  it('esconde "Novo" sem GERENCIAR e mostra com GERENCIAR', async () => {
    const props = { busca: '', incluirInativos: false, rotuloNovo: 'Nova unidade' };
    const sem = mount(BarraFiltrosEstrutura, { props: { ...props, podeGerenciar: false } });
    expect(sem.text()).not.toContain('Nova unidade');
    const com = mount(BarraFiltrosEstrutura, { props: { ...props, podeGerenciar: true } });
    expect(com.text()).toContain('Nova unidade');
    await com.find('button').trigger('click');
    expect(com.emitted('novo')).toHaveLength(1);
  });

  it('situação usa ícone + texto', () => {
    const w = mount(SituacaoEstrutura, { props: { ativo: false } });
    expect(w.text()).toContain(ptBR.estrutura.comum.inativo);
    expect(w.find('svg').exists()).toBe(true);
  });
});

describe('ficha médica de colega (CA: sem autorização = não encontrado)', () => {
  it('404 da API leva à tela de não encontrado', async () => {
    buscarFichaColega.mockRejectedValue({ isAxiosError: true, response: { status: 404, data: {} } });
    mount(FichaMedicaColegaVisao, { global: { stubs: { LayoutModulo: { template: '<div><slot /></div>' } } } });
    await flushPromises();
    expect(buscarFichaColega).toHaveBeenCalledWith(77);
    expect(substituir).toHaveBeenCalledWith({ name: 'sem-acesso' });
  });
});

describe('estado vazio', () => {
  it('meu cargo sem cargo mostra orientação ao colaborador', async () => {
    buscarMeuCargo.mockResolvedValue({ cargo: null, departamento: null, unidade: null, superior: null });
    const w = mount(MeuCargoVisao, { global: { stubs: { LayoutModulo: { template: '<div><slot /></div>' } } } });
    await flushPromises();
    expect(w.text()).toContain(ptBR.estrutura.meuCargo.semCargo);
    expect(w.text()).toContain(ptBR.estrutura.meuCargo.naoInformado);
  });
});
