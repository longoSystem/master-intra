import {
  AcaoTramite,
  CaixaRequisicao,
  SituacaoListaRequisicao,
  StatusRequisicao,
  StatusVersaoFluxo,
  TipoConteudo,
  TipoResponsavelEtapa,
  type EtiquetaRequisicaoDto,
  type Id,
  type PaginacaoEntrada,
  type SalvarAreaFluxoEntrada,
  type SalvarEtiquetaRequisicaoEntrada,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import type {
  AcessoRequisicoes,
  AlteracaoRequisicao,
  AreaRegistro,
  DadosFluxo,
  DefinicaoFluxo,
  FiltroRequisicoes,
  FluxoRegistro,
  NovaDelegacao,
  NovaRequisicao,
  NovoTramite,
  PeriodoFluxo,
  PublicadorEventosRequisicao,
  RepositorioFluxos,
  RepositorioRequisicoes,
  RequisicaoConcluida,
  RequisicaoRegistro,
  RespostaGravada,
  TramiteRegistro,
  VersaoRegistro,
} from '../modulos/requisicoes/ports.js';
import { decisor, participouDe, podeVer, STATUS_ABERTOS } from '../modulos/requisicoes/regras.js';
import type { DadosFase2 } from './memoriaFase2.js';

type DoTenant<T> = T & { empresaId: Id };
type FluxoMemoria = DoTenant<DadosFluxo & { id: Id; excluidoEm: Date | null }>;
type VersaoMemoria = DoTenant<Omit<VersaoRegistro, 'publicadaPor'> & { publicadaPorId: Id | null }>;
type RequisicaoMemoria = DoTenant<
  Omit<RequisicaoRegistro, 'fluxo' | 'versao' | 'solicitante' | 'etapaAtual' | 'responsavelAtual'> & {
    fluxoId: Id;
    versaoId: Id;
    solicitanteId: Id;
    etapaAtualId: Id | null;
    responsavelAtualId: Id | null;
  }
>;

const paginar = <T>(itens: readonly T[], f: PaginacaoEntrada): PaginaRegistros<T> => ({
  itens: itens.slice((f.pagina - 1) * f.por_pagina, f.pagina * f.por_pagina),
  total: itens.length,
});
const exigir = <T>(valor: T | undefined): T => {
  if (valor === undefined) throw new Error('registro inexistente no fake');
  return valor;
};

/** Estado compartilhado dos fakes de Requisições e Fluxos (exposto para asserções). */
export class DadosRequisicoes {
  readonly areas: DoTenant<AreaRegistro & { excluidaEm: Date | null }>[] = [];
  readonly fluxos: FluxoMemoria[] = [];
  readonly versoes: VersaoMemoria[] = [];
  readonly requisicoes: RequisicaoMemoria[] = [];
  readonly respostas: (RespostaGravada & { requisicaoId: Id })[] = [];
  readonly tramites: (NovoTramite & { id: Id })[] = [];
  readonly etiquetas: DoTenant<EtiquetaRequisicaoDto & { usuarioId: Id }>[] = [];
  readonly etiquetadas: { requisicaoId: Id; etiquetaId: Id }[] = [];
  readonly delegacoes: DoTenant<NovaDelegacao & { id: Id; revogadaEm: Date | null }>[] = [];
  /** Eventos publicados na conclusão (RF-API-06). */
  readonly concluidas: RequisicaoConcluida[] = [];

  constructor(readonly f2: DadosFase2) {}

  get usuarios() {
    return this.f2.w05.w04.banco.usuarios;
  }
  referencia(id: Id | null | undefined) {
    return id === null || id === undefined ? null : this.f2.pessoa(id);
  }
}

export class PublicadorEventosMemoria implements PublicadorEventosRequisicao {
  constructor(private readonly d: DadosRequisicoes) {}
  async concluida(_ctx: ContextoTransacao, evento: RequisicaoConcluida) {
    this.d.concluidas.push(evento);
  }
}

export class RepositorioFluxosMemoria implements RepositorioFluxos {
  constructor(private readonly d: DadosRequisicoes) {}

  async listarAreas(ctx: ContextoTransacao) {
    return this.d.areas
      .filter((a) => a.empresaId === ctx.empresaId && a.excluidaEm === null)
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome))
      .map(({ empresaId: _e, excluidaEm: _x, ...a }) => a);
  }
  async salvarArea(ctx: ContextoTransacao, id: Id | null, dados: SalvarAreaFluxoEntrada) {
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.areas.push({ empresaId: ctx.empresaId, id: novo, excluidaEm: null, ...dados });
      return novo;
    }
    Object.assign(exigir(this.d.areas.find((a) => a.id === id)), dados);
    return id;
  }
  async excluirArea(_ctx: ContextoTransacao, id: Id, agora: Date) {
    exigir(this.d.areas.find((a) => a.id === id)).excluidaEm = agora;
  }

  async listarFluxos(ctx: ContextoTransacao) {
    return this.d.fluxos
      .filter((f) => f.empresaId === ctx.empresaId && f.excluidoEm === null)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map((f): FluxoRegistro => {
        const versao = (status: StatusVersaoFluxo) => {
          const v = this.d.versoes.find((x) => x.fluxoId === f.id && x.status === status);
          return v ? { id: v.id, numero: v.numero } : null;
        };
        return {
          id: f.id,
          nome: f.nome,
          area: { id: f.areaId, nome: exigir(this.d.areas.find((a) => a.id === f.areaId)).nome },
          gestor: this.d.f2.pessoa(f.gestorId),
          descricao: f.descricao,
          sensibilidade: f.sensibilidade,
          permiteAnexos: f.permiteAnexos,
          ativo: f.ativo,
          regra: f.regra,
          publicada: versao(StatusVersaoFluxo.PUBLICADA),
          rascunho: versao(StatusVersaoFluxo.RASCUNHO),
        };
      });
  }
  async buscarFluxo(ctx: ContextoTransacao, id: Id) {
    return (await this.listarFluxos(ctx)).find((f) => f.id === id) ?? null;
  }
  async salvarFluxo(ctx: ContextoTransacao, id: Id | null, dados: DadosFluxo) {
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.fluxos.push({ empresaId: ctx.empresaId, id: novo, excluidoEm: null, ...dados });
      return novo;
    }
    Object.assign(exigir(this.d.fluxos.find((f) => f.id === id)), dados);
    return id;
  }
  async excluirFluxo(_ctx: ContextoTransacao, id: Id, agora: Date) {
    Object.assign(exigir(this.d.fluxos.find((f) => f.id === id)), { excluidoEm: agora, ativo: false });
  }
  async temRequisicoes(_ctx: ContextoTransacao, fluxoId: Id, abertas: boolean) {
    return this.d.requisicoes.some((r) => r.fluxoId === fluxoId && (!abertas || STATUS_ABERTOS.includes(r.status)));
  }

  private registro({ empresaId: _e, publicadaPorId, ...v }: VersaoMemoria): VersaoRegistro {
    return structuredClone({ ...v, publicadaPor: this.d.referencia(publicadaPorId) });
  }
  async listarVersoes(ctx: ContextoTransacao, fluxoId: Id) {
    return this.d.versoes
      .filter((v) => v.empresaId === ctx.empresaId && v.fluxoId === fluxoId)
      .sort((a, b) => b.numero - a.numero)
      .map((v) => this.registro(v));
  }
  async buscarVersao(ctx: ContextoTransacao, id: Id) {
    const v = this.d.versoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return v ? this.registro(v) : null;
  }
  async salvarRascunho(ctx: ContextoTransacao, fluxoId: Id, _autorId: Id, definicao: DefinicaoFluxo) {
    const doFluxo = this.d.versoes.filter((v) => v.fluxoId === fluxoId);
    let v = doFluxo.find((x) => x.status === StatusVersaoFluxo.RASCUNHO);
    if (!v) {
      v = {
        empresaId: ctx.empresaId,
        id: this.d.f2.id(),
        fluxoId,
        numero: Math.max(0, ...doFluxo.map((x) => x.numero)) + 1,
        status: StatusVersaoFluxo.RASCUNHO,
        criadoEm: this.d.f2.agora(),
        publicadaEm: null,
        publicadaPorId: null,
        etapas: [],
        campos: [],
      };
      this.d.versoes.push(v);
    }
    v.etapas = definicao.etapas.map(({ responsavel_id, ...e }, i) => ({ ...e, id: this.d.f2.id(), ordem: i + 1, responsavel: this.responsavel(e.tipo_responsavel, responsavel_id) }));
    v.campos = definicao.campos.map((c, i) => ({ ...c, id: this.d.f2.id(), ordem: i + 1 }));
    return v.id;
  }
  /** Grupos e cargos não têm cadastro nos fakes: o nome sai do id. */
  private responsavel(tipo: TipoResponsavelEtapa, id: Id | null) {
    if (id === null || tipo === TipoResponsavelEtapa.SUPERIOR) return null;
    return tipo === TipoResponsavelEtapa.PESSOA ? this.d.f2.pessoa(id) : { id, nome: `${tipo} ${id}` };
  }
  async publicar(_ctx: ContextoTransacao, fluxoId: Id, versaoId: Id, autorId: Id, agora: Date) {
    for (const v of this.d.versoes) if (v.fluxoId === fluxoId && v.status === StatusVersaoFluxo.PUBLICADA) v.status = StatusVersaoFluxo.SUBSTITUIDA;
    Object.assign(exigir(this.d.versoes.find((v) => v.id === versaoId && v.status === StatusVersaoFluxo.RASCUNHO)), {
      status: StatusVersaoFluxo.PUBLICADA,
      publicadaEm: agora,
      publicadaPorId: autorId,
    });
  }
}

