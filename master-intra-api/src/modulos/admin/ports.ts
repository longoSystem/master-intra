import type {
  ArmazenamentoModuloDto,
  LogAuditoriaDto,
  ModuloMenuAdminDto,
  SalvarIdentidadeEntrada,
  SalvarMenuEntrada,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface IdentidadeGravada extends SalvarIdentidadeEntrada {
  logoChave: string | null;
}

export interface FiltroAuditoria {
  atorId?: number;
  acao?: string;
  entidade?: string;
  de?: Date;
  ate?: Date;
}

export const COLUNAS_ORDENACAO_AUDITORIA = ['ocorrido_em', 'acao', 'entidade'] as const;
export type ColunaOrdenacaoAuditoria = (typeof COLUNAS_ORDENACAO_AUDITORIA)[number];

/** Port da administração da empresa (RF-ADM-01..08). */
export interface RepositorioAdmin {
  listarMenu(ctx: ContextoTransacao): Promise<ModuloMenuAdminDto[]>;
  salvarMenu(ctx: ContextoTransacao, modulos: SalvarMenuEntrada['modulos']): Promise<void>;
  identidade(ctx: ContextoTransacao): Promise<IdentidadeGravada | null>;
  salvarIdentidade(ctx: ContextoTransacao, dados: SalvarIdentidadeEntrada): Promise<void>;
  /** Define a chave do logotipo e devolve a anterior. */
  definirLogo(ctx: ContextoTransacao, chave: string | null): Promise<string | null>;
  armazenamentoPorModulo(ctx: ContextoTransacao): Promise<ArmazenamentoModuloDto[]>;
  listarAuditoria(
    ctx: ContextoTransacao,
    filtro: FiltroAuditoria & { pagina: number; por_pagina: number; ordenarPor: ColunaOrdenacaoAuditoria; direcao: 'asc' | 'desc' },
  ): Promise<PaginaRegistros<LogAuditoriaDto>>;
  auditoriaParaExportar(ctx: ContextoTransacao, filtro: FiltroAuditoria, limite: number): Promise<LogAuditoriaDto[]>;
}
