import {
  filtrosRelatorioSchema,
  type ContagemPrazosDto,
  type Id,
  type ModuloCodigo,
  type PaginacaoEntrada,
  type TipoIndicador,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AcessoBruto,
  ContagemEngajamento,
  DadosPerfilBruto,
  EntradaAcesso,
  FiltroConsultaIndicador,
  NovoAgregado,
  NovoRelatorio,
  PontoAgregado,
  PrazosConsolidados,
  RelatorioRegistro,
  RepositorioIndicadores,
} from './ports.js';

const REFERENCIA = { select: { id: true, nome: true } } as const;

export class RepositorioIndicadoresPrisma implements RepositorioIndicadores {
  async registrarAcesso(ctx: ContextoTransacao, entrada: EntradaAcesso): Promise<void> {
    await obterClienteTransacao(ctx).acessoRegistro.upsert({
      where: {
        empresa_id_data_usuario_id_modulo: {
          empresa_id: ctx.empresaId,
          data: entrada.data,
          usuario_id: entrada.usuarioId,
          modulo: entrada.modulo,
        },
      },
      create: {
        empresa_id: ctx.empresaId,
        data: entrada.data,
        usuario_id: entrada.usuarioId,
        modulo: entrada.modulo,
        unidade_id: entrada.unidadeId,
        departamento_id: entrada.departamentoId,
        quantidade: 1,
      },
      update: {
        quantidade: { increment: 1 },
        unidade_id: entrada.unidadeId,
        departamento_id: entrada.departamentoId,
      },
    });
  }

  async gravarAgregados(ctx: ContextoTransacao, itens: readonly NovoAgregado[]): Promise<void> {
    if (itens.length === 0) return;
    const prisma = obterClienteTransacao(ctx);
    const dataRef = itens[0]!.dataReferencia;
    await prisma.indicadorAgregado.deleteMany({
      where: { empresa_id: ctx.empresaId, data_referencia: dataRef, unidade_id: null, departamento_id: null, modulo: null },
    });
    await prisma.indicadorAgregado.createMany({
      data: itens.map((i) => ({
        empresa_id: ctx.empresaId,
        tipo: i.tipo,
        data_referencia: i.dataReferencia,
        unidade_id: i.unidadeId,
        departamento_id: i.departamentoId,
        modulo: i.modulo,
        valor: i.valor,
        tamanho_grupo: i.tamanhoGrupo,
      })),
    });
  }

  async ultimaAtualizacao(ctx: ContextoTransacao): Promise<Date | null> {
    const ultimo = await obterClienteTransacao(ctx).indicadorAgregado.findFirst({
      orderBy: { atualizado_em: 'desc' },
      select: { atualizado_em: true },
    });
    return ultimo?.atualizado_em ?? null;
  }

  async listarAcessos(ctx: ContextoTransacao, f: FiltroConsultaIndicador): Promise<AcessoBruto[]> {
    const linhas = await obterClienteTransacao(ctx).acessoRegistro.findMany({
      where: {
        data: { gte: new Date(`${f.de}T00:00:00.000Z`), lte: new Date(`${f.ate}T23:59:59.999Z`) },
        ...(f.unidadeId !== undefined ? { unidade_id: f.unidadeId } : {}),
        ...(f.departamentoId !== undefined ? { departamento_id: f.departamentoId } : {}),
        ...(f.usuariosIds !== undefined ? { usuario_id: { in: [...f.usuariosIds] } } : {}),
      },
      select: { data: true, usuario_id: true, modulo: true, unidade_id: true, departamento_id: true, quantidade: true },
    });
    return linhas.map((l) => ({
      data: l.data.toISOString().slice(0, 10),
      usuarioId: l.usuario_id,
      modulo: l.modulo as ModuloCodigo,
      unidadeId: l.unidade_id,
      departamentoId: l.departamento_id,
      quantidade: l.quantidade,
    }));
  }

