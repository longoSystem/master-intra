import type { ModuloCodigo } from '@master-intra/contratos';

/** Descritor de um módulo do monólito modular (seção 4.2). */
export interface DescritorModulo {
  /** Nome da pasta em `src/modulos/`. */
  readonly pasta: string;
  /** Sigla do catálogo (seção 2.2). */
  readonly codigo: ModuloCodigo;
  /** Prefixo HTTP relativo a /api/v1 (sem extensão). */
  readonly prefixo: string;
}
