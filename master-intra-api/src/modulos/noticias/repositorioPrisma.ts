import type { Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { CategoriaNoticia, DetalheNoticia, RepositorioNoticias, ResumoUtil, VersaoRegistro } from './ports.js';

const tx = obterClienteTransacao;

export class RepositorioNoticiasPrisma implements RepositorioNoticias {
  async salvarDetalhe(ctx: ContextoTransacao, conteudoId: Id, d: DetalheNoticia): Promise<void> {
    const dados = {
      idioma: d.idioma,
      imagem_alt: d.imagemAlt,
      aprovacao_pendente: d.aprovacaoPendente,
      editado_em: d.editadoEm,
      ...(d.externa !== undefined ? { externa: d.externa } : {}),
    };
    await tx(ctx).noticiaDetalhe.upsert({
      where: { empresa_id_conteudo_id: { empresa_id: ctx.empresaId, conteudo_id: conteudoId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...dados },
      update: dados,
    });
  }

  async detalhes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, DetalheNoticia>> {
    if (conteudoIds.length === 0) return new Map();
    const linhas = await tx(ctx).noticiaDetalhe.findMany({ where: { conteudo_id: { in: [...conteudoIds] } } });
    return new Map(
      linhas.map((l) => [
        l.conteudo_id,
        { idioma: l.idioma, imagemAlt: l.imagem_alt, aprovacaoPendente: l.aprovacao_pendente, editadoEm: l.editado_em, externa: l.externa },
      ]),
    );
  }

  async registrarAprovacao(ctx: ContextoTransacao, conteudoId: Id, aprovadorId: Id, quando: Date): Promise<void> {
    await tx(ctx).noticiaDetalhe.updateMany({ where: { conteudo_id: conteudoId }, data: { aprovado_por_id: aprovadorId, aprovado_em: quando } });
  }

  async criarVersao(ctx: ContextoTransacao, conteudoId: Id, v: Omit<VersaoRegistro, 'id' | 'autorNome'>): Promise<void> {
    await tx(ctx).noticiaVersao.create({
      data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, titulo: v.titulo, resumo: v.resumo, corpo_html: v.corpoHtml, autor_id: v.autorId, versionado_em: v.versionadoEm },
    });
  }

  async listarVersoes(ctx: ContextoTransacao, conteudoId: Id): Promise<VersaoRegistro[]> {
    const linhas = await tx(ctx).noticiaVersao.findMany({ where: { conteudo_id: conteudoId }, orderBy: { versionado_em: 'desc' } });
    const autores = await tx(ctx).usuario.findMany({ where: { id: { in: [...new Set(linhas.map((l) => l.autor_id))] } }, select: { id: true, nome: true } });
    const nomes = new Map(autores.map((a) => [a.id, a.nome]));
    return linhas.map((l) => ({
      id: l.id,
      titulo: l.titulo,
      resumo: l.resumo,
      corpoHtml: l.corpo_html,
      autorId: l.autor_id,
      autorNome: nomes.get(l.autor_id) ?? '',
      versionadoEm: l.versionado_em,
    }));
  }

  async avaliar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, util: boolean, quando: Date): Promise<void> {
    await tx(ctx).noticiaAvaliacao.upsert({
      where: { empresa_id_conteudo_id_usuario_id: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, usuario_id: usuarioId, util, avaliado_em: quando },
      update: { util, avaliado_em: quando },
    });
  }

  async resumoUtil(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<ResumoUtil> {
    const [grupos, minha] = await Promise.all([
      tx(ctx).noticiaAvaliacao.groupBy({ by: ['util'], where: { conteudo_id: conteudoId }, _count: { _all: true } }),
      tx(ctx).noticiaAvaliacao.findFirst({ where: { conteudo_id: conteudoId, usuario_id: usuarioId }, select: { util: true } }),
    ]);
    return {
      sim: grupos.find((g) => g.util)?._count._all ?? 0,
      nao: grupos.find((g) => !g.util)?._count._all ?? 0,
      minha: minha?.util ?? null,
    };
  }

  async totalComentarios(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>> {
    if (conteudoIds.length === 0) return new Map();
    const grupos = await tx(ctx).comentario.groupBy({
      by: ['conteudo_id'],
      where: { conteudo_id: { in: [...conteudoIds] }, excluido_em: null },
      _count: { _all: true },
    });
    return new Map(grupos.map((g) => [g.conteudo_id, g._count._all]));
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaNoticia | null> {
    const c = await tx(ctx).categoria.findFirst({ where: { id, excluido_em: null } });
    return c ? { id: c.id, nome: c.nome, modulo: c.modulo, exigeAprovacao: c.exige_aprovacao } : null;
  }

  async definirExigeAprovacao(ctx: ContextoTransacao, id: Id, exige: boolean): Promise<void> {
    await tx(ctx).categoria.update({ where: { id }, data: { exige_aprovacao: exige } });
  }

  async definirExterna(ctx: ContextoTransacao, conteudoId: Id, externa: boolean): Promise<void> {
    await tx(ctx).noticiaDetalhe.upsert({
      where: { empresa_id_conteudo_id: { empresa_id: ctx.empresaId, conteudo_id: conteudoId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, externa },
      update: { externa },
    });
  }
}
