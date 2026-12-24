import type {
  AnexoDto,
  CategoriaDto,
  ComentarioDto,
  Id,
  ModuloCodigo,
  RascunhoDto,
  RegraVisibilidade,
  ResultadoBuscaDto,
  ResumoReacoesDto,
  SalvarCategoriaEntrada,
  SalvarRascunhoEntrada,
  StatusAntivirus,
  StatusPublicacao,
  TipoConteudo,
  TipoReacao,
  VisualizacaoDto,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';

export interface Pagina {
  pagina: number;
  por_pagina: number;
}

/** Dados mínimos de um conteúdo para decidir acesso (visibilidade + publicação). */
export interface ConteudoAcesso {
  id: Id;
  tipo: TipoConteudo;
  autorId: Id;
  titulo: string;
  status: StatusPublicacao;
  publicadoEm: Date | null;
  expiraEm: Date | null;
  arquivadoEm: Date | null;
  regra: RegraVisibilidade;
}

/** Port de leitura de conteúdos usado por comum, anexos, notificações e contadores. */
export interface FonteConteudos {
  /** Conteúdo não excluído (com regras de visibilidade) ou `null`. */
  buscarConteudo(ctx: ContextoTransacao, id: Id): Promise<ConteudoAcesso | null>;
}

export interface FiltroBusca extends Pagina {
  termo: string;
  /** Tipos cujo módulo o usuário pode visualizar. */
  tipos: readonly TipoConteudo[];
  /** Tipos cujo módulo o usuário gerencia (ignora publicação/visibilidade). */
  tiposGerenciados: readonly TipoConteudo[];
  agora: Date;
}

export interface ComentarioAcesso {
  id: Id;
  conteudoId: Id;
  autorId: Id;
}

export interface NovoComentario {
  conteudoId: Id;
  autorId: Id;
  comentarioPaiId: Id | null;
  texto: string;
}

export interface NovoAnexo {
  recursoTipo: TipoConteudo | null;
  recursoId: Id | null;
  enviadoPorId: Id;
  nomeOriginal: string;
  mimeReal: string;
  tamanhoBytes: number;
  sha256: string;
  chave: string;
  statusAntivirus: StatusAntivirus;
}

export interface AnexoInterno extends AnexoDto {
  enviadoPorId: Id;
  chave: string;
}

export interface RepositorioComum extends FonteConteudos {
  // Busca global (FTS + visibilidade)
  buscar(ctx: ContextoTransacao, perfil: PerfilVisibilidade, filtro: FiltroBusca): Promise<PaginaRegistros<ResultadoBuscaDto>>;

  // Comentários
  listarComentarios(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<ComentarioDto>>;
  buscarComentario(ctx: ContextoTransacao, id: Id): Promise<ComentarioAcesso | null>;
  criarComentario(ctx: ContextoTransacao, dados: NovoComentario): Promise<ComentarioDto>;
  excluirComentario(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Reações
  reagir(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id, tipo: TipoReacao): Promise<void>;
  removerReacao(ctx: ContextoTransacao, usuarioId: Id, alvoTipo: TipoConteudo, alvoId: Id): Promise<void>;
  resumoReacoes(ctx: ContextoTransacao, alvoTipo: TipoConteudo, alvoId: Id, usuarioId: Id): Promise<ResumoReacoesDto>;

  // Visualizações ("quem viu")
  registrarVisualizacao(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, quando: Date): Promise<void>;
  listarVisualizacoes(ctx: ContextoTransacao, conteudoId: Id, pagina: Pagina): Promise<PaginaRegistros<VisualizacaoDto>>;

  // Arquivamento e exclusão
  definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void>;
  excluirConteudo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Categorias
  listarCategorias(ctx: ContextoTransacao, modulo: ModuloCodigo): Promise<CategoriaDto[]>;
  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaDto | null>;
  criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaEntrada): Promise<CategoriaDto>;
  atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaEntrada): Promise<CategoriaDto>;
  excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Rascunhos (sempre do próprio usuário)
  listarRascunhos(
    ctx: ContextoTransacao,
    usuarioId: Id,
    filtro: { modulo?: ModuloCodigo | undefined; recurso_tipo?: string | undefined; recurso_id?: Id | undefined },
  ): Promise<RascunhoDto[]>;
  salvarRascunho(ctx: ContextoTransacao, usuarioId: Id, dados: SalvarRascunhoEntrada): Promise<RascunhoDto>;
  excluirRascunho(ctx: ContextoTransacao, usuarioId: Id, id: Id): Promise<boolean>;

  // Anexos
  criarAnexo(ctx: ContextoTransacao, dados: NovoAnexo): Promise<AnexoInterno>;
  buscarAnexo(ctx: ContextoTransacao, id: Id): Promise<AnexoInterno | null>;
  definirStatusAntivirus(ctx: ContextoTransacao, id: Id, status: StatusAntivirus): Promise<void>;
  excluirAnexo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
}
