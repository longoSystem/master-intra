import type { CategoriaArquivo, DownloadArquivoDto, Id, PaginacaoEntrada, PermissaoArquivoDto, ReferenciaDto, TipoItemLixeira } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { AnexoInterno } from '../comum/ports.js';

export interface PastaRegistro {
  id: Id;
  nome: string;
  pastaPaiId: Id | null;
  criadoPor: ReferenciaDto;
  herda: boolean;
  permissoes: PermissaoArquivoDto[];
  criadoEm: Date;
}

export interface VersaoRegistro {
  id: Id;
  numero: number;
  enviadoPor: ReferenciaDto;
  restauradaDe: number | null;
  criadoEm: Date;
  anexo: AnexoInterno;
}

export interface ArquivoRegistro {
  id: Id;
  nome: string;
  pastaId: Id;
  criadoPor: ReferenciaDto;
  herda: boolean;
  permissoes: PermissaoArquivoDto[];
  versao: VersaoRegistro;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Quem lê: criador do arquivo, pasta visível (herança) ou permissão própria do arquivo. */
export interface LeitorArquivos {
  perfil: PerfilVisibilidade;
  pastasVisiveis: readonly Id[];
}

export type ColunaArquivo = 'nome' | 'criado_em' | 'atualizado_em' | 'tamanho_bytes';

export interface FiltroArquivos {
  /** `null` = gestão do módulo (sem filtro). */
  leitor: LeitorArquivos | null;
  pastaId?: Id | undefined;
  /** Só arquivos fora destas pastas (itens compartilhados na raiz). */
  foraDasPastas?: readonly Id[] | undefined;
  busca?: string | undefined;
  tipo?: CategoriaArquivo | undefined;
  autorId?: Id | undefined;
  criadoDe?: Date | undefined;
  /** Exclusivo. */
  criadoAntesDe?: Date | undefined;
}

export interface NovaVersao {
  numero: number;
  anexoId: Id;
  enviadoPorId: Id;
  restauradaDe: number | null;
  texto: string | null;
}

export interface ItemLixeiraRegistro {
  id: Id;
  tipo: TipoItemLixeira;
  itemId: Id;
  nome: string;
  /** Pasta acima (pasta) ou pasta do arquivo. */
  pastaId: Id | null;
  excluidoPor: ReferenciaDto;
  excluidoEm: Date;
  expurgarEm: Date;
}

export interface LinkRegistro {
  id: Id;
  arquivoId: Id;
  versaoNumero: number;
  usuarioId: Id;
  expiraEm: Date;
  revogadoEm: Date | null;
}

export interface RepositorioArquivos {
  /** Todas as pastas não excluídas, com as permissões próprias. */
  pastas(ctx: ContextoTransacao): Promise<PastaRegistro[]>;
  criarPasta(ctx: ContextoTransacao, d: { nome: string; pastaPaiId: Id | null; criadoPorId: Id }): Promise<Id>;
  atualizarPasta(ctx: ContextoTransacao, id: Id, d: { nome: string; pastaPaiId: Id | null }): Promise<void>;
  permissoesPasta(ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void>;

  /** `pagina` nula = todos. */
  listar(ctx: ContextoTransacao, f: FiltroArquivos, ordem: { coluna: ColunaArquivo; direcao: Direcao }, pagina: PaginacaoEntrada | null): Promise<PaginaRegistros<ArquivoRegistro>>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<ArquivoRegistro | null>;
  /** Comparação sem diferenciar maiúsculas. */
  buscarPorNome(ctx: ContextoTransacao, pastaId: Id, nome: string): Promise<ArquivoRegistro | null>;
  criar(ctx: ContextoTransacao, d: { nome: string; pastaId: Id; criadoPorId: Id; anexoId: Id; texto: string | null }): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, d: { nome: string; pastaId: Id }): Promise<void>;
  permissoesArquivo(ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void>;
  /** Falso quando outra pessoa criou a mesma versão antes. */
  novaVersao(ctx: ContextoTransacao, id: Id, v: NovaVersao): Promise<boolean>;
  /** Da mais nova para a mais antiga. */
  versoes(ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro[]>;
  beneficiariosExistem(ctx: ContextoTransacao, permissoes: readonly PermissaoArquivoDto[]): Promise<boolean>;

  registrarDownload(ctx: ContextoTransacao, arquivoId: Id, versaoId: Id, usuarioId: Id): Promise<void>;
  downloads(ctx: ContextoTransacao, arquivoId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<DownloadArquivoDto>>;
  criarLink(ctx: ContextoTransacao, d: { arquivoId: Id; versaoId: Id; usuarioId: Id; tokenHash: string; expiraEm: Date }): Promise<void>;
  buscarLink(ctx: ContextoTransacao, tokenHash: string): Promise<LinkRegistro | null>;
  marcarLinkUsado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  /** Marca as pastas e os arquivos ainda não excluídos que estão nelas. */
  excluirPastas(ctx: ContextoTransacao, ids: readonly Id[], quando: Date): Promise<void>;
  excluirArquivo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  criarItemLixeira(ctx: ContextoTransacao, d: { tipo: TipoItemLixeira; itemId: Id; excluidoPorId: Id; expurgarEm: Date }): Promise<void>;
  /** Não restaurados; `excluidoPorId` nulo = todos. */
  lixeira(ctx: ContextoTransacao, excluidoPorId: Id | null, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ItemLixeiraRegistro>>;
  buscarItemLixeira(ctx: ContextoTransacao, id: Id): Promise<ItemLixeiraRegistro | null>;
  /** Restaura o item e, na pasta, o que foi excluído junto com ela. */
  restaurar(ctx: ContextoTransacao, item: ItemLixeiraRegistro, quando: Date): Promise<void>;
  aExpurgar(ctx: ContextoTransacao, agora: Date, limite: number): Promise<ItemLixeiraRegistro[]>;
  /**
   * Tira o item da lixeira, apaga o texto extraído e devolve os anexos (sem repetição) a remover.
   * O registro do arquivo permanece: sustenta o histórico de downloads (RF-ARQ-07).
   */
  expurgar(ctx: ContextoTransacao, item: ItemLixeiraRegistro): Promise<{ id: Id; chave: string }[]>;
}
