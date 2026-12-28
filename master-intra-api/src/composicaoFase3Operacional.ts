import { listarConhecimentoQuerySchema } from '@master-intra/contratos';
import type { LoggerWorker, WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import type { ServicoAuditoriaInterna as _Unused } from './modulos/auditoria-interna/servico.js';
import type { HasherSenha, ResolvedorEmpresa } from './modulos/auth/ports.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { ServicoConhecimento } from './modulos/conhecimento/servico.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import type { FonteFeriados } from './modulos/requisicoes/ports.js';
import {
  provedorPendenciasAuditoriaInterna,
  ServicoAuditoriaInterna,
} from './modulos/auditoria-interna/servico.js';
import type { RepositorioAuditoriaInterna } from './modulos/auditoria-interna/ports.js';
import {
  agendamentoAvisosBiblioteca,
  provedorPendenciasBiblioteca,
  ServicoBiblioteca,
} from './modulos/biblioteca/servico.js';
import type { FonteRegrasBiblioteca, RepositorioBiblioteca } from './modulos/biblioteca/ports.js';
import type { CaptchaVerifier } from './modulos/extranet/captcha.js';
import { agendamentoExpiracaoExtranet, ServicoExtranet } from './modulos/extranet/servico.js';
import type { FonteNoticiasExternas, FonteVagasPublicas, RepositorioExtranet } from './modulos/extranet/ports.js';
import {
  agendamentoEncerramentoHelpDesk,
  provedorPendenciasHelpDesk,
  ServicoHelpDesk,
} from './modulos/helpdesk/servico.js';
import type { FonteArtigosConhecimento, FonteFlagModulo, RepositorioHelpDesk } from './modulos/helpdesk/ports.js';

export interface PortsFase3Operacional {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  notificador: Notificador;
  email: ServicoEmail;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  feriados: FonteFeriados;
  conhecimento: ServicoConhecimento;
  resolvedor: ResolvedorEmpresa;
  captcha: CaptchaVerifier;
  hasher: HasherSenha;
  urlWeb?: string;
  repos: {
    helpdesk: RepositorioHelpDesk;
    flags: FonteFlagModulo;
    biblioteca: RepositorioBiblioteca;
    regrasBiblioteca: FonteRegrasBiblioteca;
    auditoriaInterna: RepositorioAuditoriaInterna;
    extranet: RepositorioExtranet;
    vagasPublicas: FonteVagasPublicas;
    noticiasExternas: FonteNoticiasExternas;
  };
}

export interface ServicosFase3Operacional {
  helpdesk: ServicoHelpDesk;
  biblioteca: ServicoBiblioteca;
  auditoriaInterna: ServicoAuditoriaInterna;
  extranet: ServicoExtranet;
  provedores: readonly ProvedorPendencias[];
}

export function criarFonteArtigosConhecimento(conhecimento: ServicoConhecimento): FonteArtigosConhecimento {
  return {
    async sugerirParaHelpDesk(ator, termo) {
      const pagina = await conhecimento.listar(ator, listarConhecimentoQuerySchema.parse({ busca: termo, por_pagina: 5 }));
      return pagina.itens.map((a) => ({ id: a.id, titulo: a.titulo, resumo: a.pergunta }));
    },
  };
}

export function comporServicosFase3Operacional(p: PortsFase3Operacional): ServicosFase3Operacional {
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio };
  const helpdesk = new ServicoHelpDesk({
    ...base,
    repo: p.repos.helpdesk,
    flags: p.repos.flags,
    feriados: p.feriados,
    conhecimento: criarFonteArtigosConhecimento(p.conhecimento),
    verificador: p.verificador,
    notificador: p.notificador,
  });
  const biblioteca = new ServicoBiblioteca({
    ...base,
    repo: p.repos.biblioteca,
    regras: p.repos.regrasBiblioteca,
    anexos: p.anexos,
    armazenamento: p.armazenamento,
    verificador: p.verificador,
    notificador: p.notificador,
  });
  const auditoriaInterna = new ServicoAuditoriaInterna({
    ...base,
    repo: p.repos.auditoriaInterna,
    verificador: p.verificador,
    notificador: p.notificador,
  });
  const extranet = new ServicoExtranet({
    ...base,
    repo: p.repos.extranet,
    resolvedor: p.resolvedor,
    captcha: p.captcha,
    hasher: p.hasher,
    email: p.email,
    anexos: p.anexos,
    armazenamento: p.armazenamento,
    vagasPublicas: p.repos.vagasPublicas,
    noticiasExternas: p.repos.noticiasExternas,
    verificador: p.verificador,
    urlWeb: p.urlWeb,
  });
  return {
    helpdesk,
    biblioteca,
    auditoriaInterna,
    extranet,
    provedores: [
      provedorPendenciasHelpDesk(helpdesk),
      provedorPendenciasBiblioteca(biblioteca),
      provedorPendenciasAuditoriaInterna(auditoriaInterna),
    ],
  };
}

export function registrarTarefasFase3Operacional(
  worker: WorkerFila,
  servicos: ServicosFase3Operacional,
  logger: LoggerWorker,
): void {
  worker.agendar(agendamentoEncerramentoHelpDesk(servicos.helpdesk, logger));
  worker.agendar(agendamentoAvisosBiblioteca(servicos.biblioteca, logger));
  worker.agendar(agendamentoExpiracaoExtranet(servicos.extranet, logger));
}
