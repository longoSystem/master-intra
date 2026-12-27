import { Prisma } from '@prisma/client';
import {
  ListaConhecimento,
  OrdemConhecimento,
  StatusAprovacaoConhecimento,
  TipoConteudo,
  TipoItemConhecimento,
  type AreaConhecimentoDto,
  type AssuntoConhecimentoDto,
  type Id,
  type MotivoPontuacaoConhecimento,
  type PaginacaoEntrada,
  type PontuacaoConhecimentoDto,
  type ReferenciaDto,
  type SalvarAreaConhecimentoEntrada,
  type SalvarAssuntoConhecimentoEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { dataIso, deslocamento, paraData, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import { condicoesPublicavel, contemSql, incluirConteudo, naOrdem, paginarIds, resumoDe } from '../comum/sqlPublicavel.js';
import type {
  AprovacaoItem,
  ArquivoRegistro,
  DadosItem,
  DadosTopico,
  DadosVersao,
  FiltroConhecimento,
  ItemRegistro,
  LeitorConhecimento,
  NovaPontuacao,
  RepositorioAreas,
  RepositorioConhecimento,
  RespostaRegistro,
  TopicoRegistro,
  VencimentoItem,
  VersaoRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;
const selecionarArquivo = { select: { id: true, nome_original: true, mime_real: true, tamanho_bytes: true } } as const;
const DE_ITENS = Prisma.sql`FROM itens_conhecimento i JOIN conteudos c ON c.empresa_id = i.empresa_id AND c.id = i.conteudo_id`;
const respostaDoItem = Prisma.sql`SELECT 1 FROM respostas_conhecimento r WHERE r.empresa_id = i.empresa_id AND r.item_id = i.id AND r.excluido_em IS NULL`;

const incluirItem = {
  ...incluirConteudo,
  conteudo: { include: { ...incluirConteudo.conteudo.include, _count: { select: { visualizacoes: true } } } },
  assunto: referencia,
  area: referencia,
  anexo: selecionarArquivo,
  aprovado_por: referencia,
  respostas_conhecimento: { where: { melhor: true, excluido_em: null }, select: { id: true }, take: 1 },
  _count: { select: { respostas_conhecimento: { where: { excluido_em: null } } } },
} satisfies Prisma.ItemConhecimentoInclude;
const incluirVersao = { autor: referencia, anexo: selecionarArquivo } satisfies Prisma.VersaoItemConhecimentoInclude;

const arquivo = (a: { id: Id; nome_original: string; mime_real: string; tamanho_bytes: number }): ArquivoRegistro => ({
  id: a.id,
  nome: a.nome_original,
  tipoMime: a.mime_real,
  tamanhoBytes: a.tamanho_bytes,
});
const colunasItem = (d: DadosItem) => ({
  assunto_id: d.assuntoId,
  area_id: d.areaId,
  palavras_relacionadas: d.palavrasRelacionadas,
  anexo_id: d.anexoId,
  url_externa: d.url,
  vence_em: d.venceEm === null ? null : paraData(d.venceEm),
});
const colunasAprovacao = (a: AprovacaoItem) => ({
  status_aprovacao: a.statusAprovacao,
  aprovado_por_id: a.aprovadoPorId,
  aprovado_em: a.aprovadoEm,
  motivo_devolucao: a.motivoDevolucao,
});

function item(i: Prisma.ItemConhecimentoGetPayload<{ include: typeof incluirItem }>): ItemRegistro {
  return {
    ...resumoDe(i.conteudo),
    itemId: i.id,
    tipo: i.tipo,
    pergunta: i.conteudo.resumo,
    corpoHtml: i.conteudo.corpo_html,
    assunto: i.assunto,
    area: i.area,
    palavrasRelacionadas: i.palavras_relacionadas,
    anexo: i.anexo && arquivo(i.anexo),
    url: i.url_externa,
    venceEm: dataIso(i.vence_em),
    revisadoEm: i.revisado_em,
    versaoAtual: i.versao_atual,
    statusAprovacao: i.status_aprovacao,
    aprovadoPor: i.aprovado_por,
    motivoDevolucao: i.motivo_devolucao,
    arquivadoEm: i.conteudo.arquivado_em,
    criadoEm: i.criado_em,
    totalRespostas: i._count.respostas_conhecimento,
    possuiMelhorResposta: i.respostas_conhecimento.length > 0,
    totalVisualizacoes: i.conteudo._count.visualizacoes,
  };
}

const versao = (v: Prisma.VersaoItemConhecimentoGetPayload<{ include: typeof incluirVersao }>): VersaoRegistro => ({
  numero: v.numero,
  titulo: v.titulo,
  corpoHtml: v.corpo_html,
  url: v.url_externa,
  anexo: v.anexo && arquivo(v.anexo),
  autor: v.autor,
  resumoAlteracao: v.resumo_alteracao,
  criadoEm: v.criado_em,
});
const resposta = (r: Prisma.RespostaConhecimentoGetPayload<{ include: { autor: typeof referencia } }>): RespostaRegistro => ({
  id: r.id,
  autor: r.autor,
  corpoHtml: r.corpo_html,
  melhor: r.melhor,
  criadoEm: r.criado_em,
});

const publicados = (l: LeitorConhecimento): Prisma.Sql =>
  Prisma.join([...condicoesPublicavel(TipoConteudo.ITEM_CONHECIMENTO, l.leitor, l.agora), Prisma.sql`c.status = 'PUBLICADO' AND c.arquivado_em IS NULL AND c.publicado_em <= ${l.agora}`], ' AND ');

function condicoesLista(f: FiltroConhecimento): Prisma.Sql {
  const conds = condicoesPublicavel(TipoConteudo.ITEM_CONHECIMENTO, null, f.agora);
  const meu = Prisma.sql`c.autor_id = ${f.usuarioId}`;
  conds.push(f.arquivados ? Prisma.sql`c.arquivado_em IS NOT NULL` : Prisma.sql`c.arquivado_em IS NULL`);
  // Arquivado só aparece para o autor e para a gestão.
  if (f.arquivados && f.leitor) conds.push(meu);
  if (f.lista === ListaConhecimento.MEUS) conds.push(meu);
  else if (f.lista === ListaConhecimento.EM_APROVACAO) conds.push(Prisma.sql`i.status_aprovacao = 'EM_APROVACAO'`);
  else {
    conds.push(Prisma.sql`c.status = 'PUBLICADO' AND c.publicado_em <= ${f.agora}`);
    if (f.leitor) conds.push(Prisma.sql`(${meu} OR ${filtroSqlVisibilidadeConteudo(f.leitor, 'c')})`);
  }
  if (f.lista === ListaConhecimento.MINHAS_PERGUNTAS) conds.push(Prisma.sql`i.tipo = 'PERGUNTA'`, meu);
  if (f.lista === ListaConhecimento.PERGUNTAS_QUE_RESPONDI) conds.push(Prisma.sql`EXISTS (${respostaDoItem} AND r.autor_id = ${f.usuarioId})`);
  if (f.lista === ListaConhecimento.NAO_RESPONDIDAS) conds.push(Prisma.sql`i.tipo = 'PERGUNTA' AND NOT EXISTS (${respostaDoItem})`);
  if (f.lista === ListaConhecimento.COMPARTILHADOS_COMIGO)
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM itens_conhecimento_compartilhados ic WHERE ic.empresa_id = i.empresa_id AND ic.item_id = i.id AND ic.usuario_id = ${f.usuarioId})`);
  if (f.tipo) conds.push(Prisma.sql`i.tipo::text = ${f.tipo}`);
  if (f.assunto_id !== undefined) conds.push(Prisma.sql`i.assunto_id = ${f.assunto_id}`);
  if (f.area_id !== undefined) conds.push(Prisma.sql`i.area_id = ${f.area_id}`);
  if (f.busca)
    conds.push(
      Prisma.sql`(c.busca @@ websearch_to_tsquery('portuguese', unaccent(${f.busca})) OR ${contemSql(Prisma.sql`c.titulo`, f.busca)} OR ${contemSql(Prisma.sql`array_to_string(i.palavras_relacionadas, ' ')`, f.busca)})`,
    );
  return Prisma.join(conds, ' AND ');
}

export class RepositorioConhecimentoPrisma implements RepositorioConhecimento, RepositorioAreas {
  // ---------------------------------------------------------------- áreas e assuntos

  listarAreas(ctx: ContextoTransacao): Promise<AreaConhecimentoDto[]> {
    return tx(ctx).areaConhecimento.findMany({ where: { excluido_em: null }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }], select: { id: true, nome: true, icone: true, ordem: true } });
  }

  async existeArea(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await tx(ctx).areaConhecimento.count({ where: { id, excluido_em: null } })) > 0;
  }

  async salvarArea(ctx: ContextoTransacao, id: Id | null, d: SalvarAreaConhecimentoEntrada): Promise<Id | null> {
    const dados = { nome: d.nome, icone: d.icone, ordem: d.ordem };
    const mesmoNome = await tx(ctx).areaConhecimento.findFirst({ where: { nome: d.nome }, select: { id: true, excluido_em: true } });
    if (mesmoNome && mesmoNome.id !== id && (id !== null || mesmoNome.excluido_em === null)) return null;
    const alvo = id ?? mesmoNome?.id;
    if (alvo === undefined) return (await tx(ctx).areaConhecimento.create({ data: { empresa_id: ctx.empresaId, ...dados }, select: { id: true } })).id;
    await tx(ctx).areaConhecimento.update({ where: { id: alvo }, data: { ...dados, excluido_em: null } });
    return alvo;
  }

  async excluirArea(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).areaConhecimento.update({ where: { id }, data: { excluido_em: quando } });
  }

  async listarAssuntos(ctx: ContextoTransacao): Promise<AssuntoConhecimentoDto[]> {
    const linhas = await tx(ctx).assuntoConhecimento.findMany({
      where: { excluido_em: null },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      select: { id: true, nome: true, icone: true, ordem: true, assunto_especialistas: { orderBy: { id: 'asc' }, select: { usuario: referencia } } },
    });
    return linhas.map(({ assunto_especialistas: e, ...a }) => ({ ...a, especialistas: e.map((l) => l.usuario) }));
  }

  async salvarAssunto(ctx: ContextoTransacao, id: Id | null, d: SalvarAssuntoConhecimentoEntrada): Promise<Id | null> {
    const dados = { nome: d.nome, icone: d.icone, ordem: d.ordem };
    const mesmoNome = await tx(ctx).assuntoConhecimento.findFirst({ where: { nome: d.nome }, select: { id: true, excluido_em: true } });
    if (mesmoNome && mesmoNome.id !== id && (id !== null || mesmoNome.excluido_em === null)) return null;
    let alvo = id ?? mesmoNome?.id;
    if (alvo === undefined) alvo = (await tx(ctx).assuntoConhecimento.create({ data: { empresa_id: ctx.empresaId, ...dados }, select: { id: true } })).id;
    else await tx(ctx).assuntoConhecimento.update({ where: { id: alvo }, data: { ...dados, excluido_em: null } });
    const assuntoId = alvo;
    await tx(ctx).assuntoEspecialista.deleteMany({ where: { assunto_id: assuntoId } });
    await tx(ctx).assuntoEspecialista.createMany({ data: d.especialistas_ids.map((u) => ({ empresa_id: ctx.empresaId, assunto_id: assuntoId, usuario_id: u })) });
    return assuntoId;
  }

  async excluirAssunto(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).assuntoConhecimento.update({ where: { id }, data: { excluido_em: quando } });
  }

  // ---------------------------------------------------------------- itens

  async criar(ctx: ContextoTransacao, conteudoId: Id, tipo: TipoItemConhecimento, d: DadosItem & AprovacaoItem): Promise<Id> {
    const { id } = await tx(ctx).itemConhecimento.create({
      data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, tipo, ...colunasItem(d), ...colunasAprovacao(d) },
      select: { id: true },
    });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, itemId: Id, d: DadosItem & AprovacaoItem): Promise<void> {
    await tx(ctx).itemConhecimento.update({ where: { id: itemId }, data: { ...colunasItem(d), ...colunasAprovacao(d) } });
  }

  async definirAprovacao(ctx: ContextoTransacao, itemId: Id, dados: AprovacaoItem): Promise<void> {
    await tx(ctx).itemConhecimento.update({ where: { id: itemId }, data: colunasAprovacao(dados) });
  }

  async revisar(ctx: ContextoTransacao, itemId: Id, venceEm: string | null, quando: Date): Promise<void> {
    await tx(ctx).itemConhecimento.update({ where: { id: itemId }, data: { vence_em: venceEm === null ? null : paraData(venceEm), revisado_em: quando } });
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<ItemRegistro | null> {
    return (await this.itens(ctx, [conteudoId]))[0] ?? null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroConhecimento): Promise<PaginaRegistros<ItemRegistro>> {
    const acessos = Prisma.sql`(SELECT count(*) FROM visualizacoes v WHERE v.empresa_id = c.empresa_id AND v.conteudo_id = c.id)`;
    const ordem = {
      [OrdemConhecimento.RECENTES]: Prisma.sql`c.publicado_em DESC NULLS FIRST, c.id DESC`,
      [OrdemConhecimento.MAIS_ACESSADOS]: Prisma.sql`${acessos} DESC, c.id DESC`,
      [OrdemConhecimento.TITULO]: Prisma.sql`c.titulo ASC, c.id ASC`,
    }[f.ordem];
    const { itens, total } = await paginarIds(ctx, Prisma.sql`c.id`, Prisma.sql`${DE_ITENS} WHERE ${condicoesLista(f)}`, ordem, f);
    return { itens: naOrdem(itens, await this.itens(ctx, itens)), total };
  }

  async sugerir(ctx: ContextoTransacao, l: LeitorConhecimento, termo: string, limite: number): Promise<ItemRegistro[]> {
    // Qualquer palavra da pergunta conta; a relevância ordena.
    const consulta = Prisma.sql`replace(plainto_tsquery('portuguese', unaccent(${termo}))::text, '&', '|')::tsquery`;
    const linhas = await tx(ctx).$queryRaw<{ id: number }[]>`
      SELECT c.id ${DE_ITENS} WHERE ${publicados(l)} AND c.busca @@ ${consulta} ORDER BY ts_rank(c.busca, ${consulta}) DESC, c.id DESC LIMIT ${limite}`;
    const ids = linhas.map((x) => x.id);
    return naOrdem(ids, await this.itens(ctx, ids));
  }

  assuntosPopulares(ctx: ContextoTransacao, l: LeitorConhecimento, limite: number): Promise<{ id: Id; nome: string; icone: string; total: number }[]> {
    return tx(ctx).$queryRaw`
      SELECT a.id, a.nome, a.icone, count(*)::int AS total ${DE_ITENS} JOIN assuntos_conhecimento a ON a.empresa_id = i.empresa_id AND a.id = i.assunto_id AND a.excluido_em IS NULL
      WHERE ${publicados(l)} GROUP BY a.id, a.nome, a.icone ORDER BY total DESC, a.nome LIMIT ${limite}`;
  }

  totaisPorTipo(ctx: ContextoTransacao, l: LeitorConhecimento): Promise<{ tipo: TipoItemConhecimento; total: number }[]> {
    return tx(ctx).$queryRaw`SELECT i.tipo::text AS tipo, count(*)::int AS total ${DE_ITENS} WHERE ${publicados(l)} GROUP BY i.tipo ORDER BY i.tipo`;
  }

  async vencimentos(ctx: ContextoTransacao, ate: string, autorId?: Id): Promise<VencimentoItem[]> {
    const linhas = await tx(ctx).itemConhecimento.findMany({
      where: { vence_em: { lte: paraData(ate) }, conteudo: { status: 'PUBLICADO', excluido_em: null, arquivado_em: null, ...(autorId === undefined ? {} : { autor_id: autorId }) } },
      orderBy: [{ vence_em: 'asc' }, { id: 'asc' }],
      select: { vence_em: true, conteudo: { select: { id: true, titulo: true, autor_id: true } } },
    });
    return linhas.flatMap(({ vence_em, conteudo: c }) => {
      const venceEm = dataIso(vence_em);
      return venceEm === null ? [] : [{ id: c.id, titulo: c.titulo, autorId: c.autor_id, venceEm }];
    });
  }

  async devolvidos(ctx: ContextoTransacao, autorId: Id): Promise<{ id: Id; titulo: string }[]> {
    const linhas = await tx(ctx).itemConhecimento.findMany({
      where: { status_aprovacao: StatusAprovacaoConhecimento.DEVOLVIDO, conteudo: { autor_id: autorId, excluido_em: null, arquivado_em: null } },
      orderBy: { id: 'asc' },
      select: { conteudo: { select: { id: true, titulo: true } } },
    });
    return linhas.map((l) => l.conteudo);
  }

  private async itens(ctx: ContextoTransacao, conteudosIds: readonly Id[]): Promise<ItemRegistro[]> {
    if (conteudosIds.length === 0) return [];
    return (await tx(ctx).itemConhecimento.findMany({ where: { conteudo_id: { in: [...conteudosIds] }, conteudo: { excluido_em: null } }, include: incluirItem })).map(item);
  }

  // ---------------------------------------------------------------- tópicos, arquivos e compartilhamento

  async topicos(ctx: ContextoTransacao, itemId: Id): Promise<TopicoRegistro[]> {
    const linhas = await tx(ctx).manualTopico.findMany({
      where: { item_id: itemId },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      include: { manual_topico_arquivos: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }], select: { anexo: selecionarArquivo } } },
    });
    return linhas.map((t) => ({ id: t.id, titulo: t.titulo, corpoHtml: t.corpo_html, arquivos: t.manual_topico_arquivos.map((a) => arquivo(a.anexo)) }));
  }

  async gravarTopicos(ctx: ContextoTransacao, itemId: Id, topicos: readonly DadosTopico[]): Promise<void> {
    await tx(ctx).manualTopico.deleteMany({ where: { item_id: itemId } });
    for (const [ordem, t] of topicos.entries()) {
      const { id } = await tx(ctx).manualTopico.create({ data: { empresa_id: ctx.empresaId, item_id: itemId, titulo: t.titulo, corpo_html: t.corpoHtml, ordem }, select: { id: true } });
      await tx(ctx).manualTopicoArquivo.createMany({ data: t.arquivosIds.map((a, n) => ({ empresa_id: ctx.empresaId, topico_id: id, anexo_id: a, ordem: n })) });
    }
  }

  async arquivosVinculados(ctx: ContextoTransacao, conteudoId: Id): Promise<ArquivoRegistro[]> {
    const conteudo = await tx(ctx).conteudo.findFirst({ where: { id: conteudoId }, select: { imagem_capa_chave: true } });
    const linhas = await tx(ctx).anexo.findMany({
      where: {
        recurso_tipo: TipoConteudo.ITEM_CONHECIMENTO,
        recurso_id: conteudoId,
        excluido_em: null,
        ...(conteudo?.imagem_capa_chave ? { chave_armazenamento: { not: conteudo.imagem_capa_chave } } : {}),
      },
      orderBy: { id: 'asc' },
      ...selecionarArquivo,
    });
    return linhas.map(arquivo);
  }

  async compartilhados(ctx: ContextoTransacao, itemId: Id): Promise<ReferenciaDto[]> {
    return (await tx(ctx).itemConhecimentoCompartilhado.findMany({ where: { item_id: itemId }, orderBy: { id: 'asc' }, select: { usuario: referencia } })).map((l) => l.usuario);
  }

  async gravarCompartilhados(ctx: ContextoTransacao, itemId: Id, usuariosIds: readonly Id[]): Promise<void> {
    await tx(ctx).itemConhecimentoCompartilhado.deleteMany({ where: { item_id: itemId } });
    await tx(ctx).itemConhecimentoCompartilhado.createMany({ data: usuariosIds.map((u) => ({ empresa_id: ctx.empresaId, item_id: itemId, usuario_id: u })) });
  }

  // ---------------------------------------------------------------- versões

  async criarVersao(ctx: ContextoTransacao, itemId: Id, numero: number, d: DadosVersao): Promise<void> {
    await tx(ctx).versaoItemConhecimento.create({
      data: {
        empresa_id: ctx.empresaId,
        item_id: itemId,
        numero,
        titulo: d.titulo,
        corpo_html: d.corpoHtml,
        anexo_id: d.anexoId,
        url_externa: d.url,
        autor_id: d.autorId,
        resumo_alteracao: d.resumoAlteracao,
      },
    });
    await tx(ctx).itemConhecimento.update({ where: { id: itemId }, data: { versao_atual: numero } });
  }

  async versao(ctx: ContextoTransacao, itemId: Id, numero: number): Promise<VersaoRegistro | null> {
    const v = await tx(ctx).versaoItemConhecimento.findFirst({ where: { item_id: itemId, numero }, include: incluirVersao });
    return v && versao(v);
  }

  async versoes(ctx: ContextoTransacao, itemId: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<VersaoRegistro>> {
    const where = { item_id: itemId };
    const linhas = await tx(ctx).versaoItemConhecimento.findMany({ where, include: incluirVersao, orderBy: { numero: 'desc' }, skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map(versao), total: await tx(ctx).versaoItemConhecimento.count({ where }) };
  }

  // ---------------------------------------------------------------- respostas

  async respostas(ctx: ContextoTransacao, itemId: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<RespostaRegistro>> {
    const where = { item_id: itemId, excluido_em: null };
    const linhas = await tx(ctx).respostaConhecimento.findMany({ where, include: { autor: referencia }, orderBy: [{ melhor: 'desc' }, { id: 'asc' }], skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map(resposta), total: await tx(ctx).respostaConhecimento.count({ where }) };
  }

  async resposta(ctx: ContextoTransacao, itemId: Id, id: Id): Promise<RespostaRegistro | null> {
    const r = await tx(ctx).respostaConhecimento.findFirst({ where: { id, item_id: itemId, excluido_em: null }, include: { autor: referencia } });
    return r && resposta(r);
  }

  async melhorResposta(ctx: ContextoTransacao, itemId: Id): Promise<RespostaRegistro | null> {
    const r = await tx(ctx).respostaConhecimento.findFirst({ where: { item_id: itemId, melhor: true, excluido_em: null }, include: { autor: referencia } });
    return r && resposta(r);
  }

  async responder(ctx: ContextoTransacao, itemId: Id, autorId: Id, corpoHtml: string): Promise<Id> {
    return (await tx(ctx).respostaConhecimento.create({ data: { empresa_id: ctx.empresaId, item_id: itemId, autor_id: autorId, corpo_html: corpoHtml }, select: { id: true } })).id;
  }

  async definirMelhor(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    await tx(ctx).respostaConhecimento.update({ where: { id }, data: { melhor: quando !== null, marcada_melhor_em: quando } });
  }

  async excluirResposta(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).respostaConhecimento.update({ where: { id }, data: { excluido_em: quando } });
  }

  // ---------------------------------------------------------------- pontuação e buscas sem solução

  async pontuar(ctx: ContextoTransacao, p: NovaPontuacao): Promise<void> {
    // Unicidade parcial no banco (item/motivo e resposta/motivo): repetir não pontua de novo.
    await tx(ctx).pontuacaoConhecimento.createMany({
      data: [{ empresa_id: ctx.empresaId, usuario_id: p.usuarioId, item_id: p.itemId, resposta_id: p.respostaId, motivo: p.motivo, pontos: p.pontos }],
      skipDuplicates: true,
    });
  }

  async estornar(ctx: ContextoTransacao, respostaId: Id, motivos: readonly MotivoPontuacaoConhecimento[]): Promise<void> {
    await tx(ctx).pontuacaoConhecimento.deleteMany({ where: { resposta_id: respostaId, motivo: { in: [...motivos] } } });
  }

  async pontosDe(ctx: ContextoTransacao, usuarioId: Id): Promise<number> {
    return (await tx(ctx).pontuacaoConhecimento.aggregate({ where: { usuario_id: usuarioId }, _sum: { pontos: true } }))._sum.pontos ?? 0;
  }

  async ranking(ctx: ContextoTransacao, p: PaginacaoEntrada): Promise<PaginaRegistros<PontuacaoConhecimentoDto>> {
    const de = Prisma.sql`FROM pontuacoes_conhecimento p JOIN usuarios u ON u.empresa_id = p.empresa_id AND u.id = p.usuario_id AND u.excluido_em IS NULL`;
    const linhas = await tx(ctx).$queryRaw<{ id: number; nome: string; pontos: number }[]>`
      SELECT u.id, u.nome, sum(p.pontos)::int AS pontos ${de} GROUP BY u.id, u.nome ORDER BY pontos DESC, u.nome, u.id LIMIT ${p.por_pagina} OFFSET ${deslocamento(p)}`;
    const total = await tx(ctx).$queryRaw<{ total: number }[]>`SELECT count(DISTINCT u.id)::int AS total ${de}`;
    return { itens: linhas.map((l) => ({ usuario: { id: l.id, nome: l.nome }, pontos: l.pontos })), total: total[0]?.total ?? 0 };
  }

  async registrarSemSolucao(ctx: ContextoTransacao, d: { usuarioId: Id; termo: string; totalSugestoes: number; itemId: Id }): Promise<void> {
    await tx(ctx).buscaSemSolucao.create({ data: { empresa_id: ctx.empresaId, usuario_id: d.usuarioId, termo: d.termo, total_sugestoes: d.totalSugestoes, item_id: d.itemId } });
  }
}
