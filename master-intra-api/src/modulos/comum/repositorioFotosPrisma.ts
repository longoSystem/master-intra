import { StatusProcessamentoMidia, type Id, type PaginacaoEntrada, type ProgressoFotosDto } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { FotoProcessada, FotoRegistro, RepositorioFotos } from './fotos.js';

const tx = obterClienteTransacao;
const { PENDENTE, PROCESSADA, FALHOU } = StatusProcessamentoMidia;
const referencia = { select: { id: true, nome: true } } as const;

export function progressoDe(grupos: readonly { status_processamento: StatusProcessamentoMidia; _count: number }[]): ProgressoFotosDto {
  const de = (s: StatusProcessamentoMidia) => grupos.find((g) => g.status_processamento === s)?._count ?? 0;
  return { total: grupos.reduce((soma, g) => soma + g._count, 0), processadas: de(PROCESSADA), pendentes: de(PENDENTE), falhas: de(FALHOU) };
}

async function trocarArquivo(ctx: ContextoTransacao, f: FotoProcessada): Promise<void> {
  await tx(ctx).anexo.updateMany({ where: { id: f.anexoId }, data: { chave_armazenamento: f.chave, tamanho_bytes: f.tamanhoBytes, sha256: f.sha256 } });
}

export class RepositorioFotosAlbumPrisma implements RepositorioFotos {
  async adicionar(ctx: ContextoTransacao, donoId: Id, anexoId: Id): Promise<Id> {
    const { _max } = await tx(ctx).albumFoto.aggregate({ where: { album_id: donoId }, _max: { ordem: true } });
    const foto = await tx(ctx).albumFoto.create({ data: { empresa_id: ctx.empresaId, album_id: donoId, anexo_id: anexoId, ordem: (_max.ordem ?? -1) + 1 }, select: { id: true } });
    return foto.id;
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<FotoRegistro | null> {
    const l = await tx(ctx).albumFoto.findFirst({ where: { id, excluido_em: null }, include: { anexo: { select: { enviado_por: referencia } } } });
    return l && this.registro(l);
  }

  async listar(ctx: ContextoTransacao, donoId: Id, leitorId: Id | null, p: PaginacaoEntrada): Promise<PaginaRegistros<FotoRegistro>> {
    const where = {
      album_id: donoId,
      excluido_em: null,
      ...(leitorId === null ? {} : { ocultada_em: null, OR: [{ status_processamento: PROCESSADA }, { anexo: { enviado_por_id: leitorId } }] }),
    };
    const total = await tx(ctx).albumFoto.count({ where });
    const linhas = await tx(ctx).albumFoto.findMany({
      where,
      include: { anexo: { select: { enviado_por: referencia } } },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      skip: deslocamento(p),
      take: p.por_pagina,
    });
    return { itens: linhas.map((l) => this.registro(l)), total };
  }

  async progresso(ctx: ContextoTransacao, donoId: Id): Promise<ProgressoFotosDto> {
    const grupos = await tx(ctx).albumFoto.groupBy({ by: ['status_processamento'], where: { album_id: donoId, excluido_em: null }, _count: true });
    return progressoDe(grupos);
  }

  async naoProcessadas(ctx: ContextoTransacao, donoId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).albumFoto.findMany({ where: { album_id: donoId, excluido_em: null, status_processamento: { not: PROCESSADA } }, select: { id: true } });
    return linhas.map((l) => l.id);
  }

  async idsDoDono(ctx: ContextoTransacao, donoId: Id): Promise<Id[]> {
    return (await tx(ctx).albumFoto.findMany({ where: { album_id: donoId, excluido_em: null }, select: { id: true } })).map((l) => l.id);
  }

  async concluir(ctx: ContextoTransacao, id: Id, f: FotoProcessada): Promise<void> {
    await trocarArquivo(ctx, f);
    await tx(ctx).albumFoto.update({
      where: { id },
      data: { status_processamento: PROCESSADA, erro_processamento: null, miniatura_chave: f.miniaturaChave, largura: f.largura, altura: f.altura, metadados_removidos_em: f.quando },
    });
  }

  async definirStatus(ctx: ContextoTransacao, id: Id, status: StatusProcessamentoMidia, erro: string | null): Promise<void> {
    await tx(ctx).albumFoto.update({ where: { id }, data: { status_processamento: status, erro_processamento: erro } });
  }