export class RepositorioRequisicoesMemoria implements RepositorioRequisicoes {
  constructor(private readonly d: DadosRequisicoes) {}

  private registro({ empresaId: _e, fluxoId, versaoId, solicitanteId, etapaAtualId, responsavelAtualId, ...r }: RequisicaoMemoria): RequisicaoRegistro {
    const fluxo = exigir(this.d.fluxos.find((f) => f.id === fluxoId));
    const versao = exigir(this.d.versoes.find((v) => v.id === versaoId));
    const etapa = etapaAtualId === null ? null : exigir(versao.etapas.find((e) => e.id === etapaAtualId));
    const alvo = (tipo: TipoResponsavelEtapa) => (etapa?.tipo_responsavel === tipo ? etapa.responsavel : null);
    const grupo = alvo(TipoResponsavelEtapa.GRUPO);
    const cargo = alvo(TipoResponsavelEtapa.CARGO);
    return {
      ...r,
      fluxo: { id: fluxo.id, nome: fluxo.nome, gestorId: fluxo.gestorId, sensibilidade: fluxo.sensibilidade, permiteAnexos: fluxo.permiteAnexos },
      versao: { id: versao.id, numero: versao.numero },
      solicitante: this.d.f2.pessoa(solicitanteId),
      etapaAtual: etapa && {
        id: etapa.id,
        nome: etapa.nome,
        ordem: etapa.ordem,
        tipo: etapa.tipo_responsavel,
        segmentoId: grupo?.id ?? null,
        cargoId: cargo?.id ?? null,
        nomeResponsavel: (grupo ?? cargo)?.nome ?? null,
      },
      responsavelAtual: this.d.referencia(responsavelAtualId),
    };
  }
  private doTenant(ctx: ContextoTransacao): RequisicaoRegistro[] {
    return this.d.requisicoes.filter((r) => r.empresaId === ctx.empresaId).map((r) => this.registro(r));
  }
  private linha(id: Id): RequisicaoMemoria {
    return exigir(this.d.requisicoes.find((r) => r.id === id));
  }

