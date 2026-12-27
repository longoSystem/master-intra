import type { CriterioSignatario, FormatoDocumento, Id, ListarDocumentosQuery, ReferenciaDto, StatusPublicacao } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface Signatario {
  criterio: CriterioSignatario;
  departamentoId: Id | null;
  cargoId: Id | null;
}

export interface DadosDocumento {
  titulo: string;
  descricao: string | null;
  categoriaId: Id | null;
  responsavelId: Id;
  avisoObrigatorio: boolean;
  prazoDias: number | null;
  signatarios: readonly Signatario[];
}

export interface NovaVersao {
  numero: number;
  formato: FormatoDocumento;
  corpoHtml: string | null;
  anexoId: Id | null;
  hash: string;
  criadoPorId: Id;
  publicadaEm: Date | null;
}

export interface VersaoRegistro extends Omit<NovaVersao, 'criadoPorId'> {
  id: Id;
}

export interface DocumentoRegistro extends Omit<DadosDocumento, 'categoriaId' | 'responsavelId'> {
  id: Id;
  categoria: ReferenciaDto | null;
  responsavel: ReferenciaDto;
  status: StatusPublicacao;
  publicadoEm: Date | null;
  /** Versão vigente (`versao_atual`). */
  versao: VersaoRegistro;
}

export interface NovaAssinatura {
  documentoId: Id;
  versaoId: Id;
  usuarioId: Id;
  assinadaEm: Date;
  ipHash: string;
  hashDocumento: string;
  codigoVerificacao: string;
}

export interface AssinaturaRegistro extends Omit<NovaAssinatura, 'documentoId' | 'usuarioId' | 'ipHash'> {
  documento: ReferenciaDto;
  versaoNumero: number;
  signatario: ReferenciaDto;
  desatualizada: boolean;
}

export type OrdemDocumentos = 'titulo' | 'publicado_em' | 'criado_em';
export interface FiltroDocumentos extends Omit<ListarDocumentosQuery, 'ordenar_por'> {
  ordenarPor: OrdemDocumentos;
  direcao: Direcao;
}

export interface RepositorioDocumentos {
  criar(ctx: ContextoTransacao, dados: DadosDocumento, versao: NovaVersao): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosDocumento): Promise<void>;
  /** Bloqueia a linha até o fim da transação: serializa nova versão × assinatura. */
  bloquear(ctx: ContextoTransacao, id: Id): Promise<void>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<DocumentoRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroDocumentos): Promise<PaginaRegistros<DocumentoRegistro>>;
  /** Documentos publicados e não excluídos. */
  publicados(ctx: ContextoTransacao): Promise<DocumentoRegistro[]>;
  versoes(ctx: ContextoTransacao, documentoId: Id): Promise<VersaoRegistro[]>;
  /** Acrescenta a versão e a torna vigente. */
  novaVersao(ctx: ContextoTransacao, documentoId: Id, versao: NovaVersao): Promise<void>;
  /** Publica o documento e a versão vigente. */
  publicar(ctx: ContextoTransacao, documentoId: Id, versaoId: Id, em: Date): Promise<void>;
  arquivar(ctx: ContextoTransacao, id: Id): Promise<void>;
  excluir(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  registrarAbertura(ctx: ContextoTransacao, versaoId: Id, usuarioId: Id): Promise<void>;
  /** Versões, dentre as informadas, que o usuário já abriu. */
  abertas(ctx: ContextoTransacao, usuarioId: Id, versoesIds: readonly Id[]): Promise<Set<Id>>;
  /** `false` quando o usuário já assinou a versão. */
  assinar(ctx: ContextoTransacao, assinatura: NovaAssinatura): Promise<boolean>;
  /** Da mais recente para a mais antiga. */
  assinaturas(ctx: ContextoTransacao, filtro: { documentosIds?: readonly Id[]; usuarioId?: Id }): Promise<AssinaturaRegistro[]>;
  assinaturaPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<AssinaturaRegistro | null>;
  /** RN-DOC-01: marca as assinaturas de versões anteriores. */
  desatualizarAssinaturas(ctx: ContextoTransacao, documentoId: Id, versaoVigenteId: Id, em: Date): Promise<number>;
}
