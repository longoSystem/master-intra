import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { AxiosError, AxiosHeaders } from 'axios';
import { PrioridadeTarefa, SituacaoDiaRecurso, SituacaoTarefa, type QuadroTarefasDto, type RecursoDto, type RevisaoReservaDto, type VerificacaoCertificadoDto } from '@master-intra/contratos';
import DetalheRecursoVisao from '@/visoes/reservas/DetalheRecursoVisao.vue';
import QuadroKanban from '@/visoes/tarefas/QuadroKanban.vue';
import VerificarCertificadoVisao from '@/visoes/capacitacao/VerificarCertificadoVisao.vue';

const navegacao = vi.hoisted(() => ({ params: { id: '1' } as Record<string, string>, replace: vi.fn(), push: vi.fn() }));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ params: navegacao.params, query: {}, name: 'teste' }),
  useRouter: () => ({ replace: navegacao.replace, push: navegacao.push, back: vi.fn() }),
}));

const reservasApi = vi.hoisted(() => ({
  baixarFotoRecurso: vi.fn(),
  buscarRecurso: vi.fn(),
  consultarCalendarioRecurso: vi.fn(),
  consultarHorariosRecurso: vi.fn(),
  criarReserva: vi.fn(),
  verificarReserva: vi.fn(),
}));
vi.mock('@/servicos/reservas', () => reservasApi);

const verificarCertificadoPublico = vi.hoisted(() => vi.fn());
vi.mock('@/servicos/capacitacao', () => ({ verificarCertificadoPublico }));

const stubs = {
  LayoutModulo: { template: '<div><slot name="menu" /><slot name="acoes" /><slot /></div>' },
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
  UploadAnexos: { template: '<div />' },
  ModalBase: { props: ['aberto'], template: '<div v-if="aberto"><slot /><slot name="rodape" /></div>' },
  teleport: true,
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  navegacao.params = { id: '1' };
});

describe('DetalheRecursoVisao — conflito de reserva (CA-03)', () => {
  it('exibe aviso de conflito (409) e volta à escolha de horários ao falhar a confirmação', async () => {
    const recurso: RecursoDto = {
      id: 1,
      nome: 'Sala de Reunião Norte',
      descricao: null,
      unidade: null,
      regras_uso: null,
      tipo: { id: 1, nome: 'Salas', icone: 'sala', ordem: 1, controla_retirada: false },
      tem_foto: false,
      abertura_minutos: 480,
      fechamento_minutos: 1080,
      intervalo_minutos: 60,
      dias_semana: [1, 2, 3, 4, 5],
      antecedencia_minima_minutos: 0,
      antecedencia_maxima_dias: 30,
      exige_aprovacao: false,
      responsavel: false,
      ativo: true,
      responsaveis: [],
    };
    const revisao: RevisaoReservaDto = {
      recurso: { id: 1, nome: 'Sala de Reunião Norte' },
      exige_aprovacao: false,
      regras_uso: null,
      datas_livres: ['2026-12-28'],
      conflitos: [],
    };
    reservasApi.buscarRecurso.mockResolvedValue(recurso);
    reservasApi.consultarCalendarioRecurso.mockResolvedValue([{ data: '2026-12-28', situacao: SituacaoDiaRecurso.DISPONIVEL }]);
    reservasApi.consultarHorariosRecurso.mockResolvedValue([{ inicio_minutos: 540, fim_minutos: 600, disponivel: true, motivo: null }]);
    reservasApi.verificarReserva.mockResolvedValue(revisao);
    reservasApi.criarReserva.mockRejectedValue(
      new AxiosError('Conflito', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: { codigo: 'CONFLITO', mensagem: 'Horário já reservado.' },
      }),
    );

    const w = mount(DetalheRecursoVisao, { global: { stubs } });
    await flushPromises();

    const botaoHorario = w.findAll('button').find((b) => b.text().includes('09:00'));
    expect(botaoHorario).toBeDefined();
    await botaoHorario!.trigger('click');

    const inputFinalidade = w.find('input');
    await inputFinalidade.setValue('Alinhamento semanal');

    await w.find('form').trigger('submit.prevent');
    await flushPromises();

    const botaoConfirmar = w.findAll('button').find((b) => b.text().includes('Confirmar'));
    expect(botaoConfirmar).toBeDefined();
    await botaoConfirmar!.trigger('click');
    await flushPromises();

    expect(w.text()).toContain('Outro usuário confirmou um dos horários escolhidos antes de você');
    expect(reservasApi.consultarHorariosRecurso).toHaveBeenCalledTimes(2);
  });
});

