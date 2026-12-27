import { TipoConteudo } from '@master-intra/contratos';
import type { ProcessadorImagem } from './compartilhado/arquivos/processadorImagem.js';
import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, FilaTarefas, Notificador, RegistradorAuditoria, Relogio, UnidadeTrabalho } from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import { AgendaDeEventos, ConsumidorReservas, SincronizadorAgendaNulo } from './modulos/agenda/integracoes.js';
import type { RepositorioCompromissos } from './modulos/agenda/ports.js';
import { provedorPendenciasAgenda, ServicoAgenda } from './modulos/agenda/servico.js';
import { manipuladoresAgenda } from './modulos/agenda/tarefas.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import { manipuladorFotos, manipuladorRemoverArquivo, ServicoFotos, type RepositorioFotos } from './modulos/comum/fotos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import { DivulgadorFeedSocial } from './modulos/eventos/divulgadorFeed.js';
import type { RepositorioEventos, RepositorioSorteios } from './modulos/eventos/ports.js';
import { provedorPendenciasEventos, ServicoEventos } from './modulos/eventos/servico.js';
import { ServicoSorteios } from './modulos/eventos/servicoSorteios.js';
import { agendamentosEventos } from './modulos/eventos/tarefas.js';
import type { RepositorioGalerias, RepositorioRemocao } from './modulos/galerias/ports.js';
import { ServicoGalerias } from './modulos/galerias/servico.js';
import { ServicoRemocaoImagem } from './modulos/galerias/servicoRemocao.js';
import { CriadorTarefasIndisponivel } from './modulos/ideias/integracoes.js';
import type { CriadorTarefas, RepositorioIdeias } from './modulos/ideias/ports.js';
import { provedorPendenciasIdeias, ServicoIdeias } from './modulos/ideias/servico.js';
import { agendamentoIdeias } from './modulos/ideias/tarefas.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import type { RepositorioLgpd } from './modulos/lgpd/ports.js';
import type { RepositorioSocial } from './modulos/social/ports.js';

/** Ports de Eventos/Sorteios, Galerias, Agenda e Ideias (Fase 2); produção = Prisma, testes = memória. */
export interface PortsFase2Conteudo {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  armazenamento: ArmazenamentoArquivos;
  fila: FilaTarefas;
  imagens: ProcessadorImagem;
  pepper: string;
  /** Implementado pelo módulo de tarefas (wave 05 da Fase 2). */
  tarefas?: CriadorTarefas;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    lgpd: RepositorioLgpd;
    social: RepositorioSocial;
    eventos: RepositorioEventos;
    sorteios: RepositorioSorteios;
    fotosEvento: RepositorioFotos;
    galerias: RepositorioGalerias;
    fotosAlbum: RepositorioFotos;
    remocao: RepositorioRemocao;
    compromissos: RepositorioCompromissos;
    ideias: RepositorioIdeias;
  };
}

export interface ServicosFase2Conteudo {
  eventos: ServicoEventos;
  sorteios: ServicoSorteios;
  galerias: ServicoGalerias;
  remocaoImagem: ServicoRemocaoImagem;
  agenda: ServicoAgenda;
  ideias: ServicoIdeias;
  fotosEvento: ServicoFotos;
  fotosAlbum: ServicoFotos;
  /** Consumidor da reserva confirmada (RN-AGE-03). */
  reservas: ConsumidorReservas;
  /** Pendências da página inicial (RF-INI-11). */
  provedores: ProvedorPendencias[];
}

export function comporServicosFase2Conteudo(p: PortsFase2Conteudo): ServicosFase2Conteudo {
  const { uow, auditoria, relogio, verificador, perfis, notificador, armazenamento, fila, repos } = p;
  const publicavel = {
    uow, auditoria, relogio, verificador, perfis, notificador, armazenamento,
    conteudos: repos.conteudos,
    anexos: repos.comum,
    visibilidade: new ServicoVisibilidade(),
  };
  const baseFotos = { conteudos: repos.conteudos, anexos: repos.comum, armazenamento, imagens: p.imagens, fila, relogio };
  const fotosEvento = new ServicoFotos({ ...baseFotos, repo: repos.fotosEvento }, TipoConteudo.EVENTO, 'evento.foto.processar');
  const fotosAlbum = new ServicoFotos({ ...baseFotos, repo: repos.fotosAlbum }, TipoConteudo.ALBUM, 'galeria.foto.processar');
  const eventos = new ServicoEventos({ ...publicavel, repo: repos.eventos, fotos: fotosEvento, agenda: new AgendaDeEventos(repos.compromissos, relogio) });
  const agenda = new ServicoAgenda({ uow, auditoria, relogio, verificador, perfis, notificador, fila, repo: repos.compromissos, sincronizador: new SincronizadorAgendaNulo() });
  const ideias = new ServicoIdeias({ ...publicavel, repo: repos.ideias, tarefas: p.tarefas ?? new CriadorTarefasIndisponivel(), pepper: p.pepper });
  return {
    eventos,
    sorteios: new ServicoSorteios({
      ...publicavel,
      repo: repos.sorteios,
      eventos: repos.eventos,
      feed: new DivulgadorFeedSocial({ social: repos.social, conteudos: repos.conteudos, anexos: repos.comum, armazenamento, relogio }),
    }),
    galerias: new ServicoGalerias({ ...publicavel, repo: repos.galerias, fotos: fotosAlbum }),
    remocaoImagem: new ServicoRemocaoImagem({ ...publicavel, repo: repos.remocao, lgpd: repos.lgpd, fotosAlbum, fotosEvento }),
    agenda,
    ideias,
    fotosEvento,
    fotosAlbum,
    reservas: new ConsumidorReservas(repos.compromissos, relogio),
    provedores: [provedorPendenciasEventos(eventos), provedorPendenciasAgenda(agenda), provedorPendenciasIdeias(ideias)],
  };
}

/** Processamento de fotos, agenda (lembretes e reservas) e prazos (RF-NOT-08). */
export function registrarTarefasFase2Conteudo(
  worker: WorkerFila,
  s: ServicosFase2Conteudo,
  p: Pick<PortsFase2Conteudo, 'armazenamento' | 'notificador'>,
): WorkerFila {
  const manipuladores = [
    manipuladorFotos(s.fotosEvento),
    manipuladorFotos(s.fotosAlbum),
    manipuladorRemoverArquivo(p.armazenamento),
    ...manipuladoresAgenda(s.agenda, s.reservas),
  ];
  for (const [tipo, manipulador] of manipuladores) worker.registrar(tipo, manipulador);
  for (const a of [...agendamentosEventos(s.eventos, s.sorteios, p.notificador), agendamentoIdeias(s.ideias, p.notificador)]) worker.agendar(a);
  return worker;
}
