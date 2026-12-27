import { ModuloCodigo } from '@master-intra/contratos';
import type { ProcessadorImagem } from './compartilhado/arquivos/processadorImagem.js';
import type { WorkerFila } from './compartilhado/fila/worker.js';
import { ServicoVisibilidade } from './compartilhado/visibilidade/servicoVisibilidade.js';
import type { DependenciasCapacitacao } from './modulos/capacitacao/acesso.js';
import type { RepositorioCursos, RepositorioMatriculas, RepositorioTrilhas } from './modulos/capacitacao/ports.js';
import { provedorPendenciasCapacitacao, ServicoAprendizagem } from './modulos/capacitacao/servicoAprendizagem.js';
import { ServicoCursos } from './modulos/capacitacao/servicoCursos.js';
import { ServicoTrilhas } from './modulos/capacitacao/servicoTrilhas.js';
import { agendamentosCapacitacao } from './modulos/capacitacao/tarefas.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { DependenciasPublicavel } from './modulos/comum/servicoPublicavel.js';
import type { RepositorioAreas, RepositorioConhecimento } from './modulos/conhecimento/ports.js';
import { provedorPendenciasConhecimento, ServicoConhecimento, type DependenciasConhecimento } from './modulos/conhecimento/servico.js';
import { ServicoAreas } from './modulos/conhecimento/servicoAreas.js';
import { agendamentoConhecimento } from './modulos/conhecimento/tarefas.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';

/** Ports de Base de Conhecimento e Capacitação (Fase 2); produção = Prisma, testes = memória. */
export interface PortsFase2Conhecimento extends Omit<DependenciasPublicavel, 'conteudos' | 'anexos' | 'visibilidade'> {
  parametros: DependenciasConhecimento['parametros'];
  imagens: ProcessadorImagem;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    areas: RepositorioAreas;
    conhecimento: RepositorioConhecimento;
    cursos: RepositorioCursos;
    matriculas: RepositorioMatriculas;
    trilhas: RepositorioTrilhas;
    curriculo: DependenciasCapacitacao['curriculo'];
  };
}

export interface ServicosFase2Conhecimento {
  conhecimento: ServicoConhecimento;
  /** Mesmo catálogo de áreas, administrado pela gestão de cada módulo. */
  areasConhecimento: ServicoAreas;
  areasCapacitacao: ServicoAreas;
  cursos: ServicoCursos;
  aprendizagem: ServicoAprendizagem;
  trilhas: ServicoTrilhas;
  /** Pendências da página inicial (RF-INI-11). */
  provedores: ProvedorPendencias[];
}

export function comporServicosFase2Conhecimento(p: PortsFase2Conhecimento): ServicosFase2Conhecimento {
  const { repos, parametros, imagens, ...base } = p;
  const publicavel: DependenciasPublicavel = { ...base, conteudos: repos.conteudos, anexos: repos.comum, visibilidade: new ServicoVisibilidade() };
  const depsAreas = { uow: p.uow, verificador: p.verificador, auditoria: p.auditoria, relogio: p.relogio, repo: repos.areas };
  const depsCapacitacao: DependenciasCapacitacao = { ...publicavel, cursos: repos.cursos, matriculas: repos.matriculas, trilhas: repos.trilhas, areas: repos.areas, curriculo: repos.curriculo };
  const conhecimento = new ServicoConhecimento({ ...publicavel, repo: repos.conhecimento, areas: repos.areas, parametros, imagens });
  const aprendizagem = new ServicoAprendizagem(depsCapacitacao);
  return {
    conhecimento,
    areasConhecimento: new ServicoAreas(depsAreas, ModuloCodigo.BAS),
    areasCapacitacao: new ServicoAreas(depsAreas, ModuloCodigo.CAP),
    cursos: new ServicoCursos(depsCapacitacao),
    aprendizagem,
    trilhas: new ServicoTrilhas(depsCapacitacao),
    provedores: [provedorPendenciasConhecimento(conhecimento), provedorPendenciasCapacitacao(aprendizagem)],
  };
}

/** Vencimentos da base e prazos dos cursos obrigatórios (RF-NOT-08). */
export function registrarTarefasFase2Conhecimento(worker: WorkerFila, s: ServicosFase2Conhecimento, p: Pick<PortsFase2Conhecimento, 'notificador'>): WorkerFila {
  for (const a of [agendamentoConhecimento(s.conhecimento, p.notificador), ...agendamentosCapacitacao(s.cursos, s.aprendizagem, p.notificador)]) worker.agendar(a);
  return worker;
}
