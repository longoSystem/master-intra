import { Prisma } from '@prisma/client';
import type { Id, PaginacaoEntrada, TipoConteudo } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';

export function contemSql(coluna: Prisma.Sql, termo: string): Prisma.Sql {
  return Prisma.sql`unaccent(${coluna}) ILIKE unaccent(${`%${termo.replace(/[\\%_]/g, (m) => `\\${m}`)}%`})`;
}

/** Condições sobre `conteudos c`; `leitor` nulo = gestão (sem filtro de visibilidade). */
export function condicoesPublicavel(tipo: TipoConteudo, leitor: PerfilVisibilidade | null, agora: Date, busca?: string): Prisma.Sql[] {
  const conds = [Prisma.sql`c.tipo::text = ${tipo}`, Prisma.sql`c.excluido_em IS NULL`];
  if (leitor) {
    conds.push(Prisma.sql`c.status = 'PUBLICADO' AND c.arquivado_em IS NULL AND c.publicado_em <= ${agora}`);
    conds.push(filtroSqlVisibilidadeConteudo(leitor, 'c'));
  }
  if (busca) conds.push(contemSql(Prisma.sql`c.titulo`, busca));
  return conds;
}

/** `de` = `FROM … WHERE …`; `id` = coluna devolvida. */
export async function paginarIds(ctx: ContextoTransacao, id: Prisma.Sql, de: Prisma.Sql, ordem: Prisma.Sql, f: PaginacaoEntrada): Promise<PaginaRegistros<Id>> {
  const cliente = obterClienteTransacao(ctx);
  const contagem = await cliente.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${de}`;
  const ids = await cliente.$queryRaw<{ id: number }[]>`SELECT ${id} AS id ${de} ORDER BY ${ordem} LIMIT ${f.por_pagina} OFFSET ${deslocamento(f)}`;
  return { itens: ids.map((l) => l.id), total: contagem[0]?.total ?? 0 };
}

/** Reordena os registros conforme os ids da página. */
export function naOrdem<T extends { id: Id }>(ids: readonly Id[], registros: readonly T[]): T[] {
  const porId = new Map(registros.map((r) => [r.id, r]));
  return ids.flatMap((id) => porId.get(id) ?? []);
}

export const incluirConteudo = {
  conteudo: { include: { autor: { select: { id: true, nome: true } }, categoria: { select: { id: true, nome: true } } } },
} as const;

interface LinhaConteudo {
  id: Id;
  titulo: string;
  imagem_capa_chave: string | null;
  publicado_em: Date | null;
  autor: { id: Id; nome: string };
  categoria: { id: Id; nome: string } | null;
}

export function resumoDe(c: LinhaConteudo) {
  return { id: c.id, titulo: c.titulo, autor: c.autor, categoria: c.categoria, imagemChave: c.imagem_capa_chave, publicadoEm: c.publicado_em };
}
