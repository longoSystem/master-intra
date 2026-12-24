import type { Id, ModuloCodigo, PermissaoCatalogoDto } from '@master-intra/contratos';
import type { PerfilAtribuido, PermissaoEfetiva } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { FiltroListagem, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface AutorizacaoUsuario {
  perfis: PerfilAtribuido[];
  permissoes: PermissaoEfetiva[];
}

export interface PerfilRegistro {
  id: Id;
  codigo: string;
  nome: string;
  descricao: string | null;
  sistema: boolean;
  excluidoEm: Date | null;
  permissoes: string[];
}

export interface AtribuicaoRegistro {
  id: Id;
  usuarioId: Id;
  perfilId: Id;
  codigo: string;
  nome: string;
  modulo: ModuloCodigo | null;
}

export type ColunaOrdenacaoPerfil = 'nome' | 'codigo' | 'criado_em';

export interface RepositorioAcessos {
  carregarAutorizacao(contexto: ContextoTransacao, usuarioId: Id): Promise<AutorizacaoUsuario>;
  listarCatalogo(contexto: ContextoTransacao): Promise<PermissaoCatalogoDto[]>;
  listarPerfis(contexto: ContextoTransacao, filtro: FiltroListagem<ColunaOrdenacaoPerfil>): Promise<PaginaRegistros<PerfilRegistro>>;
  buscarPerfil(contexto: ContextoTransacao, id: Id): Promise<PerfilRegistro | null>;
  criarPerfil(
    contexto: ContextoTransacao,
    dados: { codigo: string; nome: string; descricao: string | null },
    permissoes: readonly string[],
  ): Promise<PerfilRegistro>;
  atualizarPerfil(
    contexto: ContextoTransacao,
    id: Id,
    dados: { nome?: string; descricao?: string | null },
    permissoes: readonly string[] | undefined,
  ): Promise<PerfilRegistro>;
  definirExclusaoPerfil(contexto: ContextoTransacao, id: Id, excluidoEm: Date | null): Promise<void>;
  contarUsuariosAtivosComPerfil(contexto: ContextoTransacao, perfilId: Id): Promise<number>;
  usuarioExiste(contexto: ContextoTransacao, usuarioId: Id): Promise<boolean>;
  listarAtribuicoes(contexto: ContextoTransacao, usuarioId: Id): Promise<AtribuicaoRegistro[]>;
  atribuirPerfil(contexto: ContextoTransacao, usuarioId: Id, perfilId: Id, modulo: ModuloCodigo | null): Promise<AtribuicaoRegistro>;
  removerAtribuicao(contexto: ContextoTransacao, atribuicaoId: Id): Promise<void>;
  /** Usuários ativos com ADMIN_GERAL, opcionalmente ignorando um usuário (RN-ADM-01). */
  contarAdminsGeraisAtivos(contexto: ContextoTransacao, ignorarUsuarioId?: Id): Promise<number>;
}
