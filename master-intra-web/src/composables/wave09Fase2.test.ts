import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { AxiosError, AxiosHeaders } from 'axios';
import { OperadorCondicao, TipoCampoFormulario, TipoResponsavelEtapa, type CampoFormularioDto } from '@master-intra/contratos';
import {
  camposVisiveisFormulario,
  condicaoAtendida,
  converterMoedaParaNumero,
  formatarMoedaBrl,
  limparRespostasParaEnvio,
  validarRespostasDinamicas,
} from '@/composables/useFormularioRequisicao';
import {
  criarCampoRascunho,
  criarEtapaRascunho,
  gerarChaveUnica,
  reordenarLista,
  validarDefinicaoConstrutor,
} from '@/composables/useConstrutorFluxo';
import {
  converterHoraParaMinutos,
  ehConflitoReserva,
  formatarMinutosHora,
  validarRepeticaoReserva,
} from '@/composables/useReservas';
import CamposDinamicosRequisicao from '@/visoes/requisicoes/CamposDinamicosRequisicao.vue';

const camposExemplo: CampoFormularioDto[] = [
  {
    id: 1,
    chave: 'criticidade',
    rotulo: 'Criticidade',
    tipo: TipoCampoFormulario.LISTA,
    obrigatorio: true,
    ordem: 0,
    ajuda: null,
    opcoes: [
      { valor: 'NORMAL', rotulo: 'Normal' },
      { valor: 'ALTA', rotulo: 'Alta' },
    ],
    condicao_exibicao: null,
  },
  {
    id: 2,
    chave: 'motivo_urgencia',
    rotulo: 'Motivo da urgência',
    tipo: TipoCampoFormulario.TEXTO,
    obrigatorio: true,
    ordem: 1,
    ajuda: 'Explique o motivo',
    opcoes: null,
    condicao_exibicao: {
      campo: 'criticidade',
      operador: OperadorCondicao.IGUAL,
      valor: 'ALTA',
    },
  },
];

describe('useFormularioRequisicao (RF-REQ-02 / RF-REQ-16)', () => {
  it('avalia condições de exibição e valida apenas campos visíveis', () => {
    expect(condicaoAtendida(camposExemplo[1]?.condicao_exibicao, { criticidade: 'NORMAL' })).toBe(false);
    expect(condicaoAtendida(camposExemplo[1]?.condicao_exibicao, { criticidade: 'ALTA' })).toBe(true);

    const visiveisNormal = camposVisiveisFormulario(camposExemplo, { criticidade: 'NORMAL' });
    expect(visiveisNormal.map((c) => c.chave)).toEqual(['criticidade']);

    const errosNormal = validarRespostasDinamicas(camposExemplo, { criticidade: 'NORMAL' }, 'Obrigatório');
    expect(errosNormal).toEqual({});

    const errosAlta = validarRespostasDinamicas(camposExemplo, { criticidade: 'ALTA' }, 'Obrigatório');
    expect(errosAlta).toEqual({ motivo_urgencia: 'Obrigatório' });
  });

  it('remove respostas de campos ocultos ao limpar payload e converte moeda', () => {
    const limpo = limparRespostasParaEnvio(camposExemplo, { criticidade: 'NORMAL', motivo_urgencia: 'ignorar' });
    expect(limpo).toEqual({ criticidade: 'NORMAL' });

    expect(converterMoedaParaNumero('1.250,50')).toBe(1250.5);
    expect(formatarMoedaBrl(1250.5)).toContain('1.250,50');
  });

  it('exibe campo condicional dinamicamente no componente CamposDinamicosRequisicao', async () => {
    const wrapper = mount(CamposDinamicosRequisicao, {
      props: {
        campos: camposExemplo,
        modelValue: { criticidade: 'NORMAL' },
      },
    });
    expect(wrapper.text()).toContain('Criticidade');
    expect(wrapper.text()).not.toContain('Motivo da urgência');

    await wrapper.setProps({ modelValue: { criticidade: 'ALTA' } });
    expect(wrapper.text()).toContain('Motivo da urgência');
  });
});

describe('useConstrutorFluxo (RF-REQ-14..19)', () => {
  it('reordena listas e gera chaves snake_case únicas', () => {
    expect(reordenarLista(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(gerarChaveUnica('Valor Total!', ['valor_total'])).toBe('valor_total_2');
  });

  it('valida etapas e campos obrigatórios no construtor', () => {
    expect(validarDefinicaoConstrutor([], [])).toContain('ao menos uma etapa');
    const etapa = criarEtapaRascunho([]);
    const campo = { ...criarCampoRascunho([]), tipo: TipoCampoFormulario.LISTA, opcoes: null };
    expect(validarDefinicaoConstrutor([etapa], [campo])).toContain('ao menos uma opção');
    expect(validarDefinicaoConstrutor([{ ...etapa, tipo_responsavel: TipoResponsavelEtapa.SUPERIOR }], [])).toBeNull();
  });
});

describe('useReservas (RF-RES-06 / CA-03)', () => {
  it('formata e converte horários e valida repetição', () => {
    expect(formatarMinutosHora(450)).toBe('07:30');
    expect(converterHoraParaMinutos('18:15')).toBe(1095);
    expect(validarRepeticaoReserva('2026-12-27', true, '2026-12-20')).toContain('posterior');
    expect(validarRepeticaoReserva('2026-12-27', true, '2027-01-10')).toBeNull();
  });

  it('identifica erro 409 de conflito de reserva', () => {
    const err = new AxiosError('Conflito', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 409,
      statusText: 'Conflict',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: { codigo: 'CONFLITO', mensagem: 'Horário já reservado' },
    });
    expect(ehConflitoReserva(err)).toBe(true);
  });
});
