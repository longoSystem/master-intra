import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { Notificador, RegistradorAuditoria, Relogio, UnidadeTrabalho } from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { FonteContatosExternos } from './modulos/aniversariantes/ports.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioAgenda, RepositorioDiretorio } from './modulos/contatos/ports.js';
import { FonteAniversariosAgenda, ServicoContatos } from './modulos/contatos/servico.js';
import type { RepositorioEnquetes } from './modulos/enquetes/ports.js';
import { CriadorEnquetesLinhaDoTempo, ServicoEnquetes } from './modulos/enquetes/servico.js';
import type { CriadorEnquetes } from './modulos/social/ports.js';
import { criarPoliticaUrl } from './modulos/softwares/politicaUrl.js';
import type { RepositorioSoftwares, VerificadorLinks } from './modulos/softwares/ports.js';
import { ServicoSoftwares } from './modulos/softwares/servico.js';
import { agendamentosSoftwares } from './modulos/softwares/tarefas.js';
import { VerificadorLinksHttp } from './modulos/softwares/verificadorLinksHttp.js';

/** Ports da Wave 07 (Enquetes/Quiz, Contatos, Softwares); produção = Prisma, testes = memória. */
export interface PortsWave07 {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  softwares: {
    /** RN-SOF-01: hosts liberados para HTTP (intranet). */
    hostsInternos: readonly string[];
    timeoutLinkMs: number;
    /** Substituível em testes (sem rede). */
    verificadorLinks?: VerificadorLinks;
  };
  repos: {
    conteudos: RepositorioConteudos;
    enquetes: RepositorioEnquetes;
    diretorio: RepositorioDiretorio;
    agenda: RepositorioAgenda;
    softwares: RepositorioSoftwares;
  };
}

export interface ServicosWave07 {
  enquetes: ServicoEnquetes;
  contatos: ServicoContatos;
  softwares: ServicoSoftwares;
  /** Ports consumidos pela Wave 06 (Linha do Tempo e Aniversariantes). */
  criadorEnquetes: CriadorEnquetes;
  fonteContatos: FonteContatosExternos;
}

export function comporServicosWave07(p: PortsWave07): ServicosWave07 {
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio, verificador: p.verificador };
  const visibilidade = new ServicoVisibilidade();
  const politicaUrl = criarPoliticaUrl(p.softwares.hostsInternos);
  return {
    enquetes: new ServicoEnquetes({ ...base, conteudos: p.repos.conteudos, repo: p.repos.enquetes, perfis: p.perfis, visibilidade, notificador: p.notificador }),
    contatos: new ServicoContatos({ ...base, diretorio: p.repos.diretorio, agenda: p.repos.agenda, perfis: p.perfis }),
    softwares: new ServicoSoftwares({
      ...base,
      repo: p.repos.softwares,
      perfis: p.perfis,
      visibilidade,
      notificador: p.notificador,
      politicaUrl,
      verificadorLinks: p.softwares.verificadorLinks ?? new VerificadorLinksHttp(politicaUrl, p.softwares.timeoutLinkMs),
    }),
    criadorEnquetes: new CriadorEnquetesLinhaDoTempo({ conteudos: p.repos.conteudos, repo: p.repos.enquetes }),
    fonteContatos: new FonteAniversariosAgenda(p.repos.agenda),
  };
}

/** Verificação periódica de links de softwares (RF-SOF-07). */
export function registrarTarefasWave07(worker: WorkerFila, servicos: ServicosWave07): WorkerFila {
  for (const agendamento of agendamentosSoftwares(servicos.softwares)) worker.agendar(agendamento);
  return worker;
}
