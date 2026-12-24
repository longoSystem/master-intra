import { Prisma } from '@prisma/client';
import type { Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import type {
  ColunaOrdenacaoEnquete,
  ConfiguracaoEnquete,
  EnqueteRegistro,
  FiltroListagemEnquetes,
  ParticipacaoRegistro,
  PerguntaDados,
  RepositorioEnquetes,
  VotoIdentificado,
} from './ports.js';

const tx = obterClienteTransacao;
const COLUNA_SQL: Record<ColunaOrdenacaoEnquete, string> = { inicio_em: 'e.inicio_em', fim_em: 'e.fim_em', titulo: 'c.titulo', criado_em: 'c.criado_em' };
const like = (termo: string): string => `%${termo.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

function dadosConfig(c: ConfiguracaoEnquete) {
  return {
    tipo: c.tipo,
    anonima: c.anonima,
    multipla_escolha: c.multiplaEscolha,
    inicio_em: c.inicioEm,
    fim_em: c.fimEm,
    resultado_visivel: c.resultadoVisivel,
    publicacao_id: c.publicacaoId,
  };
}

export class RepositorioEnquetesPrisma implements RepositorioEnquetes {
  private async enqueteId(ctx: ContextoTransacao, conteudoId: Id): Promise<Id | null> {
    const e = await tx(ctx).enquete.findFirst({ where: { conteudo_id: conteudoId }, select: { id: true } });
    return e?.id ?? null;
  }

  private async inserirPerguntas(ctx: ContextoTransacao, enqueteId: Id, perguntas: readonly PerguntaDados[]): Promise<void> {
    for (const [i, p] of perguntas.entries()) {
      const pergunta = await tx(ctx).enquetePergunta.create({ data: { empresa_id: ctx.empresaId, enquete_id: enqueteId, texto: p.texto, ordem: i }, select: { id: true } });
      await tx(ctx).enqueteOpcao.createMany({
        data: p.opcoes.map((o, j) => ({ empresa_id: ctx.empresaId, enquete_id: enqueteId, pergunta_id: pergunta.id, texto: o.texto, ordem: j, correta: o.correta })),
      });
    }
  }

  async criar(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete, perguntas: readonly PerguntaDados[]): Promise<void> {
    const e = await tx(ctx).enquete.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...dadosConfig(config) }, select: { id: true } });
    await this.inserirPerguntas(ctx, e.id, perguntas);
  }

  async atualizarConfiguracao(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete): Promise<void> {
    await tx(ctx).enquete.updateMany({ where: { conteudo_id: conteudoId }, data: dadosConfig(config) });
  }

  async substituirPerguntas(ctx: ContextoTransacao, conteudoId: Id, perguntas: readonly PerguntaDados[]): Promise<void> {
    const id = await this.enqueteId(ctx, conteudoId);
    if (id === null) return;
    await tx(ctx).enqueteOpcao.deleteMany({ where: { enquete_id: id } });
    await tx(ctx).enquetePergunta.deleteMany({ where: { enquete_id: id } });
    await this.inserirPerguntas(ctx, id, perguntas);
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<EnqueteRegistro | null> {
    const e = await tx(ctx).enquete.findFirst({
      where: { conteudo_id: conteudoId },
      include: { enquete_perguntas: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }], include: { enquete_opcoes: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }] } } } },
    });
    if (!e) return null;
    return {
      conteudoId,
      tipo: e.tipo,
      anonima: e.anonima,
      multiplaEscolha: e.multipla_escolha,
      inicioEm: e.inicio_em,
      fimEm: e.fim_em,
      resultadoVisivel: e.resultado_visivel,
      publicacaoId: e.publicacao_id,
      perguntas: e.enquete_perguntas.map((p) => ({
        id: p.id,
        texto: p.texto,
        ordem: p.ordem,
        opcoes: p.enquete_opcoes.map((o) => ({ id: o.id, texto: o.texto, ordem: o.ordem, correta: o.correta })),
      })),
    };
  }

  async listar(ctx: ContextoTransacao, f: FiltroListagemEnquetes): Promise<PaginaRegistros<Id>> {
    const conds: Prisma.Sql[] = [Prisma.sql`c.tipo = 'ENQUETE'`, Prisma.sql`c.excluido_em IS NULL`];
    if (f.leitor) {
      conds.push(Prisma.sql`c.status = 'PUBLICADO' AND e.inicio_em <= ${f.agora}`);
      conds.push(filtroSqlVisibilidadeConteudo(f.leitor, 'c'));
    }
    if (f.filtro === 'ABERTAS') conds.push(Prisma.sql`e.inicio_em <= ${f.agora} AND (e.fim_em IS NULL OR e.fim_em > ${f.agora})`);
    if (f.filtro === 'FECHADAS') conds.push(Prisma.sql`e.fim_em IS NOT NULL AND e.fim_em <= ${f.agora}`);
    if (f.autorId !== undefined) conds.push(Prisma.sql`c.autor_id = ${f.autorId}`);
    if (f.tipo !== undefined) conds.push(Prisma.sql`e.tipo::text = ${f.tipo}`);
    if (f.publicacaoId !== undefined) conds.push(Prisma.sql`e.publicacao_id = ${f.publicacaoId}`);
    if (f.busca) conds.push(Prisma.sql`unaccent(c.titulo) ILIKE unaccent(${like(f.busca)})`);
    const de = Prisma.sql`FROM conteudos c JOIN enquetes e ON e.empresa_id = c.empresa_id AND e.conteudo_id = c.id WHERE ${Prisma.join(conds, ' AND ')}`;
    const ordem = Prisma.raw(`${COLUNA_SQL[f.ordenarPor]} ${f.direcao === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, c.id DESC`);
    const [contagem, ids] = await Promise.all([
      tx(ctx).$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${de}`,
      tx(ctx).$queryRaw<{ id: number }[]>`SELECT c.id ${de} ORDER BY ${ordem} LIMIT ${f.por_pagina} OFFSET ${deslocamento(f)}`,
    ]);
    return { itens: ids.map((l) => l.id), total: contagem[0]?.total ?? 0 };
  }

  async participouEm(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<Date | null> {
    const p = await tx(ctx).enqueteParticipacao.findFirst({ where: { usuario_id: usuarioId, enquete: { conteudo_id: conteudoId } }, select: { participou_em: true } });
    return p?.participou_em ?? null;
  }

  async participadas(ctx: ContextoTransacao, conteudoIds: readonly Id[], usuarioId: Id): Promise<Set<Id>> {
    if (conteudoIds.length === 0) return new Set();
    const linhas = await tx(ctx).enqueteParticipacao.findMany({
      where: { usuario_id: usuarioId, enquete: { conteudo_id: { in: [...conteudoIds] } } },
      select: { enquete: { select: { conteudo_id: true } } },
    });
    return new Set(linhas.map((l) => l.enquete.conteudo_id));
  }

  async totaisParticipantes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>> {
    if (conteudoIds.length === 0) return new Map();
    const linhas = await tx(ctx).$queryRaw<{ conteudo_id: number; total: number }[]>`
      SELECT e.conteudo_id, count(p.id)::int AS total FROM enquetes e
      LEFT JOIN enquete_participacoes p ON p.empresa_id = e.empresa_id AND p.enquete_id = e.id
      WHERE e.conteudo_id = ANY(${[...conteudoIds]}::int[]) GROUP BY e.conteudo_id`;
    return new Map(linhas.map((l) => [l.conteudo_id, l.total]));
  }

  async registrarVoto(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, opcaoIds: readonly Id[], anonima: boolean, quando: Date): Promise<void> {
    const enqueteId = await this.enqueteId(ctx, conteudoId);
    if (enqueteId === null) return;
    // Anônima: serializa os votos da enquete para o embaralhamento abaixo enxergar todos os anteriores.
    if (anonima) await tx(ctx).$queryRaw`SELECT id FROM enquetes WHERE id = ${enqueteId} FOR NO KEY UPDATE`;
    // Participação (quem votou) e votos (o quê) em tabelas separadas; anônima não grava usuario_id no voto.
    await tx(ctx).enqueteParticipacao.create({ data: { empresa_id: ctx.empresaId, enquete_id: enqueteId, usuario_id: usuarioId, participou_em: quando } });
    await tx(ctx).enqueteVoto.createMany({ data: opcaoIds.map((opcao_id) => ({ empresa_id: ctx.empresaId, opcao_id, usuario_id: anonima ? null : usuarioId })) });
    if (anonima) await this.embaralharVotos(ctx, enqueteId);
  }

  /**
   * CA-05: participação e voto nascem na mesma transação e teriam o mesmo `xmin` (e a mesma ordem
   * física), o que ligaria pessoa e voto numa consulta direta ao banco. Redistribuir as opções ao
   * acaso entre todos os votos da enquete iguala o `xmin` e preserva a contagem por opção.
   */
  private async embaralharVotos(ctx: ContextoTransacao, enqueteId: Id): Promise<void> {
    await tx(ctx).$executeRaw`
      WITH votos AS (
        SELECT v.id, v.opcao_id FROM enquete_votos v
        JOIN enquete_opcoes o ON o.empresa_id = v.empresa_id AND o.id = v.opcao_id
        WHERE o.enquete_id = ${enqueteId}
      ),
      destinos AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM votos),
      opcoes AS (SELECT opcao_id, row_number() OVER (ORDER BY gen_random_uuid()) AS n FROM votos)
      UPDATE enquete_votos v SET opcao_id = opcoes.opcao_id
      FROM destinos JOIN opcoes USING (n) WHERE v.id = destinos.id`;
  }

  async contagemPorOpcao(ctx: ContextoTransacao, conteudoId: Id): Promise<Map<Id, number>> {
    const linhas = await tx(ctx).$queryRaw<{ opcao_id: number; votos: number }[]>`
      SELECT v.opcao_id, count(*)::int AS votos FROM enquete_votos v
      JOIN enquete_opcoes o ON o.empresa_id = v.empresa_id AND o.id = v.opcao_id
      JOIN enquetes e ON e.empresa_id = o.empresa_id AND e.id = o.enquete_id
      WHERE e.conteudo_id = ${conteudoId} GROUP BY v.opcao_id`;
    return new Map(linhas.map((l) => [l.opcao_id, l.votos]));
  }

  async votosIdentificados(ctx: ContextoTransacao, conteudoId: Id): Promise<VotoIdentificado[]> {
    const linhas = await tx(ctx).enqueteVoto.findMany({
      where: { usuario_id: { not: null }, opcao: { enquete: { conteudo_id: conteudoId, anonima: false } } },
      select: { opcao_id: true, usuario: { select: { id: true, nome: true, departamento: { select: { id: true, nome: true } } } } },
    });
    return linhas.flatMap((l) =>
      l.usuario ? [{ usuarioId: l.usuario.id, nome: l.usuario.nome, departamento: l.usuario.departamento ? { id: l.usuario.departamento.id, nome: l.usuario.departamento.nome } : null, opcaoId: l.opcao_id }] : [],
    );
  }

  async participacoes(ctx: ContextoTransacao, conteudoId: Id): Promise<ParticipacaoRegistro[]> {
    const linhas = await tx(ctx).enqueteParticipacao.findMany({
      where: { enquete: { conteudo_id: conteudoId } },
      select: { usuario_id: true, participou_em: true, usuario: { select: { nome: true } } },
      orderBy: { participou_em: 'asc' },
    });
    return linhas.map((l) => ({ usuarioId: l.usuario_id, nome: l.usuario.nome, participouEm: l.participou_em }));
  }
}
