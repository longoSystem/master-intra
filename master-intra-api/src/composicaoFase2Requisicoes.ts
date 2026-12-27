import type { ArmazenamentoArquivos, CifraCampos, Notificador } from './compartilhado/ports/index.js';
import type { WorkerFila } from './compartilhado/fila/worker.js';
import { ServicoVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import type { DependenciasBaseRequisicoes } from './modulos/requisicoes/apoio.js';
import { provedorPendenciasRequisicoes, ServicoConsultasRequisicoes } from './modulos/requisicoes/consultas.js';
import { ServicoFluxos } from './modulos/requisicoes/fluxos/servico.js';
import { PublicadorEventosNulo, type FonteFeriados, type PublicadorEventosRequisicao, type RepositorioFluxos, type RepositorioRequisicoes } from './modulos/requisicoes/ports.js';
import { agendamentosRequisicoes, ServicoPrazosRequisicoes } from './modulos/requisicoes/prazos.js';
import { ServicoRelatoriosFluxo } from './modulos/requisicoes/relatorios.js';
import { ServicoRequisicoes } from './modulos/requisicoes/servico.js';
import { Tramitador } from './modulos/requisicoes/tramitador.js';

/** Ports de Requisições e Fluxos (Fase 2); produção = Prisma, testes = memória. */
export interface PortsFase2Requisicoes extends Omit<DependenciasBaseRequisicoes, 'fluxos' | 'requisicoes'> {
  notificador: Notificador;
  armazenamento: ArmazenamentoArquivos;
  cifra: CifraCampos;
  feriados: FonteFeriados;
  /** RF-API-06: a wave 06 injeta os webhooks; sem ele o evento não tem consumidor. */
  eventos?: PublicadorEventosRequisicao;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    fluxos: RepositorioFluxos;
    requisicoes: RepositorioRequisicoes;
  };
}

export interface ServicosFase2Requisicoes {
  fluxos: ServicoFluxos;
  requisicoes: ServicoRequisicoes;
  consultas: ServicoConsultasRequisicoes;
  relatorios: ServicoRelatoriosFluxo;
  prazos: ServicoPrazosRequisicoes;
  /** Pendências da página inicial (RF-INI-11). */
  provedores: ProvedorPendencias[];
}

export function comporServicosFase2Requisicoes(p: PortsFase2Requisicoes): ServicosFase2Requisicoes {
  const { uow, auditoria, relogio, verificador, perfis, notificador, cifra, armazenamento, feriados, repos } = p;
  const base: DependenciasBaseRequisicoes = { uow, auditoria, relogio, verificador, perfis, fluxos: repos.fluxos, requisicoes: repos.requisicoes };
  const tramitador = new Tramitador({ requisicoes: repos.requisicoes, perfis, feriados, notificador });
  const fluxos = new ServicoFluxos({ ...base, visibilidade: new ServicoVisibilidade() });
  const consultas = new ServicoConsultasRequisicoes(base);
  return {
    fluxos,
    requisicoes: new ServicoRequisicoes({
      ...base,
      servicoFluxos: fluxos,
      tramitador,
      anexos: repos.comum,
      conteudos: repos.conteudos,
      armazenamento,
      cifra,
      eventos: p.eventos ?? new PublicadorEventosNulo(),
    }),
    consultas,
    relatorios: new ServicoRelatoriosFluxo({ ...base, cifra }),
    prazos: new ServicoPrazosRequisicoes({ requisicoes: repos.requisicoes, tramitador }),
    provedores: [provedorPendenciasRequisicoes(consultas)],
  };
}

/** Escalonamento e lembretes de prazo das requisições (RF-REQ-20, RF-NOT-08). */
export function registrarTarefasFase2Requisicoes(worker: WorkerFila, s: ServicosFase2Requisicoes, p: Pick<PortsFase2Requisicoes, 'notificador'>): WorkerFila {
  for (const a of agendamentosRequisicoes(s.prazos, p.notificador)) worker.agendar(a);
  return worker;
}
