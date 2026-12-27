import type {
  ContagemPrazosDto,
  FiltrosRelatorio,
  FormatoRelatorio,
  FrequenciaRecorrencia,
  Id,
  ModuloCodigo,
  PaginacaoEntrada,
  ReferenciaDto,
  TipoIndicador,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

export interface EntradaAcesso {
  data: Date;
  usuarioId: Id;
  modulo: ModuloCodigo;
  unidadeId: Id | null;
  departamentoId: Id | null;
}

export interface AcessoBruto {
  data: string;
  usuarioId: Id;
  modulo: ModuloCodigo;
  unidadeId: Id | null;
  departamentoId: Id | null;
  quantidade: number;
}

export interface NovoAgregado {
  tipo: TipoIndicador;
  dataReferencia: Date;
  unidadeId: Id | null;
  departamentoId: Id | null;
  modulo: ModuloCodigo | null;
  valor: number;
  tamanhoGrupo: number;
}

export interface PontoAgregado {
  tipo: TipoIndicador;
  data: string;
  unidadeId: Id | null;
  departamentoId: Id | null;
  modulo: ModuloCodigo | null;
  valor: number;
  tamanhoGrupo: number;
  atualizadoEm: Date;
}

export interface DadosPerfilBruto {
  usuarioId: Id;
  unidade: ReferenciaDto | null;
  departamento: ReferenciaDto | null;
  temFoto: boolean;
  temSobre: boolean;
  temTelefone: boolean;
  temNascimento: boolean;
  temCidade: boolean;
  temCurriculo: boolean;
}

export interface RelatorioRegistro {
  id: Id;
  nome: string;
  criadoPorId: Id;
  tipo: TipoIndicador;
  filtros: FiltrosRelatorio;
  formato: FormatoRelatorio;
  frequencia: FrequenciaRecorrencia;
  ativo: boolean;
  proximoEnvioEm: Date;
  ultimoEnvioEm: Date | null;
  destinatarios: ReferenciaDto[];
}

export interface NovoRelatorio {
  nome: string;
  criadoPorId: Id;
  tipo: TipoIndicador;
  filtros: FiltrosRelatorio;
  formato: FormatoRelatorio;
  frequencia: FrequenciaRecorrencia;
  ativo: boolean;
  proximoEnvioEm: Date;
  destinatariosIds: readonly Id[];
}

export interface FiltroConsultaIndicador {
  de: string;
  ate: string;
  unidadeId?: Id;
  departamentoId?: Id;
  usuariosIds?: readonly Id[];
}

export interface ContagemEngajamento {
  ativosNoPeriodo: number;
  interagiram: number;
  comunicadosRecebidos: number;
  comunicadosLidos: number;
}

export interface PrazosConsolidados {
  requisicoes: ContagemPrazosDto;
  tarefas: ContagemPrazosDto;
}

export interface RepositorioIndicadores {
  registrarAcesso(ctx: ContextoTransacao, entrada: EntradaAcesso): Promise<void>;
  gravarAgregados(ctx: ContextoTransacao, itens: readonly NovoAgregado[]): Promise<void>;
  ultimaAtualizacao(ctx: ContextoTransacao): Promise<Date | null>;
  listarAcessos(ctx: ContextoTransacao, filtro: FiltroConsultaIndicador): Promise<AcessoBruto[]>;
  listarAgregados(ctx: ContextoTransacao, filtro: Omit<FiltroConsultaIndicador, 'usuariosIds'> & { tipos?: readonly TipoIndicador[] }): Promise<PontoAgregado[]>;
  contarEngajamento(ctx: ContextoTransacao, filtro: Pick<FiltroConsultaIndicador, 'de' | 'ate' | 'usuariosIds'>): Promise<ContagemEngajamento>;
  contarPrazos(ctx: ContextoTransacao, filtro: FiltroConsultaIndicador, agora: Date): Promise<PrazosConsolidados>;
  dadosPerfil(ctx: ContextoTransacao): Promise<DadosPerfilBruto[]>;
  listarRelatorios(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<{ itens: RelatorioRegistro[]; total: number }>;
  buscarRelatorio(ctx: ContextoTransacao, id: Id): Promise<RelatorioRegistro | null>;
  criarRelatorio(ctx: ContextoTransacao, dados: NovoRelatorio): Promise<Id>;
  atualizarRelatorio(ctx: ContextoTransacao, id: Id, dados: Omit<NovoRelatorio, 'criadoPorId'>): Promise<void>;
  excluirRelatorio(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void>;
  relatoriosDevidos(ctx: ContextoTransacao, agora: Date): Promise<RelatorioRegistro[]>;
  marcarEnviado(ctx: ContextoTransacao, id: Id, ultimoEnvioEm: Date, proximoEnvioEm: Date): Promise<void>;
  contatosUsuarios(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Array<{ id: Id; nome: string; email: string }>>;
}
