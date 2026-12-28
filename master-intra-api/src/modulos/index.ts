import type { FastifyPluginAsync } from 'fastify';
import type { ServicosAplicacao } from '../composicao.js';
import { criarRotasAcessos } from './acessos/rotas.js';
import { criarRotasAdmin } from './admin/rotas.js';
import { criarRotasAvisos } from './avisos/rotas.js';
import { criarRotasBanners, criarRotasBannersPublicos } from './banners/rotas.js';
import { criarRotasComum } from './comum/rotas.js';
import { criarRotasComunicados } from './comunicados/rotas.js';
import { criarRotasInstitucional } from './institucional/rotas.js';
import { criarRotasNoticias } from './noticias/rotas.js';
import { criarRotasInicio } from './inicio/rotas.js';
import { criarRotasPaginaInicial } from './inicio/rotasPaginaInicial.js';
import { criarRotasAniversariantes } from './aniversariantes/rotas.js';
import { criarRotasPerfil } from './perfil/rotas.js';
import { criarRotasSocial } from './social/rotas.js';
import { criarRotasContatos } from './contatos/rotas.js';
import { criarRotasEnquetes } from './enquetes/rotas.js';
import { criarRotasSoftwares } from './softwares/rotas.js';
import { criarRotasAgenda } from './agenda/rotas.js';
import { criarRotasEventos } from './eventos/rotas.js';
import { criarRotasGalerias } from './galerias/rotas.js';
import { criarRotasIdeias } from './ideias/rotas.js';
import { criarRotasLgpd } from './lgpd/rotas.js';
import { criarRotasNotificacoes } from './notificacoes/rotas.js';
import { criarRotasAuth, criarRotasPublicas } from './auth/rotas.js';
import { criarRotasEstrutura } from './estrutura/rotas.js';
import { criarRotasUsuarios } from './usuarios/rotas.js';
import { moduloAcessos } from './acessos/index.js';
import { moduloAgenda } from './agenda/index.js';
import { moduloEventos } from './eventos/index.js';
import { moduloGalerias } from './galerias/index.js';
import { moduloIdeias } from './ideias/index.js';
import { moduloAdmin } from './admin/index.js';
import { moduloAniversariantes } from './aniversariantes/index.js';
import { moduloAuth } from './auth/index.js';
import { moduloAvisos } from './avisos/index.js';
import { moduloBanners } from './banners/index.js';
import { moduloCapacitacao } from './capacitacao/index.js';
import { criarRotasCapacitacao, criarRotasCertificadosPublicos } from './capacitacao/rotas.js';
import { moduloConhecimento } from './conhecimento/index.js';
import { criarRotasConhecimento } from './conhecimento/rotas.js';
import { moduloComum, rotasSaude } from './comum/index.js';
import { moduloComunicados } from './comunicados/index.js';
import { moduloContatos } from './contatos/index.js';
import { moduloEnquetes } from './enquetes/index.js';
import { moduloEstrutura } from './estrutura/index.js';
import { moduloInicio } from './inicio/index.js';
import { moduloInstitucional } from './institucional/index.js';
import { moduloLgpd } from './lgpd/index.js';
import { moduloNoticias } from './noticias/index.js';
import { moduloNotificacoes } from './notificacoes/index.js';
import { moduloPerfil } from './perfil/index.js';
import { moduloRequisicoes } from './requisicoes/index.js';
import { criarRotasRequisicoes } from './requisicoes/rotas.js';
import { moduloReservas } from './reservas/index.js';
import { criarRotasReservas } from './reservas/rotas.js';
import { moduloTarefas } from './tarefas/index.js';
import { criarRotasTarefas } from './tarefas/rotas.js';
import { moduloArquivos } from './arquivos/index.js';
import { criarRotasArquivos } from './arquivos/rotas.js';
import { moduloCampanhas } from './campanhas/index.js';
import { criarRotasCampanhas } from './campanhas/rotas.js';
import { moduloDocumentos } from './documentos/index.js';
import { criarRotasDocumentos } from './documentos/rotas.js';
import { moduloIndicadores } from './indicadores/index.js';
import { criarRotasIndicadores } from './indicadores/rotas.js';
import { moduloIntegracoes } from './integracoes/index.js';
import { criarRotasIntegracoes } from './integracoes/rotas.js';
import { moduloChat } from './chat/index.js';
import { criarRotasChat } from './chat/rotas.js';
import { moduloCanais } from './canais/index.js';
import { criarRotasCanais, criarRotasCanaisPublicos } from './canais/rotas.js';
import { moduloEngajamento } from './engajamento/index.js';
import { criarRotasEngajamento } from './engajamento/rotas.js';
import { moduloHolerites } from './holerites/index.js';
import { criarRotasHolerites } from './holerites/rotas.js';
import { moduloRecrutamento } from './recrutamento/index.js';
import { criarRotasRecrutamento } from './recrutamento/rotas.js';
import { moduloHelpDesk } from './helpdesk/index.js';
import { criarRotasHelpDesk } from './helpdesk/rotas.js';
import { moduloBiblioteca } from './biblioteca/index.js';
import { criarRotasBiblioteca } from './biblioteca/rotas.js';
import { moduloAuditoriaInterna } from './auditoria-interna/index.js';
import { criarRotasAuditoriaInterna } from './auditoria-interna/rotas.js';
import { moduloExtranet } from './extranet/index.js';
import { criarRotasExtranet, criarRotasExtranetPublicas } from './extranet/rotas.js';
import { moduloSocial } from './social/index.js';
import { moduloSoftwares } from './softwares/index.js';
import { moduloUsuarios } from './usuarios/index.js';
import type { DescritorModulo } from './tipos.js';

