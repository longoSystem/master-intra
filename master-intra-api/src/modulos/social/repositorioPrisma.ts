import { SituacaoUsuario, TipoConteudo, type Id, type ModeracaoPublicacao } from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import { RepositorioConteudosPrisma } from '../comum/conteudosPrisma.js';
import { regraDe } from '../comum/repositorioPrisma.js';
import type { FiltroFeed, NovaPublicacao, PublicacaoDenunciadaRegistro, PublicacaoRegistro, RepositorioSocial } from './ports.js';

const tx = obterClienteTransacao;
const TIPO = TipoConteudo.PUBLICACAO_SOCIAL;

const incluir = {
  conteudo: { select: { id: true, titulo: true, corpo_html: true, autor_id: true, visibilidade: true, publicado_em: true, criado_em: true, autor: { select: { id: true, nome: true } } } },
  alvo: { select: { id: true, nome: true } },
  publicacao_mencoes: { select: { usuario: { select: { id: true, nome: true } } } },
} satisfies Prisma.PublicacaoSocialInclude;

type Linha = Prisma.PublicacaoSocialGetPayload<{ include: typeof incluir }>;

/** Título derivado do texto (conteudos.titulo é obrigatório, máx. 200). */
const tituloDe = (texto: string): string => texto.replace(/\s+/g, ' ').trim().slice(0, 200) || 'Publicação';

export class RepositorioSocialPrisma implements RepositorioSocial {
  private readonly conteudos = new RepositorioConteudosPrisma();

  private async carregar(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<PublicacaoRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const ids = [...conteudoIds];
    const [linhas, regras, midias] = await Promise.all([
      tx(ctx).publicacaoSocial.findMany({ where: { conteudo_id: { in: ids }, conteudo: { excluido_em: null } }, include: incluir }),
      tx(ctx).regraVisibilidade.findMany({ where: { recurso_tipo: TIPO, recurso_id: { in: ids } }, select: { recurso_id: true, criterio: true, valor_id: true } }),
      tx(ctx).anexo.findMany({ where: { recurso_tipo: TIPO, recurso_id: { in: ids }, excluido_em: null }, select: { id: true, recurso_id: true }, orderBy: { id: 'asc' } }),
    ]);
    const porId = new Map(linhas.map((l) => [l.conteudo_id, l]));
    return ids.flatMap((id) => {
      const l = porId.get(id);
      return l ? [this.registro(l, regras.filter((r) => r.recurso_id === id), midias.filter((m) => m.recurso_id === id).map((m) => m.id))] : [];
    });
  }

  private registro(l: Linha, regras: readonly { criterio: 'UNIDADE' | 'DEPARTAMENTO' | 'CARGO' | 'SEGMENTO'; valor_id: number }[], midias: Id[]): PublicacaoRegistro {
    return {
      id: l.conteudo_id,
      autor: l.conteudo.autor,
      alvo: l.alvo,
      texto: l.conteudo.corpo_html ?? l.conteudo.titulo,
      midias,
      mencoes: l.publicacao_mencoes.map((m) => m.usuario),
      regra: regraDe(l.conteudo.visibilidade, regras),
      publicadoEm: l.conteudo.publicado_em ?? l.conteudo.criado_em,
      editadoEm: l.editado_em,
      fixadoAte: l.fixado_ate,
      origemAutomatica: l.origem_automatica,
      moderacao: l.moderacao,
      motivoModeracao: l.motivo_moderacao,
    };
  }

  private async publicacaoId(ctx: ContextoTransacao, conteudoId: Id): Promise<Id | null> {
    return (await tx(ctx).publicacaoSocial.findFirst({ where: { conteudo_id: conteudoId }, select: { id: true } }))?.id ?? null;
  }

  private async substituirMencoes(ctx: ContextoTransacao, publicacaoId: Id, mencoes: readonly Id[]): Promise<void> {
    await tx(ctx).publicacaoMencao.deleteMany({ where: { publicacao_id: publicacaoId } });
    if (mencoes.length > 0)
      await tx(ctx).publicacaoMencao.createMany({ data: mencoes.map((usuario_id) => ({ empresa_id: ctx.empresaId, publicacao_id: publicacaoId, usuario_id })) });
  }

