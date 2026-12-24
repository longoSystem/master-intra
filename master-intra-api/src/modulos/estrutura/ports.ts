import type {
  AtualizarCargoEntrada,
  AtualizarCompetenciaEntrada,
  AtualizarDepartamentoEntrada,
  AtualizarUnidadeEntrada,
  CargoDetalheDto,
  CargoDto,
  CompetenciaDto,
  CriarCargoEntrada,
  CriarCompetenciaEntrada,
  CriarDepartamentoEntrada,
  CriarUnidadeEntrada,
  DepartamentoDto,
  Id,
  MembroResumo,
  MeuCargoResposta,
  RegraSegmento,
  SegmentoDto,
  TipoSegmento,
  UnidadeDto,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { FiltroListagem, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { UsuarioSegmentavel } from './avaliadorRegra.js';

export type EntidadeEstrutura = 'unidades' | 'departamentos' | 'cargos' | 'competencias' | 'segmentos';
export type ColunaOrdenacaoEstrutura = 'nome' | 'criado_em';
export type Filtro = FiltroListagem<ColunaOrdenacaoEstrutura>;

export interface NovoSegmento {
  nome: string;
  descricao: string | null;
  tipo: TipoSegmento;
  regra: RegraSegmento | null;
}

/** Persistência da estrutura organizacional (sempre no contexto RLS da empresa). */
export interface RepositorioEstrutura {
  definirExclusao(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id, excluidoEm: Date | null): Promise<void>;
  excluir(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id): Promise<void>;
  /** Pessoas (ou dependências) vinculadas que impedem a exclusão física. */
  contarVinculos(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id): Promise<number>;
  usuarioAtivoExiste(ctx: ContextoTransacao, id: Id): Promise<boolean>;
  contarUsuariosExistentes(ctx: ContextoTransacao, ids: readonly Id[]): Promise<number>;

  limiteUnidades(ctx: ContextoTransacao): Promise<number>;
  contarUnidadesAtivas(ctx: ContextoTransacao): Promise<number>;
  listarUnidades(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<UnidadeDto>>;
  buscarUnidade(ctx: ContextoTransacao, id: Id): Promise<UnidadeDto | null>;
  criarUnidade(ctx: ContextoTransacao, dados: CriarUnidadeEntrada): Promise<UnidadeDto>;
  atualizarUnidade(ctx: ContextoTransacao, id: Id, dados: AtualizarUnidadeEntrada): Promise<UnidadeDto>;

  listarDepartamentos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<DepartamentoDto>>;
  buscarDepartamento(ctx: ContextoTransacao, id: Id): Promise<DepartamentoDto | null>;
  criarDepartamento(ctx: ContextoTransacao, dados: CriarDepartamentoEntrada): Promise<DepartamentoDto>;
  atualizarDepartamento(ctx: ContextoTransacao, id: Id, dados: AtualizarDepartamentoEntrada): Promise<DepartamentoDto>;
  /** Mapa id → superior_id de todos os departamentos (detecção de ciclos). */
  hierarquiaDepartamentos(ctx: ContextoTransacao): Promise<Map<Id, Id | null>>;

  listarCargos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<CargoDto>>;
  buscarCargo(ctx: ContextoTransacao, id: Id): Promise<CargoDetalheDto | null>;
  criarCargo(ctx: ContextoTransacao, dados: CriarCargoEntrada): Promise<CargoDto>;
  atualizarCargo(ctx: ContextoTransacao, id: Id, dados: AtualizarCargoEntrada): Promise<CargoDto>;
  definirCompetenciasCargo(ctx: ContextoTransacao, cargoId: Id, itens: readonly { competenciaId: Id; nivelEsperado: number | null }[]): Promise<void>;
  contarCompetenciasAtivas(ctx: ContextoTransacao, ids: readonly Id[]): Promise<number>;

  listarCompetencias(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<CompetenciaDto>>;
  buscarCompetencia(ctx: ContextoTransacao, id: Id): Promise<CompetenciaDto | null>;
  criarCompetencia(ctx: ContextoTransacao, dados: CriarCompetenciaEntrada): Promise<CompetenciaDto>;
  atualizarCompetencia(ctx: ContextoTransacao, id: Id, dados: AtualizarCompetenciaEntrada): Promise<CompetenciaDto>;

  listarSegmentos(ctx: ContextoTransacao, filtro: Filtro): Promise<PaginaRegistros<SegmentoDto>>;
  buscarSegmento(ctx: ContextoTransacao, id: Id): Promise<SegmentoDto | null>;
  criarSegmento(ctx: ContextoTransacao, dados: NovoSegmento): Promise<SegmentoDto>;
  atualizarSegmento(ctx: ContextoTransacao, id: Id, dados: Partial<Omit<NovoSegmento, 'tipo'>>): Promise<SegmentoDto>;
  definirMembrosSegmento(ctx: ContextoTransacao, segmentoId: Id, usuarioIds: readonly Id[]): Promise<void>;
  listarMembrosManuais(ctx: ContextoTransacao, segmentoId: Id): Promise<MembroResumo[]>;
  /** Usuários ativos candidatos à avaliação de regras. */
  listarSegmentaveis(ctx: ContextoTransacao): Promise<UsuarioSegmentavel[]>;

  meuCargo(ctx: ContextoTransacao, usuarioId: Id): Promise<MeuCargoResposta>;
}
