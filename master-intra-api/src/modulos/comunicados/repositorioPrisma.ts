import { Prisma } from '@prisma/client';
import {
  FiltroCaixaEntrada,
  jsonValorSchema,
  PapelDestinatario,
  selecaoDestinatariosSchema,
  SituacaoDestinatario,
  StatusComunicado,
  TipoConteudo,
  type AnexoDto,
  type FinalidadeComunicadoDto,
  type Id,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento } from '../../compartilhado/utilitarios/listagem.js';
import type {
  ColunaOrdenacaoComunicado,
  ComunicadoListado,
  ComunicadoRegistro,
  DestinatarioRegistro,
  FiltroCaixa,
  FiltroEnviados,
  PosicionamentoRegistro,
  RepositorioComunicados,
} from './ports.js';

const tx = obterClienteTransacao;
const DIA_MS = 86_400_000;
const ENVIADOS: StatusComunicado[] = [StatusComunicado.EM_ANDAMENTO, StatusComunicado.CONCLUIDO];

const incluirComunicado = {
  finalidade: { select: { nome: true } },
  emissor: { select: { nome: true } },
} satisfies Prisma.ComunicadoInclude;
type ComunicadoRow = Prisma.ComunicadoGetPayload<{ include: typeof incluirComunicado }>;

function comunicado(r: ComunicadoRow): ComunicadoRegistro {
  const selecao = selecaoDestinatariosSchema.safeParse(r.selecao_destinatarios);
  return {
    id: r.id,
    numero: r.numero,
    assunto: r.assunto,
    corpoHtml: r.corpo_html,
    finalidadeId: r.finalidade_id,
    finalidadeNome: r.finalidade.nome,
    emissorId: r.emissor_id,
    emissorNome: r.emissor.nome,
    status: r.status,
    agendadoPara: r.agendado_para,
    enviadoEm: r.enviado_em,
    limiteRetorno: r.limite_retorno,
    concluidoEm: r.concluido_em,
    motivoConclusao: r.motivo_conclusao,
    concluidoPorId: r.concluido_por_id,
    exigePosicionamento: r.exige_posicionamento,
    bloquearComentarios: r.bloquear_comentarios,
    concluirSoComComentario: r.concluir_so_com_comentario,
    respostasRapidas: r.respostas_rapidas,
    avisarEmail: r.avisar_email,
    comunicadoOrigemId: r.comunicado_origem_id,
    selecao: selecao.success
      ? selecao.data
      : { responsaveis: [r.emissor_id], copias: [], copias_ocultas: [], segmentos: [], departamentos: [], unidades: [], cargos: [] },
    arquivadoEm: r.arquivado_em,
    canceladoEm: r.cancelado_em,
  };
}

const incluirDestinatario = { usuario: { select: { nome: true } } } satisfies Prisma.ComunicadoDestinatarioInclude;
type DestinatarioRow = Prisma.ComunicadoDestinatarioGetPayload<{ include: typeof incluirDestinatario }>;
function destinatario(r: DestinatarioRow): DestinatarioRegistro {
  return {
    id: r.id,
    comunicadoId: r.comunicado_id,
    usuarioId: r.usuario_id,
    usuarioNome: r.usuario.nome,
    papel: r.papel,
    oculto: r.oculto,
    situacao: r.situacao,
    lidoEm: r.lido_em,
    respondidoEm: r.respondido_em,
    dispensadoEm: r.dispensado_em,
  };
}

const incluirPosicionamento = { autor: { select: { nome: true } } } satisfies Prisma.ComunicadoPosicionamentoInclude;
type PosicionamentoRow = Prisma.ComunicadoPosicionamentoGetPayload<{ include: typeof incluirPosicionamento }>;
function posicionamento(r: PosicionamentoRow): PosicionamentoRegistro {
  return {
    id: r.id,
    destinatarioId: r.destinatario_id,
    autorId: r.autor_id,
    autorNome: r.autor.nome,
    tipo: r.tipo,
    respostaRapida: r.resposta_rapida,
    texto: r.texto,
    foraDoPrazo: r.fora_do_prazo,
    criadoEm: r.criado_em,
  };
}

const finalidade = (f: { id: number; nome: string; ativo: boolean }): FinalidadeComunicadoDto => ({ id: f.id, nome: f.nome, ativo: f.ativo });

function ordem(coluna: ColunaOrdenacaoComunicado, direcao: Prisma.SortOrder): Prisma.ComunicadoOrderByWithRelationInput[] {
  const campo: Prisma.ComunicadoOrderByWithRelationInput =
    coluna === 'enviado_em' || coluna === 'limite_retorno' ? { [coluna]: { sort: direcao, nulls: 'last' } } : { [coluna]: direcao };
  return [campo, { id: direcao }];
}