  async legendar(ctx: ContextoTransacao, id: Id, legenda: string | null): Promise<void> {
    await tx(ctx).albumFoto.update({ where: { id }, data: { legenda } });
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).albumFoto.update({ where: { id }, data: { excluido_em: quando } });
  }

  private registro(l: {
    id: Id;
    album_id: Id;
    anexo_id: Id;
    miniatura_chave: string | null;
    legenda: string | null;
    largura: number | null;
    altura: number | null;
    status_processamento: StatusProcessamentoMidia;
    erro_processamento: string | null;
    ocultada_em: Date | null;
    anexo: { enviado_por: { id: Id; nome: string } };
  }): FotoRegistro {
    return {
      id: l.id,
      donoId: l.album_id,
      anexoId: l.anexo_id,
      enviadaPor: l.anexo.enviado_por,
      miniaturaChave: l.miniatura_chave,
      legenda: l.legenda,
      largura: l.largura,
      altura: l.altura,
      status: l.status_processamento,
      erro: l.erro_processamento,
      ocultada: l.ocultada_em !== null,
    };
  }
}

/** `evento_fotos` não guarda dimensões nem o motivo da falha. */
export class RepositorioFotosEventoPrisma implements RepositorioFotos {
  async adicionar(ctx: ContextoTransacao, donoId: Id, anexoId: Id, enviadaPorId: Id): Promise<Id> {
    return (await tx(ctx).eventoFoto.create({ data: { empresa_id: ctx.empresaId, evento_id: donoId, anexo_id: anexoId, enviado_por_id: enviadaPorId }, select: { id: true } })).id;
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<FotoRegistro | null> {
    const l = await tx(ctx).eventoFoto.findFirst({ where: { id, excluido_em: null }, include: { enviado_por: referencia } });
    return l && this.registro(l);
  }

  async listar(ctx: ContextoTransacao, donoId: Id, leitorId: Id | null, p: PaginacaoEntrada): Promise<PaginaRegistros<FotoRegistro>> {
    const where = {
      evento_id: donoId,
      excluido_em: null,
      ...(leitorId === null ? {} : { ocultada_em: null, OR: [{ status_processamento: PROCESSADA }, { enviado_por_id: leitorId }] }),
    };
    const total = await tx(ctx).eventoFoto.count({ where });
    const linhas = await tx(ctx).eventoFoto.findMany({ where, include: { enviado_por: referencia }, orderBy: { id: 'desc' }, skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map((l) => this.registro(l)), total };
  }

  async progresso(ctx: ContextoTransacao, donoId: Id): Promise<ProgressoFotosDto> {
    const grupos = await tx(ctx).eventoFoto.groupBy({ by: ['status_processamento'], where: { evento_id: donoId, excluido_em: null }, _count: true });
    return progressoDe(grupos);
  }

  async naoProcessadas(ctx: ContextoTransacao, donoId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).eventoFoto.findMany({ where: { evento_id: donoId, excluido_em: null, status_processamento: { not: PROCESSADA } }, select: { id: true } });
    return linhas.map((l) => l.id);
  }

  async idsDoDono(ctx: ContextoTransacao, donoId: Id): Promise<Id[]> {
    return (await tx(ctx).eventoFoto.findMany({ where: { evento_id: donoId, excluido_em: null }, select: { id: true } })).map((l) => l.id);
  }

  async concluir(ctx: ContextoTransacao, id: Id, f: FotoProcessada): Promise<void> {
    await trocarArquivo(ctx, f);
    await tx(ctx).eventoFoto.update({ where: { id }, data: { status_processamento: PROCESSADA, miniatura_chave: f.miniaturaChave } });
  }

  async definirStatus(ctx: ContextoTransacao, id: Id, status: StatusProcessamentoMidia): Promise<void> {
    await tx(ctx).eventoFoto.update({ where: { id }, data: { status_processamento: status } });
  }

  async legendar(ctx: ContextoTransacao, id: Id, legenda: string | null): Promise<void> {
    await tx(ctx).eventoFoto.update({ where: { id }, data: { legenda } });
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).eventoFoto.update({ where: { id }, data: { excluido_em: quando } });
  }

  private registro(l: {
    id: Id;
    evento_id: Id;
    anexo_id: Id;
    miniatura_chave: string | null;
    legenda: string | null;
    status_processamento: StatusProcessamentoMidia;
    ocultada_em: Date | null;
    enviado_por: { id: Id; nome: string };
  }): FotoRegistro {
    return {
      id: l.id,
      donoId: l.evento_id,
      anexoId: l.anexo_id,
      enviadaPor: l.enviado_por,
      miniaturaChave: l.miniatura_chave,
      legenda: l.legenda,
      largura: null,
      altura: null,
      status: l.status_processamento,
      erro: null,
      ocultada: l.ocultada_em !== null,
    };
  }
}