  async listarAgregados(
    ctx: ContextoTransacao,
    f: Omit<FiltroConsultaIndicador, 'usuariosIds'> & { tipos?: readonly TipoIndicador[] },
  ): Promise<PontoAgregado[]> {
    const linhas = await obterClienteTransacao(ctx).indicadorAgregado.findMany({
      where: {
        data_referencia: { gte: new Date(`${f.de}T00:00:00.000Z`), lte: new Date(`${f.ate}T23:59:59.999Z`) },
        ...(f.unidadeId !== undefined ? { unidade_id: f.unidadeId } : {}),
        ...(f.departamentoId !== undefined ? { departamento_id: f.departamentoId } : {}),
        ...(f.tipos !== undefined ? { tipo: { in: [...f.tipos] } } : {}),
      },
      orderBy: { data_referencia: 'asc' },
    });
    return linhas.map((l) => ({
      tipo: l.tipo as TipoIndicador,
      data: l.data_referencia.toISOString().slice(0, 10),
      unidadeId: l.unidade_id,
      departamentoId: l.departamento_id,
      modulo: (l.modulo as ModuloCodigo | null) ?? null,
      valor: Number(l.valor),
      tamanhoGrupo: l.tamanho_grupo,
      atualizadoEm: l.atualizado_em,
    }));
  }

  async contarEngajamento(ctx: ContextoTransacao, f: Pick<FiltroConsultaIndicador, 'de' | 'ate' | 'usuariosIds'>): Promise<ContagemEngajamento> {
    const prisma = obterClienteTransacao(ctx);
    const inicio = new Date(`${f.de}T00:00:00.000Z`);
    const fim = new Date(`${f.ate}T23:59:59.999Z`);
    const filtroUsuario = f.usuariosIds !== undefined ? { in: [...f.usuariosIds] } : undefined;

    const [comentarios, reacoes, comunicadosRecebidos, comunicadosLidos] = await Promise.all([
      prisma.comentario.findMany({
        where: { criado_em: { gte: inicio, lte: fim }, ...(filtroUsuario ? { autor_id: filtroUsuario } : {}) },
        distinct: ['autor_id'],
        select: { autor_id: true },
      }),
      prisma.reacao.findMany({
        where: { criado_em: { gte: inicio, lte: fim }, ...(filtroUsuario ? { usuario_id: filtroUsuario } : {}) },
        distinct: ['usuario_id'],
        select: { usuario_id: true },
      }),
      prisma.comunicadoDestinatario.count({
        where: { criado_em: { gte: inicio, lte: fim }, ...(filtroUsuario ? { usuario_id: filtroUsuario } : {}) },
      }),
      prisma.comunicadoDestinatario.count({
        where: { criado_em: { gte: inicio, lte: fim }, lido_em: { not: null }, ...(filtroUsuario ? { usuario_id: filtroUsuario } : {}) },
      }),
    ]);

    const interagiram = new Set([...comentarios.map((c) => c.autor_id), ...reacoes.map((r) => r.usuario_id)]).size;
    return { ativosNoPeriodo: 0, interagiram, comunicadosRecebidos, comunicadosLidos };
  }

  async contarPrazos(ctx: ContextoTransacao, f: FiltroConsultaIndicador, agora: Date): Promise<PrazosConsolidados> {
    const prisma = obterClienteTransacao(ctx);
    const inicio = new Date(`${f.de}T00:00:00.000Z`);
    const fim = new Date(`${f.ate}T23:59:59.999Z`);
    const filtroResp = f.usuariosIds !== undefined ? { in: [...f.usuariosIds] } : undefined;

    const [reqs, tarefas] = await Promise.all([
      prisma.requisicao.findMany({
        where: {
          arquivada_em: null,
          ...(filtroResp ? { solicitante_id: filtroResp } : {}),
        },
        select: { status: true, prazo_em: true, concluida_em: true },
      }),
      prisma.tarefa.findMany({
        where: {
          excluido_em: null,
          arquivada_em: null,
          ...(filtroResp ? { responsavel_id: filtroResp } : {}),
        },
        select: { situacao: true, entrega_em: true, concluida_em: true },
      }),
    ]);

    const requisicoes: ContagemPrazosDto = { abertas: 0, no_prazo: 0, vencidas: 0, sem_prazo: 0, concluidas_no_periodo: 0 };
    for (const r of reqs) {
      if (r.status === 'CONCLUIDA') {
        if (r.concluida_em && r.concluida_em >= inicio && r.concluida_em <= fim) requisicoes.concluidas_no_periodo += 1;
      } else if (r.status !== 'RASCUNHO' && r.status !== 'CANCELADA') {
        requisicoes.abertas += 1;
        if (!r.prazo_em) requisicoes.sem_prazo += 1;
        else if (r.prazo_em < agora) requisicoes.vencidas += 1;
        else requisicoes.no_prazo += 1;
      }
    }

    const tarefasCont: ContagemPrazosDto = { abertas: 0, no_prazo: 0, vencidas: 0, sem_prazo: 0, concluidas_no_periodo: 0 };
    for (const t of tarefas) {
      if (t.situacao === 'CONCLUIDA') {
        if (t.concluida_em && t.concluida_em >= inicio && t.concluida_em <= fim) tarefasCont.concluidas_no_periodo += 1;
      } else if (t.situacao !== 'ARQUIVADA') {
        tarefasCont.abertas += 1;
        if (!t.entrega_em) tarefasCont.sem_prazo += 1;
        else if (t.entrega_em < agora) tarefasCont.vencidas += 1;
        else tarefasCont.no_prazo += 1;
      }
    }

    return { requisicoes, tarefas: tarefasCont };
  }

