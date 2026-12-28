import type {
  DadosHoleriteDto,
  FormatoImportacaoHolerite,
  Id,
  InconsistenciaHoleriteDto,
  PaginacaoEntrada,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface TipoHoleriteRegistro {
  id: Id;
  codigo: string;
  nome: string;
  ativo: boolean;
  ordem: number;
  criadoEm: Date;
}

export interface TotaisConferenciaHolerite {
  total_proventos: number;
  total_descontos: number;
  total_liquido: number;
}

export interface ImportacaoHoleriteRegistro {
  id: Id;
  tipoHoleriteId: Id;
  tipoCodigo: string;
  tipoNome: string;
  competencia: string;
  formato: FormatoImportacaoHolerite;
  status: StatusImportacaoHolerite;
  totalRegistros: number;
  totalValidos: number;
  totalInconsistencias: number;
  totaisConferencia: TotaisConferenciaHolerite;
  inconsistencias: InconsistenciaHoleriteDto[];
  anexoId: Id | null;
  importadoPorId: Id;
  publicadoPorId: Id | null;
  publicadoEm: Date | null;
  criadoEm: Date;
}

export interface HoleriteRegistro {
  id: Id;
  usuarioId: Id;
  tipoHoleriteId: Id;
  tipoCodigo: string;
  tipoNome: string;
  importacaoId: Id | null;
  competencia: string;
  versao: number;
  substituidoPorId: Id | null;
  dadosCifrados: Buffer;
  publicado: boolean;
  publicadoEm: Date | null;
  ciente: boolean;
  cienteEm: Date | null;
  divergenciasAbertas: number;
  criadoEm: Date;
}

export interface DivergenciaHoleriteRegistro {
  id: Id;
  holeriteId: Id;
  usuarioId: Id;
  descricao: string;
  status: StatusDivergenciaHolerite;
  respostaRh: string | null;
  respondidoPorId: Id | null;
  respondidoEm: Date | null;
  criadoEm: Date;
}

export interface RegistroParseadoHolerite {
  linha: number;
  identificador: string;
  dados: DadosHoleriteDto;
}

export interface ResultadoParseHolerite {
  registros: RegistroParseadoHolerite[];
  inconsistencias: InconsistenciaHoleriteDto[];
}

/** Strategy: parser de lote de holerites (CSV agora; XML plugável sem alterar o serviço). */
export interface HoleriteParser {
  readonly formato: FormatoImportacaoHolerite;
  parse(conteudo: string): ResultadoParseHolerite;
}

/** Port: confirmação de identidade para visualização de holerite (RN-HOL-02). */
export interface ConfirmadorIdentidade {
  idadeSessaoMinutos(empresaId: Id, usuarioId: Id, sessaoId: Id, agora: Date): Promise<number | null>;
  verificarSenha(empresaId: Id, usuarioId: Id, senha: string): Promise<boolean>;
}

/** Port: geração de PDF do holerite (RF-HOL-02). */
export interface GeradorPdfHolerite {
  gerar(entrada: {
    competencia: string;
    tipoNome: string;
    versao: number;
    dados: DadosHoleriteDto;
  }): Promise<Buffer>;
}

export interface UsuarioAlvoHolerite {
  id: Id;
  nome: string;
  email: string;
  matricula: string | null;
}

export interface RepositorioHolerites {
  listarTipos(ctx: ContextoTransacao): Promise<TipoHoleriteRegistro[]>;
  buscarTipoPorId(ctx: ContextoTransacao, id: Id): Promise<TipoHoleriteRegistro | null>;
  buscarTipoPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<TipoHoleriteRegistro | null>;
  criarTipo(
    ctx: ContextoTransacao,
    dados: { codigo: string; nome: string; ativo: boolean; ordem: number },
  ): Promise<TipoHoleriteRegistro>;
  atualizarTipo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { nome?: string; ativo?: boolean; ordem?: number },
  ): Promise<TipoHoleriteRegistro | null>;

  resolverUsuario(ctx: ContextoTransacao, identificador: string): Promise<UsuarioAlvoHolerite | null>;

  criarImportacao(
    ctx: ContextoTransacao,
    dados: {
      tipoHoleriteId: Id;
      competencia: string;
      formato: FormatoImportacaoHolerite;
      status: StatusImportacaoHolerite;
      totalRegistros: number;
      totalValidos: number;
      totalInconsistencias: number;
      totaisConferencia: TotaisConferenciaHolerite;
      inconsistencias: InconsistenciaHoleriteDto[];
      anexoId: Id | null;
      importadoPorId: Id;
    },
  ): Promise<ImportacaoHoleriteRegistro>;
  buscarImportacao(ctx: ContextoTransacao, id: Id): Promise<ImportacaoHoleriteRegistro | null>;
  listarImportacoes(
    ctx: ContextoTransacao,
    filtro: { competencia?: string; tipoHoleriteId?: Id; status?: StatusImportacaoHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<ImportacaoHoleriteRegistro>>;
  publicarImportacao(
    ctx: ContextoTransacao,
    importacaoId: Id,
    publicadoPorId: Id,
    publicadoEm: Date,
  ): Promise<void>;

  buscarHoleriteAtivo(
    ctx: ContextoTransacao,
    usuarioId: Id,
    tipoHoleriteId: Id,
    competencia: string,
  ): Promise<HoleriteRegistro | null>;
  criarHolerite(
    ctx: ContextoTransacao,
    dados: {
      usuarioId: Id;
      tipoHoleriteId: Id;
      importacaoId: Id;
      competencia: string;
      versao: number;
      dadosCifrados: Buffer;
      publicado: boolean;
      publicadoEm: Date | null;
    },
  ): Promise<HoleriteRegistro>;
  marcarSubstituido(ctx: ContextoTransacao, holeriteAnteriorId: Id, novoHoleriteId: Id): Promise<void>;
  listarTitularesDaImportacao(ctx: ContextoTransacao, importacaoId: Id): Promise<Id[]>;

  buscarHoleritePorId(ctx: ContextoTransacao, id: Id): Promise<HoleriteRegistro | null>;
  listarHolerites(
    ctx: ContextoTransacao,
    filtro: { usuarioId?: Id; competencia?: string; tipoHoleriteId?: Id; apenasPublicados: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<HoleriteRegistro>>;
  listarHoleritesPendentesCiencia(ctx: ContextoTransacao, usuarioId: Id, limite: number): Promise<HoleriteRegistro[]>;

  registrarCiencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    cienteEm: Date,
    ipHash: string | null,
  ): Promise<void>;
  listarDivergenciasDoHolerite(ctx: ContextoTransacao, holeriteId: Id): Promise<DivergenciaHoleriteRegistro[]>;
  listarDivergencias(
    ctx: ContextoTransacao,
    filtro: { status?: StatusDivergenciaHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<DivergenciaHoleriteRegistro>>;
  buscarDivergenciaPorId(ctx: ContextoTransacao, id: Id): Promise<DivergenciaHoleriteRegistro | null>;
  criarDivergencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    descricao: string,
  ): Promise<DivergenciaHoleriteRegistro>;
  responderDivergencia(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusDivergenciaHolerite; respostaRh: string; respondidoPorId: Id; respondidoEm: Date },
  ): Promise<DivergenciaHoleriteRegistro | null>;
}
