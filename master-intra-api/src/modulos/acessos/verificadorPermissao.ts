import {
  AcaoPermissao,
  EscopoPermissao,
  ModuloCodigo,
  PerfilAcessoCodigo,
  type Id,
} from '@master-intra/contratos';
import type { PerfilAtribuido, PermissaoEfetiva } from '../../compartilhado/autorizacao/tipos.js';

/** Recurso protegido de dados pessoais de saúde: nunca liberado por perfil (zero break-glass). */
export const RECURSO_FICHA_MEDICA = 'FICHA_MEDICA';
export const RECURSO_GERAL = 'GERAL';

/** RN-EXT-01: usuário externo não acessa feed, contatos, perfis nem qualquer módulo interno. */
export function ehUsuarioExterno(sujeito: Pick<SujeitoPermissao, 'perfis'>): boolean {
  return sujeito.perfis.some((p) => p.codigo === PerfilAcessoCodigo.EXTERNO);
}

/** Consultas de relacionamento usadas para avaliar escopos EQUIPE/AREA e concessões. */
export interface RelacoesUsuarios {
  /** `alvoId` está abaixo de `gestorId` na cadeia de superiores (recursivo). */
  ehSubordinado(empresaId: Id, gestorId: Id, alvoId: Id): Promise<boolean>;
  mesmoDepartamento(empresaId: Id, usuarioA: Id, usuarioB: Id): Promise<boolean>;
  possuiConcessaoFichaMedica(empresaId: Id, titularId: Id, autorizadoId: Id): Promise<boolean>;
}

export interface SujeitoPermissao {
  usuarioId: Id;
  empresaId: Id;
  perfis: readonly PerfilAtribuido[];
  permissoes: readonly PermissaoEfetiva[];
}

export interface RecursoProtegido {
  /** Recurso da matriz (padrão GERAL). */
  nome?: string;
  /** Titular do objeto; quando ausente avalia-se apenas o acesso ao módulo. */
  donoId?: Id;
}

/**
 * Autorização baseada em `perfil_permissoes` + `usuario_perfis` (ADMIN_MODULO por módulo),
 * com escopos TODOS/EQUIPE/AREA/PROPRIOS (seção 3.3).
 */
export class VerificadorPermissao {
  constructor(private readonly relacoes: RelacoesUsuarios) {}

  /** Avaliação síncrona de acesso ao módulo (sem objeto) — usada pelos guards. */
  podeNoModulo(sujeito: SujeitoPermissao, modulo: ModuloCodigo, acao: AcaoPermissao, recurso = RECURSO_GERAL): boolean {
    if (ehUsuarioExterno(sujeito) && modulo !== ModuloCodigo.EXT) return false;
    if (recurso === RECURSO_FICHA_MEDICA) return false;
    return this.semObjeto(this.candidatas(sujeito, modulo, acao, recurso), acao);
  }

  async pode(
    sujeito: SujeitoPermissao,
    modulo: ModuloCodigo,
    acao: AcaoPermissao,
    recurso: RecursoProtegido = {},
  ): Promise<boolean> {
    if (ehUsuarioExterno(sujeito) && modulo !== ModuloCodigo.EXT) return false;
    const nome = recurso.nome ?? RECURSO_GERAL;
    const { donoId } = recurso;

    if (nome === RECURSO_FICHA_MEDICA) {
      if (donoId === undefined) return false;
      if (donoId === sujeito.usuarioId) return true;
      return this.relacoes.possuiConcessaoFichaMedica(sujeito.empresaId, donoId, sujeito.usuarioId);
    }

    const candidatas = this.candidatas(sujeito, modulo, acao, nome);
    if (candidatas.length === 0) return false;
    if (donoId === undefined) return this.semObjeto(candidatas, acao);

    for (const escopo of new Set(candidatas.map((p) => p.escopo))) {
      if (await this.escopoCobre(sujeito, escopo, donoId)) return true;
    }
    return false;
  }

  /** Sem objeto, permissões de "próprios" só liberam pedidos de ação PROPRIOS (evita escalar G/V). */
  private semObjeto(candidatas: readonly PermissaoEfetiva[], acao: AcaoPermissao): boolean {
    return candidatas.some((p) => p.escopo !== EscopoPermissao.PROPRIOS || acao === AcaoPermissao.PROPRIOS);
  }

  private candidatas(
    sujeito: SujeitoPermissao,
    modulo: ModuloCodigo,
    acao: AcaoPermissao,
    recurso: string,
  ): PermissaoEfetiva[] {
    const sinteticas: PermissaoEfetiva[] = sujeito.perfis
      .filter((p) => p.codigo === PerfilAcessoCodigo.ADMIN_MODULO && p.modulo === modulo)
      .map(() => ({ modulo, recurso, acao: AcaoPermissao.GERENCIAR, escopo: EscopoPermissao.TODOS }));

    return [...sujeito.permissoes, ...sinteticas].filter(
      (p) =>
        p.modulo === modulo &&
        p.recurso === recurso &&
        (p.acao === acao ||
          p.acao === AcaoPermissao.GERENCIAR ||
          p.acao === AcaoPermissao.PROPRIOS ||
          acao === AcaoPermissao.PROPRIOS),
    ).map((p) =>
      // Permissão "P" (próprios) vale apenas para o próprio titular, qualquer que seja a ação pedida.
      p.acao === AcaoPermissao.PROPRIOS ? { ...p, escopo: EscopoPermissao.PROPRIOS } : p,
    );
  }

  private async escopoCobre(sujeito: SujeitoPermissao, escopo: EscopoPermissao, donoId: Id): Promise<boolean> {
    if (escopo === EscopoPermissao.TODOS) return true;
    if (donoId === sujeito.usuarioId) return true;
    if (escopo === EscopoPermissao.EQUIPE) return this.relacoes.ehSubordinado(sujeito.empresaId, sujeito.usuarioId, donoId);
    if (escopo === EscopoPermissao.AREA) return this.relacoes.mesmoDepartamento(sujeito.empresaId, sujeito.usuarioId, donoId);
    return false;
  }
}
