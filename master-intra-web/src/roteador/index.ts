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
    permissao?: { modulo: ModuloCodigo; acao?: AcaoPermissao | readonly AcaoPermissao[] };
  }
}

const LayoutAutenticacao = () => import('@/componentes/layout/LayoutAutenticacao.vue');
const LayoutPrincipal = () => import('@/componentes/layout/LayoutPrincipal.vue');
const NaoEncontrado = () => import('@/visoes/NaoEncontradoVisao.vue');

const rotas: RouteRecordRaw[] = [
  // Primeiro: em empate de caminho vence a ordem, e `/` deve ser a página inicial.
  {
    path: '/',
    component: LayoutPrincipal,
    children: [
      { path: '', name: 'inicio', component: () => import('@/visoes/inicio/InicioVisao.vue'), meta: { permissao: { modulo: 'INI' } } },
      { path: 'busca', name: 'busca', component: () => import('@/visoes/inicio/BuscaVisao.vue') },
      { path: 'notificacoes', name: 'notificacoes', component: () => import('@/visoes/notificacoes/NotificacoesVisao.vue') },
      { path: 'conta/sessoes', name: 'sessoes', component: () => import('@/visoes/auth/SessoesVisao.vue') },
      // Wave 09: perfil, privacidade/LGPD, administração e estrutura.
      { path: 'perfil', name: 'perfil', component: () => import('@/visoes/perfil/PerfilVisao.vue'), meta: { permissao: { modulo: 'PER' } } },
      { path: 'perfil/:usuarioId(\\d+)', name: 'perfil-colega', component: () => import('@/visoes/perfil/PerfilVisao.vue'), meta: { permissao: { modulo: 'PER' } } },
      {
        path: 'perfil/:usuarioId(\\d+)/ficha-medica',
        name: 'ficha-medica-colega',
        component: () => import('@/visoes/perfil/FichaMedicaColegaVisao.vue'),
        meta: { permissao: { modulo: 'PER' } },
      },
      { path: 'privacidade', name: 'privacidade', component: () => import('@/visoes/lgpd/DpoVisao.vue'), meta: { permissao: { modulo: 'LGP', acao: ['VISUALIZAR', 'GERENCIAR'] } } },
      { path: 'admin/usuarios/novo', name: 'admin-usuario-novo', component: () => import('@/visoes/admin/FormularioUsuarioVisao.vue'), meta: { permissao: { modulo: 'ADM', acao: 'GERENCIAR' } } },
      { path: 'admin/usuarios/importar', name: 'admin-importar', component: () => import('@/visoes/admin/ImportacaoCsvVisao.vue'), meta: { permissao: { modulo: 'ADM', acao: 'GERENCIAR' } } },
      { path: 'admin/usuarios/:id(\\d+)', name: 'admin-usuario', component: () => import('@/visoes/admin/FormularioUsuarioVisao.vue'), meta: { permissao: { modulo: 'ADM', acao: 'GERENCIAR' } } },
      { path: 'admin/:secao?', name: 'admin', component: () => import('@/visoes/admin/AdminVisao.vue') },
      { path: 'estrutura/meu-cargo', name: 'meu-cargo', component: () => import('@/visoes/estrutura/MeuCargoVisao.vue'), meta: { permissao: { modulo: 'EST' } } },
      { path: 'estrutura/:aba?', name: 'estrutura', component: () => import('@/visoes/estrutura/EstruturaVisao.vue'), meta: { permissao: { modulo: 'EST' } } },
      { path: 'comunicados/novo', name: 'comunicado-novo', component: () => import('@/visoes/comunicados/FormularioComunicadoVisao.vue'), meta: { permissao: { modulo: 'COM', acao: 'CRIAR' } } },
      { path: 'comunicados/configuracoes', name: 'comunicados-configuracoes', component: () => import('@/visoes/comunicados/ConfiguracoesComunicadosVisao.vue'), meta: { permissao: { modulo: 'COM', acao: 'GERENCIAR' } } },
      { path: 'comunicados/:id(\\d+)/editar', name: 'comunicado-editar', component: () => import('@/visoes/comunicados/FormularioComunicadoVisao.vue'), meta: { permissao: { modulo: 'COM', acao: 'CRIAR' } } },
      { path: 'comunicados/:id(\\d+)', name: 'comunicado-detalhe', component: () => import('@/visoes/comunicados/DetalheComunicadoVisao.vue'), meta: { permissao: { modulo: 'COM' } } },
      { path: 'comunicados/:caixa?', name: 'comunicados', component: () => import('@/visoes/comunicados/ComunicadosVisao.vue'), meta: { permissao: { modulo: 'COM' } } },
      { path: 'avisos/gestao', name: 'avisos-gestao', component: () => import('@/visoes/avisos/GestaoAvisosVisao.vue'), meta: { permissao: { modulo: 'AVI', acao: 'CRIAR' } } },
      { path: 'avisos', name: 'avisos', component: () => import('@/visoes/avisos/AvisosVisao.vue'), meta: { permissao: { modulo: 'AVI' } } },
      { path: 'noticias/nova', name: 'noticia-nova', component: () => import('@/visoes/noticias/FormularioNoticiaVisao.vue'), meta: { permissao: { modulo: 'NTC', acao: 'CRIAR' } } },
      { path: 'noticias/configuracoes', name: 'noticias-configuracoes', component: () => import('@/visoes/noticias/ConfiguracoesNoticiasVisao.vue'), meta: { permissao: { modulo: 'NTC', acao: 'GERENCIAR' } } },
      { path: 'noticias/gestao', name: 'noticias-gestao', component: () => import('@/visoes/noticias/NoticiasVisao.vue'), meta: { permissao: { modulo: 'NTC', acao: ['CRIAR', 'GERENCIAR', 'APROVAR'] } } },
      { path: 'noticias/:id(\\d+)/editar', name: 'noticia-editar', component: () => import('@/visoes/noticias/FormularioNoticiaVisao.vue'), meta: { permissao: { modulo: 'NTC', acao: ['CRIAR', 'GERENCIAR'] } } },
      { path: 'noticias/:id(\\d+)', name: 'noticia-detalhe', component: () => import('@/visoes/noticias/DetalheNoticiaVisao.vue'), meta: { permissao: { modulo: 'NTC' } } },
      { path: 'noticias', name: 'noticias', component: () => import('@/visoes/noticias/NoticiasVisao.vue'), meta: { permissao: { modulo: 'NTC' } } },
      { path: 'institucional/:aba?', name: 'institucional', component: () => import('@/visoes/institucional/InstitucionalVisao.vue'), meta: { permissao: { modulo: 'INS' } } },
      { path: 'banners', name: 'banners', component: () => import('@/visoes/banners/BannersVisao.vue'), meta: { permissao: { modulo: 'CAN', acao: 'GERENCIAR' } } },
      { path: 'linha-do-tempo/:aba?', name: 'linha-do-tempo', component: () => import('@/visoes/social/LinhaTempoVisao.vue'), meta: { permissao: { modulo: 'SOC' } } },
      { path: 'aniversariantes/:aba?', name: 'aniversariantes', component: () => import('@/visoes/aniversariantes/AniversariantesVisao.vue'), meta: { permissao: { modulo: 'ANI' } } },
      { path: 'enquetes/nova', name: 'enquete-nova', component: () => import('@/visoes/enquetes/FormularioEnqueteVisao.vue'), meta: { permissao: { modulo: 'ENQ', acao: 'CRIAR' } } },
      { path: 'enquetes/:id(\\d+)/editar', name: 'enquete-editar', component: () => import('@/visoes/enquetes/FormularioEnqueteVisao.vue'), meta: { permissao: { modulo: 'ENQ' } } },
      { path: 'enquetes/:id(\\d+)', name: 'enquete-detalhe', component: () => import('@/visoes/enquetes/DetalheEnqueteVisao.vue'), meta: { permissao: { modulo: 'ENQ' } } },
      { path: 'enquetes', name: 'enquetes', component: () => import('@/visoes/enquetes/EnquetesVisao.vue'), meta: { permissao: { modulo: 'ENQ' } } },
      { path: 'contatos/agenda/novo', name: 'contato-externo-novo', component: () => import('@/visoes/contatos/FormularioContatoVisao.vue'), meta: { permissao: { modulo: 'CTT', acao: 'GERENCIAR' } } },
      { path: 'contatos/agenda/:id(\\d+)/editar', name: 'contato-externo-editar', component: () => import('@/visoes/contatos/FormularioContatoVisao.vue'), meta: { permissao: { modulo: 'CTT', acao: 'GERENCIAR' } } },
      { path: 'contatos/agenda', name: 'contatos-agenda', component: () => import('@/visoes/contatos/AgendaContatosVisao.vue'), meta: { permissao: { modulo: 'CTT' } } },
      { path: 'contatos', name: 'contatos', component: () => import('@/visoes/contatos/ContatosVisao.vue'), meta: { permissao: { modulo: 'CTT' } } },
      { path: 'softwares/configuracoes', name: 'softwares-configuracoes', component: () => import('@/visoes/softwares/ConfiguracoesSoftwaresVisao.vue'), meta: { permissao: { modulo: 'SOF', acao: 'GERENCIAR' } } },
      { path: 'softwares', name: 'softwares', component: () => import('@/visoes/softwares/SoftwaresVisao.vue'), meta: { permissao: { modulo: 'SOF' } } },
      { path: 'nao-encontrado', name: 'sem-acesso', component: NaoEncontrado },
      { path: ':caminho(.*)*', name: 'nao-encontrado', component: NaoEncontrado },
    ],
  },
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
  const exigida = permissao?.acao;
  const acoes: readonly (AcaoPermissao | undefined)[] = exigida === undefined || typeof exigida === 'string' ? [exigida] : exigida;
  if (permissao && !acoes.some((acao) => auth.pode(permissao.modulo, acao))) {
    return { name: 'sem-acesso' };
  }
  return true;
});
