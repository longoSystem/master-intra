import {
  calcularPaginacaoMeta,
  SituacaoUsuario,
  StatusAuditoriaInterna,
  StatusChamado,
  StatusDenuncia,
  StatusEmprestimo,
  StatusNaoConformidade,
  StatusPlanoAuditoria,
  StatusReservaObra,
  StatusVaga,
  TipoDivulgacaoVaga,
  type AcaoCorretivaDto,
  type AtualizarDenunciaEntrada,
  type CandidaturaPublicaEntrada,
  type CategoriaChamadoDto,
  type ChamadoAvaliacaoDto,
  type ChamadoInteracaoDto,
  type CriarAcaoCorretivaEntrada,
  type CriarAuditoriaEntrada,
  type CriarCompartilhamentoExternoEntrada,
  type CriarExemplarEntrada,
  type CriarNaoConformidadeEntrada,
  type CriarPlanoAuditoriaEntrada,
  type DenunciaGestaoDto,
  type DenunciaPublicaDto,
  type ExemplarDto,
  type GrupoAtendimentoDto,
  type Id,
  type ListarAuditoriasQuery,
  type ListarChamadosQuery,
  type ListarDenunciasQuery,
  type ListarEmprestimosQuery,
  type ListarObrasQuery,
  type ModeloChecklistDto,
  type NoticiaResumoDto,
  type ObraAvaliacaoDto,
  type ObraDto,
  type PainelHelpDeskDto,
  type PlanoAuditoriaDto,
  type RegrasBibliotecaDto,
  type RelatorioAuditoriaComparativoDto,
  type RespostaAuditoriaEntrada,
  type SalvarCategoriaChamadoEntrada,
  type SalvarFormularioPublicoEntrada,
  type SalvarGrupoAtendimentoEntrada,
  type SalvarModeloChecklistEntrada,
  type SalvarObraEntrada,
  type VagaDto,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../compartilhado/ports/index.js';
import type {
  AcaoCorretivaRegistro,
  AuditoriaRegistro,
  NaoConformidadeRegistro,
  RepositorioAuditoriaInterna,
} from '../modulos/auditoria-interna/ports.js';
import type {
  EmprestimoRegistro,
  ExemplarRegistro,
  FonteRegrasBiblioteca,
  RepositorioBiblioteca,
  ReservaObraRegistro,
} from '../modulos/biblioteca/ports.js';
import type {
  CompartilhamentoExternoRegistro,
  ConviteExternoRegistro,
  FonteNoticiasExternas,
  FonteVagasPublicas,
  FormularioPublicoRegistro,
  RepositorioExtranet,
} from '../modulos/extranet/ports.js';
import type {
  AtualizacaoChamado,
  ChamadoRegistro,
  DadosNovoChamado,
  FiltroChamados,
  FonteFlagModulo,
  RepositorioHelpDesk,
} from '../modulos/helpdesk/ports.js';
import type { BancoMemoria } from './memoria.js';

export class DadosWave04Fase3 {
  private seq = 1;
  proximoId(): Id {
    return this.seq++;
  }

  readonly flagsModulo = new Map<string, boolean>();
  readonly grupos: (GrupoAtendimentoDto & { empresaId: Id })[] = [];
  readonly categorias: (CategoriaChamadoDto & { empresaId: Id })[] = [];
  readonly chamados: (ChamadoRegistro & { empresaId: Id })[] = [];
  readonly interacoes: (ChamadoInteracaoDto & { empresaId: Id; chamadoId: Id })[] = [];
  readonly avaliacoesChamado: (ChamadoAvaliacaoDto & { empresaId: Id })[] = [];

  readonly regrasBiblioteca = new Map<Id, RegrasBibliotecaDto>();
  readonly obras: (ObraDto & { empresaId: Id })[] = [];
  readonly exemplares: (ExemplarRegistro & { empresaId: Id })[] = [];
  readonly emprestimos: (EmprestimoRegistro & { empresaId: Id })[] = [];
  readonly reservasObra: (ReservaObraRegistro & { empresaId: Id })[] = [];
  readonly avaliacoesObra: (ObraAvaliacaoDto & { empresaId: Id })[] = [];

  readonly planosAuditoria: (PlanoAuditoriaDto & { empresaId: Id })[] = [];
  readonly modelosChecklist: (ModeloChecklistDto & { empresaId: Id })[] = [];
  readonly auditorias: (AuditoriaRegistro & { empresaId: Id })[] = [];
  readonly respostasAuditoria: (RespostaAuditoriaEntrada & { empresaId: Id; auditoriaId: Id })[] = [];
  readonly naoConformidades: (NaoConformidadeRegistro & { empresaId: Id })[] = [];
  readonly acoesCorretivas: (AcaoCorretivaRegistro & { empresaId: Id })[] = [];

  readonly convitesExternos: (ConviteExternoRegistro & { empresaId: Id })[] = [];
  readonly compartilhamentosExternos: (CompartilhamentoExternoRegistro & { empresaId: Id })[] = [];
  readonly formulariosPublicos: (FormularioPublicoRegistro & { empresaId: Id })[] = [];
  readonly respostasFormulario: { id: Id; empresaId: Id; formularioId: Id; respostas: Record<string, unknown>; ipHash: string | null }[] = [];
  readonly denuncias: (DenunciaGestaoDto & { empresaId: Id })[] = [];
  readonly vagasExternas: (VagaDto & { empresaId: Id })[] = [];
  readonly candidaturasPublicas: { id: Id; empresaId: Id; vagaId: Id; email: string }[] = [];
  readonly noticiasExternas: (NoticiaResumoDto & { empresaId: Id })[] = [];
}

export class FonteFlagModuloMemoria implements FonteFlagModulo {
  constructor(private readonly d: DadosWave04Fase3, private readonly banco: BancoMemoria) {}

  async moduloAtivo(ctx: ContextoTransacao, codigo: string, unidadeId: Id | null): Promise<boolean> {
    if (unidadeId !== null) {
      const kUnidade = `${ctx.empresaId}:${codigo}:${unidadeId}`;
      if (this.d.flagsModulo.has(kUnidade)) return this.d.flagsModulo.get(kUnidade) ?? false;
    }
    return this.d.flagsModulo.get(`${ctx.empresaId}:${codigo}:null`) ?? false;
  }

  async unidadeDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<{ unidadeId: Id | null; fuso: string } | null> {
    const u = this.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId);
    if (!u) return null;
    return { unidadeId: u.unidade_id, fuso: 'America/Sao_Paulo' };
  }
}

