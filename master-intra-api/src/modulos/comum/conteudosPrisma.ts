import { Prisma } from '@prisma/client';
import type { Id, TipoConteudo } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import type { ConteudoRegistro, DadosConteudo, FiltroConteudos, RepositorioConteudos } from './conteudos.js';
import type { AnexoInterno } from './ports.js';
import { anexo, regraDe } from './repositorioPrisma.js';

const tx = obterClienteTransacao;

const incluir = { autor: { select: { nome: true } }, categoria: { select: { nome: true } } } satisfies Prisma.ConteudoInclude;
type ConteudoRow = Prisma.ConteudoGetPayload<{ include: typeof incluir }>;
type RegraRow = { recurso_id: number; criterio: 'UNIDADE' | 'DEPARTAMENTO' | 'CARGO' | 'SEGMENTO'; valor_id: number };

const COLUNA_SQL: Record<FiltroConteudos['ordenarPor'], string> = {
  publicado_em: 'c.publicado_em',
  titulo: 'c.titulo',
  criado_em: 'c.criado_em',
};

function registro(c: ConteudoRow, regras: readonly RegraRow[]): ConteudoRegistro {
  return {
    id: c.id,
    tipo: c.tipo,
    autorId: c.autor_id,
    autorNome: c.autor.nome,
    titulo: c.titulo,
    resumo: c.resumo,
    corpoHtml: c.corpo_html,
    categoriaId: c.categoria_id,
    categoriaNome: c.categoria?.nome ?? null,
    status: c.status,
    publicadoEm: c.publicado_em,
    expiraEm: c.expira_em,
    arquivadoEm: c.arquivado_em,
    destaque: c.destaque,
    imagemChave: c.imagem_capa_chave,
    criadoEm: c.criado_em,
    atualizadoEm: c.atualizado_em,
    regra: regraDe(c.visibilidade, regras.filter((r) => r.recurso_id === c.id)),
  };
}

