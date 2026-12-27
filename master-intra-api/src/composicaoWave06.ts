import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { RepositorioParametros } from './compartilhado/parametros/index.js';
import type { CifraCampos, Notificador, RegistradorAuditoria, Relogio, UnidadeTrabalho } from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { ServicosComunicacao } from './composicaoComunicacao.js';
import type { FonteContatosExternos, RepositorioAniversariantes } from './modulos/aniversariantes/ports.js';
import { contatosExternosIndisponiveis, ServicoAniversariantes } from './modulos/aniversariantes/servico.js';
import { agendamentosAniversariantes } from './modulos/aniversariantes/tarefas.js';
import {
  provedorPendenciasAvisos,
  provedorPendenciasComunicados,
  ServicoPaginaInicial,
  type FonteMenuInicio,
  type ProvedorPendencias,
} from './modulos/inicio/paginaInicial.js';
import type { RepositorioFichaMedica, RepositorioPerfil, SolicitanteLgpd } from './modulos/perfil/ports.js';
import { ServicoPerfil } from './modulos/perfil/servico.js';
import { ServicoFichaMedica } from './modulos/perfil/servicoFichaMedica.js';
import type { CriadorEnquetes, RepositorioSocial } from './modulos/social/ports.js';
import { enquetesIndisponiveis, ServicoSocial } from './modulos/social/servico.js';

/** Ports da Wave 06 (Perfil, Página Inicial, Linha do Tempo, Aniversariantes); produção = Prisma, testes = memória. */
export interface PortsWave06 {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  cifra: CifraCampos;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  parametros: RepositorioParametros;
  lgpd: SolicitanteLgpd;
  menu: FonteMenuInicio;
  comunicacao: Pick<ServicosComunicacao, 'comunicados' | 'avisos'>;
  enquetes?: CriadorEnquetes;
  contatos?: FonteContatosExternos;
  /** Pendências dos módulos da Fase 2 (RF-INI-11). */
  provedores?: readonly ProvedorPendencias[];
  repos: {
    perfil: RepositorioPerfil;
    fichaMedica: RepositorioFichaMedica;
    social: RepositorioSocial;
    aniversariantes: RepositorioAniversariantes;
  };
}

export interface ServicosWave06 {
  perfil: ServicoPerfil;
  fichaMedica: ServicoFichaMedica;
  social: ServicoSocial;
  aniversariantes: ServicoAniversariantes;
  paginaInicial: ServicoPaginaInicial;
}

export function comporServicosWave06(p: PortsWave06): ServicosWave06 {
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio };
  const social = new ServicoSocial({
    ...base,
    repo: p.repos.social,
    perfis: p.perfis,
    visibilidade: new ServicoVisibilidade(),
    verificador: p.verificador,
    notificador: p.notificador,
    parametros: p.parametros,
    enquetes: p.enquetes ?? enquetesIndisponiveis,
  });
  return {
    perfil: new ServicoPerfil({ ...base, repo: p.repos.perfil, verificador: p.verificador, notificador: p.notificador, lgpd: p.lgpd }),
    fichaMedica: new ServicoFichaMedica({ ...base, repo: p.repos.fichaMedica, perfis: p.repos.perfil, cifra: p.cifra }),
    social,
    aniversariantes: new ServicoAniversariantes({
      ...base,
      repo: p.repos.aniversariantes,
      contatos: p.contatos ?? contatosExternosIndisponiveis,
      linhaDoTempo: social,
      notificador: p.notificador,
    }),
    paginaInicial: new ServicoPaginaInicial({
      uow: p.uow,
      auditoria: p.auditoria,
      menu: p.menu,
      verificador: p.verificador,
      parametros: p.parametros,
      atividades: social,
      provedores: [provedorPendenciasComunicados(p.comunicacao.comunicados), provedorPendenciasAvisos(p.comunicacao.avisos), ...(p.provedores ?? [])],
    }),
  };
}

/** Rotina diária de aniversariantes/tempo de casa/novos colaboradores (RF-ANI-06/07). */
export function registrarTarefasWave06(worker: WorkerFila, servicos: ServicosWave06): WorkerFila {
  for (const agendamento of agendamentosAniversariantes(servicos.aniversariantes)) worker.agendar(agendamento);
  return worker;
}
