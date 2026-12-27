import { AcaoPermissao, EscopoPermissao, PerfilAcessoCodigo, type Id, type ModuloCodigo, type ReferenciaDto } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../autorizacao/tipos.js';
import type { ContextoTransacao } from '../ports/index.js';

/** Colaborador interno ativo (sem externos, desligados ou anonimizados). */
export interface PessoaAtiva {
  id: Id;
  nome: string;
  unidade: ReferenciaDto | null;
  departamento: ReferenciaDto | null;
  cargo: ReferenciaDto | null;
  superiorId: Id | null;
  /** AAAA-MM-DD */
  admissao: string | null;
  avatarChave: string | null;
  /** Preferência de privacidade do titular; verdadeira quando nunca definida. */
  exibirTempoCasa: boolean;
}

/** Port: pessoas ativas da empresa, usado por documentos, campanhas e indicadores. */
export interface DiretorioPessoas {
  ativas(ctx: ContextoTransacao, ids?: readonly Id[]): Promise<PessoaAtiva[]>;
}

/** Cadeia completa de subordinados (sem o gestor); tolera ciclos. */
export function equipeDe(pessoas: readonly Pick<PessoaAtiva, 'id' | 'superiorId'>[], gestorId: Id): Set<Id> {
  const diretos = new Map<Id, Id[]>();
  for (const p of pessoas) if (p.superiorId !== null) diretos.set(p.superiorId, [...(diretos.get(p.superiorId) ?? []), p.id]);
  const equipe = new Set<Id>();
  const fila = [...(diretos.get(gestorId) ?? [])];
  for (let id = fila.shift(); id !== undefined; id = fila.shift()) {
    if (id === gestorId || equipe.has(id)) continue;
    equipe.add(id);
    fila.push(...(diretos.get(id) ?? []));
  }
  return equipe;
}

/** Vê toda a empresa no módulo: permissão com escopo TODOS ou administrador do módulo. */
export function alcancaEmpresa(ator: UsuarioAutenticado, modulo: ModuloCodigo): boolean {
  return (
    ator.permissoes.some(
      (p) => p.modulo === modulo && p.escopo === EscopoPermissao.TODOS && (p.acao === AcaoPermissao.VISUALIZAR || p.acao === AcaoPermissao.GERENCIAR),
    ) || ator.perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_MODULO && p.modulo === modulo)
  );
}
