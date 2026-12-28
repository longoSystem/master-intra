import type { Ambiente } from './config/ambiente.js';
import { comporServicosComunicacao, registrarTarefasComunicacao, type ServicosComunicacao } from './composicaoComunicacao.js';
import { comporServicosFase2Conhecimento, registrarTarefasFase2Conhecimento, type ServicosFase2Conhecimento } from './composicaoFase2Conhecimento.js';
import { comporServicosFase2Operacional, registrarTarefasFase2Operacional, type ServicosFase2Operacional } from './composicaoFase2Operacional.js';
import { comporServicosFase2Pessoas, registrarTarefasFase2Pessoas, type ServicosFase2Pessoas } from './composicaoFase2Pessoas.js';
import { DiretorioPessoasPrisma } from './compartilhado/pessoas/diretorioPrisma.js';
import type { PublicadorLinhaDoTempo } from './modulos/aniversariantes/ports.js';
import { RepositorioCampanhasPrisma } from './modulos/campanhas/repositorioPrisma.js';
import { RepositorioDocumentosPrisma } from './modulos/documentos/repositorioPrisma.js';
import { RepositorioIndicadoresPrisma } from './modulos/indicadores/repositorioPrisma.js';
import {
  RepositorioAvatarPrisma,
  RepositorioChamadasPrisma,
  RepositorioCredenciaisPrisma,
  RepositorioWebhooksPrisma,
} from './modulos/integracoes/repositorioPrisma.js';
import { TransporteWebhookHttps } from './modulos/integracoes/transporteWebhook.js';
import { RepositorioArquivosPrisma } from './modulos/arquivos/repositorioPrisma.js';
import { RepositorioReservasPrisma } from './modulos/reservas/repositorioPrisma.js';
import { RepositorioTarefasPrisma } from './modulos/tarefas/repositorioPrisma.js';
import { comporServicosFase2Requisicoes, registrarTarefasFase2Requisicoes, type ServicosFase2Requisicoes } from './composicaoFase2Requisicoes.js';
import { comporServicosFase2Conteudo, registrarTarefasFase2Conteudo, type ServicosFase2Conteudo } from './composicaoFase2Conteudo.js';
import { comporServicosWave06, registrarTarefasWave06, type ServicosWave06 } from './composicaoWave06.js';
import { comporServicosWave07, registrarTarefasWave07, type ServicosWave07 } from './composicaoWave07.js';
import {
  comporServicosFase3Comunicacao,
  registrarTarefasFase3Comunicacao,
  type ServicosFase3Comunicacao,
} from './composicaoFase3Comunicacao.js';
import {
  comporServicosFase3Pessoas,
  criarConfirmadorIdentidade,
  registrarTarefasFase3Pessoas,
  type ServicosFase3Pessoas,
} from './composicaoFase3Pessoas.js';
import { ServicoVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import {
  comporServicosFase3Operacional,
  registrarTarefasFase3Operacional,
  type ServicosFase3Operacional,
} from './composicaoFase3Operacional.js';
import { RepositorioAuditoriaInternaPrisma } from './modulos/auditoria-interna/repositorioPrisma.js';
import { FonteRegrasBibliotecaPrisma, RepositorioBibliotecaPrisma } from './modulos/biblioteca/repositorioPrisma.js';
import { criarCaptchaPadrao } from './modulos/extranet/captcha.js';
import {
  FonteNoticiasExternasPrisma,
  FonteVagasPublicasPrisma,
  RepositorioExtranetPrisma,
} from './modulos/extranet/repositorioPrisma.js';
import { FonteFlagModuloPrisma, RepositorioHelpDeskPrisma } from './modulos/helpdesk/repositorioPrisma.js';
import { RepositorioHoleritesPrisma } from './modulos/holerites/repositorioPrisma.js';
import { FonteCurriculoPerfilPrisma, RepositorioRecrutamentoPrisma } from './modulos/recrutamento/repositorioPrisma.js';
import { RepositorioChatPrisma } from './modulos/chat/repositorioPrisma.js';
import { RepositorioCanaisPrisma } from './modulos/canais/repositorioPrisma.js';
import { RepositorioEngajamentoPrisma } from './modulos/engajamento/repositorioPrisma.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import { RepositorioAgendaPrisma, RepositorioDiretorioPrisma } from './modulos/contatos/repositorioPrisma.js';
import { RepositorioEnquetesPrisma } from './modulos/enquetes/repositorioPrisma.js';
import { RepositorioSoftwaresPrisma } from './modulos/softwares/repositorioPrisma.js';
import { comporServicosComuns, comporWorker, type PortsServicosComuns, type ServicosComuns } from './composicaoServicosComuns.js';
import { AntivirusClamav, AntivirusNulo } from './compartilhado/arquivos/antivirus.js';
import { ProcessadorImagemSharp } from './compartilhado/arquivos/processadorImagem.js';
import { ArmazenamentoLocalPrivado } from './compartilhado/arquivos/armazenamentoLocal.js';
import { FilaTarefasPrisma } from './compartilhado/fila/filaPrisma.js';
import type { LoggerWorker } from './compartilhado/fila/worker.js';
import { RepositorioParametrosPrisma } from './compartilhado/parametros/parametrosPrisma.js';
import { FontePerfilVisibilidadePrisma } from './compartilhado/visibilidade/fontePerfilPrisma.js';
import { RepositorioAdminPrisma } from './modulos/admin/repositorioPrisma.js';
import { RepositorioAvisosPrisma } from './modulos/avisos/repositorioPrisma.js';
import { RepositorioBannersPrisma } from './modulos/banners/repositorioPrisma.js';
import { RepositorioCapacitacaoPrisma } from './modulos/capacitacao/repositorioPrisma.js';
import { RepositorioConteudosPrisma } from './modulos/comum/conteudosPrisma.js';
import { RepositorioComumPrisma } from './modulos/comum/repositorioPrisma.js';
import { RepositorioComunicadosPrisma } from './modulos/comunicados/repositorioPrisma.js';
import { RepositorioInstitucionalPrisma } from './modulos/institucional/repositorioPrisma.js';
import { RepositorioNoticiasPrisma } from './modulos/noticias/repositorioPrisma.js';
import { FonteContadoresInicioPrisma } from './modulos/inicio/repositorioPrisma.js';
import { RepositorioLgpdPrisma } from './modulos/lgpd/repositorioPrisma.js';
import { RepositorioNotificacoesPrisma } from './modulos/notificacoes/repositorioPrisma.js';
import { UnidadeTrabalhoComTraducao } from './compartilhado/bancoDados/errosBanco.js';
import { criarClientePrisma } from './compartilhado/bancoDados/clientePrisma.js';
import { RegistradorAuditoriaPrisma } from './compartilhado/bancoDados/registradorAuditoriaPrisma.js';
import { UnidadeTrabalhoPrisma } from './compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { ServicoEmailDescartavel, ServicoEmailSmtp } from './compartilhado/email/servicosEmail.js';
import { criarGuardas, type Guardas } from './compartilhado/http/guardas.js';
import { duracaoEmSegundos } from './compartilhado/seguranca/duracao.js';
import { relogioSistema } from './compartilhado/seguranca/relogioSistema.js';
import { CifraCamposAesGcm } from './compartilhado/utilitarios/cifraCampos.js';
import { hmacComPepper } from './compartilhado/utilitarios/hash.js';
import { RelacoesUsuariosPrisma, RepositorioAcessosPrisma } from './modulos/acessos/repositorioPrisma.js';
import { ServicoPerfis } from './modulos/acessos/servicoPerfis.js';
import { VerificadorPermissao } from './modulos/acessos/verificadorPermissao.js';
import { HasherArgon2 } from './modulos/auth/adaptadores/hasherArgon2.js';
import { ProvedorOidcPadrao } from './modulos/auth/adaptadores/provedorOidc.js';
import { ResolvedorEmpresaPrisma } from './modulos/auth/adaptadores/resolvedorEmpresaPrisma.js';
import { TotpOtplib } from './modulos/auth/adaptadores/totpOtplib.js';
import { RepositorioAuthPrisma } from './modulos/auth/repositorioPrisma.js';
import type { DependenciasRotasAuth } from './modulos/auth/rotas.js';
import { ServicoAuth } from './modulos/auth/servicoAuth.js';
import { RepositorioEstruturaPrisma } from './modulos/estrutura/repositorioPrisma.js';
import { ServicoEstrutura } from './modulos/estrutura/servico.js';
import {
  RepositorioUsuariosPrisma,
  transferidorResponsavelDepartamento,
  transferidorSubordinados,
} from './modulos/usuarios/repositorioPrisma.js';
import { ServicoUsuarios } from './modulos/usuarios/servico.js';
import { ServicoTransferenciaAtividades } from './modulos/usuarios/transferirAtividades.js';
import { RepositorioAniversariantesPrisma } from './modulos/aniversariantes/repositorioPrisma.js';
import { RepositorioConhecimentoPrisma } from './modulos/conhecimento/repositorioPrisma.js';
import { RepositorioFichaMedicaPrisma, RepositorioPerfilPrisma } from './modulos/perfil/repositorioPrisma.js';
import { RepositorioFluxosPrisma } from './modulos/requisicoes/fluxos/repositorioPrisma.js';
import { RepositorioRequisicoesPrisma } from './modulos/requisicoes/repositorioPrisma.js';
import { RepositorioSocialPrisma } from './modulos/social/repositorioPrisma.js';
import { ContadorConvitesAgenda } from './modulos/agenda/integracoes.js';
import { RepositorioCompromissosPrisma } from './modulos/agenda/repositorioPrisma.js';
import { RepositorioFotosAlbumPrisma, RepositorioFotosEventoPrisma } from './modulos/comum/repositorioFotosPrisma.js';
import { RepositorioEventosPrisma, RepositorioSorteiosPrisma } from './modulos/eventos/repositorioPrisma.js';
import { RepositorioGaleriasPrisma, RepositorioRemocaoPrisma } from './modulos/galerias/repositorioPrisma.js';
import { RepositorioIdeiasPrisma } from './modulos/ideias/repositorioPrisma.js';

/** Serviços já compostos que os módulos HTTP recebem (DI explícita; testes injetam fakes). */
export interface ServicosAplicacao {
  auth: ServicoAuth;
  perfis: ServicoPerfis;
  estrutura: ServicoEstrutura;
  usuarios: ServicoUsuarios;
  transferencia: ServicoTransferenciaAtividades;
  guardas: Guardas;
  verificador: VerificadorModulo;
  pepper: string;
  oidc?: DependenciasRotasAuth['oidc'];
  comuns: ServicosComuns;
  /** Comunicação Oficial (Wave 05): comunicados, avisos, notícias, institucional e banners. */
  comunicacao: ServicosComunicacao;
  /** Wave 06: perfil, ficha médica, linha do tempo, aniversariantes e página inicial. */
  wave06: ServicosWave06;
  /** Wave 07: enquetes/quiz, contatos e softwares. */
  wave07: ServicosWave07;
  /** Fase 2: eventos/sorteios, galerias, agenda e ideias. */
  fase2Conteudo: ServicosFase2Conteudo;
  /** Fase 2: base de conhecimento e capacitação. */
  fase2Conhecimento: ServicosFase2Conhecimento;
  fase2Requisicoes: ServicosFase2Requisicoes;
  /** Fase 2: reservas, tarefas e arquivos. */
  fase2Operacional: ServicosFase2Operacional;
  /** Fase 2: documentos, campanhas, indicadores e integrações. */
  fase2Pessoas: ServicosFase2Pessoas;
  /** Fase 3 (Wave 02): chat e reuniões, canais editoriais e engajamento. */
  fase3Comunicacao: ServicosFase3Comunicacao;
  /** Fase 3 (Wave 03): holerite online e recrutamento e seleção. */
  fase3Pessoas: ServicosFase3Pessoas;
  /** Fase 3 (Wave 04): help desk, biblioteca, auditoria interna e extranet. */
  fase3Operacional: ServicosFase3Operacional;
  /** Worker da fila (opcional; desligado por WORKER_ENABLED=false e ausente nos testes). */
  worker?: { iniciar(): void; parar(): Promise<void> };
  encerrar?: () => Promise<void>;
}

/** Composição de produção (Prisma + RLS). O PrismaClient só conecta na primeira consulta. */
export function comporServicosPrisma(ambiente: Ambiente, logger: LoggerWorker): ServicosAplicacao {
  const prisma = criarClientePrisma(ambiente.DATABASE_URL);
  const uowPrisma = new UnidadeTrabalhoPrisma(prisma);
  const uow = new UnidadeTrabalhoComTraducao(uowPrisma);
  const auditoria = new RegistradorAuditoriaPrisma();
  const cifra = new CifraCamposAesGcm(ambiente.FIELD_ENCRYPTION_KEY);
  const pepper = ambiente.HASH_PEPPER;
  const remetente = ambiente.EMAIL_FROM ?? 'nao-responda@localhost';
  const email = ambiente.SMTP_HOST
    ? new ServicoEmailSmtp({ host: ambiente.SMTP_HOST, porta: ambiente.SMTP_PORT ?? 587, usuario: ambiente.SMTP_USER, senha: ambiente.SMTP_PASS, remetente })
    : new ServicoEmailDescartavel();

  const repoAcessos = new RepositorioAcessosPrisma();
  const verificador = new VerificadorPermissao(new RelacoesUsuariosPrisma(uowPrisma));
  const resolvedor = new ResolvedorEmpresaPrisma(prisma);

  const parametros = new RepositorioParametrosPrisma();

  const repoAuth = new RepositorioAuthPrisma();
  const hasherAuth = new HasherArgon2();
  const auth = new ServicoAuth({
    uow,
    repositorio: repoAuth,
    acessos: repoAcessos,
    parametros,
    hasher: hasherAuth,
    totp: new TotpOtplib(),
    cifra,
    resolvedor,
    email,
    auditoria,
    relogio: relogioSistema,
    config: {
      segredoAcesso: ambiente.JWT_ACCESS_SECRET,
      segredoRefresh: ambiente.JWT_REFRESH_SECRET,
      validadeAcessoSegundos: duracaoEmSegundos(ambiente.JWT_ACCESS_EXPIRES_IN),
      ociosidadeAdminMinutos: ambiente.SESSION_IDLE_MINUTES_ADMIN,
      ociosidadePadraoMinutos: ambiente.SESSION_IDLE_MINUTES_DEFAULT,
      maxTentativas: ambiente.LOGIN_MAX_FAILED_ATTEMPTS,
      bloqueioMinutos: ambiente.LOGIN_LOCK_MINUTES,
      recuperacaoMinutos: ambiente.PASSWORD_RESET_TTL_MINUTES,
      emissorMfa: ambiente.MFA_ISSUER,
      pepper,
      urlWeb: ambiente.WEB_PUBLIC_URL,
      ssoHabilitado: ambiente.OIDC_ENABLED,
    },
  });
  const perfis = new ServicoPerfis(uow, repoAcessos, auditoria, relogioSistema);
  const repoUsuarios = new RepositorioUsuariosPrisma();

  const fila = new FilaTarefasPrisma(prisma);
  const repoCompromissos = new RepositorioCompromissosPrisma();
  const portsComuns: PortsServicosComuns = {
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    cifra,
    logger,
    regrasUpload: {
      extensoesPermitidas: ambiente.UPLOAD_ALLOWED_EXTENSIONS,
      tamanhoMaximoBytes: ambiente.UPLOAD_MAX_MB * 1024 * 1024,
    },
    armazenamento: new ArmazenamentoLocalPrivado(ambiente.STORAGE_LOCAL_DIR),
    antivirus:
      ambiente.ANTIVIRUS_DRIVER === 'clamav' && ambiente.CLAMAV_HOST
        ? new AntivirusClamav(ambiente.CLAMAV_HOST, ambiente.CLAMAV_PORT ?? 3310)
        : new AntivirusNulo(),
    fila,
    isolador: fila,
    perfis: new FontePerfilVisibilidadePrisma(relogioSistema),
    parametros,
    convitesAgenda: new ContadorConvitesAgenda(repoCompromissos),
    repos: {
      comum: new RepositorioComumPrisma(),
      notificacoes: new RepositorioNotificacoesPrisma(),
      inicio: new FonteContadoresInicioPrisma(),
      lgpd: new RepositorioLgpdPrisma(),
      admin: new RepositorioAdminPrisma(),
    },
  };
  const comuns = comporServicosComuns(portsComuns);
  const comunicacao = comporServicosComunicacao({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    armazenamento: portsComuns.armazenamento,
    fila,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    empresas: resolvedor,
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      comunicados: new RepositorioComunicadosPrisma(),
      avisos: new RepositorioAvisosPrisma(),
      noticias: new RepositorioNoticiasPrisma(),
      institucional: new RepositorioInstitucionalPrisma(),
      banners: new RepositorioBannersPrisma(),
    },
  });
  const wave07 = comporServicosWave07({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    softwares: { hostsInternos: ambiente.SOFTWARE_HOSTS_INTERNOS, timeoutLinkMs: ambiente.SOFTWARE_LINK_TIMEOUT_MS },
    repos: {
      conteudos: new RepositorioConteudosPrisma(),
      enquetes: new RepositorioEnquetesPrisma(),
      diretorio: new RepositorioDiretorioPrisma(),
      agenda: new RepositorioAgendaPrisma(),
      softwares: new RepositorioSoftwaresPrisma(),
    },
  });
  const repoSocial = new RepositorioSocialPrisma();
  const fase2Operacional = comporServicosFase2Operacional({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    armazenamento: portsComuns.armazenamento,
    fila,
    feriados: repoCompromissos,
    envioAnexos: comuns.anexos,
    pepper,
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      reservas: new RepositorioReservasPrisma(),
      tarefas: new RepositorioTarefasPrisma(),
      arquivos: new RepositorioArquivosPrisma(),
    },
  });
  const fase2Conteudo = comporServicosFase2Conteudo({
    tarefas: fase2Operacional.tarefas,
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    armazenamento: portsComuns.armazenamento,
    fila,
    imagens: new ProcessadorImagemSharp(),
    pepper,
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      lgpd: portsComuns.repos.lgpd,
      social: repoSocial,
      eventos: new RepositorioEventosPrisma(),
      sorteios: new RepositorioSorteiosPrisma(),
      fotosEvento: new RepositorioFotosEventoPrisma(),
      galerias: new RepositorioGaleriasPrisma(),
      fotosAlbum: new RepositorioFotosAlbumPrisma(),
      remocao: new RepositorioRemocaoPrisma(),
      compromissos: repoCompromissos,
      ideias: new RepositorioIdeiasPrisma(),
    },
  });
  const repoPerfil = new RepositorioPerfilPrisma();
  const repoConhecimento = new RepositorioConhecimentoPrisma();
  const repoCapacitacao = new RepositorioCapacitacaoPrisma();
  const fase2Conhecimento = comporServicosFase2Conhecimento({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    armazenamento: portsComuns.armazenamento,
    parametros: portsComuns.parametros,
    imagens: new ProcessadorImagemSharp(),
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      areas: repoConhecimento,
      conhecimento: repoConhecimento,
      cursos: repoCapacitacao,
      matriculas: repoCapacitacao,
      trilhas: repoCapacitacao,
      curriculo: repoPerfil,
    },
  });
  const estrutura = new ServicoEstrutura(uow, new RepositorioEstruturaPrisma(), auditoria, relogioSistema);
  const usuarios = new ServicoUsuarios({
    uow,
    repo: repoUsuarios,
    acessos: repoAcessos,
    perfis,
    verificador,
    cifra,
    auditoria,
    relogio: relogioSistema,
    pepper,
  });
  let socialRef: Pick<PublicadorLinhaDoTempo, 'publicarAutomatica' | 'publicarNoContexto'> | undefined;
  const fase2Pessoas = comporServicosFase2Pessoas({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    notificador: comuns.notificador,
    armazenamento: portsComuns.armazenamento,
    cifra,
    fila,
    imagens: new ProcessadorImagemSharp(),
    pessoas: new DiretorioPessoasPrisma(),
    linhaDoTempo: {
      publicarAutomatica: (ctx, entrada) => {
        if (!socialRef) throw new Error('ServicoSocial não inicializado.');
        return socialRef.publicarAutomatica(ctx, entrada);
      },
    },
    usuarios,
    estrutura,
    transporteWebhook: new TransporteWebhookHttps(ambiente.SOFTWARE_HOSTS_INTERNOS),
    email,
    pepper,
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      documentos: new RepositorioDocumentosPrisma(),
      campanhas: new RepositorioCampanhasPrisma(),
      indicadores: new RepositorioIndicadoresPrisma(),
      credenciais: new RepositorioCredenciaisPrisma(),
      chamadas: new RepositorioChamadasPrisma(),
      avatares: new RepositorioAvatarPrisma(),
      webhooks: new RepositorioWebhooksPrisma(),
    },
  });
  const fase2Requisicoes = comporServicosFase2Requisicoes({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    armazenamento: portsComuns.armazenamento,
    cifra,
    feriados: repoCompromissos,
    eventos: fase2Pessoas.integracoes.eventosRequisicao,
    repos: {
      comum: portsComuns.repos.comum,
      conteudos: new RepositorioConteudosPrisma(),
      fluxos: new RepositorioFluxosPrisma(),
      requisicoes: new RepositorioRequisicoesPrisma(),
    },
  });
  const fase3Comunicacao = comporServicosFase3Comunicacao({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    fila,
    email,
    segredoAssinatura: hmacComPepper('canais-assinatura', ambiente.JWT_REFRESH_SECRET),
    urlPublicaApi: ambiente.API_PUBLIC_URL,
    linhaDoTempo: {
      publicarNoContexto: (ctx, entrada) => {
        if (!socialRef) throw new Error('ServicoSocial não inicializado.');
        return socialRef.publicarNoContexto(ctx, entrada);
      },
    },
    repos: {
      chat: new RepositorioChatPrisma(),
      canais: new RepositorioCanaisPrisma(),
      engajamento: new RepositorioEngajamentoPrisma(),
    },
  });
  const fase3Pessoas = comporServicosFase3Pessoas({
    uow,
    auditoria,
    relogio: relogioSistema,
    cifra,
    verificador,
    notificador: comuns.notificador,
    email,
    identidade: criarConfirmadorIdentidade(uow, repoAuth, hasherAuth),
    segredoReautenticacao: hmacComPepper('holerite-reauth', ambiente.JWT_ACCESS_SECRET),
    repos: {
      holerites: new RepositorioHoleritesPrisma(),
      recrutamento: new RepositorioRecrutamentoPrisma(),
      fonteCurriculo: new FonteCurriculoPerfilPrisma(),
    },
  });
  const fase3Operacional = comporServicosFase3Operacional({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    notificador: comuns.notificador,
    email,
    anexos: portsComuns.repos.comum,
    armazenamento: portsComuns.armazenamento,
    feriados: repoCompromissos,
    conhecimento: fase2Conhecimento.conhecimento,
    resolvedor,
    captcha: criarCaptchaPadrao(ambiente.NODE_ENV),
    hasher: hasherAuth,
    urlWeb: ambiente.WEB_PUBLIC_URL,
    repos: {
      helpdesk: new RepositorioHelpDeskPrisma(),
      flags: new FonteFlagModuloPrisma(),
      biblioteca: new RepositorioBibliotecaPrisma(),
      regrasBiblioteca: new FonteRegrasBibliotecaPrisma(),
      auditoriaInterna: new RepositorioAuditoriaInternaPrisma(),
      extranet: new RepositorioExtranetPrisma(),
      vagasPublicas: new FonteVagasPublicasPrisma(),
      noticiasExternas: new FonteNoticiasExternasPrisma(
        new RepositorioConteudosPrisma(),
        portsComuns.perfis,
        new ServicoVisibilidade(),
      ),
    },
  });
  const wave06 = comporServicosWave06({
    uow,
    auditoria,
    relogio: relogioSistema,
    verificador,
    cifra,
    perfis: portsComuns.perfis,
    notificador: comuns.notificador,
    parametros: portsComuns.parametros,
    lgpd: comuns.lgpd,
    menu: portsComuns.repos.admin,
    comunicacao,
    enquetes: wave07.criadorEnquetes,
    contatos: wave07.fonteContatos,
    provedores: [
      ...fase2Conteudo.provedores,
      ...fase2Conhecimento.provedores,
      ...fase2Requisicoes.provedores,
      ...fase2Operacional.provedores,
      ...fase2Pessoas.provedores,
      ...fase3Comunicacao.provedores,
      ...fase3Pessoas.provedores,
      ...fase3Operacional.provedores,
    ],
    repos: {
      perfil: repoPerfil,
      fichaMedica: new RepositorioFichaMedicaPrisma(),
      social: repoSocial,
      aniversariantes: new RepositorioAniversariantesPrisma(),
    },
  });
  socialRef = wave06.social;
  const worker = ambiente.WORKER_ENABLED
    ? registrarTarefasWave07(
        registrarTarefasWave06(
        registrarTarefasComunicacao(
          comporWorker(portsComuns, comuns, {
            repositorioFila: fila,
            email,
            urlPublica: ambiente.WEB_PUBLIC_URL ?? '',
            intervaloMs: ambiente.WORKER_INTERVAL_MS,
          }),
          comunicacao,
        ),
        wave06,
        ),
        wave07,
      )
    : undefined;
  if (worker) registrarTarefasFase2Conteudo(worker, fase2Conteudo, { armazenamento: portsComuns.armazenamento, notificador: comuns.notificador });
  if (worker) registrarTarefasFase2Conhecimento(worker, fase2Conhecimento, { notificador: comuns.notificador });
  if (worker) registrarTarefasFase2Requisicoes(worker, fase2Requisicoes, { notificador: comuns.notificador });
  if (worker) registrarTarefasFase2Operacional(worker, fase2Operacional, { notificador: comuns.notificador });
  if (worker) registrarTarefasFase2Pessoas(worker, fase2Pessoas, { notificador: comuns.notificador });
  if (worker) registrarTarefasFase3Comunicacao(worker, fase3Comunicacao);
  if (worker) registrarTarefasFase3Pessoas(worker, fase3Pessoas, logger);
  if (worker) registrarTarefasFase3Operacional(worker, fase3Operacional, logger);

  return {
    auth,
    perfis,
    estrutura,
    usuarios,
    transferencia: new ServicoTransferenciaAtividades(uow, repoUsuarios, [transferidorSubordinados, transferidorResponsavelDepartamento], auditoria),
    guardas: criarGuardas(auth, verificador),
    verificador,
    pepper,
    // OIDC só é registrado quando OIDC_ENABLED=true (o ambiente já exige as 4 variáveis nesse caso).
    ...(ambiente.OIDC_ENABLED
      ? {
          oidc: {
            provedor: new ProvedorOidcPadrao({
              emissor: ambiente.OIDC_ISSUER_URL ?? '',
              clienteId: ambiente.OIDC_CLIENT_ID ?? '',
              clienteSegredo: ambiente.OIDC_CLIENT_SECRET ?? '',
              urlRetorno: ambiente.OIDC_REDIRECT_URI ?? '',
            }),
            resolvedor,
            segredoEstado: hmacComPepper('oidc-estado', ambiente.JWT_REFRESH_SECRET),
            urlWeb: ambiente.WEB_PUBLIC_URL,
          },
        }
      : {}),
    comuns,
    comunicacao,
    wave06,
    wave07,
    fase2Conteudo,
    fase2Conhecimento,
    fase2Requisicoes,
    fase2Operacional,
    fase2Pessoas,
    fase3Comunicacao,
    fase3Pessoas,
    fase3Operacional,
    ...(worker ? { worker } : {}),
    encerrar: () => prisma.$disconnect(),
  };
}