export class RepositorioHelpDeskMemoria implements RepositorioHelpDesk {
  constructor(private readonly d: DadosWave04Fase3, private readonly banco: BancoMemoria) {}

  private nomeUsuario(empresaId: Id, id: Id): string {
    return this.banco.usuarios.find((u) => u.empresaId === empresaId && u.id === id)?.nome ?? `Usuario ${id}`;
  }

  async listarGrupos(ctx: ContextoTransacao): Promise<GrupoAtendimentoDto[]> {
    return this.d.grupos.filter((g) => g.empresaId === ctx.empresaId);
  }

  async buscarGrupo(ctx: ContextoTransacao, id: Id): Promise<GrupoAtendimentoDto | null> {
    return this.d.grupos.find((g) => g.empresaId === ctx.empresaId && g.id === id) ?? null;
  }

  async criarGrupo(ctx: ContextoTransacao, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto> {
    const g: GrupoAtendimentoDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      nome: dados.nome,
      descricao: dados.descricao ?? null,
      ativo: dados.ativo,
      membros_ids: [...dados.membros_ids],
      coordenadores_ids: [...dados.coordenadores_ids],
    };
    this.d.grupos.push(g);
    return g;
  }

  async atualizarGrupo(ctx: ContextoTransacao, id: Id, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto> {
    const g = await this.buscarGrupo(ctx, id);
    if (!g) throw new Error('Grupo não encontrado');
    Object.assign(g, {
      nome: dados.nome,
      descricao: dados.descricao ?? null,
      ativo: dados.ativo,
      membros_ids: [...dados.membros_ids],
      coordenadores_ids: [...dados.coordenadores_ids],
    });
    return g;
  }

  async listarCategorias(ctx: ContextoTransacao, grupoId?: Id): Promise<CategoriaChamadoDto[]> {
    return this.d.categorias.filter((c) => c.empresaId === ctx.empresaId && (grupoId === undefined || c.grupo_id === grupoId));
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaChamadoDto | null> {
    return this.d.categorias.find((c) => c.empresaId === ctx.empresaId && c.id === id) ?? null;
  }

  async criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto> {
    const c: CategoriaChamadoDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      grupo_id: dados.grupo_id,
      nome: dados.nome,
      sla_resposta_minutos: dados.sla_resposta_minutos,
      sla_solucao_minutos: dados.sla_solucao_minutos,
      ativo: dados.ativo,
    };
    this.d.categorias.push(c);
    return c;
  }

  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto> {
    const c = await this.buscarCategoria(ctx, id);
    if (!c) throw new Error('Categoria não encontrada');
    Object.assign(c, dados);
    return c;
  }

  async listarChamados(
    ctx: ContextoTransacao,
    filtro: FiltroChamados,
    paginacao: Pick<ListarChamadosQuery, 'pagina' | 'por_pagina'>,
  ): Promise<ResultadoPaginado<ChamadoRegistro>> {
    const filtrados = this.d.chamados.filter(
      (c) =>
        c.empresaId === ctx.empresaId &&
        (!filtro.status || c.status === filtro.status) &&
        (!filtro.grupoId || c.grupoId === filtro.grupoId) &&
        (!filtro.prioridade || c.prioridade === filtro.prioridade) &&
        (!filtro.solicitanteOuAtendenteId || c.solicitanteId === filtro.solicitanteOuAtendenteId || c.atendenteId === filtro.solicitanteOuAtendenteId) &&
        (!filtro.busca || c.titulo.toLowerCase().includes(filtro.busca.toLowerCase())),
    );
    const ini = (paginacao.pagina - 1) * paginacao.por_pagina;
    return {
      itens: filtrados.slice(ini, ini + paginacao.por_pagina),
      paginacao: calcularPaginacaoMeta(paginacao, filtrados.length),
    };
  }

  async buscarChamado(ctx: ContextoTransacao, id: Id): Promise<ChamadoRegistro | null> {
    return this.d.chamados.find((c) => c.empresaId === ctx.empresaId && c.id === id) ?? null;
  }

  async criarChamado(ctx: ContextoTransacao, dados: DadosNovoChamado): Promise<ChamadoRegistro> {
    const numero = this.d.chamados.filter((c) => c.empresaId === ctx.empresaId).length + 1;
    const grupo = await this.buscarGrupo(ctx, dados.grupoId);
    const cat = await this.buscarCategoria(ctx, dados.categoriaId);
    const c: ChamadoRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      numero,
      solicitanteId: dados.solicitanteId,
      solicitanteNome: this.nomeUsuario(ctx.empresaId, dados.solicitanteId),
      grupoId: dados.grupoId,
      grupoNome: grupo?.nome ?? '',
      categoriaId: dados.categoriaId,
      categoriaNome: cat?.nome ?? '',
      atendenteId: null,
      atendenteNome: null,
      titulo: dados.titulo,
      descricaoHtml: dados.descricaoHtml,
      impacto: dados.impacto,
      urgencia: dados.urgencia,
      prioridade: dados.prioridade,
      status: StatusChamado.ABERTO,
      slaRespostaAte: dados.slaRespostaAte,
      slaSolucaoAte: dados.slaSolucaoAte,
      primeiraRespostaEm: null,
      pausadoEm: null,
      tempoPausadoSegundos: 0,
      resolvidoEm: null,
      encerradoEm: null,
      criadoEm: new Date(),
    };
    this.d.chamados.push(c);
    return c;
  }

