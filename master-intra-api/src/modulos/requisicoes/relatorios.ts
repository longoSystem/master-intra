import {
  calcularPaginacaoMeta,
  StatusRequisicao,
  TipoCampoFormulario,
  type CampoFormularioDto,
  type ExportarFluxoQuery,
  type Id,
  type IndicadoresFluxoDto,
  type LinhaRelatorioFluxoDto,
  type PeriodoFluxoQuery,
  type ProdutividadeFluxoDto,
  type RelatorioFluxoQuery,
  type ValorResposta,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado, type ColunaPlanilha } from '../../compartilhado/exportacao/planilha.js';
import type { CifraCampos, ContextoTransacao } from '../../compartilhado/ports/index.js';
import { DIA_MS, deLocal } from '../../compartilhado/utilitarios/fuso.js';
import { atrasada, ServicoBaseRequisicoes, type DependenciasBaseRequisicoes, type Pagina } from './apoio.js';
import type { PeriodoFluxo, RequisicaoRegistro } from './ports.js';
import { arredondar, horasEntre, produtividade, sensivel } from './regras.js';
import { abrirRespostas } from './servico.js';

const LIMITE_EXPORTACAO = 5000;
const RESTRITO = 'Restrito';

export interface DependenciasRelatorios extends DependenciasBaseRequisicoes {
  cifra: CifraCampos;
}

/** Dias civis inclusivos → intervalo [de, ate). */
function periodoDe(fluxoId: Id, q: PeriodoFluxoQuery): PeriodoFluxo {
  return { fluxoId, de: deLocal(new Date(`${q.de}T00:00:00.000Z`)), ate: new Date(deLocal(new Date(`${q.ate}T00:00:00.000Z`)).getTime() + DIA_MS) };
}