function filtroTexto(busca: string | undefined, finalidadeId: Id | undefined): Prisma.ComunicadoWhereInput[] {
  const filtros: Prisma.ComunicadoWhereInput[] = [];
  if (busca) {
    const numero = /^\d{1,9}$/.test(busca) ? Number(busca) : null;
    filtros.push({ OR: [{ assunto: { contains: busca, mode: 'insensitive' } }, ...(numero === null ? [] : [{ numero }])] });
  }
  if (finalidadeId !== undefined) filtros.push({ finalidade_id: finalidadeId });
  return filtros;
}

export class RepositorioComunicadosPrisma implements RepositorioComunicados {
  async proximoNumero(ctx: ContextoTransacao): Promise<number> {
    const [linha] = await tx(ctx).$queryRaw<{ valor: number }[]>`SELECT fn_incrementar_contador_empresa('COMUNICADO') AS valor`;
    if (!linha) throw new Error('contador de comunicados indisponível');
    return linha.valor;
  }

  async criar(ctx: ContextoTransacao, dados: Parameters<RepositorioComunicados['criar']>[1]): Promise<Id> {
    const r = await tx(ctx).comunicado.create({
      data: {
        empresa_id: ctx.empresaId,
        numero: dados.numero,
        emissor_id: dados.emissorId,
        comunicado_origem_id: dados.comunicadoOrigemId,
        status: StatusComunicado.AGENDADO,
        ...this.colunas(dados),
      },
      select: { id: true },
    });
    return r.id;
  }

  private colunas(d: Parameters<RepositorioComunicados['atualizar']>[2]) {
    return {
      assunto: d.assunto,
      corpo_html: d.corpoHtml,
      finalidade_id: d.finalidadeId,
      agendado_para: d.agendadoPara,
      limite_retorno: d.limiteRetorno,
      exige_posicionamento: d.exigePosicionamento,
      bloquear_comentarios: d.bloquearComentarios,
      concluir_so_com_comentario: d.concluirSoComComentario,
      respostas_rapidas: d.respostasRapidas,
      avisar_email: d.avisarEmail,
      selecao_destinatarios: d.selecao,
    };
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: Parameters<RepositorioComunicados['atualizar']>[2]): Promise<void> {
    await tx(ctx).comunicado.updateMany({ where: { id, status: StatusComunicado.AGENDADO }, data: this.colunas(dados) });
  }

  async buscar(ctx: ContextoTransacao, id: Id, opcoes: { bloquear?: boolean } = {}): Promise<ComunicadoRegistro | null> {
    if (opcoes.bloquear) await tx(ctx).$queryRaw`SELECT id FROM comunicados WHERE id = ${id} FOR UPDATE`;
    const r = await tx(ctx).comunicado.findUnique({ where: { id }, include: incluirComunicado });
    return r ? comunicado(r) : null;
  }