/** Módulos da Fase 1 (Fases 2 e 3 entram nas automações 02_ e 03_). */
export const MODULOS_FASE_1: readonly DescritorModulo[] = [
  moduloComum,
  moduloEstrutura,
  moduloUsuarios,
  moduloAcessos,
  moduloAuth,
  moduloNotificacoes,
  moduloInicio,
  moduloPerfil,
  moduloAvisos,
  moduloComunicados,
  moduloContatos,
  moduloEnquetes,
  moduloInstitucional,
  moduloNoticias,
  moduloBanners,
  moduloSoftwares,
  moduloSocial,
  moduloAniversariantes,
  moduloAdmin,
  moduloLgpd,
];

/** Módulos da Fase 2 já entregues. */
export const MODULOS_FASE_2: readonly DescritorModulo[] = [
  moduloEventos,
  moduloGalerias,
  moduloAgenda,
  moduloIdeias,
  moduloConhecimento,
  moduloCapacitacao,
  moduloRequisicoes,
  moduloReservas,
  moduloTarefas,
  moduloArquivos,
  moduloDocumentos,
  moduloCampanhas,
  moduloIndicadores,
  moduloIntegracoes,
];

/** Módulos da Fase 3 já entregues. */
export const MODULOS_FASE_3: readonly DescritorModulo[] = [
  moduloChat,
  moduloCanais,
  moduloEngajamento,
  moduloHolerites,
  moduloRecrutamento,
  moduloHelpDesk,
  moduloBiblioteca,
  moduloAuditoriaInterna,
  moduloExtranet,
];

export interface OpcoesModulos {
  servicos: ServicosAplicacao;
}