/** Escapa curingas do LIKE. */
const like = (termo: string): string => `%${termo.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export class RepositorioConteudosPrisma implements RepositorioConteudos {
  private async salvarRegra(ctx: ContextoTransacao, tipo: TipoConteudo, id: Id, dados: DadosConteudo): Promise<void> {
    await tx(ctx).regraVisibilidade.deleteMany({ where: { recurso_tipo: tipo, recurso_id: id } });
    const linhas = dados.regra.criterios.flatMap((c) => [...new Set(c.ids)].map((valor) => ({ criterio: c.criterio, valor_id: valor })));
    if (linhas.length > 0) {
      await tx(ctx).regraVisibilidade.createMany({
        data: linhas.map((l) => ({ empresa_id: ctx.empresaId, recurso_tipo: tipo, recurso_id: id, criterio: l.criterio, valor_id: l.valor_id })),
      });
    }
  }

  private colunas(dados: DadosConteudo) {
    return {
      titulo: dados.titulo,
      resumo: dados.resumo,
      corpo_html: dados.corpoHtml,
      categoria_id: dados.categoriaId,
      visibilidade: dados.regra.visibilidade,
      status: dados.status,
      publicado_em: dados.publicadoEm,
      expira_em: dados.expiraEm,
      destaque: dados.destaque,
      ...(dados.imagemChave === undefined ? {} : { imagem_capa_chave: dados.imagemChave }),
    };
  }

  async criar(ctx: ContextoTransacao, tipo: TipoConteudo, autorId: Id, dados: DadosConteudo): Promise<Id> {
    const c = await tx(ctx).conteudo.create({ data: { empresa_id: ctx.empresaId, tipo, autor_id: autorId, ...this.colunas(dados) }, select: { id: true } });
    await this.salvarRegra(ctx, tipo, c.id, dados);
    return c.id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosConteudo): Promise<void> {
    const c = await tx(ctx).conteudo.update({ where: { id }, data: this.colunas(dados), select: { tipo: true } });
    await this.salvarRegra(ctx, c.tipo, id, dados);
  }

  async buscar(ctx: ContextoTransacao, tipo: TipoConteudo, id: Id): Promise<ConteudoRegistro | null> {
    const c = await tx(ctx).conteudo.findFirst({ where: { id, tipo, excluido_em: null }, include: incluir });
    if (!c) return null;
    const regras = await tx(ctx).regraVisibilidade.findMany({ where: { recurso_tipo: tipo, recurso_id: id }, select: { recurso_id: true, criterio: true, valor_id: true } });
    return registro(c, regras);
  }

  async listar(ctx: ContextoTransacao, f: FiltroConteudos): Promise<PaginaRegistros<ConteudoRegistro>> {
    const conds: Prisma.Sql[] = [Prisma.sql`c.tipo::text = ${f.tipo}`, Prisma.sql`c.excluido_em IS NULL`];
    if (f.leitor) {
      conds.push(Prisma.sql`c.status = 'PUBLICADO' AND c.arquivado_em IS NULL AND c.publicado_em <= ${f.agora}`);
      if (!f.leitor.incluirExpirados) conds.push(Prisma.sql`(c.expira_em IS NULL OR c.expira_em > ${f.agora})`);
      conds.push(filtroSqlVisibilidadeConteudo(f.leitor.perfil, 'c'));
    }
    if (f.de) conds.push(Prisma.sql`COALESCE(c.publicado_em, c.criado_em) >= ${f.de}`);
    if (f.ate) conds.push(Prisma.sql`COALESCE(c.publicado_em, c.criado_em) <= ${f.ate}`);
    if (f.termo) conds.push(Prisma.sql`unaccent(c.titulo) ILIKE unaccent(${like(f.termo)})`);
    if (f.autorId !== undefined) conds.push(Prisma.sql`c.autor_id = ${f.autorId}`);
    if (f.categoriaId !== undefined) conds.push(Prisma.sql`c.categoria_id = ${f.categoriaId}`);
    if (f.destaque !== undefined) conds.push(Prisma.sql`c.destaque = ${f.destaque}`);
    if (f.excetoId !== undefined) conds.push(Prisma.sql`c.id <> ${f.excetoId}`);
    if (f.idioma !== undefined) conds.push(Prisma.sql`nd.idioma = ${f.idioma}`);
    if (f.secao !== undefined) conds.push(Prisma.sql`pi.secao::text = ${f.secao}`);
    if (f.visto) {
      const existe = Prisma.sql`EXISTS (SELECT 1 FROM avisos_vistos v WHERE v.empresa_id = c.empresa_id AND v.conteudo_id = c.id AND v.usuario_id = ${f.visto.usuarioId})`;
      conds.push(f.visto.visto ? existe : Prisma.sql`NOT ${existe}`);
    }
    const de = Prisma.sql`FROM conteudos c
      LEFT JOIN noticias_detalhe nd ON nd.empresa_id = c.empresa_id AND nd.conteudo_id = c.id
      LEFT JOIN paginas_institucionais pi ON pi.empresa_id = c.empresa_id AND pi.conteudo_id = c.id
      WHERE ${Prisma.join(conds, ' AND ')}`;
    const ordem = Prisma.raw(`${f.secao !== undefined ? 'pi.ordem ASC, ' : ''}${COLUNA_SQL[f.ordenarPor]} ${f.direcao === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, c.id DESC`);
    const [contagem, ids] = await Promise.all([
      tx(ctx).$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${de}`,
      tx(ctx).$queryRaw<{ id: number }[]>`SELECT c.id ${de} ORDER BY ${ordem} LIMIT ${f.por_pagina} OFFSET ${deslocamento(f)}`,
    ]);
    const lista = ids.map((l) => l.id);
    if (lista.length === 0) return { itens: [], total: contagem[0]?.total ?? 0 };
    const [linhas, regras] = await Promise.all([
      tx(ctx).conteudo.findMany({ where: { id: { in: lista } }, include: incluir }),
      tx(ctx).regraVisibilidade.findMany({ where: { recurso_tipo: f.tipo, recurso_id: { in: lista } }, select: { recurso_id: true, criterio: true, valor_id: true } }),
    ]);
    const porId = new Map(linhas.map((c) => [c.id, c]));
    const itens = lista.flatMap((id) => {
      const c = porId.get(id);
      return c ? [registro(c, regras)] : [];
    });
    return { itens, total: contagem[0]?.total ?? 0 };
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).conteudo.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async vincularAnexo(ctx: ContextoTransacao, anexoId: Id, tipo: TipoConteudo, recursoId: Id, enviadoPorId: Id): Promise<boolean> {
    const r = await tx(ctx).anexo.updateMany({
      where: { id: anexoId, enviado_por_id: enviadoPorId, recurso_id: null, excluido_em: null },
      data: { recurso_tipo: tipo, recurso_id: recursoId },
    });
    return r.count === 1;
  }

  async anexoPorChave(ctx: ContextoTransacao, chave: string): Promise<AnexoInterno | null> {
    const a = await tx(ctx).anexo.findFirst({ where: { chave_armazenamento: chave, excluido_em: null } });
    return a ? anexo(a) : null;
  }
}
