import type { AcaoPermissao, EscopoPermissao, Id, ModuloCodigo } from '@master-intra/contratos';
import { PerfilAcessoCodigo } from '@master-intra/contratos';

export interface PermissaoEfetiva {
  modulo: ModuloCodigo;
  recurso: string;
  acao: AcaoPermissao;
  escopo: EscopoPermissao;
}

export interface PerfilAtribuido {
  perfilId: Id;
  codigo: string;
  nome: string;
  /** Preenchido apenas para ADMIN_MODULO (módulo administrado). */
  modulo: ModuloCodigo | null;
}

/** Ator autenticado: contexto SEMPRE derivado do token validado, nunca de entrada do cliente. */
export interface UsuarioAutenticado {
  usuarioId: Id;
  empresaId: Id;
  sessaoId: Id;
  perfis: PerfilAtribuido[];
  permissoes: PermissaoEfetiva[];
  exigeTrocaSenha: boolean;
}

/** Metadados da requisição úteis para auditoria. */
export interface MetadadosRequisicao {
  idRequisicao: string;
  ipHash: string | null;
  /** Presente quando a requisição veio da API de integração. */
  credencialApiId?: Id;
}

export function ehAdministrador(perfis: readonly Pick<PerfilAtribuido, 'codigo'>[]): boolean {
  return perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_GERAL || p.codigo === PerfilAcessoCodigo.ADMIN_MODULO);
}

export function ehAdminGeral(perfis: readonly Pick<PerfilAtribuido, 'codigo'>[]): boolean {
  return perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_GERAL);
}
