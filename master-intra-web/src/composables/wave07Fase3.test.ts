import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises } from '@vue/test-utils';
import { TEMPO_MINIMO_FORM_MS, validarAntiAutomacaoLocal } from '@/composables/useExtranet';
import { clientePublico } from '@/servicos/clienteHttp';
import CanalDenunciasVisao from '@/visoes/publico/CanalDenunciasVisao.vue';
import PortalExtranetVisao from '@/visoes/extranet/PortalExtranetVisao.vue';

vi.mock('vue-router', async (importOriginal) => {
  const atual = await importOriginal<typeof import('vue-router')>();
  return {
    ...atual,
    useRoute: () => ({ params: { slug: 'acme' }, query: {} }),
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  };
});

vi.mock('@/servicos/extranet', () => ({
  registrarDenunciaPublica: vi.fn(async () => ({
    protocolo: 'DEN-2026-0001',
    categoria: 'Outro',
    status: 'RECEBIDA',
    resposta_publica: null,
    criado_em: '2026-12-27T10:00:00.000Z',
    atualizado_em: '2026-12-27T10:00:00.000Z',
  })),
  consultarDenunciaPublica: vi.fn(),
  listarNoticiasExternas: vi.fn(async () => []),
  listarCompartilhamentos: vi.fn(async () => []),
  baixarCompartilhamento: vi.fn(),
}));

describe('Wave 07 Fase 3 — Extranet, Trabalhe Conosco e Canal de Denúncias', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('clientePublico nunca envia cookies de sessão (withCredentials=false)', () => {
    expect(clientePublico.defaults.withCredentials).toBe(false);
  });

  it('validarAntiAutomacaoLocal bloqueia honeypot preenchido e envio rápido demais', () => {
    const agora = 10_000;
    expect(validarAntiAutomacaoLocal('bot', agora - 5000, agora)).toBe(false);
    expect(validarAntiAutomacaoLocal('', agora - 500, agora)).toBe(false);
    expect(validarAntiAutomacaoLocal('', agora - TEMPO_MINIMO_FORM_MS, agora)).toBe(true);
  });

  it('CanalDenunciasVisao valida descrição mínima e exibe protocolo ao registrar', async () => {
    vi.useFakeTimers();
    try {
      const wrapper = mount(CanalDenunciasVisao, {
        global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
      });

      await wrapper.find('form').trigger('submit.prevent');
      expect(wrapper.find('[role="alert"]').exists()).toBe(true);

      vi.advanceTimersByTime(TEMPO_MINIMO_FORM_MS + 100);
      await wrapper.find('textarea').setValue('Relato detalhado de conduta irregular ocorrida na unidade.');
      await wrapper.find('form').trigger('submit.prevent');
      await flushPromises();

      expect(wrapper.text()).toContain('DEN-2026-0001');
    } finally {
      vi.useRealTimers();
    }
  });

  it('PortalExtranetVisao exibe estado vazio quando não há notícias ou arquivos', async () => {
    const wrapper = mount(PortalExtranetVisao);
    await flushPromises();
    expect(wrapper.text()).toContain('Nenhuma notícia externa publicada no momento.');
  });
});
