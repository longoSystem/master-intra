import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import type {
  AniversarianteDto,
  ContatoExternoDto,
  EnqueteDetalheDto,
  EuResposta,
  PublicacaoDto,
  ResultadoEnqueteDto,
  SoftwareDto,
} from '@master-intra/contratos';
import { useFeed } from '@/composables/useFeed';
import { ptBR } from '@/i18n/pt-BR';
import { useAuthStore } from '@/stores/auth';
import { useSoftwaresFavoritosStore } from '@/stores/softwaresFavoritos';
import AniversariantesVisao from '@/visoes/aniversariantes/AniversariantesVisao.vue';
import FormularioContatoVisao from '@/visoes/contatos/FormularioContatoVisao.vue';
import IndiceAlfabetico from '@/visoes/contatos/IndiceAlfabetico.vue';
import { detectarDuplicados, formularioDe, formularioVazio, paraEntrada as contatoParaEntrada, validarEtapa } from '@/visoes/contatos/regrasContato';
import DetalheEnqueteVisao from '@/visoes/enquetes/DetalheEnqueteVisao.vue';
import ResultadoEnquete from '@/visoes/enquetes/ResultadoEnquete.vue';
import { type FormularioEnquete, novaPergunta, paraEntrada, podeExibirSegmentado, validarEnquete } from '@/visoes/enquetes/regrasEnquete';
import CartaoPublicacao from '@/visoes/social/CartaoPublicacao.vue';
import CompositorPublicacao from '@/visoes/social/CompositorPublicacao.vue';
import CartaoSoftware from '@/visoes/softwares/CartaoSoftware.vue';
import SoftwaresVisao from '@/visoes/softwares/SoftwaresVisao.vue';

const navegacao = vi.hoisted(() => ({ params: {} as Record<string, string>, replace: vi.fn(), push: vi.fn() }));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ params: navegacao.params, query: {}, name: 'teste' }),
  useRouter: () => ({ replace: navegacao.replace, push: navegacao.push, back: vi.fn() }),
}));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('@/servicos/clienteHttp', () => ({ clienteHttp: api, renovarToken: vi.fn() }));

const buscarFeed = vi.fn();
const publicar = vi.fn();
vi.mock('@/servicos/social', async (original) => ({
  ...(await original<typeof import('@/servicos/social')>()),
  buscarFeed: (c?: string, l?: number, u?: number) => buscarFeed(c, l, u),
  publicar: (e: unknown) => publicar(e),
}));

const listarAniversariantes = vi.fn();
vi.mock('@/servicos/aniversariantes', () => ({
  listarAniversariantes: (f: unknown) => listarAniversariantes(f),
  listarTempoDeCasa: vi.fn(() => Promise.resolve([])),
  listarAniversariosContatos: vi.fn(() => Promise.resolve([])),
}));

const buscarEnquete = vi.fn();
const buscarResultado = vi.fn();
vi.mock('@/servicos/enquetes', () => ({
  buscarEnquete: (id: number) => buscarEnquete(id),
  buscarResultadoEnquete: (id: number) => buscarResultado(id),
  buscarRankingQuiz: vi.fn(),
  encerrarEnquete: vi.fn(),
  excluirEnquete: vi.fn(),
  exportarResultadoEnquete: vi.fn(),
  votarEnquete: vi.fn(),
}));

const listarExternos = vi.fn();
const salvarExterno = vi.fn();
vi.mock('@/servicos/contatos', () => ({
  buscarContatoExterno: vi.fn(),
  listarContatosExternos: (f: unknown) => listarExternos(f),
  salvarContatoExterno: (id: number | null, e: unknown) => salvarExterno(id, e),
}));

const stubs = {
  LayoutModulo: { props: ['rotaConfiguracoes'], template: '<div :data-config="rotaConfiguracoes"><slot name="menu" /><slot name="acoes" /><slot /></div>' },
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
  teleport: true,
};
const paginacao = (total: number, pagina = 1, por_pagina = 100) => ({ pagina, por_pagina, total, faixa_inicio: total ? 1 : 0, faixa_fim: total });

function entrarComo(id: number, permissoes: readonly string[]): void {
  const lista = permissoes.map((p) => {
    const [modulo, acao] = p.split(':');
    return { modulo, acao };
  });
  useAuthStore().eu = { usuario: { id, nome: 'Pessoa Teste' }, perfis: [], permissoes: lista } as unknown as EuResposta;
}
const botao = (w: VueWrapper, texto: string) => {
  const b = w.findAll('button').find((x) => x.text() === texto || x.attributes('aria-label') === texto);
  if (!b) throw new Error(`Botão não encontrado: ${texto}`);
  return b;
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  navegacao.params = {};
});

