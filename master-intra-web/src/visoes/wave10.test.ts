import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import type { AvisoDetalheDto, AvisoResumoDto, ComunicadoDetalheDto, DestinatarioComunicadoDto } from '@master-intra/contratos';
import { ptBR } from '@/i18n/pt-BR';
import AvisosVisao from '@/visoes/avisos/AvisosVisao.vue';
import BannersVisao from '@/visoes/banners/BannersVisao.vue';
import PainelDetalhesComunicado from '@/visoes/comunicados/PainelDetalhesComunicado.vue';
import {
  agruparDestinatarios,
  destacarPendente,
  formularioVazio,
  incluirRespostaRapida,
  montarEntrada,
  podeEncerrar,
  validarEtapaDados,
  validarEtapaDestinatarios,
} from '@/visoes/comunicados/regrasComunicado';

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ params: {}, query: {}, name: 'avisos' }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const listarAvisos = vi.fn();
const buscarAviso = vi.fn();
const vistarAviso = vi.fn();
vi.mock('@/servicos/avisos', () => ({
  listarAvisos: (f: unknown) => listarAvisos(f),
  buscarAviso: (id: number) => buscarAviso(id),
  vistarAviso: (id: number) => vistarAviso(id),
}));

const buscarContadores = vi.fn();
vi.mock('@/servicos/inicio', () => ({
  buscarContadores: () => buscarContadores(),
  buscarMenu: vi.fn(),
  baixarImagemBanner: vi.fn(() => Promise.reject(new Error('sem imagem'))),
}));

const listarBannersGestao = vi.fn();
vi.mock('@/servicos/banners', () => ({
  listarBannersGestao: (p: number, b?: string) => listarBannersGestao(p, b),
  salvarBanner: vi.fn(),
  excluirBanner: vi.fn(),
}));

const stubs = { LayoutModulo: { template: '<div><slot name="acoes" /><slot /></div>' }, teleport: true };
const paginacao = (total: number) => ({ pagina: 1, por_pagina: 20, total, faixa_inicio: total ? 1 : 0, faixa_fim: total });

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  buscarContadores.mockResolvedValue({});
});

// ---------------------------------------------------------------------------
// Comunicados
// ---------------------------------------------------------------------------
function destinatario(id: number, papel: DestinatarioComunicadoDto['papel'], pendente: boolean, nome: string): DestinatarioComunicadoDto {
  return { id, usuario: { id: id + 100, nome }, papel, situacao: pendente ? 'PENDENTE' : 'RESPONDIDO', lido_em: null, respondido_em: null, pendente };
}

function comunicado(parcial: Partial<ComunicadoDetalheDto>): ComunicadoDetalheDto {
  return {
    id: 1,
    numero: 42,
    assunto: 'Escala de plantão',
    status: 'EM_ANDAMENTO',
    status_exibicao: 'EM_ANDAMENTO',
    finalidade: { id: 1, nome: 'Operacional' },
    emissor: { id: 9, nome: 'Pessoa Emissora' },
    agendado_para: null,
    enviado_em: '2026-12-01T12:00:00.000Z',
    limite_retorno: null,
    concluido_em: null,
    motivo_conclusao: null,
    minha_situacao: null,
    corpo_html: '<p>Texto</p>',
    exige_posicionamento: true,
    bloquear_comentarios: false,
    concluir_so_com_comentario: false,
    respostas_rapidas: [],
    avisar_email: false,
    comunicado_origem_id: null,
    anexos: [],
    destinatarios: [],
    alcance: null,
    meu_papel: null,
    pode_responder: false,
    pode_encerrar: false,
    pode_editar: false,
    ...parcial,
  };
}

const alcance = { total: 2, lidos: 1, respondidos: 1, pendentes: 1, dispensados: 0, percentual_leitura: 50, percentual_resposta: 50 };

describe('regras de comunicado', () => {
  it('etapa 1 valida assunto, finalidade, corpo e limite no passado', () => {
    const erros = validarEtapaDados({ ...formularioVazio(), limiteRetorno: '2020-01-01T00:00:00.000Z' }, new Date('2026-12-23T00:00:00Z'));
    expect(Object.keys(erros).sort()).toEqual(['assunto', 'corpo', 'finalidade', 'limite']);
    const ok = validarEtapaDados({ ...formularioVazio(), assunto: 'Assunto válido', finalidadeId: 1, corpoHtml: '<p>Oi</p>' });
    expect(ok).toEqual({});
  });

  it('comentário obrigatório não combina com comentários bloqueados', () => {
    const f = { ...formularioVazio(), assunto: 'Assunto', finalidadeId: 1, corpoHtml: '<p>x</p>', concluirSoComComentario: true, bloquearComentarios: true };
    expect(validarEtapaDados(f).comentario).toBeDefined();
  });

  it('etapa 2 exige responsável; payload separa cópias ocultas', () => {
    expect(validarEtapaDestinatarios(formularioVazio()).responsaveis).toBeDefined();
    const f = { ...formularioVazio(), assunto: 'Assunto', finalidadeId: 1, corpoHtml: '<p>x</p>', responsaveis: [{ id: 1, nome: 'A' }], copiasOcultas: [{ id: 2, nome: 'B' }] };
    const entrada = montarEntrada(f);
    expect(entrada.destinatarios.responsaveis).toEqual([1]);
    expect(entrada.destinatarios.copias_ocultas).toEqual([2]);
  });

  it('respostas rápidas não se repetem', () => {
    const lista = ['Ciente'];
    expect(incluirRespostaRapida(lista, 'ciente')).toBe(ptBR.comunicados.formulario.erros.respostaRepetida);
    expect(incluirRespostaRapida(lista, 'De acordo')).toBeNull();
    expect(lista).toEqual(['Ciente', 'De acordo']);
  });

  it('cópia oculta nunca aparece para destinatário comum (alcance nulo)', () => {
    const destinatarios = [destinatario(1, 'RESPONSAVEL', true, 'Resp'), destinatario(2, 'COPIA_OCULTA', false, 'Oculto')];
    expect(agruparDestinatarios({ destinatarios, alcance: null }).copiasOcultas).toEqual([]);
    expect(agruparDestinatarios({ destinatarios, alcance }).copiasOcultas).toHaveLength(1);
  });

  it('pendente só é destacado para quem vê o alcance; encerrar só sem limite', () => {
    const d = destinatario(1, 'RESPONSAVEL', true, 'Resp');
    expect(destacarPendente(d, true)).toBe(true);
    expect(destacarPendente(d, false)).toBe(false);
    expect(podeEncerrar({ pode_encerrar: true, limite_retorno: null, status_exibicao: 'EM_ANDAMENTO' })).toBe(true);
    expect(podeEncerrar({ pode_encerrar: true, limite_retorno: '2027-01-01T00:00:00.000Z', status_exibicao: 'EM_ANDAMENTO' })).toBe(false);
  });
});

