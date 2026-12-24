import type { Id, RegraVisibilidade, TipoSoftware } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

export interface CategoriaSoftwareRegistro {
  id: Id;
  nome: string;
  icone: string | null;
  ordem: number;
}

export interface DadosCategoriaSoftware {
  nome: string;
  icone: string | null;
  ordem: number;
}

export interface DadosSoftware {
  tipo: TipoSoftware;
  nome: string;
  url: string;
  descricao: string | null;
  icone: string | null;
  categoriaId: Id | null;
  regra: RegraVisibilidade;
}

export interface SoftwareRegistro extends DadosSoftware {
  id: Id;
  categoria: { id: Id; nome: string } | null;
  acessos: number;
  linkOk: boolean | null;
  linkVerificadoEm: Date | null;
}

export interface ResultadoVerificacaoLink {
  ok: boolean;
  status: number | null;
}

/** Catálogo de softwares e links úteis (RF-SOF-01..08). Visibilidade filtrada no serviço (RN-GER-02). */
export interface RepositorioSoftwares {
  categorias(ctx: ContextoTransacao): Promise<CategoriaSoftwareRegistro[]>;
  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaSoftwareRegistro | null>;
  criarCategoria(ctx: ContextoTransacao, dados: DadosCategoriaSoftware): Promise<Id>;
  atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: DadosCategoriaSoftware): Promise<void>;
  /** `false` quando ainda há softwares ativos na categoria. */
  excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean>;
  todos(ctx: ContextoTransacao): Promise<SoftwareRegistro[]>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<SoftwareRegistro | null>;
  criar(ctx: ContextoTransacao, dados: DadosSoftware): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosSoftware): Promise<void>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  favoritos(ctx: ContextoTransacao, usuarioId: Id): Promise<Id[]>;
  favoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void>;
  desfavoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void>;
  /** Incrementa e devolve o total de acessos. */
  registrarAcesso(ctx: ContextoTransacao, id: Id): Promise<number>;
  /** Itens nunca verificados ou verificados antes de `antesDe` (lote limitado). */
  paraVerificar(ctx: ContextoTransacao, antesDe: Date, limite: number): Promise<{ id: Id; nome: string; url: string }[]>;
  registrarVerificacao(ctx: ContextoTransacao, id: Id, resultado: ResultadoVerificacaoLink, quando: Date): Promise<void>;
  /** Usuários ativos com SOF GERENCIAR (destinatários do alerta de link quebrado). */
  gestores(ctx: ContextoTransacao): Promise<Id[]>;
}

/** Port da verificação HTTP de links (RF-SOF-07) — implementação real com timeout curto e sem seguir redirects. */
export interface VerificadorLinks {
  verificar(url: string): Promise<ResultadoVerificacaoLink>;
}
