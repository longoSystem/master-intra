import type { Prisma } from '@prisma/client';
import {
  jsonValorSchema,
  MODULO_DO_CONTEUDO,
  ModuloCodigo,
  type ArmazenamentoModuloDto,
  type LogAuditoriaDto,
  type ModuloMenuAdminDto,
  type SalvarIdentidadeEntrada,
  type SalvarMenuEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { ColunaOrdenacaoAuditoria, FiltroAuditoria, IdentidadeGravada, RepositorioAdmin } from './ports.js';

const PADRAO_MENU = { icone: 'circle', cor: '#4338CA', ordem: 999 } as const;

function whereAuditoria(f: FiltroAuditoria): Prisma.LogAuditoriaWhereInput {
  return {
    ...(f.atorId ? { ator_id: f.atorId } : {}),
    ...(f.acao ? { acao: { startsWith: f.acao } } : {}),
    ...(f.entidade ? { entidade: f.entidade } : {}),
    ...(f.de || f.ate ? { ocorrido_em: { ...(f.de ? { gte: f.de } : {}), ...(f.ate ? { lte: f.ate } : {}) } } : {}),
  };
}

function log(l: Prisma.LogAuditoriaGetPayload<object>): LogAuditoriaDto {
  const antesDepois = l.antes_depois === null ? null : jsonValorSchema.safeParse(l.antes_depois);
  return {
    id: l.id.toString(),
    ocorrido_em: l.ocorrido_em.toISOString(),
    ator_id: l.ator_id,
    acao: l.acao,
    entidade: l.entidade,
    entidade_id: l.entidade_id,
    antes_depois: antesDepois?.success ? antesDepois.data : null,
    id_requisicao: l.id_requisicao,
  };
}

export class RepositorioAdminPrisma implements RepositorioAdmin {
  async listarMenu(ctx: ContextoTransacao): Promise<ModuloMenuAdminDto[]> {
    const tx = obterClienteTransacao(ctx);
    const [catalogo, configs] = await Promise.all([
      tx.modulo.findMany({ orderBy: { codigo: 'asc' } }),
      tx.moduloConfiguracao.findMany({ where: { unidade_id: null } }),
    ]);
    return catalogo
      .map((m) => {
        const c = configs.find((x) => x.codigo === m.codigo);
        return {
          codigo: m.codigo,
          nome_padrao: m.nome,
          area: m.area,
          fase: m.fase,
          ativo: c?.ativo ?? false,
          rotulo: c?.rotulo ?? m.nome.slice(0, 60),
          icone: c?.icone ?? PADRAO_MENU.icone,
          cor: c?.cor ?? PADRAO_MENU.cor,
          ordem: c?.ordem ?? PADRAO_MENU.ordem,
          grupo: c?.grupo ?? null,
        };
      })
      .sort((a, b) => a.ordem - b.ordem || a.codigo.localeCompare(b.codigo));
  }

  async salvarMenu(ctx: ContextoTransacao, modulos: SalvarMenuEntrada['modulos']): Promise<void> {
    const tx = obterClienteTransacao(ctx);
    for (const m of modulos) {
      const dados = { ativo: m.ativo, rotulo: m.rotulo, icone: m.icone, cor: m.cor, ordem: m.ordem, grupo: m.grupo ?? null };
      const existente = await tx.moduloConfiguracao.findFirst({
        where: { empresa_id: ctx.empresaId, codigo: m.codigo, unidade_id: null },
        select: { id: true },
      });
      if (existente) {
        await tx.moduloConfiguracao.update({ where: { id: existente.id }, data: dados });
      } else {
        await tx.moduloConfiguracao.create({ data: { empresa_id: ctx.empresaId, codigo: m.codigo, unidade_id: null, ...dados } });
      }
    }
  }

  async identidade(ctx: ContextoTransacao): Promise<IdentidadeGravada | null> {
    const c = await obterClienteTransacao(ctx).configuracaoSistema.findFirst();
    return c ? { nome_exibicao: c.nome_exibicao, cor_primaria: c.cor_primaria, cor_destaque: c.cor_destaque, logoChave: c.logo_chave } : null;
  }

  async salvarIdentidade(ctx: ContextoTransacao, dados: SalvarIdentidadeEntrada): Promise<void> {
    await obterClienteTransacao(ctx).configuracaoSistema.upsert({
      where: { empresa_id: ctx.empresaId },
      create: { empresa_id: ctx.empresaId, ...dados },
      update: dados,
    });
  }

  async definirLogo(ctx: ContextoTransacao, chave: string | null): Promise<string | null> {
    const tx = obterClienteTransacao(ctx);
    const atual = await tx.configuracaoSistema.findFirst({ select: { logo_chave: true } });
    await tx.configuracaoSistema.update({ where: { empresa_id: ctx.empresaId }, data: { logo_chave: chave } });
    return atual?.logo_chave ?? null;
  }

  async armazenamentoPorModulo(ctx: ContextoTransacao): Promise<ArmazenamentoModuloDto[]> {
    const grupos = await obterClienteTransacao(ctx).anexo.groupBy({
      by: ['recurso_tipo'],
      where: { excluido_em: null },
      _count: { _all: true },
      _sum: { tamanho_bytes: true },
    });
    const total = new Map<ModuloCodigo, ArmazenamentoModuloDto>();
    for (const g of grupos) {
      const modulo = g.recurso_tipo ? MODULO_DO_CONTEUDO[g.recurso_tipo] : ModuloCodigo.GER;
      const atual = total.get(modulo) ?? { modulo, arquivos: 0, bytes: 0 };
      total.set(modulo, { modulo, arquivos: atual.arquivos + g._count._all, bytes: atual.bytes + (g._sum.tamanho_bytes ?? 0) });
    }
    return [...total.values()].sort((a, b) => b.bytes - a.bytes);
  }

  async listarAuditoria(
    ctx: ContextoTransacao,
    filtro: FiltroAuditoria & { pagina: number; por_pagina: number; ordenarPor: ColunaOrdenacaoAuditoria; direcao: 'asc' | 'desc' },
  ): Promise<PaginaRegistros<LogAuditoriaDto>> {
    const tx = obterClienteTransacao(ctx);
    const where = whereAuditoria(filtro);
    const [linhas, total] = await Promise.all([
      tx.logAuditoria.findMany({
        where,
        orderBy: [{ [filtro.ordenarPor]: filtro.direcao }, { id: filtro.direcao }],
        skip: deslocamento(filtro),
        take: filtro.por_pagina,
      }),
      tx.logAuditoria.count({ where }),
    ]);
    return { itens: linhas.map(log), total };
  }

  async auditoriaParaExportar(ctx: ContextoTransacao, filtro: FiltroAuditoria, limite: number): Promise<LogAuditoriaDto[]> {
    const linhas = await obterClienteTransacao(ctx).logAuditoria.findMany({
      where: whereAuditoria(filtro),
      orderBy: { ocorrido_em: 'desc' },
      take: limite,
    });
    return linhas.map(log);
  }
}