  async atualizarChamado(ctx: ContextoTransacao, id: Id, dados: AtualizacaoChamado): Promise<ChamadoRegistro> {
    const c = this.d.chamados.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!c) throw new Error('Chamado não encontrado');
    if (dados.grupoId !== undefined) {
      c.grupoId = dados.grupoId;
      c.grupoNome = (await this.buscarGrupo(ctx, dados.grupoId))?.nome ?? c.grupoNome;
    }
    if (dados.atendenteId !== undefined) {
      c.atendenteId = dados.atendenteId;
      c.atendenteNome = dados.atendenteId === null ? null : this.nomeUsuario(ctx.empresaId, dados.atendenteId);
    }
    if (dados.status !== undefined) c.status = dados.status;
    if (dados.slaRespostaAte !== undefined) c.slaRespostaAte = dados.slaRespostaAte;
    if (dados.slaSolucaoAte !== undefined) c.slaSolucaoAte = dados.slaSolucaoAte;
    if (dados.primeiraRespostaEm !== undefined) c.primeiraRespostaEm = dados.primeiraRespostaEm;
    if (dados.pausadoEm !== undefined) c.pausadoEm = dados.pausadoEm;
    if (dados.tempoPausadoSegundos !== undefined) c.tempoPausadoSegundos = dados.tempoPausadoSegundos;
    if (dados.resolvidoEm !== undefined) c.resolvidoEm = dados.resolvidoEm;
    if (dados.encerradoEm !== undefined) c.encerradoEm = dados.encerradoEm;
    return c;
  }

  async listarInteracoes(ctx: ContextoTransacao, chamadoId: Id, incluirInternas: boolean): Promise<ChamadoInteracaoDto[]> {
    return this.d.interacoes.filter(
      (i) => i.empresaId === ctx.empresaId && i.chamadoId === chamadoId && (incluirInternas || !i.interna),
    );
  }

  async criarInteracao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    autorId: Id,
    interna: boolean,
    mensagem: string,
    anexoId: Id | null,
  ): Promise<ChamadoInteracaoDto> {
    const i: ChamadoInteracaoDto & { empresaId: Id; chamadoId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      chamadoId,
      chamado_id: chamadoId,
      autor_id: autorId,
      autor_nome: this.nomeUsuario(ctx.empresaId, autorId),
      interna,
      mensagem,
      anexo_id: anexoId,
      criado_em: new Date().toISOString(),
    };
    this.d.interacoes.push(i);
    return i;
  }

  async salvarAvaliacao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    usuarioId: Id,
    nota: number,
    comentario: string | null,
  ): Promise<ChamadoAvaliacaoDto> {
    const a: ChamadoAvaliacaoDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      chamado_id: chamadoId,
      usuario_id: usuarioId,
      nota,
      comentario,
      criado_em: new Date().toISOString(),
    };
    this.d.avaliacoesChamado.push(a);
    return a;
  }

  async painel(ctx: ContextoTransacao): Promise<PainelHelpDeskDto> {
    const lista = this.d.chamados.filter((c) => c.empresaId === ctx.empresaId);
    const avs = this.d.avaliacoesChamado.filter((a) => a.empresaId === ctx.empresaId);
    return {
      total: lista.length,
      abertos: lista.filter((c) => c.status === StatusChamado.ABERTO || c.status === StatusChamado.EM_ATENDIMENTO).length,
      aguardando_solicitante: lista.filter((c) => c.status === StatusChamado.AGUARDANDO_SOLICITANTE).length,
      resolvidos: lista.filter((c) => c.resolvidoEm !== null).length,
      encerrados: lista.filter((c) => c.status === StatusChamado.ENCERRADO).length,
      cumprimento_sla_resposta_percentual: 100,
      cumprimento_sla_solucao_percentual: 100,
      tempo_medio_solucao_minutos: 0,
      nota_media_satisfacao: avs.length ? avs.reduce((s, a) => s + a.nota, 0) / avs.length : null,
    };
  }

  async listarResolvidosParaEncerramento(ctx: ContextoTransacao): Promise<ChamadoRegistro[]> {
    return this.d.chamados.filter((c) => c.empresaId === ctx.empresaId && c.status === StatusChamado.RESOLVIDO && c.resolvidoEm !== null);
  }
}

export class FonteRegrasBibliotecaMemoria implements FonteRegrasBiblioteca {
  constructor(private readonly d: DadosWave04Fase3) {}

  async obterRegras(ctx: ContextoTransacao): Promise<RegrasBibliotecaDto> {
    return this.d.regrasBiblioteca.get(ctx.empresaId) ?? { limite_itens: 2, dias_emprestimo: 15, max_renovacoes: 1 };
  }

  async salvarRegras(ctx: ContextoTransacao, regras: RegrasBibliotecaDto): Promise<RegrasBibliotecaDto> {
    this.d.regrasBiblioteca.set(ctx.empresaId, regras);
    return regras;
  }
}

export class RepositorioBibliotecaMemoria implements RepositorioBiblioteca {
  constructor(private readonly d: DadosWave04Fase3, private readonly banco: BancoMemoria) {}

  private atualizarContadoresObra(empresaId: Id, obraId: Id): void {
    const o = this.d.obras.find((x) => x.empresaId === empresaId && x.id === obraId);
    if (!o) return;
    const exs = this.d.exemplares.filter((e) => e.empresaId === empresaId && e.obraId === obraId);
    o.exemplares_total = exs.length;
    o.exemplares_disponiveis = exs.filter((e) => e.disponivel).length;
  }