// --------------------------------------------------------------------------- Social
function publicacao(id: number, parcial: Partial<PublicacaoDto> = {}): PublicacaoDto {
  return {
    id, texto: `Publicação ${id}`, autor: { id: 50, nome: 'Autora Exemplo' }, alvo: null, mencoes: [], midias: [], enquete_id: null,
    publicado_em: '2026-12-01T12:00:00.000Z', editado_em: null, agendada: false, fixada_ate: null, moderacao: 'VISIVEL', origem_automatica: null, pode_editar: false,
    ...parcial,
  } as PublicacaoDto;
}

describe('feed por cursor (RF-SOC-04)', () => {
  it('acrescenta a próxima página sem repetir publicações e para sem cursor', async () => {
    buscarFeed.mockResolvedValueOnce({ fixadas: [publicacao(9)], itens: [publicacao(9), publicacao(3)], proximo_cursor: 'c1' });
    buscarFeed.mockResolvedValueOnce({ fixadas: [], itens: [publicacao(3), publicacao(2)], proximo_cursor: null });
    const f = useFeed();
    await f.carregar();
    expect(f.itens.value.map((p) => p.id)).toEqual([3]);
    await f.carregarMais();
    expect(f.itens.value.map((p) => p.id)).toEqual([3, 2]);
    await f.carregarMais();
    expect(buscarFeed).toHaveBeenCalledTimes(2);
  });

  it('descarta a resposta atrasada do perfil anterior', async () => {
    let liberar: (v: unknown) => void = () => undefined;
    buscarFeed.mockReturnValueOnce(new Promise((r) => (liberar = r)));
    buscarFeed.mockResolvedValueOnce({ fixadas: [], itens: [publicacao(2)], proximo_cursor: null });
    const f = useFeed();
    const antiga = f.carregar();
    await f.carregar();
    liberar({ fixadas: [], itens: [publicacao(1)], proximo_cursor: null });
    await antiga;
    expect(f.itens.value.map((p) => p.id)).toEqual([2]);
  });

  it('publicação agendada não entra no topo', () => {
    const f = useFeed();
    f.inserir(publicacao(5, { agendada: true }));
    expect(f.vazio.value).toBe(true);
  });
});

describe('cartão e compositor (RF-SOC-01..12)', () => {
  const stubsCartao = { ...stubs, ReacoesPublicacao: true, ComentariosPublicacao: true };
  const rotulos = (w: VueWrapper) => w.findAll('ul button').map((b) => b.text());
  const tc = ptBR.social.cartao;

  it('mostra só as ações permitidas', () => {
    entrarComo(1, ['SOC:VISUALIZAR']);
    expect(rotulos(mount(CartaoPublicacao, { props: { pub: publicacao(1) }, global: { stubs: stubsCartao } }))).toEqual([tc.denunciar]);
    entrarComo(50, ['SOC:VISUALIZAR']);
    expect(rotulos(mount(CartaoPublicacao, { props: { pub: publicacao(1, { pode_editar: true }) }, global: { stubs: stubsCartao } }))).toEqual([tc.editar, tc.excluir]);
    entrarComo(2, ['SOC:GERENCIAR']);
    expect(rotulos(mount(CartaoPublicacao, { props: { pub: publicacao(1) }, global: { stubs: stubsCartao } }))).toEqual([tc.fixar, tc.denunciar, tc.excluir]);
  });

  it('marca a publicação editada', () => {
    entrarComo(1, []);
    const w = mount(CartaoPublicacao, { props: { pub: publicacao(1, { editado_em: '2026-12-02T12:00:00.000Z' }) }, global: { stubs: stubsCartao } });
    expect(w.text()).toContain(tc.editado);
  });

  it('enquete incompleta reabre o painel com o erro e não publica', async () => {
    entrarComo(1, ['SOC:CRIAR']);
    const c = ptBR.social.compositor;
    const w = mount(CompositorPublicacao, { global: { stubs } });
    await w.find('textarea').setValue('Vamos votar?');
    await botao(w, c.enquete).trigger('click');
    await w.find('fieldset input').setValue('Qual o melhor horário?');
    await botao(w, c.emoji).trigger('click');
    await w.find('form').trigger('submit');
    await flushPromises();
    expect(publicar).not.toHaveBeenCalled();
    expect(w.find('fieldset').exists()).toBe(true);
    expect(w.text()).toContain(c.erroEnquete);
  });
});

