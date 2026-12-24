import type { Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { RepositorioAvisos, VistoRegistro } from './ports.js';

const tx = obterClienteTransacao;

export class RepositorioAvisosPrisma implements RepositorioAvisos {
  async marcarVisto(ctx: ContextoTransacao, avisoId: Id, usuarioId: Id, quando: Date): Promise<Date> {
    const v = await tx(ctx).avisoVisto.upsert({
      where: { empresa_id_conteudo_id_usuario_id: { empresa_id: ctx.empresaId, conteudo_id: avisoId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: avisoId, usuario_id: usuarioId, visto_em: quando },
      update: {},
      select: { visto_em: true },
    });
    return v.visto_em;
  }

  async vistosDoUsuario(ctx: ContextoTransacao, avisoIds: readonly Id[], usuarioId: Id): Promise<Map<Id, Date>> {
    if (avisoIds.length === 0) return new Map();
    const linhas = await tx(ctx).avisoVisto.findMany({ where: { conteudo_id: { in: [...avisoIds] }, usuario_id: usuarioId } });
    return new Map(linhas.map((l) => [l.conteudo_id, l.visto_em]));
  }

  async vistos(ctx: ContextoTransacao, avisoId: Id): Promise<VistoRegistro[]> {
    const linhas = await tx(ctx).avisoVisto.findMany({
      where: { conteudo_id: avisoId },
      include: { usuario: { select: { nome: true } } },
      orderBy: { visto_em: 'asc' },
    });
    return linhas.map((l) => ({ usuarioId: l.usuario_id, nome: l.usuario.nome, vistoEm: l.visto_em }));
  }

  async nomes(ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<Map<Id, string>> {
    if (usuarioIds.length === 0) return new Map();
    const linhas = await tx(ctx).usuario.findMany({ where: { id: { in: [...usuarioIds] } }, select: { id: true, nome: true } });
    return new Map(linhas.map((l) => [l.id, l.nome]));
  }
}