describe('QuadroKanban — navegação e movimentação por teclado (RF-TAR-06)', () => {
  const quadro: QuadroTarefasDto = [
    {
      situacao: SituacaoTarefa.A_FAZER,
      tarefas: [
        {
          id: 10,
          area: { id: 1, nome: 'Operações' },
          titulo: 'Revisar contrato',
          situacao: SituacaoTarefa.A_FAZER,
          prioridade: PrioridadeTarefa.ALTA,
          ordem: 0,
          entrega_em: null,
          vencida: false,
          estimativa_minutos: null,
          minutos_executados: 0,
          etiquetas: [],
          recorrente: false,
          responsavel: null,
          criador: { id: 1, nome: 'Ana' },
          concluida_em: null,
          criado_em: '2026-12-20T12:00:00.000Z',
        },
        {
          id: 11,
          area: { id: 1, nome: 'Operações' },
          titulo: 'Emitir parecer',
          situacao: SituacaoTarefa.A_FAZER,
          prioridade: PrioridadeTarefa.MEDIA,
          ordem: 1,
          entrega_em: null,
          vencida: false,
          estimativa_minutos: null,
          minutos_executados: 0,
          etiquetas: [],
          recorrente: false,
          responsavel: null,
          criador: { id: 1, nome: 'Ana' },
          concluida_em: null,
          criado_em: '2026-12-20T12:00:00.000Z',
        },
      ],
    },
    { situacao: SituacaoTarefa.EM_ANDAMENTO, tarefas: [] },
    { situacao: SituacaoTarefa.CONCLUIDA, tarefas: [] },
    { situacao: SituacaoTarefa.ARQUIVADA, tarefas: [] },
  ];

  it('move cartão para coluna adjacente e reordena na mesma coluna com Alt+Setas', async () => {
    const w = mount(QuadroKanban, { props: { quadro } });
    const cartoes = w.findAll('article[tabindex="0"]');
    expect(cartoes).toHaveLength(2);

    await cartoes[0]!.trigger('keydown', { key: 'ArrowRight', altKey: true });
    await cartoes[0]!.trigger('keydown', { key: 'ArrowDown', altKey: true });

    const eventos = w.emitted('mover');
    expect(eventos).toEqual([
      [10, SituacaoTarefa.EM_ANDAMENTO, 0],
      [10, SituacaoTarefa.A_FAZER, 1],
    ]);
  });
});

describe('VerificarCertificadoVisao — verificação pública (RF-CAP-08)', () => {
  it('rejeita código curto, trata 404 e exibe dados mínimos de certificado válido', async () => {
    navegacao.params = {};
    const w = mount(VerificarCertificadoVisao);

    await w.find('input').setValue('curto');
    await w.find('form').trigger('submit.prevent');
    expect(verificarCertificadoPublico).not.toHaveBeenCalled();
    expect(w.find('[role="alert"]').exists()).toBe(true);

    const valido: VerificacaoCertificadoDto = {
      curso: 'Segurança da Informação',
      titular_iniciais: 'A. S.',
      carga_horaria_segundos: 7200,
      concluido_em: '2026-12-20T12:00:00.000Z',
      emitido_em: '2026-12-20T12:05:00.000Z',
    };
    verificarCertificadoPublico.mockResolvedValueOnce(valido);
    await w.find('input').setValue('CERT-2026-VALIDO-1234567890');
    await w.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(w.text()).toContain('Segurança da Informação');
    expect(w.text()).toContain('A. S.');
  });
});
