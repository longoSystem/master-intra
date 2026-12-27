import type {
  CursoSnapshot,
  FormatoCurso,
  Id,
  ListarCursosQuery,
  LocalCurso,
  PaginacaoEntrada,
  ReferenciaDto,
  RespostasAvaliacao,
  SituacaoMatricula,
  TipoAulaCurso,
  TipoQuestao,
  VisibilidadeCurso,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResumoPublicavel } from '../comum/servicoPublicavel.js';

export interface DadosCurso {
  visibilidade: VisibilidadeCurso;
  areaId: Id;
  instrutorId: Id | null;
  inicioEm: Date;
  cargaHorariaSegundos: number | null;
  local: LocalCurso;
  endereco: string | null;
  link: string | null;
  certificadoHabilitado: boolean;
  certificadoSegundaPagina: boolean;
  certificadoDescricao: string | null;
}

/** `id` é o do conteúdo; `cursoId`, o interno (`cursos.id`). */
export interface CursoRegistro extends ResumoPublicavel, Omit<DadosCurso, 'areaId' | 'instrutorId'> {
  cursoId: Id;
  formato: FormatoCurso;
  area: ReferenciaDto;
  instrutor: ReferenciaDto | null;
  publicado: boolean;
}

export interface DadosAula {
  /** Ausente = aula nova. */
  id: Id | undefined;
  titulo: string;
  tipo: TipoAulaCurso;
  corpoHtml: string | null;
  url: string | null;
  anexoId: Id | null;
  duracaoSegundos: number | null;
  obrigatoria: boolean;
}

export interface DadosModuloCurso {
  id: Id | undefined;
  titulo: string;
  descricao: string | null;
  aulas: DadosAula[];
}

export interface AulaRegistro extends Omit<DadosAula, 'id' | 'anexoId'> {
  id: Id;
  arquivo: { id: Id; nome: string; tipoMime: string; tamanhoBytes: number } | null;
}

export interface ModuloCursoRegistro {
  id: Id;
  titulo: string;
  descricao: string | null;
  aulas: AulaRegistro[];
}

export interface DadosQuestao {
  enunciado: string;
  tipo: TipoQuestao;
  peso: number;
  opcoes: { texto: string; correta: boolean }[];
}

export interface QuestaoRegistro extends Omit<DadosQuestao, 'opcoes'> {
  id: Id;
  opcoes: { id: Id; texto: string; correta: boolean }[];
}

export interface CabecalhoAvaliacao {
  titulo: string;
  notaMinima: number;
  maxTentativas: number | null;
}

export interface AvaliacaoRegistro extends CabecalhoAvaliacao {
  id: Id;
  questoes: QuestaoRegistro[];
  /** Tentativas de todos os alunos. */
  totalTentativas: number;
}

export interface MatriculaRegistro {
  id: Id;
  cursoId: Id;
  usuarioId: Id;
  situacao: SituacaoMatricula;
  progresso: number;
  obrigatoria: boolean;
  prazoEm: Date | null;
  iniciadoEm: Date | null;
  concluidoEm: Date | null;
}
export type AlteracaoMatricula = Partial<Omit<MatriculaRegistro, 'id' | 'cursoId' | 'usuarioId'>> & { ultimoAcessoEm?: Date };

export interface ProgressoAulaRegistro {
  aulaId: Id;
  tempoSegundos: number;
  concluidaEm: Date | null;
}

export interface TentativaRegistro {
  numero: number;
  nota: number;
  aprovado: boolean;
}

export interface CertificadoRegistro {
  id: Id;
  usuarioId: Id;
  titular: string;
  codigo: string;
  snapshot: CursoSnapshot;
  emitidoEm: Date;
}

export interface Obrigatoriedade {
  cargo: ReferenciaDto | null;
  departamento: ReferenciaDto | null;
  prazoDias: number;
}
export interface DadosObrigatoriedade {
  cargoId: Id | null;
  departamentoId: Id | null;
  prazoDias: number;
}

export interface TrilhaRegistro {
  id: Id;
  titulo: string;
  descricao: string | null;
  area: ReferenciaDto | null;
  sequencial: boolean;
  ativa: boolean;
  /** Em ordem; `id` é o do conteúdo. */
  cursos: { id: Id; cursoId: Id; nome: string }[];
}
export interface DadosTrilha {
  titulo: string;
  descricao: string | null;
  areaId: Id | null;
  sequencial: boolean;
  ativa: boolean;
  cursosIds: Id[];
}

/** `leitor` nulo = gestor do módulo (inclui rascunhos). */
export interface LeitorCursos {
  leitor: PerfilVisibilidade | null;
  usuarioId: Id;
  agora: Date;
}
export type FiltroCursos = ListarCursosQuery & LeitorCursos;

export interface FiltroEquipe extends PaginacaoEntrada {
  /** Restringe à cadeia de subordinados; nulo = toda a empresa. */
  gestorId: Id | null;
  curso_id?: Id | undefined;
  usuario_id?: Id | undefined;
  situacao?: SituacaoMatricula | undefined;
  vencidos: boolean;
  agora: Date;
}
export interface LinhaEquipe {
  matricula: MatriculaRegistro;
  usuario: ReferenciaDto;
  /** `id` do conteúdo. */
  curso: ReferenciaDto;
}

export interface ObrigatorioEmAberto {
  /** `id` do conteúdo. */
  curso: ReferenciaDto;
  usuario: ReferenciaDto;
  superiorId: Id | null;
  prazoEm: Date;
}

