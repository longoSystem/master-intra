import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import type { ComunicadoResumoDto, RegraVisibilidade } from '@master-intra/contratos';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import JanelaComunicadosPendentes from '@/componentes/layout/JanelaComunicadosPendentes.vue';
import { ptBR } from '@/i18n/pt-BR';

enableAutoUnmount(afterEach);

const listarOpcoes = vi.hoisted(() => vi.fn());
vi.mock('@/servicos/comuns', async (original) => ({ ...(await original<typeof import('@/servicos/comuns')>()), listarOpcoesCriterio: listarOpcoes }));

describe('SeletorVisibilidade (RF-GER-02)', () => {
  async function montar(inicial: RegraVisibilidade) {
    const w = mount(SeletorVisibilidade, {
      props: { modelValue: inicial, 'onUpdate:modelValue': (v: RegraVisibilidade) => w.setProps({ modelValue: v }) },
    });
    await flushPromises();
    return w;
  }

  it('público não consulta opções; privado sem critério pede ao menos um', async () => {
    listarOpcoes.mockReset().mockResolvedValue([{ id: 3, nome: 'Operações' }]);
    const w = await montar({ visibilidade: 'PUBLICO', criterios: [] });
    expect(listarOpcoes).not.toHaveBeenCalled();
    await w.findAll('input[type="radio"]')[1]?.trigger('change');
    await flushPromises();
    expect(w.props('modelValue')).toEqual({ visibilidade: 'PRIVADO', criterios: [] });
    expect(w.get('[role="status"]').text()).toBe(ptBR.visibilidade.informeCriterio);
  });

  it('marca e desmarca critérios e os descarta ao voltar para público', async () => {
    listarOpcoes.mockReset().mockImplementation(async (c: string) => (c === 'DEPARTAMENTO' ? [{ id: 3, nome: 'Operações' }, { id: 4, nome: 'Tecnologia' }] : []));
    const w = await montar({ visibilidade: 'PRIVADO', criterios: [] });
    const caixas = w.findAll('input[type="checkbox"]');
    await caixas[0]?.trigger('change');
    await caixas[1]?.trigger('change');
    expect(w.props('modelValue').criterios).toEqual([{ criterio: 'DEPARTAMENTO', ids: [3, 4] }]);
    await caixas[0]?.trigger('change');
    expect(w.props('modelValue').criterios).toEqual([{ criterio: 'DEPARTAMENTO', ids: [4] }]);
    await caixas[1]?.trigger('change');
    expect(w.props('modelValue').criterios).toEqual([]);
    await caixas[0]?.trigger('change');
    await w.findAll('input[type="radio"]')[0]?.trigger('change');
    expect(w.props('modelValue')).toEqual({ visibilidade: 'PUBLICO', criterios: [] });
  });

  it('avisa quando as opções não carregam', async () => {
    listarOpcoes.mockReset().mockRejectedValue(new Error('rede'));
    const w = await montar({ visibilidade: 'PRIVADO', criterios: [] });
    expect(w.text()).toContain(ptBR.visibilidade.erroOpcoes);
  });
});

describe('JanelaComunicadosPendentes (RN-INI-01, CA-01)', () => {
  const item: ComunicadoResumoDto = {
    id: 9,
    numero: 12,
    assunto: 'Nova escala',
    minha_situacao: 'PENDENTE',
    enviado_em: '2026-12-20T12:00:00.000Z',
    agendado_para: null,
    limite_retorno: '2026-12-30T15:00:00.000Z',
  } as ComunicadoResumoDto;
  const montar = () => mount(JanelaComunicadosPendentes, { props: { aberto: false, itens: [item] }, attachTo: document.body });

  it('mostra assunto, situação e limite; abre o detalhe do item', async () => {
    const w = montar();
    await w.setProps({ aberto: true });
    const dialogo = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialogo?.textContent).toContain('Nova escala');
    expect(dialogo?.textContent).toContain(ptBR.inicio.situacaoDestinatario.PENDENTE);
    expect(dialogo?.textContent).toContain('30/12/2026');
    dialogo?.querySelector<HTMLButtonElement>('tbody button')?.click();
    expect(w.emitted('detalhar')).toEqual([[9]]);
  });

  it('recebe o foco ao abrir e fecha com Esc', async () => {
    const w = montar();
    await w.setProps({ aberto: true });
    await flushPromises();
    expect(document.activeElement?.textContent).toContain(ptBR.inicio.responderDepois);
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(w.emitted('fechar')).toHaveLength(1);
  });
});
