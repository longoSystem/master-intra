import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { AcaoPermissao, EuResposta, ModuloCodigo } from '@master-intra/contratos';
import { useAuthStore } from '@/stores/auth';
import { roteador } from '@/roteador';

vi.mock('@/servicos/clienteHttp', () => ({
  clienteHttp: { get: vi.fn(), post: vi.fn() },
  renovarToken: () => Promise.reject(new Error('sem sessão')),
  registrarEventosSessao: vi.fn(),
}));

function entrar(...permissoes: [ModuloCodigo, AcaoPermissao][]) {
  const auth = useAuthStore();
  auth.autenticado = true;
  auth.restaurado = true;
  auth.eu = { perfis: [], permissoes: permissoes.map(([modulo, acao]) => ({ modulo, acao })) } as unknown as EuResposta;
  return auth;
}

async function navegar(caminho: string) {
  await roteador.push(caminho);
  return roteador.currentRoute.value;
}

window.scrollTo = vi.fn(); // não implementado no jsdom

describe('guards de rota', () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    await roteador.replace('/login');
  });

  it('sem sessão leva ao login guardando o destino', async () => {
    const rota = await navegar('/noticias/7');
    expect(rota.name).toBe('login');
    expect(rota.query.redirecionar).toBe('/noticias/7');
  });

  it('o endereço raiz abre a página inicial, não o layout de login', async () => {
    entrar(['INI', 'VISUALIZAR']);
    expect((await navegar('/noticias')).name).toBe('sem-acesso');
    expect((await navegar('/')).name).toBe('inicio');
  });

  it('com sessão não volta às telas públicas', async () => {
    entrar(['INI', 'VISUALIZAR']);
    expect((await navegar('/esqueci-senha')).name).toBe('inicio');
  });

  it('exige a troca de senha antes dos termos e os termos antes do conteúdo', async () => {
    const auth = entrar(['NTC', 'VISUALIZAR'], ['INI', 'VISUALIZAR']);
    auth.exigeTrocaSenha = true;
    auth.termosPendentes = true;
    expect((await navegar('/noticias')).name).toBe('trocar-senha');
    auth.exigeTrocaSenha = false;
    expect((await navegar('/noticias')).name).toBe('termos');
    auth.termosPendentes = false;
    expect((await navegar('/noticias')).name).toBe('noticias');
    expect((await navegar('/termos')).name).toBe('inicio');
  });

  it('sem permissão mostra a mesma tela de endereço inexistente (CA-04)', async () => {
    entrar(['NTC', 'VISUALIZAR']);
    const negada = await navegar('/noticias/nova');
    expect(negada.name).toBe('sem-acesso');
    const inexistente = await navegar('/endereco-que-nao-existe');
    expect(inexistente.name).toBe('nao-encontrado');
    expect(negada.matched.at(-1)?.components).toEqual(inexistente.matched.at(-1)?.components);
  });

  it('aceita qualquer uma das ações quando a rota lista várias', async () => {
    entrar(['NTC', 'APROVAR']);
    expect((await navegar('/noticias/gestao')).name).toBe('noticias-gestao');
  });

  it('GERENCIAR cobre as demais ações do módulo, como na API (matriz 3.3)', async () => {
    entrar(['NTC', 'GERENCIAR']);
    expect((await navegar('/noticias/nova')).name).toBe('noticia-nova');
    expect((await navegar('/enquetes/nova')).name).toBe('sem-acesso');
  });

  it('ADMIN_MODULO gerencia só o módulo atribuído', async () => {
    const auth = entrar(['ENQ', 'VISUALIZAR']);
    auth.eu = { ...auth.eu, perfis: [{ perfil_id: 1, codigo: 'ADMIN_MODULO', nome: 'Administração', modulo: 'NTC' }] } as unknown as EuResposta;
    expect((await navegar('/noticias/configuracoes')).name).toBe('noticias-configuracoes');
    expect((await navegar('/enquetes/nova')).name).toBe('sem-acesso');
  });

  it('usuário EXTERNO autenticado é redirecionado de qualquer rota interna para /extranet (RN-EXT-01)', async () => {
    const auth = entrar(['EXT', 'VISUALIZAR']);
    auth.eu = {
      ...auth.eu,
      perfis: [{ perfil_id: 9, codigo: 'EXTERNO', nome: 'Externo', modulo: null }],
    } as unknown as EuResposta;
    expect((await navegar('/')).name).toBe('extranet');
    expect((await navegar('/noticias')).name).toBe('extranet');
    expect((await navegar('/admin/extranet')).name).toBe('extranet');
    expect((await navegar('/extranet')).name).toBe('extranet');
  });

  it('Canal de denúncias, Trabalhe Conosco e formulários públicos funcionam sem login', async () => {
    expect((await navegar('/denuncias/acme')).name).toBe('canal-denuncias');
    expect((await navegar('/trabalhe-conosco/acme')).name).toBe('trabalhe-conosco');
    expect((await navegar('/formularios-publicos/acme/pesquisa')).name).toBe('formulario-publico');
  });
});