export interface RepositorioCursos {
  criar(ctx: ContextoTransacao, conteudoId: Id, formato: FormatoCurso, dados: DadosCurso): Promise<Id>;
  atualizar(ctx: ContextoTransacao, cursoId: Id, dados: DadosCurso): Promise<void>;
  buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<CursoRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroCursos): Promise<PaginaRegistros<CursoRegistro>>;
  /** Dos ids de conteúdo informados, os que o leitor enxerga. */
  visiveis(ctx: ContextoTransacao, leitor: LeitorCursos, ids: readonly Id[]): Promise<Id[]>;
  convidados(ctx: ContextoTransacao, cursoId: Id): Promise<ReferenciaDto[]>;
  gravarConvidados(ctx: ContextoTransacao, cursoId: Id, usuariosIds: readonly Id[]): Promise<void>;

  grade(ctx: ContextoTransacao, cursoId: Id): Promise<ModuloCursoRegistro[]>;
  /** Mantém módulos e aulas com `id`; exclui os ausentes. */
  gravarGrade(ctx: ContextoTransacao, cursoId: Id, modulos: readonly DadosModuloCurso[]): Promise<void>;
  aulasComProgresso(ctx: ContextoTransacao, cursoId: Id): Promise<Id[]>;

  avaliacao(ctx: ContextoTransacao, cursoId: Id): Promise<AvaliacaoRegistro | null>;
  /** `questoes` nulo mantém as atuais. */
  gravarAvaliacao(ctx: ContextoTransacao, cursoId: Id, cabecalho: CabecalhoAvaliacao, questoes: readonly DadosQuestao[] | null): Promise<void>;
  excluirAvaliacao(ctx: ContextoTransacao, cursoId: Id): Promise<void>;

  obrigatoriedades(ctx: ContextoTransacao, cursoId: Id): Promise<Obrigatoriedade[]>;
  gravarObrigatoriedades(ctx: ContextoTransacao, cursoId: Id, regras: readonly DadosObrigatoriedade[]): Promise<void>;
  /** Todos os cargos e departamentos existem e estão ativos. */
  alvosExistem(ctx: ContextoTransacao, cargosIds: readonly Id[], departamentosIds: readonly Id[]): Promise<boolean>;
  /** Ids de conteúdo dos cursos publicados com regra de obrigatoriedade. */
  cursosObrigatorios(ctx: ContextoTransacao): Promise<Id[]>;
}

export interface RepositorioMatriculas {
  matricula(ctx: ContextoTransacao, cursoId: Id, usuarioId: Id): Promise<MatriculaRegistro | null>;
  /** Bloqueia a linha até o fim da transação: progresso e tentativas concorrentes não se atropelam. */
  matriculaParaAlterar(ctx: ContextoTransacao, cursoId: Id, usuarioId: Id): Promise<MatriculaRegistro | null>;
  matriculasDe(ctx: ContextoTransacao, usuarioId: Id, cursosIds: readonly Id[]): Promise<MatriculaRegistro[]>;
  matriculasDoCurso(ctx: ContextoTransacao, cursoId: Id): Promise<MatriculaRegistro[]>;
  matricular(ctx: ContextoTransacao, dados: { cursoId: Id; usuarioId: Id; obrigatoria: boolean; prazoEm: Date | null }): Promise<MatriculaRegistro>;
  alterarMatricula(ctx: ContextoTransacao, id: Id, dados: AlteracaoMatricula): Promise<void>;

  progresso(ctx: ContextoTransacao, matriculaId: Id): Promise<ProgressoAulaRegistro[]>;
  /** Soma o tempo à aula e à matrícula; `concluidaEm` nulo não desfaz a conclusão. */
  registrarProgresso(ctx: ContextoTransacao, matriculaId: Id, aulaId: Id, tempoSegundos: number, concluidaEm: Date | null): Promise<void>;

  tentativas(ctx: ContextoTransacao, matriculaId: Id): Promise<TentativaRegistro[]>;
  registrarTentativa(ctx: ContextoTransacao, matriculaId: Id, avaliacaoId: Id, dados: TentativaRegistro & { respostas: RespostasAvaliacao; finalizadaEm: Date }): Promise<void>;

  emitirCertificado(ctx: ContextoTransacao, dados: { matriculaId: Id; usuarioId: Id; codigo: string; snapshot: CursoSnapshot; emitidoEm: Date }): Promise<Id>;
  certificadoDaMatricula(ctx: ContextoTransacao, matriculaId: Id): Promise<Id | null>;
  certificado(ctx: ContextoTransacao, id: Id): Promise<CertificadoRegistro | null>;
  certificadoPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<CertificadoRegistro | null>;
  certificadosDe(ctx: ContextoTransacao, usuarioId: Id): Promise<CertificadoRegistro[]>;

  equipe(ctx: ContextoTransacao, filtro: FiltroEquipe): Promise<PaginaRegistros<LinhaEquipe>>;
  /** Obrigatórios não concluídos de pessoas ativas, em cursos publicados; opcionalmente só os do usuário ou com prazo até `ate`. */
  obrigatoriosEmAberto(ctx: ContextoTransacao, filtro: { usuarioId?: Id; ate?: Date }): Promise<ObrigatorioEmAberto[]>;
}

export interface RepositorioTrilhas {
  trilhas(ctx: ContextoTransacao, somenteAtivas: boolean): Promise<TrilhaRegistro[]>;
  trilha(ctx: ContextoTransacao, id: Id): Promise<TrilhaRegistro | null>;
  /** Trilhas ativas e sequenciais que incluem o curso. */
  trilhasSequenciaisDo(ctx: ContextoTransacao, cursoId: Id): Promise<TrilhaRegistro[]>;
  criarTrilha(ctx: ContextoTransacao, criadoPorId: Id, dados: DadosTrilha): Promise<Id>;
  atualizarTrilha(ctx: ContextoTransacao, id: Id, dados: DadosTrilha): Promise<void>;
  excluirTrilha(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
}