  async dadosPerfil(ctx: ContextoTransacao): Promise<DadosPerfilBruto[]> {
    const usuarios = await obterClienteTransacao(ctx).usuario.findMany({
      where: { externo: false, situacao: { not: 'INATIVO' }, desligado_em: null, anonimizado_em: null },
      select: {
        id: true,
        avatar_chave: true,
        nascimento: true,
        unidade: REFERENCIA,
        departamento: REFERENCIA,
        perfil_dados_pessoais: { select: { sobre: true, contato: true, cidade: true } },
        itens_curriculo: { take: 1, select: { id: true } },
      },
    });
    return usuarios.map((u) => ({
      usuarioId: u.id,
      unidade: u.unidade,
      departamento: u.departamento,
      temFoto: u.avatar_chave !== null,
      temSobre: Boolean(u.perfil_dados_pessoais?.sobre?.trim()),
      temTelefone: u.perfil_dados_pessoais?.contato !== null && u.perfil_dados_pessoais?.contato !== undefined,
      temNascimento: u.nascimento !== null,
      temCidade: Boolean(u.perfil_dados_pessoais?.cidade?.trim()),
      temCurriculo: u.itens_curriculo.length > 0,
    }));
  }

  private mapRelatorio(l: {
    id: number;
    nome: string;
    criado_por_id: number;
    tipo: string;
    filtros: unknown;
    formato: string;
    frequencia: string;
    ativo: boolean;
    proximo_envio_em: Date;
    ultimo_envio_em: Date | null;
    relatorio_destinatarios: Array<{ usuario: { id: number; nome: string } }>;
  }): RelatorioRegistro {
    return {
      id: l.id,
      nome: l.nome,
      criadoPorId: l.criado_por_id,
      tipo: l.tipo as TipoIndicador,
      filtros: filtrosRelatorioSchema.parse(l.filtros ?? {}),
      formato: l.formato as RelatorioRegistro['formato'],
      frequencia: l.frequencia as RelatorioRegistro['frequencia'],
      ativo: l.ativo,
      proximoEnvioEm: l.proximo_envio_em,
      ultimoEnvioEm: l.ultimo_envio_em,
      destinatarios: l.relatorio_destinatarios.map((d) => d.usuario),
    };
  }

  async listarRelatorios(ctx: ContextoTransacao, paginacao: PaginacaoEntrada): Promise<{ itens: RelatorioRegistro[]; total: number }> {
    const prisma = obterClienteTransacao(ctx);
    const where = { excluido_em: null };
    const [linhas, total] = await Promise.all([
      prisma.relatorioAgendado.findMany({
        where,
        include: { relatorio_destinatarios: { include: { usuario: REFERENCIA } } },
        orderBy: { id: 'desc' },
        skip: deslocamento(paginacao),
        take: paginacao.por_pagina,
      }),
      prisma.relatorioAgendado.count({ where }),
    ]);
    return { itens: linhas.map((l) => this.mapRelatorio(l)), total };
  }