describe('painel lateral do comunicado', () => {
  const destinatarios = [destinatario(1, 'RESPONSAVEL', true, 'Pessoa Pendente'), destinatario(2, 'COPIA_OCULTA', false, 'Pessoa Oculta')];

  it('emissor vê pendentes em destaque e cópias ocultas', () => {
    const w = mount(PainelDetalhesComunicado, { props: { comunicado: comunicado({ destinatarios, alcance }) } });
    expect(w.find('[data-pendente="sim"]').text()).toContain('Pessoa Pendente');
    expect(w.text()).toContain('Pessoa Oculta');
  });

  it('destinatário comum não vê cópia oculta nem destaque', () => {
    const w = mount(PainelDetalhesComunicado, { props: { comunicado: comunicado({ destinatarios, alcance: null }) } });
    expect(w.text()).not.toContain('Pessoa Oculta');
    expect(w.text()).not.toContain(ptBR.comunicados.detalhe.copiasOcultas);
    expect(w.find('[data-pendente="sim"]').exists()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Avisos (CA: abrir o detalhe não altera o contador)
// ---------------------------------------------------------------------------
const aviso: AvisoResumoDto = {
  id: 7,
  titulo: 'Manutenção do elevador',
  autor: { id: 3, nome: 'Equipe Predial' },
  status: 'PUBLICADO',
  publicado_em: '2026-12-20T12:00:00.000Z',
  expira_em: null,
  expirado: false,
  visto_em: null,
};
const detalheAviso: AvisoDetalheDto = { ...aviso, corpo_html: '<p>Detalhe</p>', regra: { visibilidade: 'PUBLICO', criterios: [] }, pode_gerenciar: false };

describe('avisos', () => {
  it('abrir o detalhe não vista; só o botão Vistar marca', async () => {
    listarAvisos.mockResolvedValue({ itens: [aviso], paginacao: paginacao(1) });
    buscarAviso.mockResolvedValue(detalheAviso);
    vistarAviso.mockResolvedValue('2026-12-23T10:00:00.000Z');
    const w = mount(AvisosVisao, { global: { stubs } });
    await flushPromises();

    await w.find(`button[aria-label="${ptBR.avisos.abrir(aviso.titulo)}"]`).trigger('click');
    await flushPromises();
    expect(buscarAviso).toHaveBeenCalledWith(7);
    expect(vistarAviso).not.toHaveBeenCalled();
    expect(buscarContadores).not.toHaveBeenCalled();

    await w.find(`button[aria-label="${ptBR.avisos.vistarItem(aviso.titulo)}"]`).trigger('click');
    await flushPromises();
    expect(vistarAviso).toHaveBeenCalledTimes(1);
    expect(vistarAviso).toHaveBeenCalledWith(7);
    expect(buscarContadores).toHaveBeenCalledTimes(1);
  });

  it('lista vazia mostra estado vazio', async () => {
    listarAvisos.mockResolvedValue({ itens: [], paginacao: paginacao(0) });
    const w = mount(AvisosVisao, { global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain(ptBR.avisos.vazio.NAO_VISTOS);
    expect(w.findAll(`button[aria-label^="${ptBR.avisos.abrir('')}"]`)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Banners
// ---------------------------------------------------------------------------
describe('banners', () => {
  it('situação com ícone + texto e estado vazio', async () => {
    listarBannersGestao.mockResolvedValueOnce({
      itens: [{ id: 1, titulo: 'Campanha', categoria_id: null, link: null, ordem: 0, inicio_em: null, fim_em: null, exibir_no_login: true, ativo: false, vigente: false }],
      paginacao: paginacao(1),
    });
    const w = mount(BannersVisao, { global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain('Campanha');
    expect(w.text()).toContain(ptBR.banners.inativo);
    expect(w.text()).toContain(ptBR.banners.inicioELogin);

    listarBannersGestao.mockResolvedValueOnce({ itens: [], paginacao: paginacao(0) });
    const vazio = mount(BannersVisao, { global: { stubs } });
    await flushPromises();
    expect(vazio.text()).toContain(ptBR.banners.vazio);
  });
});