  async listarObras(ctx: ContextoTransacao, query: ListarObrasQuery): Promise<ResultadoPaginado<ObraDto>> {
    const filtradas = this.d.obras.filter(
      (o) =>
        o.empresaId === ctx.empresaId &&
        (!query.tipo || o.tipo === query.tipo) &&
        (!query.assunto || (o.assunto ?? '').toLowerCase().includes(query.assunto.toLowerCase())) &&
        (!query.busca || o.titulo.toLowerCase().includes(query.busca.toLowerCase()) || o.autor.toLowerCase().includes(query.busca.toLowerCase())) &&
        (query.disponivel !== true || o.exemplares_disponiveis > 0),
    );
    const ini = (query.pagina - 1) * query.por_pagina;
    return { itens: filtradas.slice(ini, ini + query.por_pagina), paginacao: calcularPaginacaoMeta(query, filtradas.length) };
  }

  async buscarObra(ctx: ContextoTransacao, id: Id): Promise<ObraDto | null> {
    return this.d.obras.find((o) => o.empresaId === ctx.empresaId && o.id === id) ?? null;
  }

  async criarObra(ctx: ContextoTransacao, dados: SalvarObraEntrada): Promise<ObraDto> {
    const o: ObraDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      autor: dados.autor,
      isbn: dados.isbn ?? null,
      assunto: dados.assunto ?? null,
      tipo: dados.tipo,
      anexo_digital_id: dados.anexo_digital_id ?? null,
      descricao: dados.descricao ?? null,
      ativo: dados.ativo,
      exemplares_disponiveis: 0,
      exemplares_total: 0,
      nota_media: null,
      criado_em: new Date().toISOString(),
    };
    this.d.obras.push(o);
    return o;
  }

  async atualizarObra(ctx: ContextoTransacao, id: Id, dados: SalvarObraEntrada): Promise<ObraDto> {
    const o = this.d.obras.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!o) throw new Error('Obra não encontrada');
    Object.assign(o, {
      titulo: dados.titulo,
      autor: dados.autor,
      isbn: dados.isbn ?? null,
      assunto: dados.assunto ?? null,
      tipo: dados.tipo,
      anexo_digital_id: dados.anexo_digital_id ?? null,
      descricao: dados.descricao ?? null,
      ativo: dados.ativo,
    });
    return o;
  }

  async listarExemplares(ctx: ContextoTransacao, obraId: Id): Promise<ExemplarDto[]> {
    return this.d.exemplares
      .filter((e) => e.empresaId === ctx.empresaId && e.obraId === obraId)
      .map((e) => ({ id: e.id, obra_id: e.obraId, codigo_patrimonio: e.codigoPatrimonio, unidade_id: e.unidadeId, disponivel: e.disponivel }));
  }

  async buscarExemplar(ctx: ContextoTransacao, id: Id): Promise<ExemplarRegistro | null> {
    return this.d.exemplares.find((e) => e.empresaId === ctx.empresaId && e.id === id) ?? null;
  }

  async criarExemplar(ctx: ContextoTransacao, obraId: Id, dados: CriarExemplarEntrada): Promise<ExemplarDto> {
    const obra = await this.buscarObra(ctx, obraId);
    const e: ExemplarRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      obraId,
      obraTitulo: obra?.titulo ?? '',
      codigoPatrimonio: dados.codigo_patrimonio,
      unidadeId: dados.unidade_id ?? null,
      disponivel: true,
    };
    this.d.exemplares.push(e);
    this.atualizarContadoresObra(ctx.empresaId, obraId);
    return { id: e.id, obra_id: e.obraId, codigo_patrimonio: e.codigoPatrimonio, unidade_id: e.unidadeId, disponivel: e.disponivel };
  }

  async definirDisponibilidadeExemplar(ctx: ContextoTransacao, id: Id, disponivel: boolean): Promise<void> {
    const e = this.d.exemplares.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (e) {
      e.disponivel = disponivel;
      this.atualizarContadoresObra(ctx.empresaId, e.obraId);
    }
  }

  async listarEmprestimos(ctx: ContextoTransacao, query: ListarEmprestimosQuery): Promise<ResultadoPaginado<EmprestimoRegistro>> {
    const filtrados = this.d.emprestimos.filter(
      (e) =>
        e.empresaId === ctx.empresaId &&
        (!query.status || e.status === query.status) &&
        (!query.usuario_id || e.usuarioId === query.usuario_id),
    );
    const ini = (query.pagina - 1) * query.por_pagina;
    return { itens: filtrados.slice(ini, ini + query.por_pagina), paginacao: calcularPaginacaoMeta(query, filtrados.length) };
  }

  async buscarEmprestimo(ctx: ContextoTransacao, id: Id): Promise<EmprestimoRegistro | null> {
    return this.d.emprestimos.find((e) => e.empresaId === ctx.empresaId && e.id === id) ?? null;
  }

  async contarEmprestimosAtivos(ctx: ContextoTransacao, usuarioId: Id): Promise<number> {
    return this.d.emprestimos.filter(
      (e) => e.empresaId === ctx.empresaId && e.usuarioId === usuarioId && (e.status === StatusEmprestimo.ATIVO || e.status === StatusEmprestimo.ATRASADO),
    ).length;
  }

  async possuiEmprestimoAtrasado(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<boolean> {
    return this.d.emprestimos.some(
      (e) =>
        e.empresaId === ctx.empresaId &&
        e.usuarioId === usuarioId &&
        (e.status === StatusEmprestimo.ATRASADO || (e.status === StatusEmprestimo.ATIVO && e.prazoEm < agora)),
    );
  }

  async criarEmprestimo(ctx: ContextoTransacao, exemplarId: Id, usuarioId: Id, retiradoEm: Date, prazoEm: Date): Promise<EmprestimoRegistro> {
    const ex = await this.buscarExemplar(ctx, exemplarId);
    const emp: EmprestimoRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      exemplarId,
      obraId: ex?.obraId ?? 0,
      obraTitulo: ex?.obraTitulo ?? '',
      codigoPatrimonio: ex?.codigoPatrimonio ?? '',
      usuarioId,
      retiradoEm,
      prazoEm,
      renovacoes: 0,
      devolvidoEm: null,
      status: StatusEmprestimo.ATIVO,
    };
    this.d.emprestimos.push(emp);
    return emp;
  }

  async atualizarEmprestimo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { prazoEm?: Date; renovacoes?: number; devolvidoEm?: Date | null; status?: StatusEmprestimo },
  ): Promise<EmprestimoRegistro> {
    const emp = this.d.emprestimos.find((e) => e.empresaId === ctx.empresaId && e.id === id);
    if (!emp) throw new Error('Empréstimo não encontrado');
    if (dados.prazoEm !== undefined) emp.prazoEm = dados.prazoEm;
    if (dados.renovacoes !== undefined) emp.renovacoes = dados.renovacoes;
    if (dados.devolvidoEm !== undefined) emp.devolvidoEm = dados.devolvidoEm;
    if (dados.status !== undefined) emp.status = dados.status;
    return emp;
  }

  async listarEmprestimosAtivosParaAviso(ctx: ContextoTransacao): Promise<EmprestimoRegistro[]> {
    return this.d.emprestimos.filter(
      (e) => e.empresaId === ctx.empresaId && (e.status === StatusEmprestimo.ATIVO || e.status === StatusEmprestimo.ATRASADO),
    );
  }

  async contarReservasAguardando(ctx: ContextoTransacao, obraId: Id): Promise<number> {
    return this.d.reservasObra.filter((r) => r.empresaId === ctx.empresaId && r.obraId === obraId && r.status === StatusReservaObra.AGUARDANDO).length;
  }

  async proximaReservaAguardando(ctx: ContextoTransacao, obraId: Id): Promise<ReservaObraRegistro | null> {
    return (
      this.d.reservasObra
        .filter((r) => r.empresaId === ctx.empresaId && r.obraId === obraId && r.status === StatusReservaObra.AGUARDANDO)
        .sort((a, b) => a.posicaoFila - b.posicaoFila)[0] ?? null
    );
  }

  async listarReservasUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<ReservaObraRegistro[]> {
    return this.d.reservasObra.filter((r) => r.empresaId === ctx.empresaId && r.usuarioId === usuarioId);
  }

  async criarReserva(ctx: ContextoTransacao, obraId: Id, usuarioId: Id): Promise<ReservaObraRegistro> {
    const obra = await this.buscarObra(ctx, obraId);
    const pos = this.d.reservasObra.filter((r) => r.empresaId === ctx.empresaId && r.obraId === obraId).length + 1;
    const r: ReservaObraRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      obraId,
      obraTitulo: obra?.titulo ?? '',
      usuarioId,
      posicaoFila: pos,
      status: StatusReservaObra.AGUARDANDO,
      notificadoEm: null,
      criadoEm: new Date(),
    };
    this.d.reservasObra.push(r);
    return r;
  }

  async atualizarReserva(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusReservaObra; notificadoEm?: Date | null },
  ): Promise<ReservaObraRegistro> {
    const r = this.d.reservasObra.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!r) throw new Error('Reserva não encontrada');
    r.status = dados.status;
    if (dados.notificadoEm !== undefined) r.notificadoEm = dados.notificadoEm;
    return r;
  }

  async listarAvaliacoes(ctx: ContextoTransacao, obraId: Id): Promise<ObraAvaliacaoDto[]> {
    return this.d.avaliacoesObra.filter((a) => a.empresaId === ctx.empresaId && a.obra_id === obraId);
  }

  async salvarAvaliacao(ctx: ContextoTransacao, obraId: Id, usuarioId: Id, nota: number, comentario: string | null): Promise<ObraAvaliacaoDto> {
    const nome = this.banco.usuarios.find((u) => u.empresaId === ctx.empresaId && u.id === usuarioId)?.nome ?? 'Leitor';
    const av: ObraAvaliacaoDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      obra_id: obraId,
      usuario_id: usuarioId,
      usuario_nome: nome,
      nota,
      comentario,
      criado_em: new Date().toISOString(),
    };
    this.d.avaliacoesObra.push(av);
    return av;
  }
}

