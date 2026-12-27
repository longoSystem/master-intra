import { Prisma } from '@prisma/client';
import { inscritosCongeladosSchema, registroSorteioSchema, SituacaoEvento, SituacaoParticipacaoEvento, StatusSorteio, TipoConteudo, type Id, type PaginacaoEntrada } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { condicoesPublicavel, incluirConteudo, naOrdem, paginarIds, resumoDe } from '../comum/sqlPublicavel.js';
import type {
  ApuracaoSorteio,
  DadosEvento,
  DadosPremio,
  DadosSorteio,
  EventoRegistro,
  FiltroEventos,
  FiltroSorteios,
  ParticipanteRegistro,
  RepositorioEventos,
  RepositorioSorteios,
  ResultadoRegistro,
  SorteioRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const { CONFIRMADO, LISTA_ESPERA } = SituacaoParticipacaoEvento;
const referencia = { select: { id: true, nome: true } } as const;

const incluirEvento = {
  ...incluirConteudo,
  evento_participantes: { where: { situacao: { in: [CONFIRMADO, LISTA_ESPERA] } }, select: { usuario_id: true, situacao: true, ordem_espera: true } },
} satisfies Prisma.EventoInclude;
type LinhaEvento = Prisma.EventoGetPayload<{ include: typeof incluirEvento }>;

const colunasEvento = (d: DadosEvento) => ({
  inicio_em: d.inicioEm,
  termino_em: d.terminoEm,
  local: d.local,
  online: d.online,
  vagas: d.vagas,
  permite_fotos: d.permiteFotos,
});

export class RepositorioEventosPrisma implements RepositorioEventos {
  async categoriaValida(ctx: ContextoTransacao, categoriaId: Id): Promise<boolean> {
    return (await tx(ctx).categoria.count({ where: { id: categoriaId, modulo: 'EVE', excluido_em: null } })) > 0;
  }

  async criar(ctx: ContextoTransacao, conteudoId: Id, dados: DadosEvento): Promise<Id> {
    return (await tx(ctx).evento.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, ...colunasEvento(dados) }, select: { id: true } })).id;
  }

  async atualizar(ctx: ContextoTransacao, eventoId: Id, dados: DadosEvento): Promise<void> {
    await tx(ctx).evento.update({ where: { id: eventoId }, data: colunasEvento(dados) });
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<EventoRegistro | null> {
    return (await this.carregar(ctx, [conteudoId], usuarioId))[0] ?? null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroEventos): Promise<PaginaRegistros<EventoRegistro>> {
    const conds = condicoesPublicavel(TipoConteudo.EVENTO, f.leitor, f.agora, f.busca);
    if (f.situacao === SituacaoEvento.PROXIMO) conds.push(Prisma.sql`e.inicio_em > ${f.agora}`);
    if (f.situacao === SituacaoEvento.EM_ANDAMENTO) conds.push(Prisma.sql`e.inicio_em <= ${f.agora} AND e.termino_em > ${f.agora}`);
    if (f.situacao === SituacaoEvento.REALIZADO) conds.push(Prisma.sql`e.termino_em <= ${f.agora}`);
    if (f.intervalo) conds.push(Prisma.sql`e.inicio_em < ${f.intervalo.ate} AND e.termino_em >= ${f.intervalo.de}`);
    if (f.categoriaId !== undefined) conds.push(Prisma.sql`c.categoria_id = ${f.categoriaId}`);
    if (f.participacao) {
      const minha = Prisma.sql`SELECT 1 FROM evento_participantes p WHERE p.empresa_id = e.empresa_id AND p.evento_id = e.id AND p.usuario_id = ${f.usuarioId}`;
      conds.push(f.participacao === 'SEM_RESPOSTA' ? Prisma.sql`NOT EXISTS (${minha})` : Prisma.sql`EXISTS (${minha} AND p.situacao::text IN (${CONFIRMADO}, ${LISTA_ESPERA}))`);
    }
    const futuro = f.situacao === SituacaoEvento.PROXIMO || f.situacao === SituacaoEvento.EM_ANDAMENTO;
    const pagina = await paginarIds(
      ctx,
      Prisma.sql`c.id`,
      Prisma.sql`FROM eventos e JOIN conteudos c ON c.empresa_id = e.empresa_id AND c.id = e.conteudo_id WHERE ${Prisma.join(conds, ' AND ')}`,
      futuro ? Prisma.sql`e.inicio_em ASC, c.id ASC` : Prisma.sql`e.inicio_em DESC, c.id DESC`,
      f,
    );
    return { itens: naOrdem(pagina.itens, await this.carregar(ctx, pagina.itens, f.usuarioId)), total: pagina.total };
  }

  async travar(ctx: ContextoTransacao, conteudoId: Id): Promise<void> {
    await tx(ctx).$queryRaw`SELECT id FROM eventos WHERE conteudo_id = ${conteudoId} FOR NO KEY UPDATE`;
  }

  async responder(ctx: ContextoTransacao, eventoId: Id, usuarioId: Id, situacao: SituacaoParticipacaoEvento, quando: Date): Promise<void> {
    let ordem: number | null = null;
    if (situacao === LISTA_ESPERA) {
      const ultima = await tx(ctx).eventoParticipante.aggregate({ where: { evento_id: eventoId }, _max: { ordem_espera: true } });
      ordem = (ultima._max.ordem_espera ?? 0) + 1;
    }
    const dados = { situacao, ordem_espera: ordem, respondido_em: quando };
    await tx(ctx).eventoParticipante.upsert({
      where: { empresa_id_evento_id_usuario_id: { empresa_id: ctx.empresaId, evento_id: eventoId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, evento_id: eventoId, usuario_id: usuarioId, ...dados },
      update: dados,
    });
  }

  async fila(ctx: ContextoTransacao, eventoId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).eventoParticipante.findMany({ where: { evento_id: eventoId, situacao: LISTA_ESPERA }, orderBy: { ordem_espera: 'asc' }, select: { usuario_id: true } });
    return linhas.map((l) => l.usuario_id);
  }

  async confirmados(ctx: ContextoTransacao, eventoId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).eventoParticipante.findMany({ where: { evento_id: eventoId, situacao: CONFIRMADO }, select: { usuario_id: true } });
    return linhas.map((l) => l.usuario_id);
  }

  async participantes(ctx: ContextoTransacao, eventoId: Id, situacao: SituacaoParticipacaoEvento, p: PaginacaoEntrada): Promise<PaginaRegistros<ParticipanteRegistro>> {
    const where = { evento_id: eventoId, situacao };
    const inicio = deslocamento(p);
    const total = await tx(ctx).eventoParticipante.count({ where });
    const linhas = await tx(ctx).eventoParticipante.findMany({
      where,
      include: { usuario: referencia },
      orderBy: situacao === LISTA_ESPERA ? [{ ordem_espera: 'asc' }] : [{ usuario: { nome: 'asc' } }, { id: 'asc' }],
      skip: inicio,
      take: p.por_pagina,
    });
    const itens = linhas.map((l, i) => ({ usuario: l.usuario, situacao: l.situacao, posicaoEspera: situacao === LISTA_ESPERA ? inicio + i + 1 : null, respondidoEm: l.respondido_em }));
    return { itens, total };
  }

  async iniciandoEntre(ctx: ContextoTransacao, de: Date, ate: Date) {
    const linhas = await tx(ctx).evento.findMany({
      where: { inicio_em: { gt: de, lte: ate }, conteudo: { excluido_em: null, arquivado_em: null } },
      include: { conteudo: { select: { id: true, titulo: true } }, evento_participantes: { where: { situacao: CONFIRMADO }, select: { usuario_id: true } } },
    });
    return linhas.map((l) => ({ id: l.conteudo.id, titulo: l.conteudo.titulo, inicioEm: l.inicio_em, confirmados: l.evento_participantes.map((p) => p.usuario_id) }));
  }

  private async carregar(ctx: ContextoTransacao, conteudoIds: readonly Id[], usuarioId: Id): Promise<EventoRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const linhas = await tx(ctx).evento.findMany({ where: { conteudo_id: { in: [...conteudoIds] }, conteudo: { excluido_em: null } }, include: incluirEvento });
    const recusas = await tx(ctx).eventoParticipante.findMany({
      where: { usuario_id: usuarioId, evento_id: { in: linhas.map((l) => l.id) }, situacao: SituacaoParticipacaoEvento.RECUSADO },
      select: { evento_id: true },
    });
    const recusados = new Set(recusas.map((r) => r.evento_id));
    return linhas.map((l) => this.registro(l, usuarioId, recusados.has(l.id)));
  }

  private registro(l: LinhaEvento, usuarioId: Id, recusou: boolean): EventoRegistro {
    const espera = l.evento_participantes.filter((p) => p.situacao === LISTA_ESPERA).sort((a, b) => (a.ordem_espera ?? 0) - (b.ordem_espera ?? 0));
    const minha = l.evento_participantes.find((p) => p.usuario_id === usuarioId);
    return {
      ...resumoDe(l.conteudo),
      eventoId: l.id,
      inicioEm: l.inicio_em,
      terminoEm: l.termino_em,
      local: l.local,
      online: l.online,
      vagas: l.vagas,
      permiteFotos: l.permite_fotos,
      confirmados: l.evento_participantes.length - espera.length,
      emEspera: espera.length,
      minhaSituacao: minha?.situacao ?? (recusou ? SituacaoParticipacaoEvento.RECUSADO : null),
      minhaPosicaoEspera: minha?.situacao === LISTA_ESPERA ? espera.indexOf(minha) + 1 : null,
    };
  }
}