/** Relatório, indicadores e produtividade do fluxo, só para quem o administra (RF-REQ-10/11). */
export class ServicoRelatoriosFluxo extends ServicoBaseRequisicoes<DependenciasRelatorios> {
  relatorio(ator: UsuarioAutenticado, fluxoId: Id, q: RelatorioFluxoQuery): Promise<Pagina<LinhaRelatorioFluxoDto>> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, fluxoId);
      const { itens, total } = await this.d.requisicoes.enviadasNoPeriodo(ctx, periodoDe(fluxoId, q), q);
      return { itens: await this.linhas(ctx, itens), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  indicadores(ator: UsuarioAutenticado, fluxoId: Id, q: PeriodoFluxoQuery): Promise<IndicadoresFluxoDto> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, fluxoId);
      const { itens, total } = await this.d.requisicoes.enviadasNoPeriodo(ctx, periodoDe(fluxoId, q));
      const agora = this.d.relogio.agora();
      const contar = <K extends string>(chaves: readonly K[]): [K, number][] => [...chaves.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<K, number>())];
      const duracoes = itens.flatMap((r) => (r.enviadaEm && r.concluidaEm ? [horasEntre(r.enviadaEm, r.concluidaEm)] : []));
      return {
        total,
        atrasadas: itens.filter((r) => atrasada(r, agora)).length,
        por_status: contar(itens.map((r) => r.status)).map(([status, n]) => ({ status, total: n })),
        por_etapa: contar(itens.flatMap((r) => (r.etapaAtual ? [r.etapaAtual.nome] : []))).map(([etapa, n]) => ({ etapa, total: n })),
        media_horas_conclusao: duracoes.length === 0 ? null : arredondar(duracoes.reduce((s, h) => s + h, 0) / duracoes.length),
      };
    });
  }

  produtividade(ator: UsuarioAutenticado, fluxoId: Id, q: PeriodoFluxoQuery): Promise<ProdutividadeFluxoDto> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, fluxoId);
      const { itens } = await this.d.requisicoes.enviadasNoPeriodo(ctx, periodoDe(fluxoId, q));
      return produtividade(await this.d.requisicoes.tramites(ctx, itens.map((r) => r.id)));
    });
  }

  /** Uma coluna por campo do formulário, reunindo as versões do período. */
  exportar(ator: UsuarioAutenticado, fluxoId: Id, q: ExportarFluxoQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    return this.executar(ator, async (ctx) => {
      const fluxo = await this.fluxoGerido(ctx, ator, fluxoId);
      const { itens, total } = await this.d.requisicoes.enviadasNoPeriodo(ctx, periodoDe(fluxoId, q), { pagina: 1, por_pagina: LIMITE_EXPORTACAO });
      if (total > LIMITE_EXPORTACAO) throw new ErroConflito('Há registros demais para exportar: reduza o período.');
      const linhas = await this.linhas(ctx, itens);
      const campos = new Map<string, CampoFormularioDto>();
      for (const id of [...new Set(itens.map((r) => r.versao.id))]) for (const c of (await this.versao(ctx, id)).campos) campos.set(c.chave, c);
      const nomes = await this.nomes(ctx, [...campos.values()], linhas);
      const col = (titulo: string, valor: (l: LinhaRelatorioFluxoDto) => string | number | null): ColunaPlanilha<LinhaRelatorioFluxoDto> => ({ titulo, valor });
      await this.auditar(ctx, meta, 'fluxo.relatorio.exportar', 'fluxos', fluxo.id, { de: q.de, ate: q.ate, total });
      return exportarPlanilha(q.formato, 'Requisicoes', [
        col('numero', (l) => l.numero),
        col('titulo', (l) => l.titulo ?? RESTRITO),
        col('solicitante', (l) => l.solicitante?.nome ?? RESTRITO),
        col('status', (l) => l.status),
        col('etapa', (l) => l.etapa),
        col('prazo_em', (l) => l.prazo_em),
        col('criado_em', (l) => l.criado_em),
        col('concluida_em', (l) => l.concluida_em),
        ...[...campos.values()].map((c) => col(c.rotulo, (l) => (l.respostas === null ? RESTRITO : textoResposta(c, l.respostas[c.chave] ?? null, nomes)))),
      ], linhas);
    });
  }

  private async linhas(ctx: ContextoTransacao, itens: readonly RequisicaoRegistro[]): Promise<LinhaRelatorioFluxoDto[]> {
    const gravadas = await this.d.requisicoes.respostas(ctx, itens.filter((r) => !sensivel(r)).map((r) => r.id));
    const porRequisicao = new Map<Id, typeof gravadas>();
    for (const g of gravadas) porRequisicao.set(g.requisicaoId, [...(porRequisicao.get(g.requisicaoId) ?? []), g]);
    return itens.map((r) => {
      const restrito = sensivel(r);
      return {
        id: r.id,
        numero: r.numero,
        restrito,
        titulo: restrito ? null : r.titulo,
        solicitante: restrito ? null : r.solicitante,
        status: r.status,
        etapa: r.status === StatusRequisicao.EM_ANDAMENTO ? (r.etapaAtual?.nome ?? null) : null,
        prazo_em: r.prazoEm?.toISOString() ?? null,
        criado_em: r.criadoEm.toISOString(),
        concluida_em: r.concluidaEm?.toISOString() ?? null,
        respostas: restrito ? null : abrirRespostas(porRequisicao.get(r.id) ?? [], this.d.cifra),
      };
    });
  }

  private async nomes(ctx: ContextoTransacao, campos: readonly CampoFormularioDto[], linhas: readonly LinhaRelatorioFluxoDto[]): Promise<Map<Id, string>> {
    const nomes = new Map<Id, string>();
    for (const c of campos.filter((x) => x.tipo === TipoCampoFormulario.USUARIO))
      for (const l of linhas) {
        const id = l.respostas?.[c.chave];
        if (typeof id === 'number' && !nomes.has(id)) nomes.set(id, (await this.d.requisicoes.solicitante(ctx, id))?.nome ?? String(id));
      }
    return nomes;
  }
}

function textoResposta(campo: CampoFormularioDto, valor: ValorResposta | null, nomes: ReadonlyMap<Id, string>): string | number | null {
  if (valor === null) return null;
  const rotuloDe = (v: string | number): string => campo.opcoes?.find((o) => o.valor === v)?.rotulo ?? String(v);
  if (campo.tipo === TipoCampoFormulario.ARQUIVO && Array.isArray(valor)) return `${valor.length} arquivo(s)`;
  if (Array.isArray(valor)) return valor.map(rotuloDe).join(', ');
  if (campo.tipo === TipoCampoFormulario.USUARIO && typeof valor === 'number') return nomes.get(valor) ?? String(valor);
  return typeof valor === 'number' ? valor : rotuloDe(valor);
}