export class RepositorioAuditoriaInternaMemoria implements RepositorioAuditoriaInterna {
  constructor(private readonly d: DadosWave04Fase3, private readonly banco: BancoMemoria) {}

  async departamentoDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<Id | null> {
    return this.banco.usuarios.find((u) => u.empresaId === ctx.empresaId && u.id === usuarioId)?.departamento_id ?? null;
  }

  async listarPlanos(ctx: ContextoTransacao): Promise<PlanoAuditoriaDto[]> {
    return this.d.planosAuditoria.filter((p) => p.empresaId === ctx.empresaId);
  }

  async criarPlano(ctx: ContextoTransacao, criadoPorId: Id, dados: CriarPlanoAuditoriaEntrada): Promise<PlanoAuditoriaDto> {
    const p: PlanoAuditoriaDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      ano: dados.ano,
      objetivo: dados.objetivo ?? null,
      status: StatusPlanoAuditoria.PLANEJADO,
      criado_por_id: criadoPorId,
      criado_em: new Date().toISOString(),
    };
    this.d.planosAuditoria.push(p);
    return p;
  }

  async listarModelos(ctx: ContextoTransacao): Promise<ModeloChecklistDto[]> {
    return this.d.modelosChecklist.filter((m) => m.empresaId === ctx.empresaId);
  }

  async buscarModelo(ctx: ContextoTransacao, id: Id): Promise<ModeloChecklistDto | null> {
    return this.d.modelosChecklist.find((m) => m.empresaId === ctx.empresaId && m.id === id) ?? null;
  }

  async criarModelo(ctx: ContextoTransacao, dados: SalvarModeloChecklistEntrada): Promise<ModeloChecklistDto> {
    const modeloId = this.d.proximoId();
    const m: ModeloChecklistDto & { empresaId: Id } = {
      id: modeloId,
      empresaId: ctx.empresaId,
      nome: dados.nome,
      descricao: dados.descricao ?? null,
      ativo: dados.ativo,
      perguntas: dados.perguntas.map((p) => ({
        id: this.d.proximoId(),
        modelo_id: modeloId,
        texto: p.texto,
        peso: p.peso,
        ordem: p.ordem,
      })),
    };
    this.d.modelosChecklist.push(m);
    return m;
  }

  async listarAuditorias(ctx: ContextoTransacao, query: ListarAuditoriasQuery): Promise<ResultadoPaginado<AuditoriaRegistro>> {
    const filtradas = this.d.auditorias.filter(
      (a) =>
        a.empresaId === ctx.empresaId &&
        (!query.departamento_id || a.departamentoId === query.departamento_id) &&
        (!query.status || a.status === query.status) &&
        (!query.plano_id || a.planoId === query.plano_id),
    );
    const ini = (query.pagina - 1) * query.por_pagina;
    return { itens: filtradas.slice(ini, ini + query.por_pagina), paginacao: calcularPaginacaoMeta(query, filtradas.length) };
  }

  async buscarAuditoria(ctx: ContextoTransacao, id: Id): Promise<AuditoriaRegistro | null> {
    return this.d.auditorias.find((a) => a.empresaId === ctx.empresaId && a.id === id) ?? null;
  }

  async criarAuditoria(ctx: ContextoTransacao, dados: CriarAuditoriaEntrada): Promise<AuditoriaRegistro> {
    const aud = this.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === dados.auditor_id);
    const a: AuditoriaRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      planoId: dados.plano_id ?? null,
      modeloId: dados.modelo_id,
      departamentoId: dados.departamento_id,
      departamentoNome: `Dep ${dados.departamento_id}`,
      auditorId: dados.auditor_id,
      auditorNome: aud?.nome ?? `Auditor ${dados.auditor_id}`,
      titulo: dados.titulo,
      dataPrevista: new Date(`${dados.data_prevista}T00:00:00.000Z`),
      realizadaEm: null,
      notaFinal: null,
      status: StatusAuditoriaInterna.AGENDADA,
      criadoEm: new Date(),
    };
    this.d.auditorias.push(a);
    return a;
  }

  async registrarExecucao(
    ctx: ContextoTransacao,
    auditoriaId: Id,
    respostas: readonly RespostaAuditoriaEntrada[],
    notaFinal: number,
    realizadaEm: Date,
  ): Promise<AuditoriaRegistro> {
    for (const r of respostas) {
      this.d.respostasAuditoria.push({ ...r, empresaId: ctx.empresaId, auditoriaId });
    }
    const a = this.d.auditorias.find((x) => x.empresaId === ctx.empresaId && x.id === auditoriaId);
    if (!a) throw new Error('Auditoria não encontrada');
    a.notaFinal = notaFinal;
    a.realizadaEm = realizadaEm;
    a.status = StatusAuditoriaInterna.CONCLUIDA;
    return a;
  }

  async listarNaoConformidades(ctx: ContextoTransacao, auditoriaId?: Id, responsavelId?: Id): Promise<NaoConformidadeRegistro[]> {
    return this.d.naoConformidades.filter(
      (n) =>
        n.empresaId === ctx.empresaId &&
        (auditoriaId === undefined || n.auditoriaId === auditoriaId) &&
        (responsavelId === undefined || n.responsavelId === responsavelId),
    );
  }

  async buscarNaoConformidade(ctx: ContextoTransacao, id: Id): Promise<NaoConformidadeRegistro | null> {
    return this.d.naoConformidades.find((n) => n.empresaId === ctx.empresaId && n.id === id) ?? null;
  }

  async criarNaoConformidade(ctx: ContextoTransacao, auditoriaId: Id, dados: CriarNaoConformidadeEntrada): Promise<NaoConformidadeRegistro> {
    const resp = this.banco.usuarios.find((u) => u.empresaId === ctx.empresaId && u.id === dados.responsavel_id);
    const nc: NaoConformidadeRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      auditoriaId,
      respostaId: dados.resposta_id ?? null,
      descricao: dados.descricao,
      responsavelId: dados.responsavel_id,
      responsavelNome: resp?.nome ?? `Usuario ${dados.responsavel_id}`,
      prazo: new Date(`${dados.prazo}T00:00:00.000Z`),
      verificadorId: null,
      verificadaEm: null,
      eficaz: null,
      status: StatusNaoConformidade.ABERTA,
      criadoEm: new Date(),
    };
    this.d.naoConformidades.push(nc);
    return nc;
  }

  async atualizarNaoConformidade(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusNaoConformidade; verificadorId?: Id | null; verificadaEm?: Date | null; eficaz?: boolean | null },
  ): Promise<NaoConformidadeRegistro> {
    const nc = this.d.naoConformidades.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!nc) throw new Error('NC não encontrada');
    nc.status = dados.status;
    if (dados.verificadorId !== undefined) nc.verificadorId = dados.verificadorId;
    if (dados.verificadaEm !== undefined) nc.verificadaEm = dados.verificadaEm;
    if (dados.eficaz !== undefined) nc.eficaz = dados.eficaz;
    return nc;
  }

  async listarAcoes(ctx: ContextoTransacao, naoConformidadeId: Id): Promise<AcaoCorretivaRegistro[]> {
    return this.d.acoesCorretivas.filter((a) => a.empresaId === ctx.empresaId && a.naoConformidadeId === naoConformidadeId);
  }

  async buscarAcao(ctx: ContextoTransacao, id: Id): Promise<AcaoCorretivaRegistro | null> {
    return this.d.acoesCorretivas.find((a) => a.empresaId === ctx.empresaId && a.id === id) ?? null;
  }

  async criarAcao(ctx: ContextoTransacao, naoConformidadeId: Id, dados: CriarAcaoCorretivaEntrada): Promise<AcaoCorretivaRegistro> {
    const a: AcaoCorretivaRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      naoConformidadeId,
      descricao: dados.descricao,
      responsavelId: dados.responsavel_id,
      prazo: new Date(`${dados.prazo}T00:00:00.000Z`),
      concluidaEm: null,
      evidencia: null,
    };
    this.d.acoesCorretivas.push(a);
    return a;
  }

  async concluirAcao(ctx: ContextoTransacao, id: Id, evidencia: string, concluidaEm: Date): Promise<AcaoCorretivaRegistro> {
    const a = this.d.acoesCorretivas.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!a) throw new Error('Ação não encontrada');
    a.evidencia = evidencia;
    a.concluidaEm = concluidaEm;
    return a;
  }

  async relatorioComparativo(ctx: ContextoTransacao, auditoriaId: Id): Promise<RelatorioAuditoriaComparativoDto | null> {
    const aud = await this.buscarAuditoria(ctx, auditoriaId);
    if (!aud) return null;
    const resps = this.d.respostasAuditoria.filter((r) => r.empresaId === ctx.empresaId && r.auditoriaId === auditoriaId);
    const ncs = this.d.naoConformidades.filter((n) => n.empresaId === ctx.empresaId && n.auditoriaId === auditoriaId);
    return {
      auditoria: {
        id: aud.id,
        plano_id: aud.planoId,
        modelo_id: aud.modeloId,
        departamento_id: aud.departamentoId,
        departamento_nome: aud.departamentoNome,
        auditor_id: aud.auditorId,
        auditor_nome: aud.auditorNome,
        titulo: aud.titulo,
        data_prevista: aud.dataPrevista.toISOString().slice(0, 10),
        realizada_em: aud.realizadaEm?.toISOString() ?? null,
        nota_final: aud.notaFinal,
        status: aud.status,
        criado_em: aud.criadoEm.toISOString(),
      },
      total_perguntas: resps.length,
      conformes: resps.filter((r) => r.conforme).length,
      nao_conformidades_abertas: ncs.filter((n) => n.status !== StatusNaoConformidade.ENCERRADA).length,
      nao_conformidades_encerradas: ncs.filter((n) => n.status === StatusNaoConformidade.ENCERRADA).length,
      historico_departamento: [],
    };
  }
}