  async criar(ctx: ContextoTransacao, d: NovaPublicacao): Promise<Id> {
    const conteudoId = await this.conteudos.criar(ctx, TIPO, d.autorId, {
      titulo: tituloDe(d.texto),
      resumo: null,
      corpoHtml: d.texto,
      categoriaId: null,
      status: 'PUBLICADO',
      publicadoEm: d.publicadoEm,
      expiraEm: null,
      destaque: false,
      regra: d.regra,
    });
    const ps = await tx(ctx).publicacaoSocial.create({
      data: {
        empresa_id: ctx.empresaId,
        conteudo_id: conteudoId,
        alvo_usuario_id: d.alvoId,
        origem_automatica: d.origemAutomatica ?? null,
        chave_automatica: d.chaveAutomatica ?? null,
      },
      select: { id: true },
    });
    await this.substituirMencoes(ctx, ps.id, d.mencoes);
    return conteudoId;
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<PublicacaoRegistro | null> {
    return (await this.carregar(ctx, [id]))[0] ?? null;
  }

  async editar(ctx: ContextoTransacao, id: Id, texto: string, mencoes: readonly Id[], quando: Date): Promise<void> {
    await tx(ctx).conteudo.updateMany({ where: { id, tipo: TIPO }, data: { titulo: tituloDe(texto), corpo_html: texto } });
    const psId = await this.publicacaoId(ctx, id);
    if (psId === null) return;
    await tx(ctx).publicacaoSocial.updateMany({ where: { id: psId }, data: { editado_em: quando } });
    await this.substituirMencoes(ctx, psId, mencoes);
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await this.conteudos.excluir(ctx, id, quando);
  }

  async feed(ctx: ContextoTransacao, f: FiltroFeed): Promise<PublicacaoRegistro[]> {
    const leitor = f.perfil.usuarioId;
    const conds: Prisma.Sql[] = [
      Prisma.sql`c.tipo::text = ${TIPO}`,
      Prisma.sql`c.excluido_em IS NULL`,
      Prisma.sql`ps.moderacao::text <> 'REMOVIDA'`,
      Prisma.sql`(ps.moderacao::text = 'VISIVEL' OR c.autor_id = ${leitor} OR ${f.moderador})`,
      Prisma.sql`(c.publicado_em <= ${f.agora} OR c.autor_id = ${leitor})`,
      filtroSqlVisibilidadeConteudo(f.perfil, 'c'),
    ];
    if (f.usuarioId !== undefined) conds.push(Prisma.sql`(c.autor_id = ${f.usuarioId} OR ps.alvo_usuario_id = ${f.usuarioId})`);
    if (f.fixadas) conds.push(Prisma.sql`ps.fixado_ate > ${f.agora}`);
    else conds.push(Prisma.sql`(ps.fixado_ate IS NULL OR ps.fixado_ate <= ${f.agora})`);
    if (!f.fixadas && f.cursor) conds.push(Prisma.sql`(c.publicado_em, c.id) < (${f.cursor.publicadoEm}, ${f.cursor.id})`);
    const ordem = f.fixadas ? Prisma.sql`ps.fixado_ate DESC, c.id DESC` : Prisma.sql`c.publicado_em DESC, c.id DESC`;
    const ids = await tx(ctx).$queryRaw<{ id: number }[]>`
      SELECT c.id FROM conteudos c
        JOIN publicacoes_sociais ps ON ps.empresa_id = c.empresa_id AND ps.conteudo_id = c.id
       WHERE ${Prisma.join(conds, ' AND ')}
       ORDER BY ${ordem}
       LIMIT ${f.limite}`;
    return this.carregar(
      ctx,
      ids.map((l) => l.id),
    );
  }

  async existeChaveAutomatica(ctx: ContextoTransacao, chave: string): Promise<boolean> {
    return (await tx(ctx).publicacaoSocial.count({ where: { chave_automatica: chave } })) > 0;
  }

  vincularMidia(ctx: ContextoTransacao, anexoId: Id, publicacaoId: Id, autorId: Id): Promise<boolean> {
    return this.conteudos.vincularAnexo(ctx, anexoId, TIPO, publicacaoId, autorId);
  }

  async ativos(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]> {
    const linhas = await tx(ctx).usuario.findMany({
      where: { id: { in: [...ids] }, situacao: { not: SituacaoUsuario.INATIVO }, desligado_em: null, anonimizado_em: null },
      select: { id: true },
    });
    return linhas.map((l) => l.id);
  }

  async denunciar(ctx: ContextoTransacao, conteudoId: Id, denuncianteId: Id, motivo: string, quando: Date): Promise<boolean> {
    const psId = await this.publicacaoId(ctx, conteudoId);
    if (psId === null) return false;
    const r = await tx(ctx).$executeRaw`
      INSERT INTO denuncias_publicacao (empresa_id, publicacao_id, denunciante_id, motivo, criado_em)
      VALUES (${ctx.empresaId}, ${psId}, ${denuncianteId}, ${motivo}, ${quando})
      ON CONFLICT (empresa_id, publicacao_id, denunciante_id) DO NOTHING`;
    return r === 1;
  }

  async contarDenuncias(ctx: ContextoTransacao, conteudoId: Id): Promise<number> {
    return tx(ctx).denunciaPublicacao.count({ where: { publicacao: { conteudo_id: conteudoId }, analisada_em: null } });
  }

  async definirModeracao(ctx: ContextoTransacao, conteudoId: Id, moderacao: ModeracaoPublicacao, motivo: string | null): Promise<void> {
    await tx(ctx).publicacaoSocial.updateMany({ where: { conteudo_id: conteudoId }, data: { moderacao, motivo_moderacao: motivo } });
  }

  async marcarDenunciasAnalisadas(ctx: ContextoTransacao, conteudoId: Id, quando: Date): Promise<void> {
    await tx(ctx).denunciaPublicacao.updateMany({ where: { publicacao: { conteudo_id: conteudoId }, analisada_em: null }, data: { analisada_em: quando } });
  }

  async denunciadas(ctx: ContextoTransacao, pagina: number, porPagina: number): Promise<PaginaRegistros<PublicacaoDenunciadaRegistro>> {
    const where = { analisada_em: null, publicacao: { moderacao: { not: 'REMOVIDA' }, conteudo: { excluido_em: null } } } satisfies Prisma.DenunciaPublicacaoWhereInput;
    const grupos = await tx(ctx).denunciaPublicacao.groupBy({ by: ['publicacao_id'], where, _count: { _all: true }, orderBy: { publicacao_id: 'desc' } });
    const fatia = grupos.slice((pagina - 1) * porPagina, pagina * porPagina);
    if (fatia.length === 0) return { itens: [], total: grupos.length };
    const [publicacoes, motivos] = await Promise.all([
      tx(ctx).publicacaoSocial.findMany({ where: { id: { in: fatia.map((g) => g.publicacao_id) } }, select: { id: true, conteudo_id: true } }),
      tx(ctx).denunciaPublicacao.findMany({ where: { ...where, publicacao_id: { in: fatia.map((g) => g.publicacao_id) } }, select: { publicacao_id: true, motivo: true } }),
    ]);
    const conteudoDe = new Map(publicacoes.map((p) => [p.id, p.conteudo_id]));
    const registros = new Map((await this.carregar(ctx, publicacoes.map((p) => p.conteudo_id))).map((r) => [r.id, r]));
    const itens = fatia.flatMap((g) => {
      const publicacao = registros.get(conteudoDe.get(g.publicacao_id) ?? 0);
      return publicacao
        ? [{ publicacao, total: g._count._all, motivos: motivos.filter((m) => m.publicacao_id === g.publicacao_id).map((m) => m.motivo) }]
        : [];
    });
    return { itens, total: grupos.length };
  }

  async fixar(ctx: ContextoTransacao, conteudoId: Id, ate: Date | null): Promise<void> {
    await tx(ctx).publicacaoSocial.updateMany({ where: { conteudo_id: conteudoId }, data: { fixado_ate: ate } });
  }
}