  async buscarRelatorio(ctx: ContextoTransacao, id: Id): Promise<RelatorioRegistro | null> {
    const linha = await obterClienteTransacao(ctx).relatorioAgendado.findFirst({
      where: { id, excluido_em: null },
      include: { relatorio_destinatarios: { include: { usuario: REFERENCIA } } },
    });
    return linha ? this.mapRelatorio(linha) : null;
  }

  async criarRelatorio(ctx: ContextoTransacao, dados: NovoRelatorio): Promise<Id> {
    const prisma = obterClienteTransacao(ctx);
    const criado = await prisma.relatorioAgendado.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dados.nome,
        criado_por_id: dados.criadoPorId,
        tipo: dados.tipo,
        filtros: {
          ...(dados.filtros.unidade_id !== undefined ? { unidade_id: dados.filtros.unidade_id } : {}),
          ...(dados.filtros.departamento_id !== undefined ? { departamento_id: dados.filtros.departamento_id } : {}),
          ...(dados.filtros.periodo_dias !== undefined ? { periodo_dias: dados.filtros.periodo_dias } : {}),
        },
        formato: dados.formato,
        frequencia: dados.frequencia,
        ativo: dados.ativo,
        proximo_envio_em: dados.proximoEnvioEm,
        relatorio_destinatarios: {
          create: dados.destinatariosIds.map((usuarioId) => ({ empresa_id: ctx.empresaId, usuario_id: usuarioId })),
        },
      },
      select: { id: true },
    });
    return criado.id;
  }

  async atualizarRelatorio(ctx: ContextoTransacao, id: Id, dados: Omit<NovoRelatorio, 'criadoPorId'>): Promise<void> {
    const prisma = obterClienteTransacao(ctx);
    await prisma.relatorioDestinatario.deleteMany({ where: { relatorio_id: id } });
    await prisma.relatorioAgendado.update({
      where: { id },
      data: {
        nome: dados.nome,
        tipo: dados.tipo,
        filtros: {
          ...(dados.filtros.unidade_id !== undefined ? { unidade_id: dados.filtros.unidade_id } : {}),
          ...(dados.filtros.departamento_id !== undefined ? { departamento_id: dados.filtros.departamento_id } : {}),
          ...(dados.filtros.periodo_dias !== undefined ? { periodo_dias: dados.filtros.periodo_dias } : {}),
        },
        formato: dados.formato,
        frequencia: dados.frequencia,
        ativo: dados.ativo,
        proximo_envio_em: dados.proximoEnvioEm,
        relatorio_destinatarios: {
          create: dados.destinatariosIds.map((usuarioId) => ({ empresa_id: ctx.empresaId, usuario_id: usuarioId })),
        },
      },
    });
  }

  async excluirRelatorio(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void> {
    await obterClienteTransacao(ctx).relatorioAgendado.update({ where: { id }, data: { excluido_em: agora, ativo: false } });
  }

  async relatoriosDevidos(ctx: ContextoTransacao, agora: Date): Promise<RelatorioRegistro[]> {
    const linhas = await obterClienteTransacao(ctx).relatorioAgendado.findMany({
      where: { excluido_em: null, ativo: true, proximo_envio_em: { lte: agora } },
      include: { relatorio_destinatarios: { include: { usuario: REFERENCIA } } },
    });
    return linhas.map((l) => this.mapRelatorio(l));
  }

  async marcarEnviado(ctx: ContextoTransacao, id: Id, ultimoEnvioEm: Date, proximoEnvioEm: Date): Promise<void> {
    await obterClienteTransacao(ctx).relatorioAgendado.update({
      where: { id },
      data: { ultimo_envio_em: ultimoEnvioEm, proximo_envio_em: proximoEnvioEm },
    });
  }

  async contatosUsuarios(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Array<{ id: Id; nome: string; email: string }>> {
    if (ids.length === 0) return [];
    return obterClienteTransacao(ctx).usuario.findMany({
      where: { id: { in: [...ids] }, situacao: { not: 'INATIVO' }, desligado_em: null },
      select: { id: true, nome: true, email: true },
    });
  }
}