export class FonteVagasPublicasMemoria implements FonteVagasPublicas {
  constructor(private readonly d: DadosWave04Fase3) {}

  async listarVagasExternas(ctx: ContextoTransacao): Promise<VagaDto[]> {
    return this.d.vagasExternas.filter(
      (v) =>
        v.empresaId === ctx.empresaId &&
        v.status === StatusVaga.ABERTA &&
        (v.tipo_divulgacao === TipoDivulgacaoVaga.EXTERNA || v.tipo_divulgacao === TipoDivulgacaoVaga.AMBAS),
    );
  }

  async registrarCandidaturaPublica(ctx: ContextoTransacao, vagaId: Id, entrada: CandidaturaPublicaEntrada): Promise<{ id: Id }> {
    const id = this.d.proximoId();
    this.d.candidaturasPublicas.push({ id, empresaId: ctx.empresaId, vagaId, email: entrada.email });
    return { id };
  }
}

export class FonteNoticiasExternasMemoria implements FonteNoticiasExternas {
  constructor(private readonly d: DadosWave04Fase3) {}

  async listarNoticiasExternas(ctx: ContextoTransacao): Promise<NoticiaResumoDto[]> {
    return this.d.noticiasExternas.filter((n) => n.empresaId === ctx.empresaId);
  }
}

