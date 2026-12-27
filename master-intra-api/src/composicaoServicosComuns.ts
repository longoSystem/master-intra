import type { RegrasUpload } from './compartilhado/arquivos/validarArquivo.js';
import { WorkerFila, type LoggerWorker, type RepositorioFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { RepositorioParametros } from './compartilhado/parametros/index.js';
import type {
  Antivirus,
  ArmazenamentoArquivos,
  CifraCampos,
  FilaTarefas,
  IsoladorTransacao,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { ContadorConvites } from './modulos/agenda/ports.js';
import type { RepositorioAdmin } from './modulos/admin/ports.js';
import { ServicoAdmin } from './modulos/admin/servico.js';
import { ControleAcessoConteudo } from './modulos/comum/acessoConteudo.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import { ServicoComum } from './modulos/comum/servico.js';
import { ServicoAnexos, TAREFA_REVERIFICAR_ANEXO } from './modulos/comum/servicoAnexos.js';
import type { FonteContadoresInicio } from './modulos/inicio/ports.js';
import { ServicoInicio } from './modulos/inicio/servico.js';
import type { RepositorioLgpd } from './modulos/lgpd/ports.js';
import { ServicoLgpd } from './modulos/lgpd/servico.js';
import { agendamentoDescarteGuarda } from './modulos/lgpd/tarefas.js';
import { NotificadorMulticanal, TAREFA_EMAIL_NOTIFICACAO } from './modulos/notificacoes/notificador.js';
import { PushNulo, type CanalPush, type RepositorioNotificacoes } from './modulos/notificacoes/ports.js';
import { ServicoNotificacoes } from './modulos/notificacoes/servico.js';
import { agendamentoExpurgoNotificacoes, agendamentoResumoDiario, manipuladorEmailNotificacao } from './modulos/notificacoes/tarefas.js';

/** Ports necessários aos serviços comuns, notificações, início, LGPD e admin (Wave 04). */
export interface PortsServicosComuns {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  cifra: CifraCampos;
  logger: LoggerWorker;
  regrasUpload: RegrasUpload;
  armazenamento: ArmazenamentoArquivos;
  antivirus: Antivirus;
  fila: FilaTarefas;
  isolador: IsoladorTransacao;
  perfis: FontePerfilVisibilidade;
  parametros: RepositorioParametros;
  push?: CanalPush;
  convitesAgenda: ContadorConvites;
  repos: {
    comum: RepositorioComum;
    notificacoes: RepositorioNotificacoes;
    inicio: FonteContadoresInicio;
    lgpd: RepositorioLgpd;
    admin: RepositorioAdmin;
  };
}

export interface ServicosComuns {
  comum: ServicoComum;
  anexos: ServicoAnexos;
  notificacoes: ServicoNotificacoes;
  notificador: NotificadorMulticanal;
  inicio: ServicoInicio;
  lgpd: ServicoLgpd;
  admin: ServicoAdmin;
}

/** Composição (DI explícita) compartilhada pela produção (Prisma) e pelos testes (memória). */
export function comporServicosComuns(p: PortsServicosComuns): ServicosComuns {
  const acesso = new ControleAcessoConteudo(p.repos.comum, p.perfis, new ServicoVisibilidade(), p.verificador, p.relogio);
  const notificador = new NotificadorMulticanal(p.repos.notificacoes, p.parametros, p.fila, p.isolador, p.push ?? new PushNulo(), p.logger);
  return {
    comum: new ServicoComum(p.uow, p.repos.comum, acesso, p.perfis, p.verificador, notificador, p.auditoria, p.relogio),
    anexos: new ServicoAnexos(p.uow, p.repos.comum, acesso, p.armazenamento, p.antivirus, p.fila, p.auditoria, p.relogio, p.regrasUpload),
    notificacoes: new ServicoNotificacoes(p.uow, p.repos.notificacoes, p.parametros, p.relogio),
    notificador,
    inicio: new ServicoInicio(p.uow, p.repos.inicio, p.repos.notificacoes, p.convitesAgenda, p.perfis, p.verificador, p.relogio),
    lgpd: new ServicoLgpd(p.uow, p.repos.lgpd, p.parametros, p.auditoria, p.relogio),
    admin: new ServicoAdmin(p.uow, p.repos.admin, p.parametros, p.cifra, p.armazenamento, p.antivirus, p.auditoria, p.regrasUpload),
  };
}

/** Worker da fila com os manipuladores e agendamentos da Wave 04. */
export function comporWorker(
  p: PortsServicosComuns,
  servicos: ServicosComuns,
  extras: { repositorioFila: RepositorioFila; email: ServicoEmail; urlPublica: string; intervaloMs: number },
): WorkerFila {
  return new WorkerFila({ uow: p.uow, repositorio: extras.repositorioFila, relogio: p.relogio, logger: p.logger, intervaloMs: extras.intervaloMs })
    .registrar(TAREFA_EMAIL_NOTIFICACAO, manipuladorEmailNotificacao(p.repos.notificacoes, extras.email, extras.urlPublica))
    .registrar(TAREFA_REVERIFICAR_ANEXO, servicos.anexos.manipuladorReverificacao())
    .agendar(agendamentoExpurgoNotificacoes(p.repos.notificacoes, p.parametros))
    .agendar(agendamentoResumoDiario(p.repos.notificacoes, p.fila))
    .agendar(agendamentoDescarteGuarda(p.repos.lgpd, p.parametros, p.armazenamento, p.logger));
}
