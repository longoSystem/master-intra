import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  FilaTarefas,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import { ServicoVisibilidade, type FontePerfilVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResolvedorEmpresa } from './modulos/auth/ports.js';
import type { RepositorioAvisos } from './modulos/avisos/ports.js';
import { ServicoAvisos } from './modulos/avisos/servico.js';
import type { RepositorioBanners } from './modulos/banners/ports.js';
import { ServicoBanners } from './modulos/banners/servico.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { RepositorioComunicados } from './modulos/comunicados/ports.js';
import { ServicoComunicados } from './modulos/comunicados/servico.js';
import { agendamentosComunicados, manipuladoresComunicados } from './modulos/comunicados/tarefas.js';
import type { RepositorioInstitucional } from './modulos/institucional/ports.js';
import { ServicoInstitucional } from './modulos/institucional/servico.js';
import type { RepositorioNoticias } from './modulos/noticias/ports.js';
import { ServicoNoticias } from './modulos/noticias/servico.js';

/** Ports da Comunicação Oficial (Wave 05); produção injeta Prisma, testes injetam fakes em memória. */
export interface PortsComunicacao {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  armazenamento: ArmazenamentoArquivos;
  fila: FilaTarefas;
  perfis: FontePerfilVisibilidade;
  notificador: Notificador;
  empresas: ResolvedorEmpresa;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    comunicados: RepositorioComunicados;
    avisos: RepositorioAvisos;
    noticias: RepositorioNoticias;
    institucional: RepositorioInstitucional;
    banners: RepositorioBanners;
  };
}

export interface ServicosComunicacao {
  comunicados: ServicoComunicados;
  avisos: ServicoAvisos;
  noticias: ServicoNoticias;
  institucional: ServicoInstitucional;
  banners: ServicoBanners;
}

export function comporServicosComunicacao(p: PortsComunicacao): ServicosComunicacao {
  const visibilidade = new ServicoVisibilidade();
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio, verificador: p.verificador };
  const { repos } = p;
  return {
    comunicados: new ServicoComunicados({
      ...base,
      repo: repos.comunicados,
      anexos: repos.comum,
      armazenamento: p.armazenamento,
      perfis: p.perfis,
      fila: p.fila,
      notificador: p.notificador,
    }),
    avisos: new ServicoAvisos({ ...base, conteudos: repos.conteudos, repo: repos.avisos, perfis: p.perfis, visibilidade, notificador: p.notificador }),
    noticias: new ServicoNoticias({
      ...base,
      conteudos: repos.conteudos,
      repo: repos.noticias,
      anexos: repos.comum,
      armazenamento: p.armazenamento,
      perfis: p.perfis,
      visibilidade,
      notificador: p.notificador,
    }),
    institucional: new ServicoInstitucional({
      ...base,
      conteudos: repos.conteudos,
      repo: repos.institucional,
      anexos: repos.comum,
      armazenamento: p.armazenamento,
      perfis: p.perfis,
      visibilidade,
    }),
    banners: new ServicoBanners({
      ...base,
      repo: repos.banners,
      conteudos: repos.conteudos,
      anexos: repos.comum,
      armazenamento: p.armazenamento,
      empresas: p.empresas,
    }),
  };
}

/** Registra no worker as tarefas e rotinas da Comunicação Oficial (envio em massa, prazos, lembretes). */
export function registrarTarefasComunicacao(worker: WorkerFila, servicos: ServicosComunicacao): WorkerFila {
  for (const [tipo, manipulador] of manipuladoresComunicados(servicos.comunicados)) worker.registrar(tipo, manipulador);
  for (const agendamento of agendamentosComunicados(servicos.comunicados)) worker.agendar(agendamento);
  return worker;
}
