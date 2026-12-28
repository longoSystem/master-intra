import type {
  AtualizarDenunciaEntrada,
  CandidaturaPublicaEntrada,
  CampoFormularioPublicoDto,
  CompartilhamentoExternoDto,
  ConviteExternoDto,
  CriarCompartilhamentoExternoEntrada,
  DenunciaGestaoDto,
  DenunciaPublicaDto,
  FormularioPublicoDto,
  Id,
  ListarDenunciasQuery,
  NoticiaResumoDto,
  SalvarFormularioPublicoEntrada,
  VagaDto,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface ConviteExternoRegistro {
  id: Id;
  email: string;
  nome: string;
  perfilId: Id;
  tokenHash: string;
  expiraEm: Date;
  aceitoEm: Date | null;
  criadoEm: Date;
}

export interface CompartilhamentoExternoRegistro {
  id: Id;
  anexoId: Id;
  titulo: string;
  perfilId: Id | null;
  expiraEm: Date | null;
  maxDownloads: number | null;
  downloads: number;
  ativo: boolean;
  criadoEm: Date;
}

export interface FormularioPublicoRegistro {
  id: Id;
  titulo: string;
  slug: string;
  descricao: string | null;
  campos: CampoFormularioPublicoDto[];
  ativo: boolean;
  expiraEm: Date | null;
  criadoEm: Date;
}

export interface FonteVagasPublicas {
  listarVagasExternas(ctx: ContextoTransacao): Promise<VagaDto[]>;
  registrarCandidaturaPublica(ctx: ContextoTransacao, vagaId: Id, entrada: CandidaturaPublicaEntrada, agora: Date): Promise<{ id: Id }>;
}

export interface FonteNoticiasExternas {
  listarNoticiasExternas(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<NoticiaResumoDto[]>;
}

export interface RepositorioExtranet {
  criarConvite(
    ctx: ContextoTransacao,
    dados: { email: string; nome: string; perfilId: Id; tokenHash: string; expiraEm: Date; convidadoPorId: Id },
  ): Promise<ConviteExternoRegistro>;
  buscarConvitePorTokenHash(ctx: ContextoTransacao, tokenHash: string): Promise<ConviteExternoRegistro | null>;
  aceitarConviteEAtivarUsuario(
    ctx: ContextoTransacao,
    conviteId: Id,
    dadosUsuario: { email: string; nome: string; perfilId: Id; senhaHash: string; agora: Date },
  ): Promise<Id>;
  expirarUsuariosExternosInativos(ctx: ContextoTransacao, limiteInatividade: Date): Promise<number>;

  listarCompartilhamentos(ctx: ContextoTransacao, perfilIds?: readonly Id[]): Promise<CompartilhamentoExternoRegistro[]>;
  buscarCompartilhamento(ctx: ContextoTransacao, id: Id): Promise<CompartilhamentoExternoRegistro | null>;
  criarCompartilhamento(
    ctx: ContextoTransacao,
    criadoPorId: Id,
    tokenHash: string,
    dados: CriarCompartilhamentoExternoEntrada,
  ): Promise<CompartilhamentoExternoRegistro>;
  incrementarDownload(ctx: ContextoTransacao, id: Id): Promise<boolean>;

  listarFormularios(ctx: ContextoTransacao): Promise<FormularioPublicoRegistro[]>;
  buscarFormularioPorSlug(ctx: ContextoTransacao, slug: string): Promise<FormularioPublicoRegistro | null>;
  criarFormulario(ctx: ContextoTransacao, criadoPorId: Id, dados: SalvarFormularioPublicoEntrada): Promise<FormularioPublicoRegistro>;
  registrarRespostaFormulario(
    ctx: ContextoTransacao,
    formularioId: Id,
    respostas: Record<string, unknown>,
    ipHash: string | null,
  ): Promise<Id>;

  /** RN-EXT-04: denúncia não armazena usuário nem IP. */
  criarDenuncia(ctx: ContextoTransacao, protocolo: string, categoria: string, descricao: string, anexoId: Id | null): Promise<DenunciaPublicaDto>;
  buscarDenunciaPorProtocolo(ctx: ContextoTransacao, protocolo: string): Promise<DenunciaPublicaDto | null>;
  listarDenuncias(ctx: ContextoTransacao, query: ListarDenunciasQuery): Promise<ResultadoPaginado<DenunciaGestaoDto>>;
  atualizarDenuncia(ctx: ContextoTransacao, id: Id, dados: AtualizarDenunciaEntrada): Promise<DenunciaGestaoDto | null>;
}

export type ConviteExternoDtoAlias = ConviteExternoDto;
export type CompartilhamentoExternoDtoAlias = CompartilhamentoExternoDto;
export type FormularioPublicoDtoAlias = FormularioPublicoDto;
