import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import type { AcaoPermissao, ModuloCodigo } from '@master-intra/contratos';
import { useAuthStore } from '@/stores/auth';

declare module 'vue-router' {
  interface RouteMeta {
    /** Rota acessível sem login (login, recuperação de senha). */
    publica?: boolean;
    /** Permite acesso à rota pública mesmo quando já autenticado (ex.: verificação de certificado). */
    permitirAutenticado?: boolean;
    /** Rota de passo obrigatório (troca de senha / termos): exige login, mas não os próprios bloqueios. */
    etapaObrigatoria?: 'senha' | 'termos';
    /** Rota exclusiva do portal externo (RN-EXT-01). */
    extranet?: boolean;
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
      // Wave 07 (Fase 2 Conteúdo): Eventos e sorteios, Galerias, Agenda e Caixa de ideias.
      { path: 'eventos/novo', name: 'evento-novo', component: () => import('@/visoes/eventos/FormularioEventoVisao.vue'), meta: { permissao: { modulo: 'EVE', acao: 'CRIAR' } } },
      { path: 'eventos/:id(\\d+)/editar', name: 'evento-editar', component: () => import('@/visoes/eventos/FormularioEventoVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'eventos/:id(\\d+)', name: 'evento-detalhe', component: () => import('@/visoes/eventos/DetalheEventoVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'eventos/sorteios/:id(\\d+)', name: 'sorteio-detalhe', component: () => import('@/visoes/eventos/DetalheSorteioVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'eventos/sorteios', name: 'eventos-sorteios', component: () => import('@/visoes/eventos/SorteiosVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'eventos/participacoes', name: 'eventos-participacoes', component: () => import('@/visoes/eventos/MinhasParticipacoesVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'eventos', name: 'eventos', component: () => import('@/visoes/eventos/EventosVisao.vue'), meta: { permissao: { modulo: 'EVE' } } },
      { path: 'galerias/configuracoes', name: 'galerias-configuracoes', component: () => import('@/visoes/galerias/ConfiguracoesGaleriasVisao.vue'), meta: { permissao: { modulo: 'GAL', acao: 'GERENCIAR' } } },
      { path: 'galerias/albuns/:id(\\d+)', name: 'galeria-album', component: () => import('@/visoes/galerias/DetalheAlbumVisao.vue'), meta: { permissao: { modulo: 'GAL' } } },
      { path: 'galerias/videos', name: 'galerias-videos', component: () => import('@/visoes/galerias/GaleriasVisao.vue'), meta: { permissao: { modulo: 'GAL' } } },
      { path: 'galerias', name: 'galerias', component: () => import('@/visoes/galerias/GaleriasVisao.vue'), meta: { permissao: { modulo: 'GAL' } } },
      { path: 'agenda/configuracoes', name: 'agenda-configuracoes', component: () => import('@/visoes/agenda/ConfiguracoesAgendaVisao.vue'), meta: { permissao: { modulo: 'AGE', acao: 'PROPRIOS' } } },
      { path: 'agenda', name: 'agenda', component: () => import('@/visoes/agenda/AgendaVisao.vue'), meta: { permissao: { modulo: 'AGE', acao: 'PROPRIOS' } } },
      { path: 'ideias/campanhas/:id(\\d+)', name: 'ideia-campanha', component: () => import('@/visoes/ideias/DetalheCampanhaVisao.vue'), meta: { permissao: { modulo: 'IDE' } } },
      { path: 'ideias/:id(\\d+)', name: 'ideia-detalhe', component: () => import('@/visoes/ideias/DetalheIdeiaVisao.vue'), meta: { permissao: { modulo: 'IDE' } } },
      { path: 'ideias/:secao(minhas|acompanhar)?', name: 'ideias', component: () => import('@/visoes/ideias/IdeiasVisao.vue'), meta: { permissao: { modulo: 'IDE' } } },
      // Wave 08 (Fase 2 Conhecimento): Base de conhecimento e Capacitação.
      { path: 'base-conhecimento/novo/:tipo(artigo|manual|video|fluxo)', name: 'conhecimento-novo', component: () => import('@/visoes/conhecimento/FormularioConhecimentoVisao.vue'), meta: { permissao: { modulo: 'BAS', acao: 'CRIAR' } } },
      { path: 'base-conhecimento/configuracoes', name: 'conhecimento-configuracoes', component: () => import('@/visoes/conhecimento/ConfiguracoesConhecimentoVisao.vue'), meta: { permissao: { modulo: 'BAS', acao: 'GERENCIAR' } } },
      { path: 'base-conhecimento/:id(\\d+)/editar', name: 'conhecimento-editar', component: () => import('@/visoes/conhecimento/FormularioConhecimentoVisao.vue'), meta: { permissao: { modulo: 'BAS', acao: 'CRIAR' } } },
      { path: 'base-conhecimento/:id(\\d+)', name: 'conhecimento-detalhe', component: () => import('@/visoes/conhecimento/DetalheConhecimentoVisao.vue'), meta: { permissao: { modulo: 'BAS' } } },
      { path: 'base-conhecimento', name: 'conhecimento', component: () => import('@/visoes/conhecimento/ConhecimentoVisao.vue'), meta: { permissao: { modulo: 'BAS' } } },
      { path: 'capacitacao/cursos/novo', name: 'capacitacao-curso-novo', component: () => import('@/visoes/capacitacao/FormularioCursoVisao.vue'), meta: { permissao: { modulo: 'CAP', acao: 'GERENCIAR' } } },
      { path: 'capacitacao/cursos/:id(\\d+)/editar', name: 'capacitacao-curso-editar', component: () => import('@/visoes/capacitacao/FormularioCursoVisao.vue'), meta: { permissao: { modulo: 'CAP', acao: 'GERENCIAR' } } },
      { path: 'capacitacao/cursos/:id(\\d+)', name: 'capacitacao-curso', component: () => import('@/visoes/capacitacao/DetalheCursoVisao.vue'), meta: { permissao: { modulo: 'CAP' } } },
      { path: 'capacitacao/trilhas', name: 'capacitacao-trilhas', component: () => import('@/visoes/capacitacao/TrilhasVisao.vue'), meta: { permissao: { modulo: 'CAP' } } },
      { path: 'capacitacao/certificados', name: 'capacitacao-certificados', component: () => import('@/visoes/capacitacao/CertificadosVisao.vue'), meta: { permissao: { modulo: 'CAP' } } },
      { path: 'capacitacao/equipe', name: 'capacitacao-equipe', component: () => import('@/visoes/capacitacao/EquipeCapacitacaoVisao.vue'), meta: { permissao: { modulo: 'CAP' } } },
      { path: 'capacitacao/configuracoes', name: 'capacitacao-configuracoes', component: () => import('@/visoes/capacitacao/ConfiguracoesCapacitacaoVisao.vue'), meta: { permissao: { modulo: 'CAP', acao: 'GERENCIAR' } } },
      { path: 'capacitacao', name: 'capacitacao', component: () => import('@/visoes/capacitacao/CapacitacaoVisao.vue'), meta: { permissao: { modulo: 'CAP' } } },
      // Wave 09 (Fase 2 Operacional): Requisições e Reserva de recursos.
      { path: 'requisicoes/nova', name: 'requisicao-nova', component: () => import('@/visoes/requisicoes/AbrirRequisicaoVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes/delegacoes', name: 'requisicoes-delegacoes', component: () => import('@/visoes/requisicoes/DelegacoesVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes/configuracoes', name: 'requisicoes-configuracoes', component: () => import('@/visoes/requisicoes/ConfiguracoesRequisicoesVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes/construtor/:id(\\d+)', name: 'requisicao-construtor', component: () => import('@/visoes/requisicoes/ConstrutorFluxoVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes/fluxos/:id(\\d+)', name: 'requisicao-fluxo-relatorio', component: () => import('@/visoes/requisicoes/RelatorioFluxoVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes/:id(\\d+)', name: 'requisicao-detalhe', component: () => import('@/visoes/requisicoes/DetalheRequisicaoVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'requisicoes', name: 'requisicoes', component: () => import('@/visoes/requisicoes/RequisicoesVisao.vue'), meta: { permissao: { modulo: 'REQ', acao: 'CRIAR' } } },
      { path: 'reservas/recursos/:id(\\d+)', name: 'reserva-recurso', component: () => import('@/visoes/reservas/DetalheRecursoVisao.vue'), meta: { permissao: { modulo: 'RES', acao: 'PROPRIOS' } } },
      { path: 'reservas/minhas', name: 'reservas-minhas', component: () => import('@/visoes/reservas/MinhasReservasVisao.vue'), meta: { permissao: { modulo: 'RES', acao: 'PROPRIOS' } } },
      { path: 'reservas/painel', name: 'reservas-painel', component: () => import('@/visoes/reservas/PainelReservasVisao.vue'), meta: { permissao: { modulo: 'RES', acao: 'PROPRIOS' } } },
      { path: 'reservas/configuracoes', name: 'reservas-configuracoes', component: () => import('@/visoes/reservas/ConfiguracoesReservasVisao.vue'), meta: { permissao: { modulo: 'RES', acao: 'GERENCIAR' } } },
      { path: 'reservas', name: 'reservas', component: () => import('@/visoes/reservas/ReservasVisao.vue'), meta: { permissao: { modulo: 'RES', acao: 'PROPRIOS' } } },
      // Wave 10 (Fase 2): Tarefas, Arquivos, Documentos, Campanhas automáticas, Indicadores e Integrações.
      { path: 'tarefas/areas/:id(\\d+)', name: 'tarefas-area', component: () => import('@/visoes/tarefas/AreaTarefasVisao.vue'), meta: { permissao: { modulo: 'TAR', acao: 'PROPRIOS' } } },
      { path: 'tarefas/:id(\\d+)', name: 'tarefa-detalhe', component: () => import('@/visoes/tarefas/DetalheTarefaVisao.vue'), meta: { permissao: { modulo: 'TAR', acao: 'PROPRIOS' } } },
      { path: 'tarefas', name: 'tarefas', component: () => import('@/visoes/tarefas/TarefasVisao.vue'), meta: { permissao: { modulo: 'TAR', acao: 'PROPRIOS' } } },
      { path: 'arquivos', name: 'arquivos', component: () => import('@/visoes/arquivos/ArquivosVisao.vue'), meta: { permissao: { modulo: 'ARQ', acao: 'VISUALIZAR' } } },
      { path: 'documentos/:id(\\d+)/assinaturas', name: 'documento-assinaturas', component: () => import('@/visoes/documentos/RelatorioAssinaturasVisao.vue'), meta: { permissao: { modulo: 'DOC', acao: ['VISUALIZAR', 'GERENCIAR'] } } },
      { path: 'documentos/:id(\\d+)', name: 'documento-detalhe', component: () => import('@/visoes/documentos/DetalheDocumentoVisao.vue'), meta: { permissao: { modulo: 'DOC', acao: 'PROPRIOS' } } },
      { path: 'documentos', name: 'documentos', component: () => import('@/visoes/documentos/DocumentosVisao.vue'), meta: { permissao: { modulo: 'DOC', acao: 'PROPRIOS' } } },
      { path: 'cpa', name: 'campanhas', component: () => import('@/visoes/campanhas/CampanhasVisao.vue'), meta: { permissao: { modulo: 'CPA', acao: ['VISUALIZAR', 'GERENCIAR'] } } },
      { path: 'indicadores', name: 'indicadores', component: () => import('@/visoes/indicadores/IndicadoresVisao.vue'), meta: { permissao: { modulo: 'IND', acao: ['VISUALIZAR', 'GERENCIAR'] } } },
      { path: 'integracoes', name: 'integracoes', component: () => import('@/visoes/admin/integracoes/IntegracoesVisao.vue'), meta: { permissao: { modulo: 'API', acao: 'GERENCIAR' } } },
      // Wave 05 (Fase 3): Chat e Reuniões, Canais e Engajamento.
      { path: 'chat', name: 'chat', component: () => import('@/visoes/chat/ChatVisao.vue'), meta: { permissao: { modulo: 'CHT' } } },
      { path: 'canais/hotsites/:slug', name: 'canais-hotsite-publico', component: () => import('@/visoes/canais/HotsitePublicoVisao.vue'), meta: { permissao: { modulo: 'CAN' } } },
      { path: 'canais', name: 'canais', component: () => import('@/visoes/canais/CanaisVisao.vue'), meta: { permissao: { modulo: 'CAN' } } },
      { path: 'engajamento', name: 'engajamento', component: () => import('@/visoes/engajamento/EngajamentoVisao.vue'), meta: { permissao: { modulo: 'ENG' } } },
      // Wave 06 (Fase 3): Holerite, Recrutamento, Help Desk, Biblioteca e Auditoria Interna.
      { path: 'holerites/:id(\\d+)', name: 'holerite-detalhe', component: () => import('@/visoes/holerites/DetalheHoleriteVisao.vue'), meta: { permissao: { modulo: 'HOL', acao: 'PROPRIOS' } } },
      { path: 'holerites', name: 'holerites', component: () => import('@/visoes/holerites/HoleritesVisao.vue'), meta: { permissao: { modulo: 'HOL', acao: 'PROPRIOS' } } },
      { path: 'recrutamento/vagas/:id(\\d+)', name: 'recrutamento-vaga', component: () => import('@/visoes/recrutamento/DetalheVagaVisao.vue'), meta: { permissao: { modulo: 'REC' } } },
      { path: 'recrutamento', name: 'recrutamento', component: () => import('@/visoes/recrutamento/RecrutamentoVisao.vue'), meta: { permissao: { modulo: 'REC' } } },
      { path: 'help-desk/:id(\\d+)', name: 'helpdesk-detalhe', component: () => import('@/visoes/helpdesk/DetalheChamadoVisao.vue'), meta: { permissao: { modulo: 'HLP', acao: 'VISUALIZAR' } } },
      { path: 'help-desk', name: 'helpdesk', component: () => import('@/visoes/helpdesk/HelpDeskVisao.vue'), meta: { permissao: { modulo: 'HLP', acao: 'VISUALIZAR' } } },
      { path: 'biblioteca/:id(\\d+)', name: 'biblioteca-obra', component: () => import('@/visoes/biblioteca/DetalheObraVisao.vue'), meta: { permissao: { modulo: 'BIB', acao: 'VISUALIZAR' } } },
      { path: 'biblioteca', name: 'biblioteca', component: () => import('@/visoes/biblioteca/BibliotecaVisao.vue'), meta: { permissao: { modulo: 'BIB', acao: 'VISUALIZAR' } } },
      { path: 'auditoria/:id(\\d+)', name: 'auditoria-detalhe', component: () => import('@/visoes/auditoria-interna/DetalheAuditoriaVisao.vue'), meta: { permissao: { modulo: 'AUD', acao: 'VISUALIZAR' } } },
      { path: 'auditoria', name: 'auditoria', component: () => import('@/visoes/auditoria-interna/AuditoriaInternaVisao.vue'), meta: { permissao: { modulo: 'AUD', acao: 'VISUALIZAR' } } },
      // Wave 07 (Fase 3): Administração da Extranet.
      { path: 'admin/extranet', name: 'admin-extranet', component: () => import('@/visoes/admin/extranet/AdminExtranetVisao.vue'), meta: { permissao: { modulo: 'EXT', acao: 'GERENCIAR' } } },
      { path: 'nao-encontrado', name: 'sem-acesso', component: NaoEncontrado },
      { path: ':caminho(.*)*', name: 'nao-encontrado', component: NaoEncontrado },
    ],
  },
  // Portal do Usuário Externo (RN-EXT-01: layout próprio, sem menu interno).
  {
    path: '/extranet',
    component: () => import('@/visoes/extranet/LayoutExtranet.vue'),
    meta: { extranet: true },
    children: [
      { path: '', name: 'extranet', component: () => import('@/visoes/extranet/PortalExtranetVisao.vue'), meta: { extranet: true, permissao: { modulo: 'EXT' } } },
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
      { path: 'verificar-certificado/:codigo?', name: 'verificar-certificado', component: () => import('@/visoes/capacitacao/VerificarCertificadoVisao.vue'), meta: { publica: true, permitirAutenticado: true } },
      { path: 'extranet/convite/:slug?', name: 'extranet-convite', component: () => import('@/visoes/extranet/AceitarConviteExtranetVisao.vue'), meta: { publica: true } },
    ],
  },
  // Páginas públicas sem login (Trabalhe Conosco, Formulários Públicos, Canal de Denúncias).
  {
    path: '/trabalhe-conosco/:slug?',
    name: 'trabalhe-conosco',
    component: () => import('@/visoes/publico/TrabalheConoscoVisao.vue'),
    meta: { publica: true, permitirAutenticado: true },
  },
  {
    path: '/formularios-publicos/:slug/:formSlug',
    name: 'formulario-publico',
    component: () => import('@/visoes/publico/FormularioPublicoVisao.vue'),
    meta: { publica: true, permitirAutenticado: true },
  },
  {
    path: '/denuncias/:slug?',
    name: 'canal-denuncias',
    component: () => import('@/visoes/publico/CanalDenunciasVisao.vue'),
    meta: { publica: true, permitirAutenticado: true },
  },
  {
    path: '/tv/player/:token?',
    name: 'tv-player',
    component: () => import('@/visoes/canais/PlayerTvVisao.vue'),
    meta: { publica: true, permitirAutenticado: true },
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
    if (auth.autenticado && !destino.meta.permitirAutenticado) {
      return auth.ehExterno ? { name: 'extranet' } : { name: 'inicio' };
    }
    return true;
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
    return auth.ehExterno ? { name: 'extranet' } : { name: 'inicio' };
  }
  // RN-EXT-01: usuário externo nunca acessa rotas internas.
  if (auth.ehExterno && !destino.meta.extranet) {
    return { name: 'extranet' };
  }
  const permissao = destino.meta.permissao;
  const exigida = permissao?.acao;
  const acoes: readonly (AcaoPermissao | undefined)[] = exigida === undefined || typeof exigida === 'string' ? [exigida] : exigida;
  if (permissao && !acoes.some((acao) => auth.pode(permissao.modulo, acao))) {
    return { name: 'sem-acesso' };
  }
  return true;
});
