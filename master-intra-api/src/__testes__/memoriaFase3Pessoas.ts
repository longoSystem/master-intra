import {
  calcularPaginacaoMeta,
  FormatoImportacaoHolerite,
  StatusCandidatura,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
  StatusVaga,
  TipoDivulgacaoVaga,
  type Id,
  type InconsistenciaHoleriteDto,
  type PaginacaoEntrada,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../compartilhado/ports/index.js';
import type {
  DivergenciaHoleriteRegistro,
  HoleriteRegistro,
  ImportacaoHoleriteRegistro,
  RepositorioHolerites,
  TipoHoleriteRegistro,
  TotaisConferenciaHolerite,
  UsuarioAlvoHolerite,
} from '../modulos/holerites/ports.js';
import type {
  AvaliacaoCandidatoRegistro,
  CandidatoRegistro,
  CandidaturaRegistro,
  EtapaVagaRegistro,
  FonteCurriculoPerfil,
  IndicacaoRegistro,
  RepositorioRecrutamento,
  VagaRegistro,
} from '../modulos/recrutamento/ports.js';

interface ComEmpresa<T> {
  empresaId: Id;
  item: T;
}

export class DadosFase3Pessoas {
  seq = 1;
  tiposHolerite: Array<ComEmpresa<TipoHoleriteRegistro>> = [];
  importacoesHolerite: Array<ComEmpresa<ImportacaoHoleriteRegistro>> = [];
  holerites: Array<ComEmpresa<HoleriteRegistro>> = [];
  cienciasHolerite: Array<{ empresaId: Id; holeriteId: Id; usuarioId: Id; cienteEm: Date; ipHash: string | null }> = [];
  divergenciasHolerite: Array<ComEmpresa<DivergenciaHoleriteRegistro>> = [];

  vagas: Array<ComEmpresa<VagaRegistro>> = [];
  candidatos: Array<ComEmpresa<CandidatoRegistro & { excluidoEm: Date | null }>> = [];
  candidaturas: Array<ComEmpresa<CandidaturaRegistro>> = [];
  indicacoes: Array<ComEmpresa<IndicacaoRegistro>> = [];
  avaliacoes: Array<ComEmpresa<AvaliacaoCandidatoRegistro>> = [];

  proximoId(): Id {
    return this.seq++;
  }
}

export interface FonteUsuariosMemoria {
  usuariosPorEmpresa(
    empresaId: Id,
  ): Array<{ id: Id; nome: string; email: string; matricula: string | null; superiorId: Id | null }>;
}

function paginar<T>(lista: readonly T[], pag: PaginacaoEntrada): ResultadoPaginado<T> {
  const inicio = (pag.pagina - 1) * pag.por_pagina;
  return {
    itens: lista.slice(inicio, inicio + pag.por_pagina),
    paginacao: calcularPaginacaoMeta(pag, lista.length),
  };
}

export class RepositorioHoleritesMemoria implements RepositorioHolerites {
  constructor(
    private readonly dados: DadosFase3Pessoas,
    private readonly usuarios: FonteUsuariosMemoria,
  ) {}

  private garantirTipoPadrao(empresaId: Id): void {
    if (this.dados.tiposHolerite.some((t) => t.empresaId === empresaId)) return;
    this.dados.tiposHolerite.push({
      empresaId,
      item: { id: this.dados.proximoId(), codigo: 'MENSAL', nome: 'Mensal', ativo: true, ordem: 1, criadoEm: new Date() },
    });
  }

  async listarTipos(ctx: ContextoTransacao): Promise<TipoHoleriteRegistro[]> {
    this.garantirTipoPadrao(ctx.empresaId);
    return this.dados.tiposHolerite.filter((t) => t.empresaId === ctx.empresaId).map((t) => t.item);
  }

  async buscarTipoPorId(ctx: ContextoTransacao, id: Id): Promise<TipoHoleriteRegistro | null> {
    this.garantirTipoPadrao(ctx.empresaId);
    return this.dados.tiposHolerite.find((t) => t.empresaId === ctx.empresaId && t.item.id === id)?.item ?? null;
  }

  async buscarTipoPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<TipoHoleriteRegistro | null> {
    this.garantirTipoPadrao(ctx.empresaId);
    return this.dados.tiposHolerite.find((t) => t.empresaId === ctx.empresaId && t.item.codigo === codigo)?.item ?? null;
  }

  async criarTipo(
    ctx: ContextoTransacao,
    dados: { codigo: string; nome: string; ativo: boolean; ordem: number },
  ): Promise<TipoHoleriteRegistro> {
    const item: TipoHoleriteRegistro = {
      id: this.dados.proximoId(),
      codigo: dados.codigo,
      nome: dados.nome,
      ativo: dados.ativo,
      ordem: dados.ordem,
      criadoEm: new Date(),
    };
    this.dados.tiposHolerite.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async atualizarTipo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { nome?: string; ativo?: boolean; ordem?: number },
  ): Promise<TipoHoleriteRegistro | null> {
    const reg = this.dados.tiposHolerite.find((t) => t.empresaId === ctx.empresaId && t.item.id === id);
    if (!reg) return null;
    if (dados.nome !== undefined) reg.item.nome = dados.nome;
    if (dados.ativo !== undefined) reg.item.ativo = dados.ativo;
    if (dados.ordem !== undefined) reg.item.ordem = dados.ordem;
    return reg.item;
  }

  async resolverUsuario(ctx: ContextoTransacao, identificador: string): Promise<UsuarioAlvoHolerite | null> {
    const limpo = identificador.trim().toLowerCase();
    const u = this.usuarios
      .usuariosPorEmpresa(ctx.empresaId)
      .find((x) => x.email.toLowerCase() === limpo || (x.matricula !== null && x.matricula.toLowerCase() === limpo));
    return u ? { id: u.id, nome: u.nome, email: u.email, matricula: u.matricula } : null;
  }

  async criarImportacao(
    ctx: ContextoTransacao,
    dados: {
      tipoHoleriteId: Id;
      competencia: string;
      formato: FormatoImportacaoHolerite;
      status: StatusImportacaoHolerite;
      totalRegistros: number;
      totalValidos: number;
      totalInconsistencias: number;
      totaisConferencia: TotaisConferenciaHolerite;
      inconsistencias: InconsistenciaHoleriteDto[];
      anexoId: Id | null;
      importadoPorId: Id;
    },
  ): Promise<ImportacaoHoleriteRegistro> {
    const tipo = await this.buscarTipoPorId(ctx, dados.tipoHoleriteId);
    const item: ImportacaoHoleriteRegistro = {
      id: this.dados.proximoId(),
      tipoHoleriteId: dados.tipoHoleriteId,
      tipoCodigo: tipo?.codigo ?? 'MENSAL',
      tipoNome: tipo?.nome ?? 'Mensal',
      competencia: dados.competencia,
      formato: dados.formato,
      status: dados.status,
      totalRegistros: dados.totalRegistros,
      totalValidos: dados.totalValidos,
      totalInconsistencias: dados.totalInconsistencias,
      totaisConferencia: dados.totaisConferencia,
      inconsistencias: dados.inconsistencias,
      anexoId: dados.anexoId,
      importadoPorId: dados.importadoPorId,
      publicadoPorId: null,
      publicadoEm: null,
      criadoEm: new Date(),
    };
    this.dados.importacoesHolerite.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async buscarImportacao(ctx: ContextoTransacao, id: Id): Promise<ImportacaoHoleriteRegistro | null> {
    return this.dados.importacoesHolerite.find((i) => i.empresaId === ctx.empresaId && i.item.id === id)?.item ?? null;
  }

  async listarImportacoes(
    ctx: ContextoTransacao,
    filtro: { competencia?: string; tipoHoleriteId?: Id; status?: StatusImportacaoHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<ImportacaoHoleriteRegistro>> {
    const lista = this.dados.importacoesHolerite
      .filter((i) => i.empresaId === ctx.empresaId)
      .map((i) => i.item)
      .filter(
        (i) =>
          (!filtro.competencia || i.competencia === filtro.competencia) &&
          (!filtro.tipoHoleriteId || i.tipoHoleriteId === filtro.tipoHoleriteId) &&
          (!filtro.status || i.status === filtro.status),
      );
    return paginar(lista, pag);
  }

  async publicarImportacao(ctx: ContextoTransacao, importacaoId: Id, publicadoPorId: Id, publicadoEm: Date): Promise<void> {
    const imp = this.dados.importacoesHolerite.find((i) => i.empresaId === ctx.empresaId && i.item.id === importacaoId);
    if (imp) {
      imp.item.status = StatusImportacaoHolerite.PUBLICADA;
      imp.item.publicadoPorId = publicadoPorId;
      imp.item.publicadoEm = publicadoEm;
    }
    for (const h of this.dados.holerites) {
      if (h.empresaId === ctx.empresaId && h.item.importacaoId === importacaoId) {
        h.item.publicado = true;
        h.item.publicadoEm = publicadoEm;
      }
    }
  }

  async buscarHoleriteAtivo(
    ctx: ContextoTransacao,
    usuarioId: Id,
    tipoHoleriteId: Id,
    competencia: string,
  ): Promise<HoleriteRegistro | null> {
    const encontrados = this.dados.holerites
      .filter(
        (h) =>
          h.empresaId === ctx.empresaId &&
          h.item.usuarioId === usuarioId &&
          h.item.tipoHoleriteId === tipoHoleriteId &&
          h.item.competencia === competencia &&
          h.item.substituidoPorId === null,
      )
      .map((h) => h.item)
      .sort((a, b) => b.versao - a.versao);
    return encontrados[0] ?? null;
  }

  async criarHolerite(
    ctx: ContextoTransacao,
    dados: {
      usuarioId: Id;
      tipoHoleriteId: Id;
      importacaoId: Id;
      competencia: string;
      versao: number;
      dadosCifrados: Buffer;
      publicado: boolean;
      publicadoEm: Date | null;
    },
  ): Promise<HoleriteRegistro> {
    const tipo = await this.buscarTipoPorId(ctx, dados.tipoHoleriteId);
    const item: HoleriteRegistro = {
      id: this.dados.proximoId(),
      usuarioId: dados.usuarioId,
      tipoHoleriteId: dados.tipoHoleriteId,
      tipoCodigo: tipo?.codigo ?? 'MENSAL',
      tipoNome: tipo?.nome ?? 'Mensal',
      importacaoId: dados.importacaoId,
      competencia: dados.competencia,
      versao: dados.versao,
      substituidoPorId: null,
      dadosCifrados: dados.dadosCifrados,
      publicado: dados.publicado,
      publicadoEm: dados.publicadoEm,
      ciente: false,
      cienteEm: null,
      divergenciasAbertas: 0,
      criadoEm: new Date(),
    };
    this.dados.holerites.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async marcarSubstituido(ctx: ContextoTransacao, holeriteAnteriorId: Id, novoHoleriteId: Id): Promise<void> {
    const reg = this.dados.holerites.find((h) => h.empresaId === ctx.empresaId && h.item.id === holeriteAnteriorId);
    if (reg) reg.item.substituidoPorId = novoHoleriteId;
  }

  async listarTitularesDaImportacao(ctx: ContextoTransacao, importacaoId: Id): Promise<Id[]> {
    return this.dados.holerites
      .filter((h) => h.empresaId === ctx.empresaId && h.item.importacaoId === importacaoId)
      .map((h) => h.item.usuarioId);
  }

  private enriquecer(empresaId: Id, h: HoleriteRegistro): HoleriteRegistro {
    const ciencia = this.dados.cienciasHolerite.find(
      (c) => c.empresaId === empresaId && c.holeriteId === h.id && c.usuarioId === h.usuarioId,
    );
    const abertas = this.dados.divergenciasHolerite.filter(
      (d) =>
        d.empresaId === empresaId &&
        d.item.holeriteId === h.id &&
        (d.item.status === StatusDivergenciaHolerite.ABERTA || d.item.status === StatusDivergenciaHolerite.EM_ANALISE),
    ).length;
    return { ...h, ciente: Boolean(ciencia), cienteEm: ciencia?.cienteEm ?? null, divergenciasAbertas: abertas };
  }

  async buscarHoleritePorId(ctx: ContextoTransacao, id: Id): Promise<HoleriteRegistro | null> {
    const h = this.dados.holerites.find((x) => x.empresaId === ctx.empresaId && x.item.id === id)?.item;
    return h ? this.enriquecer(ctx.empresaId, h) : null;
  }

  async listarHolerites(
    ctx: ContextoTransacao,
    filtro: { usuarioId?: Id; competencia?: string; tipoHoleriteId?: Id; apenasPublicados: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<HoleriteRegistro>> {
    const lista = this.dados.holerites
      .filter((x) => x.empresaId === ctx.empresaId && x.item.substituidoPorId === null)
      .map((x) => this.enriquecer(ctx.empresaId, x.item))
      .filter(
        (h) =>
          (filtro.usuarioId === undefined || h.usuarioId === filtro.usuarioId) &&
          (!filtro.competencia || h.competencia === filtro.competencia) &&
          (!filtro.tipoHoleriteId || h.tipoHoleriteId === filtro.tipoHoleriteId) &&
          (!filtro.apenasPublicados || h.publicado),
      );
    return paginar(lista, pag);
  }

  async listarHoleritesPendentesCiencia(ctx: ContextoTransacao, usuarioId: Id, limite: number): Promise<HoleriteRegistro[]> {
    return this.dados.holerites
      .filter((x) => x.empresaId === ctx.empresaId && x.item.usuarioId === usuarioId && x.item.publicado && x.item.substituidoPorId === null)
      .map((x) => this.enriquecer(ctx.empresaId, x.item))
      .filter((h) => !h.ciente)
      .slice(0, limite);
  }

  async registrarCiencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    cienteEm: Date,
    ipHash: string | null,
  ): Promise<void> {
    const existente = this.dados.cienciasHolerite.find(
      (c) => c.empresaId === ctx.empresaId && c.holeriteId === holeriteId && c.usuarioId === usuarioId,
    );
    if (existente) {
      existente.cienteEm = cienteEm;
      existente.ipHash = ipHash;
    } else {
      this.dados.cienciasHolerite.push({ empresaId: ctx.empresaId, holeriteId, usuarioId, cienteEm, ipHash });
    }
  }

  async listarDivergenciasDoHolerite(ctx: ContextoTransacao, holeriteId: Id): Promise<DivergenciaHoleriteRegistro[]> {
    return this.dados.divergenciasHolerite
      .filter((d) => d.empresaId === ctx.empresaId && d.item.holeriteId === holeriteId)
      .map((d) => d.item);
  }

  async listarDivergencias(
    ctx: ContextoTransacao,
    filtro: { status?: StatusDivergenciaHolerite },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<DivergenciaHoleriteRegistro>> {
    const lista = this.dados.divergenciasHolerite
      .filter((d) => d.empresaId === ctx.empresaId && (!filtro.status || d.item.status === filtro.status))
      .map((d) => d.item);
    return paginar(lista, pag);
  }

  async buscarDivergenciaPorId(ctx: ContextoTransacao, id: Id): Promise<DivergenciaHoleriteRegistro | null> {
    return this.dados.divergenciasHolerite.find((d) => d.empresaId === ctx.empresaId && d.item.id === id)?.item ?? null;
  }

  async criarDivergencia(
    ctx: ContextoTransacao,
    holeriteId: Id,
    usuarioId: Id,
    descricao: string,
  ): Promise<DivergenciaHoleriteRegistro> {
    const item: DivergenciaHoleriteRegistro = {
      id: this.dados.proximoId(),
      holeriteId,
      usuarioId,
      descricao,
      status: StatusDivergenciaHolerite.ABERTA,
      respostaRh: null,
      respondidoPorId: null,
      respondidoEm: null,
      criadoEm: new Date(),
    };
    this.dados.divergenciasHolerite.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async responderDivergencia(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusDivergenciaHolerite; respostaRh: string; respondidoPorId: Id; respondidoEm: Date },
  ): Promise<DivergenciaHoleriteRegistro | null> {
    const reg = this.dados.divergenciasHolerite.find((d) => d.empresaId === ctx.empresaId && d.item.id === id);
    if (!reg) return null;
    reg.item.status = dados.status;
    reg.item.respostaRh = dados.respostaRh;
    reg.item.respondidoPorId = dados.respondidoPorId;
    reg.item.respondidoEm = dados.respondidoEm;
    return reg.item;
  }
}

export class FonteCurriculoPerfilMemoria implements FonteCurriculoPerfil {
  constructor(private readonly usuarios: FonteUsuariosMemoria) {}

  async obterCurriculoColaborador(
    ctx: ContextoTransacao,
    usuarioId: Id,
  ): Promise<{ nome: string; email: string; resumo: string } | null> {
    const u = this.usuarios.usuariosPorEmpresa(ctx.empresaId).find((x) => x.id === usuarioId);
    if (!u) return null;
    return { nome: u.nome, email: u.email, resumo: `Currículo interno de ${u.nome}` };
  }
}

export class RepositorioRecrutamentoMemoria implements RepositorioRecrutamento {
  constructor(
    private readonly dados: DadosFase3Pessoas,
    private readonly usuarios: FonteUsuariosMemoria,
  ) {}

  async criarVaga(
    ctx: ContextoTransacao,
    dados: {
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      etapaVisivelGestorOrdem: number | null;
      etapas: Array<{ nome: string; ordem: number; sigilosaGestorAtual: boolean }>;
    },
  ): Promise<VagaRegistro> {
    const vagaId = this.dados.proximoId();
    const item: VagaRegistro = {
      id: vagaId,
      titulo: dados.titulo,
      descricaoHtml: dados.descricaoHtml,
      requisitosHtml: dados.requisitosHtml,
      tipoDivulgacao: dados.tipoDivulgacao,
      departamentoId: dados.departamentoId,
      cargoId: dados.cargoId,
      unidadeId: dados.unidadeId,
      gestorId: dados.gestorId,
      status: StatusVaga.RASCUNHO,
      etapaVisivelGestorOrdem: dados.etapaVisivelGestorOrdem,
      publicadaEm: null,
      encerradaEm: null,
      criadoEm: new Date(),
      etapas: dados.etapas.map((e) => ({
        id: this.dados.proximoId(),
        vagaId,
        nome: e.nome,
        ordem: e.ordem,
        sigilosaGestorAtual: e.sigilosaGestorAtual,
      })),
    };
    this.dados.vagas.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async atualizarVaga(
    ctx: ContextoTransacao,
    id: Id,
    dados: Partial<{
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      status: StatusVaga;
      etapaVisivelGestorOrdem: number | null;
      publicadaEm: Date | null;
      encerradaEm: Date | null;
    }>,
  ): Promise<VagaRegistro | null> {
    const reg = this.dados.vagas.find((v) => v.empresaId === ctx.empresaId && v.item.id === id);
    if (!reg) return null;
    Object.assign(reg.item, dados);
    return reg.item;
  }

  async buscarVagaPorId(ctx: ContextoTransacao, id: Id): Promise<VagaRegistro | null> {
    return this.dados.vagas.find((v) => v.empresaId === ctx.empresaId && v.item.id === id)?.item ?? null;
  }

  async listarVagas(
    ctx: ContextoTransacao,
    filtro: { status?: StatusVaga; tipoDivulgacao?: TipoDivulgacaoVaga; termo?: string },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<VagaRegistro>> {
    const lista = this.dados.vagas
      .filter((v) => v.empresaId === ctx.empresaId)
      .map((v) => v.item)
      .filter(
        (v) =>
          (!filtro.status || v.status === filtro.status) &&
          (!filtro.tipoDivulgacao || v.tipoDivulgacao === filtro.tipoDivulgacao) &&
          (!filtro.termo || v.titulo.toLowerCase().includes(filtro.termo.toLowerCase())),
      );
    return paginar(lista, pag);
  }

  async buscarEtapaPorId(ctx: ContextoTransacao, vagaId: Id, etapaId: Id): Promise<EtapaVagaRegistro | null> {
    const v = await this.buscarVagaPorId(ctx, vagaId);
    return v?.etapas.find((e) => e.id === etapaId) ?? null;
  }

  async criarCandidato(
    ctx: ContextoTransacao,
    dados: {
      nome: string;
      email: string;
      telefone: string | null;
      curriculoResumo: string | null;
      anexoCurriculoId: Id | null;
      aceitePrivacidadeEm: Date;
      eliminarEm: Date;
      usuarioId: Id | null;
    },
  ): Promise<CandidatoRegistro> {
    const item = {
      id: this.dados.proximoId(),
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      curriculoResumo: dados.curriculoResumo,
      anexoCurriculoId: dados.anexoCurriculoId,
      aceitePrivacidadeEm: dados.aceitePrivacidadeEm,
      eliminarEm: dados.eliminarEm,
      usuarioId: dados.usuarioId,
      criadoEm: new Date(),
      excluidoEm: null,
    };
    this.dados.candidatos.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async buscarCandidatoPorId(ctx: ContextoTransacao, id: Id): Promise<CandidatoRegistro | null> {
    return (
      this.dados.candidatos.find((c) => c.empresaId === ctx.empresaId && c.item.id === id && c.item.excluidoEm === null)
        ?.item ?? null
    );
  }

  async buscarCandidatoPorUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidatoRegistro | null> {
    return (
      this.dados.candidatos.find(
        (c) => c.empresaId === ctx.empresaId && c.item.usuarioId === usuarioId && c.item.excluidoEm === null,
      )?.item ?? null
    );
  }

  async buscarCandidatoPorEmail(ctx: ContextoTransacao, email: string): Promise<CandidatoRegistro | null> {
    return (
      this.dados.candidatos.find(
        (c) =>
          c.empresaId === ctx.empresaId &&
          c.item.email.toLowerCase() === email.toLowerCase() &&
          c.item.excluidoEm === null,
      )?.item ?? null
    );
  }

  async listarCandidatos(
    ctx: ContextoTransacao,
    filtro: { termo?: string; apenasInternos?: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidatoRegistro>> {
    const t = filtro.termo?.toLowerCase();
    const lista = this.dados.candidatos
      .filter((c) => c.empresaId === ctx.empresaId && c.item.excluidoEm === null)
      .map((c) => c.item)
      .filter(
        (c) =>
          (filtro.apenasInternos === undefined ||
            (filtro.apenasInternos ? c.usuarioId !== null : c.usuarioId === null)) &&
          (!t ||
            c.nome.toLowerCase().includes(t) ||
            c.email.toLowerCase().includes(t) ||
            (c.curriculoResumo ?? '').toLowerCase().includes(t)),
      );
    return paginar(lista, pag);
  }

  async renovarPrivacidadeCandidato(
    ctx: ContextoTransacao,
    id: Id,
    aceiteEm: Date,
    eliminarEm: Date,
  ): Promise<CandidatoRegistro | null> {
    const reg = this.dados.candidatos.find(
      (c) => c.empresaId === ctx.empresaId && c.item.id === id && c.item.excluidoEm === null,
    );
    if (!reg) return null;
    reg.item.aceitePrivacidadeEm = aceiteEm;
    reg.item.eliminarEm = eliminarEm;
    return reg.item;
  }

  async eliminarCandidatosExpirados(ctx: ContextoTransacao, antesDe: Date): Promise<number> {
    let count = 0;
    for (const c of this.dados.candidatos) {
      if (
        c.empresaId === ctx.empresaId &&
        c.item.usuarioId === null &&
        c.item.excluidoEm === null &&
        c.item.eliminarEm <= antesDe
      ) {
        c.item.excluidoEm = antesDe;
        c.item.curriculoResumo = null;
        c.item.telefone = null;
        count++;
      }
    }
    return count;
  }

  async criarCandidatura(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      etapaId: Id;
      candidatoId: Id | null;
      usuarioId: Id | null;
      interna: boolean;
      sigilosa: boolean;
      status: StatusCandidatura;
    },
  ): Promise<CandidaturaRegistro> {
    const vaga = await this.buscarVagaPorId(ctx, dados.vagaId);
    const etapa = vaga?.etapas.find((e) => e.id === dados.etapaId);
    const cand = dados.candidatoId ? await this.buscarCandidatoPorId(ctx, dados.candidatoId) : null;
    const usr = dados.usuarioId ? this.usuarios.usuariosPorEmpresa(ctx.empresaId).find((u) => u.id === dados.usuarioId) : null;
    const agora = new Date();
    const item: CandidaturaRegistro = {
      id: this.dados.proximoId(),
      vagaId: dados.vagaId,
      etapaId: dados.etapaId,
      etapaNome: etapa?.nome ?? '',
      etapaOrdem: etapa?.ordem ?? 1,
      candidatoId: dados.candidatoId,
      usuarioId: dados.usuarioId,
      nomeCandidato: cand?.nome ?? usr?.nome ?? 'Candidato',
      emailCandidato: cand?.email ?? usr?.email ?? null,
      interna: dados.interna,
      sigilosa: dados.sigilosa,
      status: dados.status,
      curriculoResumo: cand?.curriculoResumo ?? null,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.dados.candidaturas.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async buscarCandidaturaPorId(ctx: ContextoTransacao, id: Id): Promise<CandidaturaRegistro | null> {
    return this.dados.candidaturas.find((c) => c.empresaId === ctx.empresaId && c.item.id === id)?.item ?? null;
  }

  async buscarCandidaturaAtivaNaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    ident: { usuarioId?: Id; candidatoId?: Id },
  ): Promise<CandidaturaRegistro | null> {
    return (
      this.dados.candidaturas.find(
        (c) =>
          c.empresaId === ctx.empresaId &&
          c.item.vagaId === vagaId &&
          c.item.status === StatusCandidatura.ATIVA &&
          (ident.usuarioId === undefined || c.item.usuarioId === ident.usuarioId) &&
          (ident.candidatoId === undefined || c.item.candidatoId === ident.candidatoId),
      )?.item ?? null
    );
  }

  async listarCandidaturasDaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    filtro: { etapaId?: Id; status?: StatusCandidatura },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidaturaRegistro>> {
    const lista = this.dados.candidaturas
      .filter((c) => c.empresaId === ctx.empresaId && c.item.vagaId === vagaId)
      .map((c) => c.item)
      .filter(
        (c) =>
          (filtro.etapaId === undefined || c.etapaId === filtro.etapaId) &&
          (filtro.status === undefined || c.status === filtro.status),
      );
    return paginar(lista, pag);
  }

  async listarTodasCandidaturasDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<CandidaturaRegistro[]> {
    return this.dados.candidaturas
      .filter((c) => c.empresaId === ctx.empresaId && c.item.vagaId === vagaId)
      .map((c) => c.item);
  }

  async listarMinhasCandidaturas(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidaturaRegistro[]> {
    return this.dados.candidaturas
      .filter((c) => c.empresaId === ctx.empresaId && c.item.usuarioId === usuarioId)
      .map((c) => c.item);
  }

  async moverEtapaCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    etapaId: Id,
    sigilosa: boolean,
  ): Promise<CandidaturaRegistro | null> {
    const reg = this.dados.candidaturas.find((c) => c.empresaId === ctx.empresaId && c.item.id === id);
    if (!reg) return null;
    const etapa = await this.buscarEtapaPorId(ctx, reg.item.vagaId, etapaId);
    reg.item.etapaId = etapaId;
    reg.item.etapaNome = etapa?.nome ?? reg.item.etapaNome;
    reg.item.etapaOrdem = etapa?.ordem ?? reg.item.etapaOrdem;
    reg.item.sigilosa = sigilosa;
    reg.item.atualizadoEm = new Date();
    return reg.item;
  }

  async atualizarStatusCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    status: StatusCandidatura,
  ): Promise<CandidaturaRegistro | null> {
    const reg = this.dados.candidaturas.find((c) => c.empresaId === ctx.empresaId && c.item.id === id);
    if (!reg) return null;
    reg.item.status = status;
    reg.item.atualizadoEm = new Date();
    return reg.item;
  }

  async criarIndicacao(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      indicadoPorId: Id;
      candidatoId: Id | null;
      nomeIndicado: string;
      emailIndicado: string;
      observacoes: string | null;
    },
  ): Promise<IndicacaoRegistro> {
    const item: IndicacaoRegistro = {
      id: this.dados.proximoId(),
      vagaId: dados.vagaId,
      indicadoPorId: dados.indicadoPorId,
      candidatoId: dados.candidatoId,
      nomeIndicado: dados.nomeIndicado,
      emailIndicado: dados.emailIndicado,
      observacoes: dados.observacoes,
      criadoEm: new Date(),
    };
    this.dados.indicacoes.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async listarIndicacoesDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<IndicacaoRegistro[]> {
    return this.dados.indicacoes
      .filter((i) => i.empresaId === ctx.empresaId && i.item.vagaId === vagaId)
      .map((i) => i.item);
  }

  async criarAvaliacao(
    ctx: ContextoTransacao,
    dados: {
      candidaturaId: Id;
      avaliadorId: Id;
      nota: number | null;
      comentario: string | null;
      recomendacao: string | null;
    },
  ): Promise<AvaliacaoCandidatoRegistro> {
    const item: AvaliacaoCandidatoRegistro = {
      id: this.dados.proximoId(),
      candidaturaId: dados.candidaturaId,
      avaliadorId: dados.avaliadorId,
      nota: dados.nota,
      comentario: dados.comentario,
      recomendacao: dados.recomendacao,
      criadoEm: new Date(),
    };
    this.dados.avaliacoes.push({ empresaId: ctx.empresaId, item });
    return item;
  }

  async listarAvaliacoesDaCandidatura(ctx: ContextoTransacao, candidaturaId: Id): Promise<AvaliacaoCandidatoRegistro[]> {
    return this.dados.avaliacoes
      .filter((a) => a.empresaId === ctx.empresaId && a.item.candidaturaId === candidaturaId)
      .map((a) => a.item);
  }

  async ehGestorAtualDoColaborador(ctx: ContextoTransacao, gestorId: Id, colaboradorId: Id): Promise<boolean> {
    const u = this.usuarios.usuariosPorEmpresa(ctx.empresaId).find((x) => x.id === colaboradorId);
    return u?.superiorId === gestorId;
  }
}