  async listarCaixa(ctx: ContextoTransacao, f: FiltroCaixa) {
    const doUsuario: Prisma.ComunicadoDestinatarioWhereInput = { usuario_id: f.usuarioId };
    const naoResponsavel: Prisma.ComunicadoDestinatarioWhereInput = { papel: { not: PapelDestinatario.RESPONSAVEL } };
    const filtroDest: Prisma.ComunicadoDestinatarioWhereInput =
      f.filtro === FiltroCaixaEntrada.NAO_RESPONDIDOS
        ? { ...doUsuario, OR: [{ papel: PapelDestinatario.RESPONSAVEL, situacao: SituacaoDestinatario.PENDENTE }, { ...naoResponsavel, lido_em: null }] }
        : f.filtro === FiltroCaixaEntrada.RESPONDIDOS
          ? {
              ...doUsuario,
              OR: [
                { situacao: { in: [SituacaoDestinatario.RESPONDIDO, SituacaoDestinatario.RESPONDIDO_FORA_PRAZO] } },
                { ...naoResponsavel, lido_em: { not: null } },
              ],
            }
          : doUsuario;
    const where: Prisma.ComunicadoWhereInput = {
      AND: [{ status: { in: ENVIADOS } }, { comunicado_destinatarios: { some: filtroDest } }, ...filtroTexto(f.busca, f.finalidadeId)],
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).comunicado.count({ where }),
      tx(ctx).comunicado.findMany({
        where,
        include: { ...incluirComunicado, comunicado_destinatarios: { where: doUsuario, select: { situacao: true } } },
        orderBy: ordem(f.ordenarPor, f.direcao),
        skip: deslocamento(f),
        take: f.por_pagina,
      }),
    ]);
    return { total, itens: linhas.map((r): ComunicadoListado => ({ comunicado: comunicado(r), minhaSituacao: r.comunicado_destinatarios[0]?.situacao ?? null })) };
  }

  async listarEnviados(ctx: ContextoTransacao, f: FiltroEnviados) {
    const where: Prisma.ComunicadoWhereInput = {
      AND: [
        f.emissorId === null ? {} : { emissor_id: f.emissorId },
        f.status === undefined ? {} : { status: f.status },
        f.arquivados ? { arquivado_em: { not: null } } : { arquivado_em: null },
        ...filtroTexto(f.busca, f.finalidadeId),
      ],
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).comunicado.count({ where }),
      tx(ctx).comunicado.findMany({ where, include: incluirComunicado, orderBy: ordem(f.ordenarPor, f.direcao), skip: deslocamento(f), take: f.por_pagina }),
    ]);
    return { total, itens: linhas.map((r): ComunicadoListado => ({ comunicado: comunicado(r), minhaSituacao: null })) };
  }

  async pendentesDoUsuario(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<ComunicadoListado[]> {
    const linhas = await tx(ctx).comunicado.findMany({
      where: {
        status: StatusComunicado.EM_ANDAMENTO,
        OR: [{ limite_retorno: null }, { limite_retorno: { gt: agora } }],
        comunicado_destinatarios: { some: { usuario_id: usuarioId, papel: PapelDestinatario.RESPONSAVEL, situacao: SituacaoDestinatario.PENDENTE } },
      },
      include: incluirComunicado,
      orderBy: [{ limite_retorno: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      take: 50,
    });
    return linhas.map((r) => ({ comunicado: comunicado(r), minhaSituacao: SituacaoDestinatario.PENDENTE }));
  }

  async inserirDestinatarios(ctx: ContextoTransacao, comunicadoId: Id, lote: Parameters<RepositorioComunicados['inserirDestinatarios']>[2]): Promise<number> {
    if (lote.length === 0) return 0;
    const r = await tx(ctx).comunicadoDestinatario.createMany({
      data: lote.map((d) => ({
        empresa_id: ctx.empresaId,
        comunicado_id: comunicadoId,
        usuario_id: d.usuarioId,
        papel: d.papel,
        oculto: d.oculto,
        origem: d.origem,
        origem_id: d.origemId,
      })),
      skipDuplicates: true,
    });
    return r.count;
  }

  async listarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id): Promise<DestinatarioRegistro[]> {
    const linhas = await tx(ctx).comunicadoDestinatario.findMany({
      where: { comunicado_id: comunicadoId },
      include: incluirDestinatario,
      orderBy: [{ papel: 'asc' }, { usuario: { nome: 'asc' } }],
    });
    return linhas.map(destinatario);
  }

  async buscarDestinatario(ctx: ContextoTransacao, comunicadoId: Id, usuarioId: Id): Promise<DestinatarioRegistro | null> {
    const r = await tx(ctx).comunicadoDestinatario.findUnique({
      where: { comunicado_id_usuario_id: { comunicado_id: comunicadoId, usuario_id: usuarioId } },
      include: incluirDestinatario,
    });
    return r ? destinatario(r) : null;
  }

  async contarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id) {
    const [linha] = await tx(ctx).$queryRaw<{ total: number; lidos: number; respondidos: number; pendentes: number; dispensados: number }[]>`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE lido_em IS NOT NULL)::int AS lidos,
             count(*) FILTER (WHERE situacao IN ('RESPONDIDO', 'RESPONDIDO_FORA_PRAZO'))::int AS respondidos,
             count(*) FILTER (WHERE papel = 'RESPONSAVEL' AND situacao = 'PENDENTE')::int AS pendentes,
             count(*) FILTER (WHERE situacao = 'DISPENSADO')::int AS dispensados
        FROM comunicado_destinatarios WHERE comunicado_id = ${comunicadoId}`;
    return linha ?? { total: 0, lidos: 0, respondidos: 0, pendentes: 0, dispensados: 0 };
  }

  contarResponsaveisPendentes(ctx: ContextoTransacao, comunicadoId: Id): Promise<number> {
    return tx(ctx).comunicadoDestinatario.count({
      where: { comunicado_id: comunicadoId, papel: PapelDestinatario.RESPONSAVEL, situacao: SituacaoDestinatario.PENDENTE },
    });
  }

  async marcarLido(ctx: ContextoTransacao, destinatarioId: Id, quando: Date): Promise<boolean> {
    const r = await tx(ctx).comunicadoDestinatario.updateMany({ where: { id: destinatarioId, lido_em: null }, data: { lido_em: quando } });
    return r.count === 1;
  }

  async registrarResposta(ctx: ContextoTransacao, destinatarioId: Id, situacao: SituacaoDestinatario, quando: Date): Promise<boolean> {
    const r = await tx(ctx).comunicadoDestinatario.updateMany({
      where: { id: destinatarioId, situacao: SituacaoDestinatario.PENDENTE },
      data: { situacao, respondido_em: quando },
    });
    return r.count === 1;
  }

  dispensarInativos(ctx: ContextoTransacao, quando: Date): Promise<{ comunicadoId: Id; usuarioId: Id }[]> {
    return tx(ctx).$queryRaw<{ comunicadoId: Id; usuarioId: Id }[]>`
      UPDATE comunicado_destinatarios d
         SET situacao = 'DISPENSADO', dispensado_em = ${quando}, atualizado_em = now()
        FROM comunicados c, usuarios u
       WHERE c.id = d.comunicado_id AND u.id = d.usuario_id
         AND c.status = 'EM_ANDAMENTO' AND d.papel = 'RESPONSAVEL' AND d.situacao = 'PENDENTE'
         AND (u.situacao = 'INATIVO' OR u.anonimizado_em IS NOT NULL)
      RETURNING d.comunicado_id AS "comunicadoId", d.usuario_id AS "usuarioId"`;
  }

  async marcarPublicado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    const r = await tx(ctx).comunicado.updateMany({ where: { id, status: StatusComunicado.AGENDADO }, data: { status: StatusComunicado.EM_ANDAMENTO, enviado_em: quando } });
    return r.count === 1;
  }

  async concluir(ctx: ContextoTransacao, id: Id, motivo: Parameters<RepositorioComunicados['concluir']>[2], quando: Date, porId: Id | null): Promise<boolean> {
    const r = await tx(ctx).comunicado.updateMany({
      where: { id, status: StatusComunicado.EM_ANDAMENTO },
      data: { status: StatusComunicado.CONCLUIDO, motivo_conclusao: motivo, concluido_em: quando, concluido_por_id: porId },
    });
    return r.count === 1;
  }

  async cancelar(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    const r = await tx(ctx).comunicado.updateMany({ where: { id, status: StatusComunicado.AGENDADO }, data: { status: StatusComunicado.CANCELADO, cancelado_em: quando } });
    return r.count === 1;
  }

  async definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void> {
    await tx(ctx).comunicado.update({ where: { id }, data: { arquivado_em: quando } });
  }

  async listarExpirados(ctx: ContextoTransacao, agora: Date): Promise<Id[]> {
    const linhas = await tx(ctx).comunicado.findMany({
      where: { status: StatusComunicado.EM_ANDAMENTO, limite_retorno: { lt: agora } },
      select: { id: true },
      take: 500,
    });
    return linhas.map((l) => l.id);
  }

  async listarParaLembrete(ctx: ContextoTransacao, agora: Date, dias: 1 | 3) {
    const linhas = await tx(ctx).comunicado.findMany({
      where: {
        status: StatusComunicado.EM_ANDAMENTO,
        limite_retorno: { gt: agora, lte: new Date(agora.getTime() + dias * DIA_MS) },
        ...(dias === 3 ? { lembrete_3d_em: null } : { lembrete_1d_em: null }),
      },
      select: {
        id: true,
        numero: true,
        assunto: true,
        emissor_id: true,
        comunicado_destinatarios: { where: { papel: PapelDestinatario.RESPONSAVEL, situacao: SituacaoDestinatario.PENDENTE }, select: { usuario_id: true } },
      },
      take: 200,
    });
    return linhas.map((l) => ({ id: l.id, numero: l.numero, assunto: l.assunto, emissorId: l.emissor_id, pendentes: l.comunicado_destinatarios.map((d) => d.usuario_id) }));
  }

  async marcarLembrete(ctx: ContextoTransacao, id: Id, dias: 1 | 3, quando: Date): Promise<void> {
    await tx(ctx).comunicado.update({ where: { id }, data: dias === 3 ? { lembrete_3d_em: quando } : { lembrete_1d_em: quando } });
  }

  async criarPosicionamento(ctx: ContextoTransacao, d: Parameters<RepositorioComunicados['criarPosicionamento']>[1]): Promise<PosicionamentoRegistro> {
    const r = await tx(ctx).comunicadoPosicionamento.create({
      data: {
        empresa_id: ctx.empresaId,
        comunicado_id: d.comunicadoId,
        destinatario_id: d.destinatarioId,
        autor_id: d.autorId,
        tipo: d.tipo,
        resposta_rapida: d.respostaRapida,
        texto: d.texto,
        fora_do_prazo: d.foraDoPrazo,
      },
      include: incluirPosicionamento,
    });
    return posicionamento(r);
  }

  async listarPosicionamentos(ctx: ContextoTransacao, comunicadoId: Id, autorId?: Id): Promise<PosicionamentoRegistro[]> {
    const linhas = await tx(ctx).comunicadoPosicionamento.findMany({
      where: { comunicado_id: comunicadoId, ...(autorId === undefined ? {} : { autor_id: autorId }) },
      include: incluirPosicionamento,
      orderBy: [{ criado_em: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(posicionamento);
  }

  async registrarEvento(ctx: ContextoTransacao, comunicadoId: Id, tipo: Parameters<RepositorioComunicados['registrarEvento']>[2], atorId: Id | null, detalhes: Parameters<RepositorioComunicados['registrarEvento']>[4]): Promise<void> {
    await tx(ctx).comunicadoEvento.create({
      data: { empresa_id: ctx.empresaId, comunicado_id: comunicadoId, tipo, ator_id: atorId, detalhes: detalhes === null ? Prisma.DbNull : detalhes },
    });
  }

  async listarEventos(ctx: ContextoTransacao, comunicadoId: Id) {
    const linhas = await tx(ctx).comunicadoEvento.findMany({
      where: { comunicado_id: comunicadoId },
      include: { ator: { select: { nome: true } } },
      orderBy: [{ ocorrido_em: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((e) => {
      const detalhes = jsonValorSchema.safeParse(e.detalhes);
      return {
        id: e.id,
        tipo: e.tipo,
        atorId: e.ator_id,
        atorNome: e.ator?.nome ?? null,
        detalhes: e.detalhes === null || !detalhes.success ? null : detalhes.data,
        ocorridoEm: e.ocorrido_em,
      };
    });
  }

  async vincularAnexos(ctx: ContextoTransacao, comunicadoId: Id, anexoIds: readonly Id[], enviadoPorId: Id): Promise<number> {
    const r = await tx(ctx).anexo.updateMany({
      where: { id: { in: [...anexoIds] }, enviado_por_id: enviadoPorId, recurso_id: null, excluido_em: null },
      data: { recurso_tipo: TipoConteudo.COMUNICADO, recurso_id: comunicadoId },
    });
    return r.count;
  }

  async listarAnexos(ctx: ContextoTransacao, comunicadoId: Id): Promise<AnexoDto[]> {
    const linhas = await tx(ctx).anexo.findMany({
      where: { recurso_tipo: TipoConteudo.COMUNICADO, recurso_id: comunicadoId, excluido_em: null },
      orderBy: { id: 'asc' },
    });
    return linhas.map((a) => ({
      id: a.id,
      recurso_tipo: a.recurso_tipo,
      recurso_id: a.recurso_id,
      nome_original: a.nome_original,
      mime_real: a.mime_real,
      tamanho_bytes: a.tamanho_bytes,
      sha256: a.sha256,
      status_antivirus: a.status_antivirus,
      criado_em: a.criado_em.toISOString(),
    }));
  }

  async listarFinalidades(ctx: ContextoTransacao, incluirInativas: boolean): Promise<FinalidadeComunicadoDto[]> {
    const linhas = await tx(ctx).finalidadeComunicado.findMany({ where: incluirInativas ? {} : { ativo: true }, orderBy: { nome: 'asc' } });
    return linhas.map(finalidade);
  }

  async buscarFinalidade(ctx: ContextoTransacao, id: Id): Promise<FinalidadeComunicadoDto | null> {
    const f = await tx(ctx).finalidadeComunicado.findUnique({ where: { id } });
    return f ? finalidade(f) : null;
  }

  async criarFinalidade(ctx: ContextoTransacao, dados: { nome: string; ativo: boolean }): Promise<FinalidadeComunicadoDto> {
    return finalidade(await tx(ctx).finalidadeComunicado.create({ data: { empresa_id: ctx.empresaId, nome: dados.nome, ativo: dados.ativo } }));
  }

  async atualizarFinalidade(ctx: ContextoTransacao, id: Id, dados: { nome: string; ativo: boolean }): Promise<FinalidadeComunicadoDto> {
    return finalidade(await tx(ctx).finalidadeComunicado.update({ where: { id }, data: { nome: dados.nome, ativo: dados.ativo } }));
  }
}