/** Registra as rotas dos módulos sob o prefixo /api/v1 (serviços injetados pela composição). */
export const registrarModulos: FastifyPluginAsync<OpcoesModulos> = async (app, { servicos }) => {
  const { guardas, pepper } = servicos;
  await app.register(rotasSaude);
  await app.register(criarRotasAuth({ servico: servicos.auth, guardas, pepper, ...(servicos.oidc ? { oidc: servicos.oidc } : {}) }), {
    prefix: moduloAuth.prefixo,
  });
  await app.register(criarRotasPublicas({ servico: servicos.auth }), { prefix: '/publico' });
  await app.register(criarRotasAcessos({ servico: servicos.perfis, guardas, pepper }), { prefix: moduloAcessos.prefixo });
  await app.register(criarRotasEstrutura({ servico: servicos.estrutura, guardas, pepper }), { prefix: moduloEstrutura.prefixo });
  await app.register(criarRotasUsuarios({ servico: servicos.usuarios, transferencia: servicos.transferencia, guardas, pepper }), {
    prefix: moduloUsuarios.prefixo,
  });
  const { comuns } = servicos;
  await app.register(criarRotasComum({ servico: comuns.comum, anexos: comuns.anexos, guardas, pepper }), { prefix: moduloComum.prefixo });
  await app.register(criarRotasNotificacoes({ servico: comuns.notificacoes, guardas }), { prefix: moduloNotificacoes.prefixo });
  await app.register(criarRotasInicio({ servico: comuns.inicio, guardas }), { prefix: moduloInicio.prefixo });
  await app.register(criarRotasLgpd({ servico: comuns.lgpd, guardas, pepper }), { prefix: moduloLgpd.prefixo });
  await app.register(criarRotasAdmin({ servico: comuns.admin, guardas, pepper }), { prefix: moduloAdmin.prefixo });
  const { comunicacao } = servicos;
  await app.register(criarRotasComunicados({ servico: comunicacao.comunicados, guardas, pepper }), { prefix: moduloComunicados.prefixo });
  await app.register(criarRotasAvisos({ servico: comunicacao.avisos, guardas, pepper }), { prefix: moduloAvisos.prefixo });
  await app.register(criarRotasNoticias({ servico: comunicacao.noticias, guardas, pepper }), { prefix: moduloNoticias.prefixo });
  await app.register(criarRotasInstitucional({ servico: comunicacao.institucional, guardas, pepper }), { prefix: moduloInstitucional.prefixo });
  await app.register(criarRotasBanners({ servico: comunicacao.banners, guardas, pepper }), { prefix: moduloBanners.prefixo });
  await app.register(criarRotasBannersPublicos({ servico: comunicacao.banners }), { prefix: '/publico/banners' });
  const { wave06 } = servicos;
  await app.register(criarRotasPaginaInicial({ servico: wave06.paginaInicial, guardas, pepper }), { prefix: moduloInicio.prefixo });
  await app.register(criarRotasPerfil({ servico: wave06.perfil, ficha: wave06.fichaMedica, guardas, pepper }), { prefix: moduloPerfil.prefixo });
  await app.register(criarRotasSocial({ servico: wave06.social, guardas, pepper }), { prefix: moduloSocial.prefixo });
  await app.register(criarRotasAniversariantes({ servico: wave06.aniversariantes, guardas, pepper }), { prefix: moduloAniversariantes.prefixo });
  const { wave07 } = servicos;
  await app.register(criarRotasEnquetes({ servico: wave07.enquetes, guardas, pepper }), { prefix: moduloEnquetes.prefixo });
  await app.register(criarRotasContatos({ servico: wave07.contatos, guardas, pepper }), { prefix: moduloContatos.prefixo });
  await app.register(criarRotasSoftwares({ servico: wave07.softwares, guardas, pepper }), { prefix: moduloSoftwares.prefixo });
  const { fase2Conteudo: f2 } = servicos;
  await app.register(criarRotasEventos({ eventos: f2.eventos, sorteios: f2.sorteios, guardas, pepper }), { prefix: moduloEventos.prefixo });
  await app.register(criarRotasGalerias({ galerias: f2.galerias, remocao: f2.remocaoImagem, guardas, pepper }), { prefix: moduloGalerias.prefixo });
  await app.register(criarRotasAgenda({ servico: f2.agenda, guardas, pepper }), { prefix: moduloAgenda.prefixo });
  await app.register(criarRotasIdeias({ ideias: f2.ideias, guardas, pepper }), { prefix: moduloIdeias.prefixo });
  const { fase2Conhecimento: fc } = servicos;
  await app.register(criarRotasConhecimento({ conhecimento: fc.conhecimento, areas: fc.areasConhecimento, guardas, pepper }), { prefix: moduloConhecimento.prefixo });
  await app.register(criarRotasCapacitacao({ cursos: fc.cursos, aprendizagem: fc.aprendizagem, trilhas: fc.trilhas, areas: fc.areasCapacitacao, guardas, pepper }), {
    prefix: moduloCapacitacao.prefixo,
  });
  await app.register(criarRotasCertificadosPublicos({ aprendizagem: fc.aprendizagem }), { prefix: '/publico/certificados' });
  const { fase2Requisicoes: fr } = servicos;
  await app.register(criarRotasRequisicoes({ requisicoes: fr.requisicoes, consultas: fr.consultas, fluxos: fr.fluxos, relatorios: fr.relatorios, guardas, pepper }), {
    prefix: moduloRequisicoes.prefixo,
  });
  const { fase2Operacional: fo } = servicos;
  await app.register(criarRotasReservas({ servico: fo.reservas, guardas, pepper }), { prefix: moduloReservas.prefixo });
  await app.register(criarRotasTarefas({ servico: fo.tarefas, guardas, pepper }), { prefix: moduloTarefas.prefixo });
  await app.register(criarRotasArquivos({ servico: fo.arquivos, guardas, pepper }), { prefix: moduloArquivos.prefixo });
  const { fase2Pessoas: fp } = servicos;
  await app.register(criarRotasDocumentos({ servico: fp.documentos, guardas, pepper }), { prefix: moduloDocumentos.prefixo });
  await app.register(criarRotasCampanhas({ servico: fp.campanhas, guardas, pepper }), { prefix: moduloCampanhas.prefixo });
  await app.register(criarRotasIndicadores({ servico: fp.indicadores, guardas, pepper }), { prefix: moduloIndicadores.prefixo });
  await app.register(
    criarRotasIntegracoes({
      credenciais: fp.integracoes.credenciais,
      recursos: fp.integracoes.recursos,
      webhooks: fp.integracoes.webhooks,
      usuarios: servicos.usuarios,
      estrutura: servicos.estrutura,
      holerites: servicos.fase3Pessoas.holerites,
      guardas,
      pepper,
    }),
    { prefix: moduloIntegracoes.prefixo },
  );
  const { fase3Comunicacao: f3 } = servicos;
  await app.register(
    criarRotasChat({
      servico: f3.chat,
      guardas,
      autenticador: servicos.auth,
      verificador: servicos.verificador,
      pepper,
    }),
    { prefix: moduloChat.prefixo },
  );
  await app.register(criarRotasCanais({ servico: f3.canais, guardas, pepper }), { prefix: moduloCanais.prefixo });
  await app.register(criarRotasCanaisPublicos({ servico: f3.canais }), { prefix: '/publico/canais' });
  await app.register(criarRotasEngajamento({ servico: f3.engajamento, guardas, pepper }), { prefix: moduloEngajamento.prefixo });
  const { fase3Pessoas: f3p } = servicos;
  await app.register(criarRotasHolerites({ servico: f3p.holerites, guardas, pepper }), { prefix: moduloHolerites.prefixo });
  await app.register(criarRotasRecrutamento({ servico: f3p.recrutamento, guardas, pepper }), { prefix: moduloRecrutamento.prefixo });
  const { fase3Operacional: f3o } = servicos;
  await app.register(criarRotasHelpDesk({ servico: f3o.helpdesk, guardas, pepper }), { prefix: moduloHelpDesk.prefixo });
  await app.register(criarRotasBiblioteca({ servico: f3o.biblioteca, guardas, pepper }), { prefix: moduloBiblioteca.prefixo });
  await app.register(criarRotasAuditoriaInterna({ servico: f3o.auditoriaInterna, guardas, pepper }), { prefix: moduloAuditoriaInterna.prefixo });
  await app.register(criarRotasExtranet({ servico: f3o.extranet, guardas, pepper }), { prefix: moduloExtranet.prefixo });
  await app.register(criarRotasExtranetPublicas({ servico: f3o.extranet, pepper }), { prefix: '/publico' });
};
