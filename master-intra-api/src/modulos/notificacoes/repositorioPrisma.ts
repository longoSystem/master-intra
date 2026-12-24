import type { Prisma } from '@prisma/client';
import { SituacaoUsuario, type Id, type ModuloCodigo, type NotificacaoDto } from '@master-intra/contratos';
import { executarComoUsuario, obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { ContatoEmail, FiltroNotificacoes, NovaNotificacao, PreferenciaGravada, RepositorioNotificacoes } from './ports.js';

const tx = obterClienteTransacao;

type NotificacaoRow = Prisma.NotificacaoGetPayload<object>;
function notificacao(n: NotificacaoRow): NotificacaoDto {
  return {
    id: n.id,
    modulo: n.modulo,
    tipo: n.tipo,
    titulo: n.titulo,
    texto: n.texto,
    link: n.link,
    quantidade: n.quantidade,
    lida: n.lida_em !== null,
    lida_em: n.lida_em?.toISOString() ?? null,
    criado_em: n.criado_em.toISOString(),
    atualizado_em: n.atualizado_em.toISOString(),
  };
}

export class RepositorioNotificacoesPrisma implements RepositorioNotificacoes {
  async listar(ctx: ContextoTransacao, usuarioId: Id, filtro: FiltroNotificacoes): Promise<PaginaRegistros<NotificacaoDto>> {
    const where: Prisma.NotificacaoWhereInput = {
      usuario_id: usuarioId,
      ...(filtro.modulo ? { modulo: filtro.modulo } : {}),
      ...(filtro.naoLidas ? { lida_em: null } : {}),
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).notificacao.count({ where }),
      tx(ctx).notificacao.findMany({
        where,
        orderBy: [{ atualizado_em: 'desc' }, { id: 'desc' }],
        skip: deslocamento(filtro),
        take: filtro.por_pagina,
      }),
    ]);
    return { total, itens: linhas.map(notificacao) };
  }

  contarNaoLidas(ctx: ContextoTransacao, usuarioId: Id, modulo?: ModuloCodigo): Promise<number> {
    return tx(ctx).notificacao.count({ where: { usuario_id: usuarioId, lida_em: null, ...(modulo ? { modulo } : {}) } });
  }

  async marcarLida(ctx: ContextoTransacao, usuarioId: Id, id: Id, quando: Date): Promise<boolean> {
    const existe = await tx(ctx).notificacao.findFirst({ where: { id, usuario_id: usuarioId }, select: { lida_em: true } });
    if (!existe) return false;
    if (existe.lida_em === null) await tx(ctx).notificacao.updateMany({ where: { id, usuario_id: usuarioId }, data: { lida_em: quando } });
    return true;
  }

  async marcarTodas(ctx: ContextoTransacao, usuarioId: Id, modulo: ModuloCodigo | undefined, quando: Date): Promise<number> {
    const r = await tx(ctx).notificacao.updateMany({
      where: { usuario_id: usuarioId, lida_em: null, ...(modulo ? { modulo } : {}) },
      data: { lida_em: quando },
    });
    return r.count;
  }

  async listarPreferencias(ctx: ContextoTransacao, usuarioIds: readonly Id[], modulo?: ModuloCodigo): Promise<PreferenciaGravada[]> {
    const linhas = await tx(ctx).preferenciaNotificacao.findMany({
      where: { ...(usuarioIds.length > 0 ? { usuario_id: { in: [...usuarioIds] } } : {}), ...(modulo ? { modulo } : {}) },
      select: { usuario_id: true, modulo: true, canal: true, ativo: true },
    });
    return linhas.map((p) => ({ usuarioId: p.usuario_id, modulo: p.modulo, canal: p.canal, ativo: p.ativo }));
  }

  async salvarPreferencias(ctx: ContextoTransacao, usuarioId: Id, itens: readonly Omit<PreferenciaGravada, 'usuarioId'>[]): Promise<void> {
    for (const p of itens) {
      await tx(ctx).preferenciaNotificacao.upsert({
        where: {
          empresa_id_usuario_id_modulo_canal: { empresa_id: ctx.empresaId, usuario_id: usuarioId, modulo: p.modulo, canal: p.canal },
        },
        create: { empresa_id: ctx.empresaId, usuario_id: usuarioId, modulo: p.modulo, canal: p.canal, ativo: p.ativo },
        update: { ativo: p.ativo },
      });
    }
  }

  async contatosEmail(ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<ContatoEmail[]> {
    if (usuarioIds.length === 0) return [];
    const linhas = await tx(ctx).usuario.findMany({
      where: {
        id: { in: [...usuarioIds] },
        situacao: { in: [SituacaoUsuario.ATIVO, SituacaoUsuario.PRIMEIRO_ACESSO] },
        anonimizado_em: null,
        desligado_em: null,
      },
      select: { id: true, nome: true, email: true },
    });
    return linhas.map((u) => ({ usuarioId: u.id, nome: u.nome, email: u.email }));
  }

  async registrarComoDestinatario(ctx: ContextoTransacao, nova: NovaNotificacao): Promise<void> {
    await executarComoUsuario(ctx, nova.usuarioId, async (cliente) => {
      if (nova.chaveAgrupamento === null) {
        await cliente.notificacao.create({
          data: {
            empresa_id: ctx.empresaId,
            usuario_id: nova.usuarioId,
            modulo: nova.modulo,
            tipo: nova.tipo,
            titulo: nova.titulo,
            texto: nova.texto,
            link: nova.link,
          },
        });
        return;
      }
      // Agrupamento (RF-NOT-08): mesma chave ainda não lida incrementa `quantidade`.
      await cliente.$executeRaw`
        INSERT INTO notificacoes (empresa_id, usuario_id, modulo, tipo, titulo, texto, link, chave_agrupamento, quantidade)
        VALUES (${ctx.empresaId}, ${nova.usuarioId}, ${nova.modulo}::codigo_modulo, ${nova.tipo}, ${nova.titulo},
                ${nova.texto}, ${nova.link}, ${nova.chaveAgrupamento}, 1)
        ON CONFLICT (empresa_id, usuario_id, chave_agrupamento) WHERE lida_em IS NULL AND chave_agrupamento IS NOT NULL
        DO UPDATE SET quantidade = notificacoes.quantidade + 1, titulo = EXCLUDED.titulo, texto = EXCLUDED.texto,
                      link = EXCLUDED.link, atualizado_em = now()`;
    });
  }

  contarNaoLidasDesde(ctx: ContextoTransacao, usuarioId: Id, desde: Date): Promise<number> {
    return executarComoUsuario(ctx, usuarioId, (cliente) =>
      cliente.notificacao.count({ where: { usuario_id: usuarioId, lida_em: null, atualizado_em: { gte: desde } } }),
    );
  }

  async usuariosDaEmpresa(ctx: ContextoTransacao): Promise<Id[]> {
    return (await tx(ctx).usuario.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).map((u) => u.id);
  }

  async expurgarComoUsuario(ctx: ContextoTransacao, usuarioId: Id, antesDe: Date): Promise<number> {
    return executarComoUsuario(ctx, usuarioId, async (cliente) => {
      const r = await cliente.notificacao.deleteMany({ where: { usuario_id: usuarioId, criado_em: { lt: antesDe } } });
      return r.count;
    });
  }
}
