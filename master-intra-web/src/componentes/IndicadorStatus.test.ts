import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import IndicadorStatus from './IndicadorStatus.vue';

const rotulos = { verificando: 'Verificando', disponivel: 'Disponível', indisponivel: 'Indisponível' };

describe('IndicadorStatus', () => {
  it('exibe o rótulo do estado com papel de status acessível', () => {
    const wrapper = mount(IndicadorStatus, { props: { estado: 'disponivel', rotulos } });
    expect(wrapper.text()).toContain('Disponível');
    expect(wrapper.attributes('role')).toBe('status');
  });
});