  async criar(ctx: ContextoTransacao, d: NovaRequisicao) {
    const id = this.d.f2.id();
    this.d.requisicoes.push({
      empresaId: ctx.empresaId,
      id,
      numero: this.d.requisicoes.filter((r) => r.empresaId === ctx.empresaId).length + 1,
      titulo: d.titulo,
      fluxoId: d.fluxoId,
      versaoId: d.versaoId,
      solicitanteId: d.solicitanteId,
      status: StatusRequisicao.RASCUNHO,
      observacoesHtml: null,
      observacoesCifradas: null,
      etapaAtualId: null,
      responsavelAtualId: null,
      prazoEm: null,
      pausadoEm: null,
      enviadaEm: null,
      ultimaMovimentacaoEm: d.agora,
      concluidaEm: null,
      arquivadaEm: null,
      criadoEm: d.agora,
    });
    return id;
  }
  async atualizar(_ctx: ContextoTransacao, id: Id, dados: AlteracaoRequisicao) {
    const r = this.linha(id);
    Object.assign(r, dados);
    // Mesmas garantias de ck_requisicoes_etapa_ativa e ck_requisicoes_pausa.
    if ((r.status === StatusRequisicao.EM_ANDAMENTO) !== (r.etapaAtualId !== null)) throw new Error('ck_requisicoes_etapa_ativa');
    if ((r.status === StatusRequisicao.DEVOLVIDA) !== (r.pausadoEm !== null)) throw new Error('ck_requisicoes_pausa');
  }
  async buscar(ctx: ContextoTransacao, id: Id) {
    return this.doTenant(ctx).find((r) => r.id === id) ?? null;
  }

