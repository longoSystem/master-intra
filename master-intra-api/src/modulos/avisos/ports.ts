import type { Id } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

export interface VistoRegistro {
  usuarioId: Id;
  nome: string;
  vistoEm: Date;
}

/** Ciência de avisos (RF-AVI): o "visto" só é gravado por ação explícita do usuário. */
export interface RepositorioAvisos {
  /** Idempotente: mantém a data do primeiro visto. */
  marcarVisto(ctx: ContextoTransacao, avisoId: Id, usuarioId: Id, quando: Date): Promise<Date>;
  vistosDoUsuario(ctx: ContextoTransacao, avisoIds: readonly Id[], usuarioId: Id): Promise<Map<Id, Date>>;
  vistos(ctx: ContextoTransacao, avisoId: Id): Promise<VistoRegistro[]>;
  nomes(ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<Map<Id, string>>;
}