// --------------------------------------------------------------------------- Aniversariantes
function aniversariante(id: number, nome: string, dia: number, mes: number): AniversarianteDto {
  return { usuario: { id, nome, unidade: null, departamento: null, cargo: null }, dia, mes, hoje: false } as unknown as AniversarianteDto;
}

describe('aniversariantes (RF-ANI-01..05)', () => {
  it('preserva a ordem da API na virada do ano e nunca mostra ano', async () => {
    entrarComo(1, ['ANI:VISUALIZAR']);
    listarAniversariantes.mockResolvedValue([aniversariante(2, 'Dora Dezembro', 28, 12), aniversariante(3, 'Jonas Janeiro', 3, 1)]);
    const w = mount(AniversariantesVisao, { global: { stubs } });
    await flushPromises();
    const itens = w.findAll('li').map((l) => l.text());
    expect(itens[0]).toContain('Dora Dezembro');
    expect(itens[1]).toContain('Jonas Janeiro');
    expect(itens.join(' ')).not.toMatch(/\d{4}|anos/);
  });

  it('desenha o estado vazio', async () => {
    entrarComo(1, []);
    listarAniversariantes.mockResolvedValue([]);
    const w = mount(AniversariantesVisao, { global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain(ptBR.aniversariantes.vazio);
  });
});

// --------------------------------------------------------------------------- Enquetes
function resultado(participantes: number, segmentado: boolean): ResultadoEnqueteDto {
  return {
    enquete_id: 1,
    total_participantes: participantes,
    perguntas: [{ id: 1, texto: 'Qual horário?', total_votos: participantes, opcoes: [{ id: 11, texto: 'Manhã', votos: participantes, percentual: 100, correta: null }] }],
    segmentado,
    segmentos: segmentado ? [{ departamento: { id: 7, nome: 'Departamento Fictício' }, participantes, opcoes: [{ opcao_id: 11, votos: participantes }] }] : [],
  };
}

function formEnquete(parcial: Partial<FormularioEnquete> = {}): FormularioEnquete {
  const pergunta = { texto: 'Qual horário?', opcoes: [{ texto: 'Manhã', correta: false }, { texto: 'Tarde', correta: false }] };
  return { titulo: 'Horário', descricao: '', tipo: 'ENQUETE', anonima: true, multiplaEscolha: false, inicioEm: null, fimEm: null, resultadoVisivel: true, perguntas: [pergunta], ...parcial };
}

describe('enquetes (RF-ENQ, RN-ENQ-02/03)', () => {
  const montar = (r: ResultadoEnqueteDto, anonima: boolean) =>
    mount(ResultadoEnquete, { props: { resultado: r, anonima, minhasOpcoesIds: [], ranking: null }, global: { stubs } });

  it('oculta o segmentado de enquete anônima com menos de 5 votos', () => {
    expect(podeExibirSegmentado(true, { segmentado: true, total_participantes: 4 })).toBe(false);
    expect(podeExibirSegmentado(true, { segmentado: true, total_participantes: 5 })).toBe(true);
    expect(podeExibirSegmentado(false, { segmentado: true, total_participantes: 1 })).toBe(true);
    const oculto = montar(resultado(4, true), true);
    expect(oculto.text()).not.toContain('Departamento Fictício');
    expect(oculto.text()).toContain(ptBR.enquetes.detalhe.segmentadoOculto);
    expect(montar(resultado(5, true), true).text()).toContain('Departamento Fictício');
  });

  it('avisa do anonimato fixo e não identifica votos', async () => {
    navegacao.params = { id: '1' };
    entrarComo(1, ['ENQ:VISUALIZAR']);
    const e: EnqueteDetalheDto = {
      id: 1, titulo: 'Horário', tipo: 'ENQUETE', situacao: 'FECHADA', anonima: true, multipla_escolha: false, inicio_em: '2026-12-01T12:00:00.000Z', fim_em: null,
      autor: { id: 9, nome: 'Autora Exemplo' }, total_participantes: 3, ja_participou: true, publicacao_id: null, descricao: null, resultado_visivel: true,
      regra: { visibilidade: 'PUBLICO', criterios: [] }, perguntas: [], minhas_opcoes_ids: [], pode_gerenciar: false, pode_votar: false, possui_votos: true,
    };
    buscarEnquete.mockResolvedValue(e);
    buscarResultado.mockResolvedValue(resultado(3, false));
    const w = mount(DetalheEnqueteVisao, { global: { stubs } });
    await flushPromises();
    expect(w.find('[data-teste="aviso-anonima"]').text()).toContain(ptBR.enquetes.detalhe.avisoAnonimaFixa);
    expect(w.text()).toContain('Manhã');
    expect(w.text()).not.toContain(ptBR.enquetes.detalhe.suaEscolha);
    expect(w.text()).not.toContain(ptBR.enquetes.detalhe.editar);
  });

  it('valida o formulário e nunca envia quiz anônimo', () => {
    expect(validarEnquete(formEnquete())).toEqual({});
    expect(validarEnquete(formEnquete({ perguntas: [novaPergunta()] })).porPergunta?.[0]).toBeDefined();
    expect(validarEnquete(formEnquete({ tipo: 'QUIZ' })).porPergunta?.[0]).toBe(ptBR.enquetes.formulario.erros.correta);
    expect(paraEntrada(formEnquete({ tipo: 'QUIZ' }), { visibilidade: 'PUBLICO', criterios: [] }).anonima).toBe(false);
  });
});

// --------------------------------------------------------------------------- Contatos
function externo(id: number, parcial: Partial<ContatoExternoDto> = {}): ContatoExternoDto {
  return {
    id, tipo: 'CLIENTE', nome: `Contato ${id}`, organizacao: null, cargo: null, email: null, telefone: null, celular: null, ramal: null, endereco: null, cidade: null, estado: null,
    observacoes: null, etiquetas: [], dados_complementares: null, finalidade_complementares: null, criado_em: '2026-01-01T00:00:00.000Z', atualizado_em: '2026-01-01T00:00:00.000Z', ...parcial,
  };
}

describe('índice alfabético (RF-CTT-01)', () => {
  it('desabilita letras sem registro e navega por teclado pulando-as', async () => {
    const w = mount(IndiceAlfabetico, { props: { disponiveis: ['B', 'M'], modelValue: null }, attachTo: document.body });
    const letra = (l: string) => w.findAll('button').find((b) => b.text() === l)!;
    expect(letra('A').attributes('disabled')).toBeDefined();
    expect(w.findAll('button[tabindex="0"]')).toHaveLength(1);
    await w.findAll('button')[0]!.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(document.activeElement?.textContent?.trim()).toBe('B');
    await letra('B').trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(document.activeElement?.textContent?.trim()).toBe('M');
    await letra('M').trigger('keydown', { key: 'Home' });
    await flushPromises();
    expect(document.activeElement).toBe(w.findAll('button')[0]!.element);
    await letra('M').trigger('click');
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['M']);
    w.unmount();
  });
});

describe('agenda externa (RF-CTT-06..08, RN-CTT-02)', () => {
  const tf = ptBR.contatos.formulario;

  it('detecta e-mail e telefone repetidos, ignorando o próprio contato', () => {
    const base = [externo(1, { email: 'ana@exemplo.test' }), externo(2, { celular: '11900000000' })];
    const entrada = { email: 'ANA@exemplo.test', telefone: '11900000000', celular: null };
    expect(detectarDuplicados(entrada, base, null).map((d) => d.motivo)).toEqual(['EMAIL', 'TELEFONE']);
    expect(detectarDuplicados(entrada, base, 1).map((d) => d.contatoId)).toEqual([2]);
  });

  it('valida meios, telefone e aniversário incompleto', () => {
    expect(validarEtapa(formularioVazio(), 1).meio).toBe(tf.erros.meio);
    expect(validarEtapa({ ...formularioVazio(), telefone: '119' }, 1).telefone).toBe(tf.erros.telefone);
    expect(validarEtapa({ ...formularioVazio(), aniversarioDia: '10', finalidade: 'Relacionamento' }, 3).dia).toBe(tf.erros.diaEMes);
  });

  it('preserva as redes sociais que a tela não edita', () => {
    const redes = [{ rede: 'Rede A', endereco: 'https://a.exemplo.test' }, { rede: 'Rede B', endereco: 'https://b.exemplo.test' }];
    const dto = externo(1, { dados_complementares: { redes_sociais: redes }, finalidade_complementares: 'Relacionamento' });
    expect(contatoParaEntrada(formularioDe(dto)).dados_complementares?.redes_sociais).toEqual(redes);
  });

  async function preencherAteSalvar(): Promise<VueWrapper> {
    entrarComo(1, ['CTT:GERENCIAR']);
    const w = mount(FormularioContatoVisao, { global: { stubs } });
    const avancar = async () => {
      await w.find('form').trigger('submit');
      await flushPromises();
    };
    await w.find('select').setValue(w.findAll<HTMLOptionElement>('select option').find((o) => o.text() === ptBR.contatos.agenda.tipos.CLIENTE)!.element.value);
    await w.find('input').setValue('Contato Novo');
    await avancar();
    await w.findAll('input')[1]!.setValue('11900000000');
    await avancar();
    await avancar();
    await avancar();
    return w;
  }

  it('alerta telefone duplicado antes de salvar e só grava após confirmação', async () => {
    listarExternos.mockImplementation(({ pagina }: { pagina: number }) =>
      Promise.resolve({ itens: pagina === 2 ? [externo(7, { telefone: '11900000000', nome: 'Contato Existente' })] : [externo(1)], paginacao: paginacao(101, pagina) }),
    );
    salvarExterno.mockResolvedValue({ contato: externo(8), duplicados: [] });
    const w = await preencherAteSalvar();
    expect(w.find('[data-teste="alerta-duplicado"]').text()).toContain('Contato Existente');
    expect(salvarExterno).not.toHaveBeenCalled();
    await botao(w, tf.salvarMesmoAssim).trigger('click');
    await flushPromises();
    expect(salvarExterno).toHaveBeenCalledWith(null, expect.objectContaining({ nome: 'Contato Novo', telefone: '11900000000' }));
  });

  it('não salva quando a conferência de duplicidade falha', async () => {
    listarExternos.mockRejectedValue(new Error('rede'));
    await preencherAteSalvar();
    expect(salvarExterno).not.toHaveBeenCalled();
  });
});

// --------------------------------------------------------------------------- Softwares
function software(id: number, parcial: Partial<SoftwareDto> = {}): SoftwareDto {
  return {
    id, tipo: 'SOFTWARE', nome: `Sistema ${id}`, url: `https://s${id}.exemplo.test`, descricao: null, icone: null, categoria: { id: 1, nome: 'Operação' }, acessos: 0,
    favorito: false, regra: null, link_ok: null, link_verificado_em: null, ...parcial,
  };
}

describe('softwares (RF-SOF-01..07)', () => {
  function responder(todos: readonly SoftwareDto[]): void {
    api.get.mockImplementation((url: string, opcoes?: { params?: { pagina?: number; favoritos?: string } }) => {
      if (url === '/softwares/categorias') return Promise.resolve({ data: [{ id: 1, nome: 'Operação', icone: null, ordem: 0, total: todos.length }] });
      if (url === '/softwares/mais-acessados') return Promise.resolve({ data: [] });
      const pagina = opcoes?.params?.pagina ?? 1;
      const lista = opcoes?.params?.favoritos ? [] : todos;
      return Promise.resolve({ data: { itens: lista.slice((pagina - 1) * 100, pagina * 100), paginacao: paginacao(lista.length, pagina) } });
    });
  }

  it('abre em nova aba com rel seguro', () => {
    const a = mount(CartaoSoftware, { props: { software: software(1), favorito: false } }).find('a');
    expect(a.attributes('target')).toBe('_blank');
    expect(a.attributes('rel')).toBe('noopener noreferrer');
  });

  it('conta todos os itens além da primeira página e exibe gestão só com permissão', async () => {
    responder(Array.from({ length: 130 }, (_, i) => software(i + 1)));
    entrarComo(1, ['SOF:VISUALIZAR']);
    const w = mount(SoftwaresVisao, { global: { stubs } });
    await flushPromises();
    expect(w.findAllComponents(CartaoSoftware)).toHaveLength(130);
    expect(w.attributes('data-config')).toBeUndefined();
    entrarComo(1, ['SOF:GERENCIAR']);
    await flushPromises();
    expect(w.attributes('data-config')).toBe('/softwares/configuracoes');
  });

  it('desenha o estado vazio', async () => {
    responder([]);
    entrarComo(1, ['SOF:VISUALIZAR']);
    const w = mount(SoftwaresVisao, { global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain(ptBR.softwares.vazio);
  });

  it('favorito reflete na loja do menu e some ao trocar de usuário', async () => {
    entrarComo(1, ['SOF:VISUALIZAR']);
    const loja = useSoftwaresFavoritosStore();
    api.put.mockResolvedValue({});
    await loja.alternar(software(4));
    expect(loja.ehFavorito(4)).toBe(true);
    entrarComo(2, ['SOF:VISUALIZAR']);
    expect(loja.itens).toEqual([]);
    expect(loja.carregado).toBe(false);
  });
});
