import {
  calcularPaginacaoMeta,
  CaixaRequisicao,
  ModuloCodigo,
  SituacaoListaRequisicao,
  StatusRequisicao,
  TipoPendencia,
  type CaixasRequisicaoDto,
  type CriarDelegacaoEntrada,
  type DelegacaoDto,
  type EtiquetaRequisicaoDto,
  type Id,
  type IndicadoresRequisicoesDto,
  type ListarRequisicoesQuery,
  type MeuFluxoDto,
  type PendenciaDto,
  type RequisicaoResumoDto,
  type SalvarEtiquetaRequisicaoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import { ServicoBaseRequisicoes, type DependenciasBaseRequisicoes, type Pagina } from './apoio.js';
import type { ColunaRequisicao, ContagemFluxo, DelegacaoRegistro } from './ports.js';
import { linkRequisicao, rotulo } from './tramitador.js';

const COLUNAS: readonly ColunaRequisicao[] = ['numero', 'titulo', 'criado_em', 'ultima_movimentacao_em', 'prazo_em'];
const somar = (contagem: readonly ContagemFluxo[], campo: 'total' | 'emAndamento'): number => contagem.reduce((s, c) => s + c[campo], 0);

const delegacaoDto = ({ inicioEm, fimEm, revogadaEm, ...d }: DelegacaoRegistro): DelegacaoDto => ({
  ...d,
  inicio_em: inicioEm.toISOString(),
  fim_em: fimEm.toISOString(),
  revogada_em: revogadaEm?.toISOString() ?? null,
});

/** Caixas, contagens e organização pessoal (etiquetas e delegações). */
export class ServicoConsultasRequisicoes extends ServicoBaseRequisicoes<DependenciasBaseRequisicoes> {
  listar(ator: UsuarioAutenticado, q: ListarRequisicoesQuery): Promise<Pagina<RequisicaoResumoDto>> {
    const ordenarPor = resolverOrdenacao(q.ordenar_por, COLUNAS, 'ultima_movimentacao_em');
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const { itens, total } = await this.d.requisicoes.listar(ctx, acesso, {
        pagina: q.pagina,
        por_pagina: q.por_pagina,
        caixa: q.caixa,
        situacao: q.situacao,
        status: q.status,
        fluxoId: q.fluxo_id,
        etiquetaId: q.etiqueta_id,
        paradaDesde: q.sem_atualizacao_dias === undefined ? undefined : new Date(acesso.agora.getTime() - q.sem_atualizacao_dias * DIA_MS),
        busca: q.busca,
        ordenarPor,
        direcao: q.direcao,
      });
      return { itens: await this.resumos(ctx, acesso, itens), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  caixas(ator: UsuarioAutenticado): Promise<CaixasRequisicaoDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const contar = async (caixa: CaixaRequisicao): Promise<number> => somar(await this.d.requisicoes.contarPorFluxo(ctx, acesso, caixa), 'emAndamento');
      return {
        entrada: await contar(CaixaRequisicao.ENTRADA),
        saida: await contar(CaixaRequisicao.SAIDA),
        pendentes: await contar(CaixaRequisicao.PENDENTES),
        todas: await contar(CaixaRequisicao.TODAS),
      };
    });
  }

  /** Fluxos de que é gestor (mesmo sem requisições) e os que têm requisições visíveis a ele (RF-REQ-08). */
  meusFluxos(ator: UsuarioAutenticado): Promise<MeuFluxoDto[]> {
    return this.executar(ator, async (ctx) => {
      const contagem = await this.d.requisicoes.contarPorFluxo(ctx, await this.acesso(ctx, ator), CaixaRequisicao.TODAS);
      const geridos = (await this.d.fluxos.listarFluxos(ctx)).filter((f) => f.gestor.id === ator.usuarioId);
      const ids = new Set(geridos.map((f) => f.id));
      return [
        ...contagem.map((c) => ({ ...c.fluxo, gestor: ids.has(c.fluxo.id), total: c.total, em_andamento: c.emAndamento })),
        ...geridos.filter((f) => !contagem.some((c) => c.fluxo.id === f.id)).map((f) => ({ id: f.id, nome: f.nome, gestor: true, total: 0, em_andamento: 0 })),
      ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    });
  }

  indicadores(ator: UsuarioAutenticado): Promise<IndicadoresRequisicoesDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const todas = await this.d.requisicoes.contarPorFluxo(ctx, acesso, CaixaRequisicao.TODAS);
      return {
        atribuidas_a_mim: somar(await this.d.requisicoes.contarPorFluxo(ctx, acesso, CaixaRequisicao.PENDENTES), 'emAndamento'),
        pendentes: somar(todas, 'emAndamento'),
        todas: somar(todas, 'total'),
        por_fluxo: todas.map((c) => ({ fluxo: c.fluxo, total: c.total, em_andamento: c.emAndamento })),
      };
    });
  }

  /** "Minhas pendências" (RF-INI-11). */
  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      const { itens } = await this.d.requisicoes.listar(ctx, await this.acesso(ctx, ator), {
        pagina: 1,
        por_pagina: 100,
        caixa: CaixaRequisicao.PENDENTES,
        situacao: SituacaoListaRequisicao.EM_ANDAMENTO,
        ordenarPor: 'prazo_em',
        direcao: 'asc',
      });
      return itens.map((r) => ({
        tipo: TipoPendencia.REQUISICAO,
        id: r.id,
        titulo: `${r.status === StatusRequisicao.DEVOLVIDA ? 'Ajustar' : 'Decidir'}: ${rotulo(r)}`,
        prazo: r.status === StatusRequisicao.DEVOLVIDA ? null : (r.prazoEm?.toISOString() ?? null),
        link: linkRequisicao(r.id),
      }));
    });
  }

  // ------------------------------------------------------------- etiquetas (RF-REQ-13)
  listarEtiquetas(ator: UsuarioAutenticado): Promise<EtiquetaRequisicaoDto[]> {
    return this.executar(ator, (ctx) => this.d.requisicoes.listarEtiquetas(ctx, ator.usuarioId));
  }

  salvarEtiqueta(ator: UsuarioAutenticado, id: Id | null, dados: SalvarEtiquetaRequisicaoEntrada): Promise<EtiquetaRequisicaoDto> {
    return this.executar(ator, async (ctx) => {
      if (id !== null) await this.exigirEtiquetas(ctx, ator, [id]);
      return { id: await this.d.requisicoes.salvarEtiqueta(ctx, ator.usuarioId, id, dados), ...dados };
    });
  }

  excluirEtiqueta(ator: UsuarioAutenticado, id: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirEtiquetas(ctx, ator, [id]);
      await this.d.requisicoes.excluirEtiqueta(ctx, id);
    });
  }

  etiquetar(ator: UsuarioAutenticado, requisicaoId: Id, etiquetaIds: readonly Id[]): Promise<EtiquetaRequisicaoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.visivel(ctx, await this.acesso(ctx, ator), requisicaoId);
      const ids = [...new Set(etiquetaIds)];
      await this.exigirEtiquetas(ctx, ator, ids);
      await this.d.requisicoes.etiquetar(ctx, ator.usuarioId, requisicaoId, ids);
      return (await this.d.requisicoes.listarEtiquetas(ctx, ator.usuarioId)).filter((e) => ids.includes(e.id));
    });
  }

  private async exigirEtiquetas(ctx: ContextoTransacao, ator: UsuarioAutenticado, ids: readonly Id[]): Promise<void> {
    const minhas = new Set((await this.d.requisicoes.listarEtiquetas(ctx, ator.usuarioId)).map((e) => e.id));
    if (ids.some((id) => !minhas.has(id))) throw new ErroNaoEncontrado('Etiqueta não encontrada.');
  }

  // ------------------------------------------------------------- delegações (RF-REQ-22)
  listarDelegacoes(ator: UsuarioAutenticado): Promise<DelegacaoDto[]> {
    return this.executar(ator, async (ctx) => (await this.d.requisicoes.listarDelegacoes(ctx, ator.usuarioId)).map(delegacaoDto));
  }

  delegar(ator: UsuarioAutenticado, dados: CriarDelegacaoEntrada, meta: MetadadosRequisicao): Promise<DelegacaoDto> {
    return this.executar(ator, async (ctx) => {
      if (dados.delegado_id === ator.usuarioId) throw new ErroValidacao(undefined, { delegado_id: ['Escolha outra pessoa'] });
      if (new Date(dados.fim_em) <= this.d.relogio.agora()) throw new ErroValidacao(undefined, { fim_em: ['O período já terminou'] });
      await this.exigirAtivo(ctx, dados.delegado_id, 'delegado_id');
      if (dados.fluxo_id !== null && !(await this.d.fluxos.buscarFluxo(ctx, dados.fluxo_id))) throw new ErroValidacao(undefined, { fluxo_id: ['Fluxo inexistente'] });
      const id = await this.d.requisicoes.criarDelegacao(ctx, {
        deleganteId: ator.usuarioId,
        delegadoId: dados.delegado_id,
        fluxoId: dados.fluxo_id,
        inicioEm: new Date(dados.inicio_em),
        fimEm: new Date(dados.fim_em),
        motivo: dados.motivo,
      });
      await this.auditar(ctx, meta, 'requisicao.delegacao.criar', 'delegacoes_aprovacao', id, {
        delegado_id: dados.delegado_id,
        fluxo_id: dados.fluxo_id,
        inicio_em: dados.inicio_em,
        fim_em: dados.fim_em,
      });
      return delegacaoDto(await this.delegacaoDada(ctx, ator, id));
    });
  }

  revogarDelegacao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const d = await this.delegacaoDada(ctx, ator, id);
      if (d.revogadaEm !== null) return;
      await this.d.requisicoes.revogarDelegacao(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'requisicao.delegacao.revogar', 'delegacoes_aprovacao', id);
    });
  }

  private async delegacaoDada(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<DelegacaoRegistro> {
    const d = (await this.d.requisicoes.listarDelegacoes(ctx, ator.usuarioId)).find((x) => x.id === id && x.delegante.id === ator.usuarioId);
    if (!d) throw new ErroNaoEncontrado('Delegação não encontrada.');
    return d;
  }
}

export function provedorPendenciasRequisicoes(servico: ServicoConsultasRequisicoes): ProvedorPendencias {
  return { modulo: ModuloCodigo.REQ, listar: (ator) => servico.pendencias(ator) };
}