  private naCaixa(r: RequisicaoRegistro, a: AcessoRequisicoes, caixa: CaixaRequisicao): boolean {
    const dono = r.solicitante.id === a.usuarioId;
    const participou = participouDe(this.tramitesDe([r.id]), a.usuarioId);
    switch (caixa) {
      case CaixaRequisicao.ENTRADA:
        return !dono && r.enviadaEm !== null && (decisor(r, a) !== null || participou);
      case CaixaRequisicao.SAIDA:
        return dono;
      case CaixaRequisicao.PENDENTES:
        return decisor(r, a) !== null || (dono && r.status === StatusRequisicao.DEVOLVIDA);
      case CaixaRequisicao.TODAS:
        return podeVer(r, a, participou);
    }
  }
  async listar(ctx: ContextoTransacao, acesso: AcessoRequisicoes, f: FiltroRequisicoes) {
    const aberta = (r: RequisicaoRegistro) => STATUS_ABERTOS.includes(r.status);
    const minhas = new Set(this.d.etiquetas.filter((e) => e.usuarioId === acesso.usuarioId).map((e) => e.id));
    const itens = this.doTenant(ctx)
      .filter((r) => this.naCaixa(r, acesso, f.caixa))
      .filter((r) => f.situacao !== SituacaoListaRequisicao.EM_ANDAMENTO || aberta(r))
      .filter((r) => f.situacao !== SituacaoListaRequisicao.ARQUIVADOS || !aberta(r))
      .filter((r) => f.status === undefined || r.status === f.status)
      .filter((r) => f.fluxoId === undefined || r.fluxo.id === f.fluxoId)
      .filter((r) => f.paradaDesde === undefined || (aberta(r) && r.ultimaMovimentacaoEm <= f.paradaDesde))
      .filter((r) => f.etiquetaId === undefined || (minhas.has(f.etiquetaId) && this.d.etiquetadas.some((e) => e.requisicaoId === r.id && e.etiquetaId === f.etiquetaId)))
      .filter((r) => f.busca === undefined || r.titulo.toLowerCase().includes(f.busca.toLowerCase()) || String(r.numero) === f.busca);
    const chave = (r: RequisicaoRegistro): string | number | null =>
      ({ numero: r.numero, titulo: r.titulo, criado_em: r.criadoEm.getTime(), ultima_movimentacao_em: r.ultimaMovimentacaoEm.getTime(), prazo_em: r.prazoEm?.getTime() ?? null })[f.ordenarPor];
    const sinal = f.direcao === 'asc' ? 1 : -1;
    itens.sort((a, b) => {
      const [x, y] = [chave(a), chave(b)];
      if (x === y) return (a.id - b.id) * sinal;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * sinal;
    });
    return paginar(itens, f);
  }
  async contarPorFluxo(ctx: ContextoTransacao, acesso: AcessoRequisicoes, caixa: CaixaRequisicao) {
    const visiveis = this.doTenant(ctx).filter((r) => this.naCaixa(r, acesso, caixa));
    const fluxos = new Map(visiveis.map((r) => [r.fluxo.id, { id: r.fluxo.id, nome: r.fluxo.nome }]));
    return [...fluxos.values()]
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map((fluxo) => {
        const dele = visiveis.filter((r) => r.fluxo.id === fluxo.id);
        return { fluxo, total: dele.length, emAndamento: dele.filter((r) => STATUS_ABERTOS.includes(r.status)).length };
      });
  }

