import type { Ambiente } from './config/ambiente.js';
import { comporServicosComunicacao, registrarTarefasComunicacao, type ServicosComunicacao } from './composicaoComunicacao.js';
import { comporServicosWave06, registrarTarefasWave06, type ServicosWave06 } from './composicaoWave06.js';
import { comporServicosWave07, registrarTarefasWave07, type ServicosWave07 } from './composicaoWave07.js';
import { RepositorioAgendaPrisma, RepositorioDiretorioPrisma } from './modulos/contatos/repositorioPrisma.js';
import { RepositorioEnquetesPrisma } from './modulos/enquetes/repositorioPrisma.js';
import { RepositorioSoftwaresPrisma } from './modulos/softwares/repositorioPrisma.js';
import { comporServicosComuns, comporWorker, type PortsServicosComuns, type ServicosComuns } from './composicaoServicosComuns.js';
import { AntivirusClamav, AntivirusNulo } from './compartilhado/arquivos/antivirus.js';
import { ArmazenamentoLocalPrivado } from './compartilhado/arquivos/armazenamentoLocal.js';
import { FilaTarefasPrisma } from './compartilhado/fila/filaPrisma.js';
import type { LoggerWorker } from './compartilhado/fila/worker.js';
import { RepositorioParametrosPrisma } from './compartilhado/parametros/parametrosPrisma.js';
import { FontePerfilVisibilidadePrisma } from './compartilhado/visibilidade/fontePerfilPrisma.js';
import { RepositorioAdminPrisma } from './modulos/admin/repositorioPrisma.js';
import { RepositorioAvisosPrisma } from './modulos/avisos/repositorioPrisma.js';
import { RepositorioBannersPrisma } from './modulos/banners/repositorioPrisma.js';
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
import { RepositorioFichaMedicaPrisma, RepositorioPerfilPrisma } from './modulos/perfil/repositorioPrisma.js';
import { RepositorioSocialPrisma } from './modulos/social/repositorioPrisma.js';

/** Serviços já compostos que os módulos HTTP recebem (DI explícita; testes injetam fakes). */
export interface ServicosAplicacao {
  auth: ServicoAuth;
  perfis: ServicoPerfis;
  estrutura: ServicoEstrutura;
  usuarios: ServicoUsuarios;
  transferencia: ServicoTransferenciaAtividades;
  guardas: Guardas;
  pepper: string;
  oidc?: DependenciasRotasAuth['oidc'];
  comuns: ServicosComuns;
  /** Comunicação Oficial (Wave 05): comunicados, avisos, notícias, institucional e banners. */
  comunicacao: ServicosComunicacao;
  /** Wave 06: perfil, ficha médica, linha do tempo, aniversariantes e página inicial. */
  wave06: ServicosWave06;
  /** Wave 07: enquetes/quiz, contatos e softwares. */
  wave07: ServicosWave07;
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

  const auth = new ServicoAuth({
    uow,
    repositorio: new RepositorioAuthPrisma(),
    acessos: repoAcessos,
    parametros,
    hasher: new HasherArgon2(),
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
    repos: {
      perfil: new RepositorioPerfilPrisma(),
      fichaMedica: new RepositorioFichaMedicaPrisma(),
      social: new RepositorioSocialPrisma(),
      aniversariantes: new RepositorioAniversariantesPrisma(),
    },
  });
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

  return {
    auth,
    perfis,
    estrutura: new ServicoEstrutura(uow, new RepositorioEstruturaPrisma(), auditoria, relogioSistema),
    usuarios: new ServicoUsuarios({
      uow,
      repo: repoUsuarios,
      acessos: repoAcessos,
      perfis,
      verificador,
      cifra,
      auditoria,
      relogio: relogioSistema,
      pepper,
    }),
    transferencia: new ServicoTransferenciaAtividades(uow, repoUsuarios, [transferidorSubordinados, transferidorResponsavelDepartamento], auditoria),
    guardas: criarGuardas(auth, verificador),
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
    ...(worker ? { worker } : {}),
    encerrar: () => prisma.$disconnect(),
  };
}