const incluirSorteio = {
  ...incluirConteudo,
  evento: { select: { conteudo_id: true } },
  sorteio_premios: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }] },
  _count: { select: { sorteio_inscricoes: true } },
} satisfies Prisma.SorteioInclude;

export class RepositorioSorteiosPrisma implements RepositorioSorteios {
  async criar(ctx: ContextoTransacao, conteudoId: Id, d: DadosSorteio, premios: readonly DadosPremio[]): Promise<void> {
    const { id } = await tx(ctx).sorteio.create({
      data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, evento_id: d.eventoId, inscricoes_ate: d.inscricoesAte, sorteio_em: d.sorteioEm },
      select: { id: true },
    });
    await this.gravarPremios(ctx, id, premios);
  }

  async atualizar(ctx: ContextoTransacao, sorteioId: Id, d: DadosSorteio, premios: readonly DadosPremio[] | null): Promise<void> {
    await tx(ctx).sorteio.update({ where: { id: sorteioId }, data: { evento_id: d.eventoId, inscricoes_ate: d.inscricoesAte, sorteio_em: d.sorteioEm } });
    if (!premios) return;
    await tx(ctx).sorteioPremio.deleteMany({ where: { sorteio_id: sorteioId } });
    await this.gravarPremios(ctx, sorteioId, premios);
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<SorteioRegistro | null> {
    return (await this.carregar(ctx, [conteudoId], usuarioId))[0] ?? null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroSorteios): Promise<PaginaRegistros<SorteioRegistro>> {
    const conds = condicoesPublicavel(TipoConteudo.SORTEIO, f.leitor, f.agora, f.busca);
    if (f.status === StatusSorteio.ABERTO) conds.push(Prisma.sql`s.status::text = 'ABERTO' AND s.inscricoes_ate > ${f.agora}`);
    else if (f.status === StatusSorteio.ENCERRADO) conds.push(Prisma.sql`(s.status::text = 'ENCERRADO' OR (s.status::text = 'ABERTO' AND s.inscricoes_ate <= ${f.agora}))`);
    else if (f.status) conds.push(Prisma.sql`s.status::text = ${f.status}`);
    if (f.eventoId !== undefined) conds.push(Prisma.sql`EXISTS (SELECT 1 FROM eventos e WHERE e.empresa_id = s.empresa_id AND e.id = s.evento_id AND e.conteudo_id = ${f.eventoId})`);
    if (f.inscrito) conds.push(Prisma.sql`EXISTS (SELECT 1 FROM sorteio_inscricoes i WHERE i.empresa_id = s.empresa_id AND i.sorteio_id = s.id AND i.usuario_id = ${f.usuarioId})`);
    const pagina = await paginarIds(
      ctx,
      Prisma.sql`c.id`,
      Prisma.sql`FROM sorteios s JOIN conteudos c ON c.empresa_id = s.empresa_id AND c.id = s.conteudo_id WHERE ${Prisma.join(conds, ' AND ')}`,
      Prisma.sql`s.sorteio_em DESC, c.id DESC`,
      f,
    );
    return { itens: naOrdem(pagina.itens, await this.carregar(ctx, pagina.itens, f.usuarioId)), total: pagina.total };
  }

  async travar(ctx: ContextoTransacao, conteudoId: Id): Promise<void> {
    await tx(ctx).$queryRaw`SELECT id FROM sorteios WHERE conteudo_id = ${conteudoId} FOR NO KEY UPDATE`;
  }

  async inscrever(ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id): Promise<boolean> {
    const { count } = await tx(ctx).sorteioInscricao.createMany({ data: [{ empresa_id: ctx.empresaId, sorteio_id: sorteioId, usuario_id: usuarioId }], skipDuplicates: true });
    return count > 0;
  }

  async cancelarInscricao(ctx: ContextoTransacao, sorteioId: Id, usuarioId: Id): Promise<boolean> {
    return (await tx(ctx).sorteioInscricao.deleteMany({ where: { sorteio_id: sorteioId, usuario_id: usuarioId } })).count > 0;
  }

  async inscritos(ctx: ContextoTransacao, sorteioId: Id): Promise<Id[]> {
    return (await tx(ctx).sorteioInscricao.findMany({ where: { sorteio_id: sorteioId }, select: { usuario_id: true } })).map((l) => l.usuario_id);
  }

  async definirStatus(ctx: ContextoTransacao, sorteioId: Id, status: StatusSorteio): Promise<void> {
    await tx(ctx).sorteio.update({ where: { id: sorteioId }, data: { status } });
  }

  async gravarResultado(ctx: ContextoTransacao, sorteioId: Id, executadoPorId: Id, a: ApuracaoSorteio): Promise<void> {
    const { id } = await tx(ctx).sorteioResultado.create({
      data: {
        empresa_id: ctx.empresaId,
        sorteio_id: sorteioId,
        executado_por_id: executadoPorId,
        executado_em: a.executadoEm,
        inscritos_congelados: a.inscritosCongelados,
        inscritos_hash: a.inscritosHash,
        algoritmo: a.algoritmo,
        registro_auditoria: a.registro,
      },
      select: { id: true },
    });
    await tx(ctx).sorteioGanhador.createMany({
      data: a.registro.map((p) => ({ empresa_id: ctx.empresaId, sorteio_id: sorteioId, resultado_id: id, premio_id: p.premio_id, unidade_premio: p.unidade_premio, usuario_id: p.usuario_id })),
    });
  }

  async resultado(ctx: ContextoTransacao, sorteioId: Id): Promise<ResultadoRegistro | null> {
    const r = await tx(ctx).sorteioResultado.findFirst({
      where: { sorteio_id: sorteioId },
      include: { executado_por: referencia, sorteio_ganhadores: { orderBy: { id: 'asc' }, include: { usuario: referencia, premio: { select: { nome: true } } } } },
    });
    return (
      r && {
        executadoEm: r.executado_em,
        executadoPor: r.executado_por,
        algoritmo: r.algoritmo,
        inscritosHash: r.inscritos_hash,
        inscritosCongelados: inscritosCongeladosSchema.parse(r.inscritos_congelados),
        registro: registroSorteioSchema.parse(r.registro_auditoria),
        ganhadores: r.sorteio_ganhadores.map((g) => ({ premioId: g.premio_id, premioNome: g.premio.nome, unidadePremio: g.unidade_premio, usuario: g.usuario })),
      }
    );
  }

  async aExecutar(ctx: ContextoTransacao, agora: Date) {
    const linhas = await tx(ctx).sorteio.findMany({
      where: { status: StatusSorteio.ABERTO, sorteio_em: { lte: agora }, conteudo: { excluido_em: null } },
      select: { conteudo: { select: { id: true, titulo: true, autor_id: true } } },
    });
    return linhas.map(({ conteudo: c }) => ({ id: c.id, titulo: c.titulo, autorId: c.autor_id }));
  }

  private async gravarPremios(ctx: ContextoTransacao, sorteioId: Id, premios: readonly DadosPremio[]): Promise<void> {
    await tx(ctx).sorteioPremio.createMany({ data: premios.map((p, ordem) => ({ empresa_id: ctx.empresaId, sorteio_id: sorteioId, ...p, ordem })) });
  }

  private async carregar(ctx: ContextoTransacao, conteudoIds: readonly Id[], usuarioId: Id): Promise<SorteioRegistro[]> {
    if (conteudoIds.length === 0) return [];
    const linhas = await tx(ctx).sorteio.findMany({
      where: { conteudo_id: { in: [...conteudoIds] }, conteudo: { excluido_em: null } },
      include: {
        ...incluirSorteio,
        sorteio_inscricoes: { where: { usuario_id: usuarioId }, select: { id: true } },
        sorteio_ganhadores: { where: { usuario_id: usuarioId }, select: { premio: { select: { nome: true } } } },
      },
    });
    return linhas.map((l) => ({
      ...resumoDe(l.conteudo),
      sorteioId: l.id,
      eventoId: l.evento?.conteudo_id ?? null,
      inscricoesAte: l.inscricoes_ate,
      sorteioEm: l.sorteio_em,
      status: l.status,
      premios: l.sorteio_premios.map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao, quantidade: p.quantidade, ordem: p.ordem })),
      totalInscritos: l._count.sorteio_inscricoes,
      inscrito: l.sorteio_inscricoes.length > 0,
      premioGanho: l.sorteio_ganhadores[0]?.premio.nome ?? null,
    }));
  }
}
