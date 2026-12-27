import type { Prisma } from '@prisma/client';
import {
  BaseLegalLgpd,
  ModoEliminacaoLgpd,
  NOME_USUARIO_REMOVIDO,
  SituacaoUsuario,
  StatusSolicitacaoLgpd,
  TipoTermo,
  type ConsentimentoDto,
  type CriarIncidenteLgpdEntrada,
  type IncidenteLgpdDto,
  type OperacaoTratamentoDto,
  type SalvarOperacaoTratamentoEntrada,
  type StatusIncidenteLgpd,
} from '@master-intra/contratos';
import { executarComoUsuario, obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AlteracaoIncidente,
  AlteracaoSolicitacao,
  ComentarioTitular,
  DadosTitular,
  FiltroSolicitacoes,
  NovaSolicitacao,
  PoliticaVigente,
  RepositorioLgpd,
  SolicitacaoRegistro,
} from './ports.js';

type LinhaSolicitacao = Prisma.SolicitacaoLgpdGetPayload<object>;
type LinhaOperacao = Prisma.BaseLegalGetPayload<object>;
type LinhaIncidente = Prisma.IncidenteLgpdGetPayload<object>;

function solicitacao(l: LinhaSolicitacao): SolicitacaoRegistro {
  return {
    id: l.id,
    protocolo: l.protocolo,
    titularId: l.titular_id,
    tipo: l.tipo,
    status: l.status,
    descricao: l.descricao,
    prazoEm: l.prazo_em,
    respondidaEm: l.respondida_em,
    resposta: l.resposta,
    responsavelId: l.responsavel_id,
    criadoEm: l.criado_em,
  };
}

function operacao(l: LinhaOperacao): OperacaoTratamentoDto {
  return {
    id: l.id,
    modulo: l.modulo,
    tratamento: l.tratamento,
    finalidade: l.finalidade,
    base_legal: l.base_legal,
    dados_tratados: l.dados_tratados,
    retencao: l.retencao,
    ativo: l.ativo,
  };
}

function incidente(l: LinhaIncidente): IncidenteLgpdDto {
  return {
    id: l.id,
    titulo: l.titulo,
    descricao: l.descricao,
    gravidade: l.gravidade,
    status: l.status,
    detectado_em: l.detectado_em.toISOString(),
    comunicado_anpd_em: l.comunicado_anpd_em?.toISOString() ?? null,
    encerrado_em: l.encerrado_em?.toISOString() ?? null,
    registrado_por_id: l.registrado_por_id,
    criado_em: l.criado_em.toISOString(),
  };
}

function dadosOperacao(d: SalvarOperacaoTratamentoEntrada) {
  return {
    modulo: d.modulo ?? null,
    tratamento: d.tratamento,
    finalidade: d.finalidade,
    base_legal: d.base_legal,
    dados_tratados: d.dados_tratados,
    retencao: d.retencao,
    ativo: d.ativo,
  };
}

function dia(valor: Date | null): string | null {
  return valor ? valor.toISOString().slice(0, 10) : null;
}

/** Registros mantidos por obrigação legal mesmo após a eliminação (RF-LGP-06). */
const MANTIDOS_SEMPRE = [
  'logs_auditoria (append-only, guarda de 5 anos)',
  'solicitacoes_lgpd (comprovação do atendimento ao titular)',
  'aceites_termos (prova de aceite)',
  'fichas_medicas (guarda legal de saúde ocupacional, tratada fora do runtime)',
  'conteudos publicados (autoria exibida como "Usuário removido")',
];

export class RepositorioLgpdPrisma implements RepositorioLgpd {
  async politicaVigente(ctx: ContextoTransacao): Promise<PoliticaVigente | null> {
    const t = await obterClienteTransacao(ctx).termoVersao.findFirst({
      where: { tipo: TipoTermo.POLITICA_PRIVACIDADE, vigente_desde: { lte: new Date() } },
      orderBy: { versao: 'desc' },
    });
    return t ? { versao: t.versao, titulo: t.titulo, conteudo_html: t.conteudo_html, vigente_desde: t.vigente_desde.toISOString() } : null;
  }

  async listarOperacoes(ctx: ContextoTransacao, apenasAtivas: boolean): Promise<OperacaoTratamentoDto[]> {
    const linhas = await obterClienteTransacao(ctx).baseLegal.findMany({
      where: apenasAtivas ? { ativo: true } : {},
      orderBy: [{ modulo: 'asc' }, { tratamento: 'asc' }],
    });
    return linhas.map(operacao);
  }