export class RepositorioExtranetMemoria implements RepositorioExtranet {
  constructor(private readonly d: DadosWave04Fase3, private readonly banco: BancoMemoria) {}

  async criarConvite(
    ctx: ContextoTransacao,
    dados: { email: string; nome: string; perfilId: Id; tokenHash: string; expiraEm: Date; convidadoPorId: Id },
  ): Promise<ConviteExternoRegistro> {
    const c: ConviteExternoRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      email: dados.email,
      nome: dados.nome,
      perfilId: dados.perfilId,
      tokenHash: dados.tokenHash,
      expiraEm: dados.expiraEm,
      aceitoEm: null,
      criadoEm: new Date(),
    };
    this.d.convitesExternos.push(c);
    return c;
  }

  async buscarConvitePorTokenHash(ctx: ContextoTransacao, tokenHash: string): Promise<ConviteExternoRegistro | null> {
    return this.d.convitesExternos.find((c) => c.empresaId === ctx.empresaId && c.tokenHash === tokenHash) ?? null;
  }

  async aceitarConviteEAtivarUsuario(
    ctx: ContextoTransacao,
    conviteId: Id,
    dadosUsuario: { email: string; nome: string; perfilId: Id; senhaHash: string; agora: Date },
  ): Promise<Id> {
    const id = this.banco.criarUsuario(ctx.empresaId, dadosUsuario.email, [], { nome: dadosUsuario.nome, externo: true });
    const conv = this.d.convitesExternos.find((c) => c.id === conviteId);
    if (conv) conv.aceitoEm = dadosUsuario.agora;
    return id;
  }

  async expirarUsuariosExternosInativos(ctx: ContextoTransacao): Promise<number> {
    let count = 0;
    for (const u of this.banco.usuarios) {
      if (u.empresaId === ctx.empresaId && u.externo && u.situacao === SituacaoUsuario.ATIVO) {
        u.situacao = SituacaoUsuario.INATIVO;
        count += 1;
      }
    }
    return count;
  }

  async listarCompartilhamentos(ctx: ContextoTransacao, perfilIds?: readonly Id[]): Promise<CompartilhamentoExternoRegistro[]> {
    return this.d.compartilhamentosExternos.filter(
      (c) => c.empresaId === ctx.empresaId && c.ativo && (!perfilIds || c.perfilId === null || perfilIds.includes(c.perfilId)),
    );
  }

  async buscarCompartilhamento(ctx: ContextoTransacao, id: Id): Promise<CompartilhamentoExternoRegistro | null> {
    return this.d.compartilhamentosExternos.find((c) => c.empresaId === ctx.empresaId && c.id === id) ?? null;
  }

  async criarCompartilhamento(
    ctx: ContextoTransacao,
    _criadoPorId: Id,
    _tokenHash: string,
    dados: CriarCompartilhamentoExternoEntrada,
  ): Promise<CompartilhamentoExternoRegistro> {
    const c: CompartilhamentoExternoRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      anexoId: dados.anexo_id,
      titulo: dados.titulo,
      perfilId: dados.perfil_id ?? null,
      expiraEm: dados.expira_em ? new Date(dados.expira_em) : null,
      maxDownloads: dados.max_downloads ?? null,
      downloads: 0,
      ativo: true,
      criadoEm: new Date(),
    };
    this.d.compartilhamentosExternos.push(c);
    return c;
  }

  async incrementarDownload(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    const c = await this.buscarCompartilhamento(ctx, id);
    if (!c || !c.ativo) return false;
    if (c.maxDownloads !== null && c.downloads >= c.maxDownloads) return false;
    c.downloads += 1;
    return true;
  }

  async listarFormularios(ctx: ContextoTransacao): Promise<FormularioPublicoRegistro[]> {
    return this.d.formulariosPublicos.filter((f) => f.empresaId === ctx.empresaId);
  }

  async buscarFormularioPorSlug(ctx: ContextoTransacao, slug: string): Promise<FormularioPublicoRegistro | null> {
    return this.d.formulariosPublicos.find((f) => f.empresaId === ctx.empresaId && f.slug === slug) ?? null;
  }

  async criarFormulario(ctx: ContextoTransacao, _criadoPorId: Id, dados: SalvarFormularioPublicoEntrada): Promise<FormularioPublicoRegistro> {
    const f: FormularioPublicoRegistro & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      slug: dados.slug,
      descricao: dados.descricao ?? null,
      campos: dados.campos,
      ativo: dados.ativo,
      expiraEm: dados.expira_em ? new Date(dados.expira_em) : null,
      criadoEm: new Date(),
    };
    this.d.formulariosPublicos.push(f);
    return f;
  }

  async registrarRespostaFormulario(
    ctx: ContextoTransacao,
    formularioId: Id,
    respostas: Record<string, unknown>,
    ipHash: string | null,
  ): Promise<Id> {
    const id = this.d.proximoId();
    this.d.respostasFormulario.push({ id, empresaId: ctx.empresaId, formularioId, respostas, ipHash });
    return id;
  }

  async criarDenuncia(
    ctx: ContextoTransacao,
    protocolo: string,
    categoria: string,
    descricao: string,
    anexoId: Id | null,
  ): Promise<DenunciaPublicaDto> {
    const agora = new Date().toISOString();
    const d: DenunciaGestaoDto & { empresaId: Id } = {
      id: this.d.proximoId(),
      empresaId: ctx.empresaId,
      protocolo,
      categoria,
      descricao,
      anexo_id: anexoId,
      status: StatusDenuncia.RECEBIDA,
      resposta_publica: null,
      criado_em: agora,
      atualizado_em: agora,
    };
    this.d.denuncias.push(d);
    return {
      protocolo: d.protocolo,
      categoria: d.categoria,
      status: d.status,
      resposta_publica: d.resposta_publica,
      criado_em: d.criado_em,
      atualizado_em: d.atualizado_em,
    };
  }

  async buscarDenunciaPorProtocolo(ctx: ContextoTransacao, protocolo: string): Promise<DenunciaPublicaDto | null> {
    const d = this.d.denuncias.find((x) => x.empresaId === ctx.empresaId && x.protocolo === protocolo);
    return d
      ? {
          protocolo: d.protocolo,
          categoria: d.categoria,
          status: d.status,
          resposta_publica: d.resposta_publica,
          criado_em: d.criado_em,
          atualizado_em: d.atualizado_em,
        }
      : null;
  }

  async listarDenuncias(ctx: ContextoTransacao, query: ListarDenunciasQuery): Promise<ResultadoPaginado<DenunciaGestaoDto>> {
    const filtradas = this.d.denuncias.filter((d) => d.empresaId === ctx.empresaId && (!query.status || d.status === query.status));
    const ini = (query.pagina - 1) * query.por_pagina;
    return { itens: filtradas.slice(ini, ini + query.por_pagina), paginacao: calcularPaginacaoMeta(query, filtradas.length) };
  }

  async atualizarDenuncia(ctx: ContextoTransacao, id: Id, dados: AtualizarDenunciaEntrada): Promise<DenunciaGestaoDto | null> {
    const d = this.d.denuncias.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!d) return null;
    d.status = dados.status;
    if (dados.resposta_publica !== undefined) d.resposta_publica = dados.resposta_publica;
    d.atualizado_em = new Date().toISOString();
    return d;
  }
}

export type AcaoCorretivaDtoAlias = AcaoCorretivaDto;
