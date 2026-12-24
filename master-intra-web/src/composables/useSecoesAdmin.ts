import type { AcaoPermissao, ModuloCodigo } from '@master-intra/contratos';

export type SecaoAdmin = 'usuarios' | 'perfis' | 'menu' | 'identidade' | 'seguranca' | 'auditoria' | 'comunicacao' | 'armazenamento';

/** Permissão exigida por seção (espelha os preHandlers da API: usuários = ADM VISUALIZAR; demais = ADM GERENCIAR). */
export const PERMISSAO_SECAO: Readonly<Record<SecaoAdmin, { modulo: ModuloCodigo; acao: AcaoPermissao }>> = {
  usuarios: { modulo: 'ADM', acao: 'VISUALIZAR' },
  perfis: { modulo: 'ADM', acao: 'GERENCIAR' },
  menu: { modulo: 'ADM', acao: 'GERENCIAR' },
  identidade: { modulo: 'ADM', acao: 'GERENCIAR' },
  seguranca: { modulo: 'ADM', acao: 'GERENCIAR' },
  auditoria: { modulo: 'ADM', acao: 'GERENCIAR' },
  comunicacao: { modulo: 'ADM', acao: 'GERENCIAR' },
  armazenamento: { modulo: 'ADM', acao: 'GERENCIAR' },
};

export const ORDEM_SECOES: readonly SecaoAdmin[] = ['usuarios', 'perfis', 'menu', 'identidade', 'seguranca', 'auditoria', 'comunicacao', 'armazenamento'];

export type VerificadorPermissao = (modulo: ModuloCodigo, acao?: AcaoPermissao) => boolean;

/** Seções que o usuário pode abrir; GERENCIAR também libera o que exige VISUALIZAR. */
export function secoesPermitidas(pode: VerificadorPermissao): SecaoAdmin[] {
  return ORDEM_SECOES.filter((s) => {
    const p = PERMISSAO_SECAO[s];
    return pode(p.modulo, p.acao) || (p.acao === 'VISUALIZAR' && pode(p.modulo, 'GERENCIAR'));
  });
}

export function ehSecaoAdmin(valor: unknown): valor is SecaoAdmin {
  return typeof valor === 'string' && (ORDEM_SECOES as readonly string[]).includes(valor);
}
