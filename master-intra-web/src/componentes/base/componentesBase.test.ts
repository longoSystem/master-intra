import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import Contador from '@/componentes/base/Contador.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados from '@/componentes/base/TabelaDados.vue';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Contador', () => {
  it('exibe 99+ e some quando zero', () => {
    expect(mount(Contador, { props: { valor: 150, rotulo: 'avisos' } }).text()).toContain('99+');
    expect(mount(Contador, { props: { valor: 0, rotulo: 'avisos' } }).find('span').exists()).toBe(false);
  });
});

describe('EstadoVazio', () => {
  it('renderiza título, texto e slot', () => {
    const w = mount(EstadoVazio, { props: { titulo: 'Nada aqui', texto: 'Crie o primeiro' }, slots: { default: '<button>Novo</button>' } });
    expect(w.text()).toContain('Nada aqui');
    expect(w.text()).toContain('Crie o primeiro');
    expect(w.find('button').exists()).toBe(true);
  });
});

describe('EtiquetaStatus', () => {
  it('mostra ícone + texto (não só cor)', () => {
    const w = mount(EtiquetaStatus, { props: { texto: 'Pendente', tom: 'alerta' } });
    expect(w.text()).toContain('Pendente');
    expect(w.find('svg').exists()).toBe(true);
  });
});

describe('ModalBase', () => {
  it('tem role dialog e fecha com Esc', async () => {
    const w = mount(ModalBase, { props: { aberto: true, titulo: 'Editar' }, slots: { default: '<input />' }, attachTo: document.body });
    await nextTick();
    const dialogo = document.body.querySelector('[role="dialog"]');
    expect(dialogo?.getAttribute('aria-modal')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(w.emitted('fechar')).toHaveLength(1);
    w.unmount();
  });
});

describe('TabelaDados', () => {
  const itens = [
    { id: 1, nome: 'Alfa' },
    { id: 2, nome: 'Beta' },
  ];
  const colunas = [{ chave: 'nome', rotulo: 'Nome', ordenavel: true }];

  it('mostra a faixa "1–2 de 12" e alterna ordenação com aria-sort', async () => {
    const w = mount(TabelaDados, {
      props: {
        itens,
        colunas,
        legenda: 'Pessoas',
        paginacao: { pagina: 1, por_pagina: 2, total: 12, faixa_inicio: 1, faixa_fim: 2 },
        ordenacao: null,
        'onUpdate:ordenacao': (v: unknown) => w.setProps({ ordenacao: v as { coluna: string; direcao: 'asc' | 'desc' } | null }),
      },
    });
    expect(w.text()).toContain('1–2 de 12');
    const th = w.find('th[aria-sort]');
    expect(th.attributes('aria-sort')).toBe('none');
    await th.find('button').trigger('click');
    expect(w.find('th[aria-sort]').attributes('aria-sort')).toBe('ascending');
    await w.find('th[aria-sort] button').trigger('click');
    expect(w.find('th[aria-sort]').attributes('aria-sort')).toBe('descending');
  });

  it('desenha estado vazio', () => {
    const w = mount(TabelaDados, { props: { itens: [], colunas, legenda: 'Pessoas', textoVazio: 'Sem pessoas' } });
    expect(w.text()).toContain('Sem pessoas');
  });
});