  async criarOperacao(ctx: ContextoTransacao, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto> {
    return operacao(await obterClienteTransacao(ctx).baseLegal.create({ data: { empresa_id: ctx.empresaId, ...dadosOperacao(dados) } }));
  }

  async atualizarOperacao(ctx: ContextoTransacao, id: number, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto | null> {
    const tx = obterClienteTransacao(ctx);
    const r = await tx.baseLegal.updateMany({ where: { id }, data: dadosOperacao(dados) });
    if (r.count === 0) return null;
    const linha = await tx.baseLegal.findFirst({ where: { id } });
    return linha ? operacao(linha) : null;
  }

  async existeTratamento(ctx: ContextoTransacao, tratamento: string, excetoId?: number): Promise<boolean> {
    const total = await obterClienteTransacao(ctx).baseLegal.count({
      where: { tratamento: { equals: tratamento, mode: 'insensitive' }, ...(excetoId ? { id: { not: excetoId } } : {}) },
    });
    return total > 0;
  }

  async proximoSequencialProtocolo(ctx: ContextoTransacao, ano: number): Promise<number> {
    const chave = `lgpd_protocolo_${ano}`;
    const c = await obterClienteTransacao(ctx).contadorEmpresa.upsert({
      where: { empresa_id_chave: { empresa_id: ctx.empresaId, chave } },
      create: { empresa_id: ctx.empresaId, chave, valor: 1 },
      update: { valor: { increment: 1 } },
    });
    return c.valor;
  }

  async criarSolicitacao(ctx: ContextoTransacao, dados: NovaSolicitacao): Promise<SolicitacaoRegistro> {
    return solicitacao(
      await obterClienteTransacao(ctx).solicitacaoLgpd.create({
        data: {
          empresa_id: ctx.empresaId,
          titular_id: dados.titularId,
          tipo: dados.tipo,
          descricao: dados.descricao,
          protocolo: dados.protocolo,
          prazo_em: dados.prazoEm,
        },
      }),
    );
  }

  async listarSolicitacoes(ctx: ContextoTransacao, filtro: FiltroSolicitacoes): Promise<PaginaRegistros<SolicitacaoRegistro>> {
    const where: Prisma.SolicitacaoLgpdWhereInput = {
      ...(filtro.titularId ? { titular_id: filtro.titularId } : {}),
      ...(filtro.tipo ? { tipo: filtro.tipo } : {}),
      ...(filtro.vencidasAntesDe
        ? { prazo_em: { lt: filtro.vencidasAntesDe }, status: { in: [StatusSolicitacaoLgpd.ABERTA, StatusSolicitacaoLgpd.EM_ANALISE] } }
        : filtro.status
          ? { status: filtro.status }
          : {}),
    };
    const tx = obterClienteTransacao(ctx);
    const [linhas, total] = await Promise.all([
      tx.solicitacaoLgpd.findMany({ where, orderBy: [{ prazo_em: 'asc' }, { id: 'asc' }], skip: deslocamento(filtro), take: filtro.por_pagina }),
      tx.solicitacaoLgpd.count({ where }),
    ]);
    return { itens: linhas.map(solicitacao), total };
  }

  async todasSolicitacoesDoTitular(ctx: ContextoTransacao, titularId: number): Promise<SolicitacaoRegistro[]> {
    const linhas = await obterClienteTransacao(ctx).solicitacaoLgpd.findMany({ where: { titular_id: titularId }, orderBy: { id: 'asc' } });
    return linhas.map(solicitacao);
  }

  async buscarSolicitacao(ctx: ContextoTransacao, id: number): Promise<SolicitacaoRegistro | null> {
    const l = await obterClienteTransacao(ctx).solicitacaoLgpd.findFirst({ where: { id } });
    return l ? solicitacao(l) : null;
  }

  async atualizarSolicitacao(ctx: ContextoTransacao, id: number, dados: AlteracaoSolicitacao): Promise<SolicitacaoRegistro> {
    const l = await obterClienteTransacao(ctx).solicitacaoLgpd.update({
      where: { empresa_id_id: { empresa_id: ctx.empresaId, id } },
      data: {
        ...(dados.status ? { status: dados.status } : {}),
        ...(dados.responsavelId !== undefined ? { responsavel_id: dados.responsavelId } : {}),
        ...(dados.resposta ? { resposta: dados.resposta } : {}),
        ...(dados.respondidaEm ? { respondida_em: dados.respondidaEm } : {}),
      },
    });
    return solicitacao(l);
  }

  async listarConsentimentos(ctx: ContextoTransacao, usuarioId: number): Promise<ConsentimentoDto[]> {
    const bases = await obterClienteTransacao(ctx).baseLegal.findMany({
      where: { ativo: true, base_legal: BaseLegalLgpd.CONSENTIMENTO },
      orderBy: { tratamento: 'asc' },
      include: { consentimentos: { where: { usuario_id: usuarioId }, orderBy: { concedido_em: 'desc' }, take: 1 } },
    });
    return bases.map((b) => {
      const c = b.consentimentos[0];
      return {
        base_legal_id: b.id,
        tratamento: b.tratamento,
        finalidade: b.finalidade,
        concedido: c !== undefined && c.revogado_em === null,
        versao_texto: c?.versao_texto ?? null,
        concedido_em: c ? c.concedido_em.toISOString() : null,
        revogado_em: c?.revogado_em?.toISOString() ?? null,
      };
    });
  }

  async registrarConsentimento(
    ctx: ContextoTransacao,
    usuarioId: number,
    entrada: { baseLegalId: number; concedido: boolean; versaoTexto: string | null; agora: Date },
  ): Promise<boolean> {
    const tx = obterClienteTransacao(ctx);
    const base = await tx.baseLegal.count({ where: { id: entrada.baseLegalId, ativo: true, base_legal: BaseLegalLgpd.CONSENTIMENTO } });
    if (base === 0) return false;
    const ativos = { usuario_id: usuarioId, base_legal_id: entrada.baseLegalId, revogado_em: null };
    if (!entrada.concedido) {
      await tx.consentimento.updateMany({ where: ativos, data: { revogado_em: entrada.agora } });
      return true;
    }
    if ((await tx.consentimento.count({ where: ativos })) === 0) {
      await tx.consentimento.create({
        data: {
          empresa_id: ctx.empresaId,
          usuario_id: usuarioId,
          base_legal_id: entrada.baseLegalId,
          versao_texto: entrada.versaoTexto,
          concedido_em: entrada.agora,
        },
      });
    }
    return true;
  }

  async dadosTitular(ctx: ContextoTransacao, usuarioId: number): Promise<DadosTitular | null> {
    const u = await obterClienteTransacao(ctx).usuario.findFirst({ where: { id: usuarioId, anonimizado_em: null } });
    return u
      ? {
          id: u.id,
          nome: u.nome,
          email: u.email,
          telefone: u.telefone,
          ramal: u.ramal,
          matricula: u.matricula,
          nascimento: dia(u.nascimento),
          admissao: dia(u.admissao),
        }
      : null;
  }

  async comentariosDoTitular(ctx: ContextoTransacao, usuarioId: number): Promise<ComentarioTitular[]> {
    const linhas = await obterClienteTransacao(ctx).comentario.findMany({
      where: { autor_id: usuarioId, excluido_em: null },
      orderBy: { id: 'asc' },
      select: { id: true, conteudo_id: true, texto: true, criado_em: true },
    });
    return linhas.map((c) => ({ id: c.id, conteudo_id: c.conteudo_id, texto: c.texto, criado_em: c.criado_em.toISOString() }));
  }

  /** Notificações têm RLS do titular: conta "como usuário" (savepoint), sem BYPASSRLS. */
  contarNotificacoes(ctx: ContextoTransacao, usuarioId: number): Promise<number> {
    return executarComoUsuario(ctx, usuarioId, (tx) => tx.notificacao.count({ where: { usuario_id: usuarioId } }));
  }

  async eliminarTitular(ctx: ContextoTransacao, usuarioId: number, modo: ModoEliminacaoLgpd, agora: Date): Promise<string[]> {
    const tx = obterClienteTransacao(ctx);
    const doUsuario = { usuario_id: usuarioId };
    await tx.usuario.update({
      where: { empresa_id_id: { empresa_id: ctx.empresaId, id: usuarioId } },
      data: {
        nome: NOME_USUARIO_REMOVIDO,
        email: `removido-${usuarioId}@anonimizado.invalid`,
        cpf_cifrado: null,
        cpf_hash: null,
        matricula: null,
        nascimento: null,
        telefone: null,
        ramal: null,
        avatar_chave: null,
        situacao: SituacaoUsuario.INATIVO,
        anonimizado_em: agora,
      },
    });
    await tx.sessao.updateMany({ where: { ...doUsuario, revogada_em: null }, data: { revogada_em: agora, motivo_revogacao: 'lgpd_eliminacao' } });
    await tx.credencialUsuario.deleteMany({ where: doUsuario });
    await tx.perfilDadosPessoais.deleteMany({ where: doUsuario });
    await tx.itemCurriculo.deleteMany({ where: doUsuario });
    await tx.usuarioEtiqueta.deleteMany({ where: doUsuario });
    await tx.rascunho.deleteMany({ where: doUsuario });
    await tx.consentimento.updateMany({ where: { ...doUsuario, revogado_em: null }, data: { revogado_em: agora } });
    await executarComoUsuario(ctx, usuarioId, (t) => t.notificacao.deleteMany({ where: doUsuario }));
    if (modo === ModoEliminacaoLgpd.EXCLUIR) {
      await tx.comentario.updateMany({ where: { autor_id: usuarioId, excluido_em: null }, data: { excluido_em: agora } });
      await tx.anexo.updateMany({ where: { enviado_por_id: usuarioId, recurso_id: null, excluido_em: null }, data: { excluido_em: agora } });
      return MANTIDOS_SEMPRE;
    }
    return [...MANTIDOS_SEMPRE, 'comentarios (mantidos com autoria anonimizada)'];
  }

  async listarIncidentes(
    ctx: ContextoTransacao,
    filtro: { status?: StatusIncidenteLgpd; pagina: number; por_pagina: number },
  ): Promise<PaginaRegistros<IncidenteLgpdDto>> {
    const where: Prisma.IncidenteLgpdWhereInput = filtro.status ? { status: filtro.status } : {};
    const tx = obterClienteTransacao(ctx);
    const [linhas, total] = await Promise.all([
      tx.incidenteLgpd.findMany({ where, orderBy: { detectado_em: 'desc' }, skip: deslocamento(filtro), take: filtro.por_pagina }),
      tx.incidenteLgpd.count({ where }),
    ]);
    return { itens: linhas.map(incidente), total };
  }

  async criarIncidente(ctx: ContextoTransacao, dados: CriarIncidenteLgpdEntrada, registradoPorId: number): Promise<IncidenteLgpdDto> {
    return incidente(
      await obterClienteTransacao(ctx).incidenteLgpd.create({
        data: {
          empresa_id: ctx.empresaId,
          titulo: dados.titulo,
          descricao: dados.descricao,
          gravidade: dados.gravidade,
          detectado_em: new Date(dados.detectado_em),
          registrado_por_id: registradoPorId,
        },
      }),
    );
  }

  async buscarIncidente(ctx: ContextoTransacao, id: number): Promise<IncidenteLgpdDto | null> {
    const l = await obterClienteTransacao(ctx).incidenteLgpd.findFirst({ where: { id } });
    return l ? incidente(l) : null;
  }

  async atualizarIncidente(ctx: ContextoTransacao, id: number, dados: AlteracaoIncidente): Promise<IncidenteLgpdDto> {
    return incidente(
      await obterClienteTransacao(ctx).incidenteLgpd.update({
        where: { empresa_id_id: { empresa_id: ctx.empresaId, id } },
        data: {
          ...(dados.status ? { status: dados.status } : {}),
          ...(dados.gravidade ? { gravidade: dados.gravidade } : {}),
          ...(dados.descricao ? { descricao: dados.descricao } : {}),
          ...(dados.comunicadoAnpdEm !== undefined ? { comunicado_anpd_em: dados.comunicadoAnpdEm } : {}),
          ...(dados.encerradoEm !== undefined ? { encerrado_em: dados.encerradoEm } : {}),
        },
      }),
    );
  }

  async descartarRascunhosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<number> {
    return (await obterClienteTransacao(ctx).rascunho.deleteMany({ where: { atualizado_em: { lt: antesDe } } })).count;
  }

  async descartarAnexosExcluidosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<string[]> {
    const tx = obterClienteTransacao(ctx);
    // Mídias mantêm a referência ao anexo (FK Restrict) e já tiveram o arquivo apagado na exclusão.
    const semReferencia = { evento_fotos: { is: null }, album_fotos: { is: null }, videos: { none: {} }, ideias: { none: {} }, reservas: { none: {} }, versoes_arquivo: { none: {} } };
    const linhas = await tx.anexo.findMany({ where: { excluido_em: { lt: antesDe }, ...semReferencia }, select: { id: true, chave_armazenamento: true }, take: 500 });
    if (linhas.length === 0) return [];
    await tx.anexo.deleteMany({ where: { id: { in: linhas.map((l) => l.id) } } });
    return linhas.map((l) => l.chave_armazenamento);
  }
}
