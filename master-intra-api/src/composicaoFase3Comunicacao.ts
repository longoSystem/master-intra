import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type {
  FilaTarefas,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { PublicadorLinhaDoTempo } from './modulos/aniversariantes/ports.js';
import type { RepositorioCanais } from './modulos/canais/ports.js';
import { ServicoCanais } from './modulos/canais/servico.js';
import { manipuladoresCanais } from './modulos/canais/tarefas.js';
import type { BarramentoChatTempoReal, ProvedorVideoconferencia, RepositorioChat } from './modulos/chat/ports.js';
import { ProvedorLinkConfiguravel } from './modulos/chat/provedorVideo.js';
import { ServicoChat } from './modulos/chat/servico.js';
import { BarramentoChatWebSocket } from './modulos/chat/tempoReal.js';
import type { RepositorioEngajamento } from './modulos/engajamento/ports.js';
import { provedorPendenciasEngajamento, ServicoEngajamento } from './modulos/engajamento/servico.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';

export interface PortsFase3Comunicacao {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  fila: FilaTarefas;
  email: ServicoEmail;
  segredoAssinatura: string;
  urlPublicaApi?: string | undefined;
  linhaDoTempo?: Pick<PublicadorLinhaDoTempo, 'publicarNoContexto'> | undefined;
  provedorVideo?: ProvedorVideoconferencia | undefined;
  tempoReal?: BarramentoChatTempoReal | undefined;
  repos: {
    chat: RepositorioChat;
    canais: RepositorioCanais;
    engajamento: RepositorioEngajamento;
  };
}

export interface ServicosFase3Comunicacao {
  chat: ServicoChat;
  canais: ServicoCanais;
  engajamento: ServicoEngajamento;
  provedores: readonly ProvedorPendencias[];
}

export function comporServicosFase3Comunicacao(p: PortsFase3Comunicacao): ServicosFase3Comunicacao {
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio };
  const chat = new ServicoChat({
    ...base,
    repo: p.repos.chat,
    verificador: p.verificador,
    notificador: p.notificador,
    provedorVideo: p.provedorVideo ?? new ProvedorLinkConfiguravel(),
    tempoReal: p.tempoReal ?? new BarramentoChatWebSocket(),
  });
  const canais = new ServicoCanais({
    ...base,
    repo: p.repos.canais,
    perfis: p.perfis,
    visibilidade: new ServicoVisibilidade(),
    verificador: p.verificador,
    fila: p.fila,
    email: p.email,
    segredoAssinatura: p.segredoAssinatura,
    urlPublicaApi: p.urlPublicaApi,
  });
  const engajamento = new ServicoEngajamento({
    ...base,
    repo: p.repos.engajamento,
    verificador: p.verificador,
    notificador: p.notificador,
    linhaDoTempo: p.linhaDoTempo,
  });

  return {
    chat,
    canais,
    engajamento,
    provedores: [provedorPendenciasEngajamento(engajamento)],
  };
}

export function registrarTarefasFase3Comunicacao(worker: WorkerFila, servicos: ServicosFase3Comunicacao): void {
  for (const [tipo, handler] of manipuladoresCanais(servicos.canais)) {
    worker.registrar(tipo, handler);
  }
}
