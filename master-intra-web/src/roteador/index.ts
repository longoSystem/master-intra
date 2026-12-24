import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import type { AcaoPermissao, ModuloCodigo } from '@master-intra/contratos';
import { useAuthStore } from '@/stores/auth';

declare module 'vue-router' {
  interface RouteMeta {
    /** Rota acessível sem login (login, recuperação de senha). */
    publica?: boolean;
    /** Rota de passo obrigatório (troca de senha / termos): exige login, mas não os próprios bloqueios. */
    etapaObrigatoria?: 'senha' | 'termos';
    /** Permissão exigida; sem ela, mostra a mesma tela de não encontrado (CA-04). */
    permissao?: { modulo: ModuloCodigo; acao?: AcaoPermissao };
  }
}

const LayoutAutenticacao = () => import('@/componentes/layout/LayoutAutenticacao.vue');
const LayoutPrincipal = () => import('@/componentes/layout/LayoutPrincipal.vue');
const NaoEncontrado = () => import('@/visoes/NaoEncontradoVisao.vue');

const rotas: RouteRecordRaw[] = [
  {
    path: '/',
    component: LayoutAutenticacao,
    children: [
      { path: 'login', name: 'login', component: () => import('@/visoes/auth/LoginVisao.vue'), meta: { publica: true } },
      { path: 'esqueci-senha', name: 'esqueci-senha', component: () => import('@/visoes/auth/EsqueciSenhaVisao.vue'), meta: { publica: true } },
      { path: 'redefinir-senha', name: 'redefinir-senha', component: () => import('@/visoes/auth/RedefinirSenhaVisao.vue'), meta: { publica: true } },
      { path: 'trocar-senha', name: 'trocar-senha', component: () => import('@/visoes/auth/TrocarSenhaVisao.vue'), meta: { etapaObrigatoria: 'senha' } },
      { path: 'termos', name: 'termos', component: () => import('@/visoes/auth/AceiteTermosVisao.vue'), meta: { etapaObrigatoria: 'termos' } },
    ],
  },
  {
    path: '/',
    component: LayoutPrincipal,
    children: [
      { path: '', name: 'inicio', component: () => import('@/visoes/inicio/InicioVisao.vue'), meta: { permissao: { modulo: 'INI' } } },
      { path: 'busca', name: 'busca', component: () => import('@/visoes/inicio/BuscaVisao.vue') },
      { path: 'notificacoes', name: 'notificacoes', component: () => import('@/visoes/notificacoes/NotificacoesVisao.vue') },
      { path: 'conta/sessoes', name: 'sessoes', component: () => import('@/visoes/auth/SessoesVisao.vue') },
      { path: 'nao-encontrado', name: 'sem-acesso', component: NaoEncontrado },
      { path: ':caminho(.*)*', name: 'nao-encontrado', component: NaoEncontrado },
    ],
  },
];

export const roteador = createRouter({
  history: createWebHistory(),
  routes: rotas,
  scrollBehavior: () => ({ top: 0 }),
});

/** Guards: autenticação → troca de senha → termos → permissão. */
roteador.beforeEach(async (destino) => {
  const auth = useAuthStore();
  await auth.restaurar();

  if (destino.meta.publica) {
    return auth.autenticado ? { name: 'inicio' } : true;
  }
  if (!auth.autenticado) {
    return { name: 'login', query: destino.fullPath !== '/' ? { redirecionar: destino.fullPath } : {} };
  }
  if (auth.exigeTrocaSenha) {
    return destino.meta.etapaObrigatoria === 'senha' ? true : { name: 'trocar-senha' };
  }
  if (auth.termosPendentes) {
    return destino.meta.etapaObrigatoria === 'termos' ? true : { name: 'termos' };
  }
  if (destino.meta.etapaObrigatoria) {
    return { name: 'inicio' };
  }
  const permissao = destino.meta.permissao;
  if (permissao && !auth.pode(permissao.modulo, permissao.acao)) {
    return { name: 'sem-acesso' };
  }
  return true;
});
