import type { FilaTarefas, Notificador, ArmazenamentoArquivos, RegistradorAuditoria, Relogio, UnidadeTrabalho } from './compartilhado/ports/index.js';
import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { RepositorioArquivos } from './modulos/arquivos/ports.js';
import { ServicoArquivos } from './modulos/arquivos/servico.js';
import { agendamentoArquivos } from './modulos/arquivos/tarefas.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { ServicoAnexos } from './modulos/comum/servicoAnexos.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import type { FonteFeriados } from './modulos/requisicoes/ports.js';
import type { RepositorioReservas } from './modulos/reservas/ports.js';
import { provedorPendenciasReservas, ServicoReservas } from './modulos/reservas/servico.js';
import { agendamentosReservas } from './modulos/reservas/tarefas.js';
import type { RepositorioTarefas } from './modulos/tarefas/ports.js';
import { provedorPendenciasTarefas, ServicoTarefas } from './modulos/tarefas/servico.js';
import { agendamentoTarefas } from './modulos/tarefas/tarefas.js';

/** Ports de Reservas, Tarefas e Arquivos (Fase 2); produção = Prisma, testes = memória. */
export interface PortsFase2Operacional {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  armazenamento: ArmazenamentoArquivos;
  fila: FilaTarefas;
  feriados: FonteFeriados;
  envioAnexos: Pick<ServicoAnexos, 'enviar'>;
  pepper: string;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    reservas: RepositorioReservas;
    tarefas: RepositorioTarefas;
    arquivos: RepositorioArquivos;
  };
}

export interface ServicosFase2Operacional {
  reservas: ServicoReservas;
  /** Também é o `CriadorTarefas` das ideias (RF-IDE-08). */
  tarefas: ServicoTarefas;
  arquivos: ServicoArquivos;
  /** Pendências da página inicial (RF-INI-11). */
  provedores: ProvedorPendencias[];
}

export function comporServicosFase2Operacional(p: PortsFase2Operacional): ServicosFase2Operacional {
  const { repos } = p;
  const base = {
    uow: p.uow,
    auditoria: p.auditoria,
    relogio: p.relogio,
    verificador: p.verificador,
    perfis: p.perfis,
    armazenamento: p.armazenamento,
    anexos: repos.comum,
    conteudos: repos.conteudos,
  };
  const reservas = new ServicoReservas({ ...base, repo: repos.reservas, feriados: p.feriados, notificador: p.notificador, fila: p.fila });
  const tarefas = new ServicoTarefas({ ...base, repo: repos.tarefas, notificador: p.notificador });
  return {
    reservas,
    tarefas,
    arquivos: new ServicoArquivos({ ...base, repo: repos.arquivos, envio: p.envioAnexos, fila: p.fila, pepper: p.pepper }),
    provedores: [provedorPendenciasReservas(reservas), provedorPendenciasTarefas(tarefas)],
  };
}

/** Expiração de pedidos, lembretes de prazo (RF-NOT-08) e expurgo da lixeira. */
export function registrarTarefasFase2Operacional(worker: WorkerFila, s: ServicosFase2Operacional, p: Pick<PortsFase2Operacional, 'notificador'>): WorkerFila {
  for (const a of agendamentosReservas(s.reservas, p.notificador)) worker.agendar(a);
  return worker.agendar(agendamentoTarefas(s.tarefas, p.notificador)).agendar(agendamentoArquivos(s.arquivos));
}