  async substituirRespostas(_ctx: ContextoTransacao, id: Id, respostas: readonly RespostaGravada[]) {
    const outras = this.d.respostas.filter((r) => r.requisicaoId !== id);
    this.d.respostas.splice(0, this.d.respostas.length, ...outras, ...respostas.map((r) => ({ ...r, requisicaoId: id })));
  }
  async respostas(_ctx: ContextoTransacao, ids: readonly Id[]) {
    const campos = new Map(this.d.versoes.flatMap((v) => v.campos.map((c) => [c.id, c.chave] as const)));
    return this.d.respostas.filter((r) => ids.includes(r.requisicaoId)).map((r) => ({ ...r, chave: exigir(campos.get(r.campoId)) }));
  }

  async registrarTramite(_ctx: ContextoTransacao, dados: NovoTramite) {
    this.d.tramites.push({ ...dados, id: this.d.f2.id() });
  }
  private tramitesDe(ids: readonly Id[]): TramiteRegistro[] {
    const etapas = new Map(this.d.versoes.flatMap((v) => v.etapas.map((e) => [e.id, { id: e.id, nome: e.nome }] as const)));
    return this.d.tramites
      .filter((t) => ids.includes(t.requisicaoId))
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || a.id - b.id)
      .map((t) => ({
        id: t.id,
        requisicaoId: t.requisicaoId,
        etapa: t.etapaId === null ? null : exigir(etapas.get(t.etapaId)),
        acao: t.acao,
        ator: this.d.referencia(t.atorId),
        delegadoDe: this.d.referencia(t.delegadoDeId),
        encaminhadoPara: this.d.referencia(t.encaminhadoParaId),
        justificativa: t.justificativa ?? null,
        justificativaCifrada: t.justificativaCifrada ?? null,
        criadoEm: t.criadoEm,
      }));
  }
  async tramites(_ctx: ContextoTransacao, ids: readonly Id[]) {
    return this.tramitesDe(ids);
  }
  async etapasDasVersoes(_ctx: ContextoTransacao, versaoIds: readonly Id[]) {
    return this.d.versoes.filter((v) => versaoIds.includes(v.id)).flatMap((v) => v.etapas.map((e) => ({ id: e.id, nome: e.nome, ordem: e.ordem, versaoId: v.id })));
  }
  async anexos(ctx: ContextoTransacao, id: Id) {
    return this.d.f2.w05.w04.anexos.filter((a) => a.empresaId === ctx.empresaId && a.recurso_tipo === TipoConteudo.REQUISICAO && a.recurso_id === id && a.excluidoEm === null);
  }
  async solicitante(ctx: ContextoTransacao, usuarioId: Id) {
    const u = this.d.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId);
    if (!u) return null;
    const unidade = this.d.f2.w05.w04.banco.unidades.find((x) => x.id === u.unidade_id);
    return { id: u.id, nome: u.nome, superiorId: u.superior_id, unidadeId: u.unidade_id, fuso: unidade?.fuso_horario ?? null };
  }

  async vencidasSemEscalonar(ctx: ContextoTransacao, agora: Date, limite: number) {
    return this.doTenant(ctx)
      .filter(({ id, status, prazoEm }) => {
        if (status !== StatusRequisicao.EM_ANDAMENTO || prazoEm === null || prazoEm > agora) return false;
        return !this.d.tramites.some((t) => t.requisicaoId === id && t.acao === AcaoTramite.ESCALONAR && t.criadoEm >= prazoEm);
      })
      .slice(0, limite);
  }
  async aLembrar(ctx: ContextoTransacao, agora: Date, limite: Date, paradaDesde: Date) {
    return this.doTenant(ctx).filter((r) => {
      const andamento = r.status === StatusRequisicao.EM_ANDAMENTO;
      const vence = andamento && r.prazoEm !== null && r.prazoEm > agora && r.prazoEm <= limite;
      return vence || ((andamento || r.status === StatusRequisicao.DEVOLVIDA) && r.ultimaMovimentacaoEm <= paradaDesde);
    });
  }
  async enviadasNoPeriodo(ctx: ContextoTransacao, p: PeriodoFluxo, paginacao?: PaginacaoEntrada) {
    const itens = this.doTenant(ctx)
      .filter((r) => r.fluxo.id === p.fluxoId && r.enviadaEm !== null && r.enviadaEm >= p.de && r.enviadaEm < p.ate)
      .sort((a, b) => b.numero - a.numero);
    return paginacao ? paginar(itens, paginacao) : { itens, total: itens.length };
  }

  async listarEtiquetas(ctx: ContextoTransacao, usuarioId: Id) {
    return this.d.etiquetas
      .filter((e) => e.empresaId === ctx.empresaId && e.usuarioId === usuarioId)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map(({ id, nome, cor }) => ({ id, nome, cor }));
  }
  async salvarEtiqueta(ctx: ContextoTransacao, usuarioId: Id, id: Id | null, dados: SalvarEtiquetaRequisicaoEntrada) {
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.etiquetas.push({ empresaId: ctx.empresaId, usuarioId, id: novo, ...dados });
      return novo;
    }
    Object.assign(exigir(this.d.etiquetas.find((e) => e.id === id && e.usuarioId === usuarioId)), dados);
    return id;
  }
  async excluirEtiqueta(_ctx: ContextoTransacao, id: Id) {
    this.manterEtiquetadas((e) => e.etiquetaId !== id);
    this.d.etiquetas.splice(this.d.etiquetas.findIndex((e) => e.id === id), 1);
  }
  async etiquetar(_ctx: ContextoTransacao, usuarioId: Id, requisicaoId: Id, etiquetaIds: readonly Id[]) {
    const minhas = new Set(this.d.etiquetas.filter((e) => e.usuarioId === usuarioId).map((e) => e.id));
    this.manterEtiquetadas((e) => e.requisicaoId !== requisicaoId || !minhas.has(e.etiquetaId));
    this.d.etiquetadas.push(...etiquetaIds.map((etiquetaId) => ({ requisicaoId, etiquetaId })));
  }
  private manterEtiquetadas(manter: (e: { requisicaoId: Id; etiquetaId: Id }) => boolean): void {
    this.d.etiquetadas.splice(0, this.d.etiquetadas.length, ...this.d.etiquetadas.filter(manter));
  }
  async etiquetasDe(ctx: ContextoTransacao, usuarioId: Id, ids: readonly Id[]) {
    const minhas = await this.listarEtiquetas(ctx, usuarioId);
    return minhas.flatMap((e) => this.d.etiquetadas.filter((x) => x.etiquetaId === e.id && ids.includes(x.requisicaoId)).map((x) => ({ ...e, requisicaoId: x.requisicaoId })));
  }

  async criarDelegacao(ctx: ContextoTransacao, dados: NovaDelegacao) {
    const id = this.d.f2.id();
    this.d.delegacoes.push({ empresaId: ctx.empresaId, id, revogadaEm: null, ...dados });
    return id;
  }
  private delegacoesDe(ctx: ContextoTransacao) {
    return this.d.delegacoes
      .filter((d) => d.empresaId === ctx.empresaId)
      .map(({ empresaId: _e, deleganteId, delegadoId, fluxoId, ...d }) => ({
        ...d,
        delegante: this.d.f2.pessoa(deleganteId),
        delegado: this.d.f2.pessoa(delegadoId),
        fluxo: fluxoId === null ? null : { id: fluxoId, nome: exigir(this.d.fluxos.find((f) => f.id === fluxoId)).nome },
      }));
  }
  async listarDelegacoes(ctx: ContextoTransacao, usuarioId: Id) {
    return this.delegacoesDe(ctx)
      .filter((d) => d.delegante.id === usuarioId || d.delegado.id === usuarioId)
      .sort((a, b) => b.inicioEm.getTime() - a.inicioEm.getTime() || b.id - a.id);
  }
  async revogarDelegacao(_ctx: ContextoTransacao, id: Id, agora: Date) {
    exigir(this.d.delegacoes.find((d) => d.id === id)).revogadaEm = agora;
  }
  async delegacoesVigentes(ctx: ContextoTransacao, de: { delegadoId: Id } | { deleganteIds: readonly Id[] }, agora: Date) {
    return this.delegacoesDe(ctx).filter(
      (d) =>
        ('delegadoId' in de ? d.delegado.id === de.delegadoId : de.deleganteIds.includes(d.delegante.id)) && d.revogadaEm === null && d.inicioEm <= agora && d.fimEm > agora,
    );
  }
}
