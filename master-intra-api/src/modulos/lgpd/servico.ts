import {
  calcularPaginacaoMeta,
  ChaveParametro,
  ModoEliminacaoLgpd,
  PRAZO_RESPOSTA_LGPD_DIAS,
  prazosGuardaSchema,
  StatusIncidenteLgpd,
  StatusSolicitacaoLgpd,
  TipoSolicitacaoLgpd,
  type AtualizarIncidenteLgpdEntrada,
  type AtualizarSolicitacaoLgpdEntrada,
  type ConsentimentoDto,
  type CriarIncidenteLgpdEntrada,
  type CriarSolicitacaoLgpdEntrada,
  type EliminarTitularEntrada,
  type ExportacaoDadosTitularDto,
  type IncidenteLgpdDto,
  type ListarSolicitacoesLgpdQuery,
  type OperacaoTratamentoDto,
  type PaginacaoEntrada,
  type PoliticaPrivacidadeDto,
  type PrazosGuardaDto,
  type RegistrarConsentimentoEntrada,
  type ResultadoEliminacaoDto,
  type SalvarOperacaoTratamentoEntrada,
  type SolicitacaoLgpdDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { lerParametro, PRAZOS_GUARDA_PADRAO, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type {
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  TabelaEscopoAmpliado,
  UnidadeTrabalho,
  ValorJson,
} from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { RepositorioLgpd, SolicitacaoRegistro } from './ports.js';

const DIA_MS = 86_400_000;
const STATUS_PENDENTES: readonly StatusSolicitacaoLgpd[] = [StatusSolicitacaoLgpd.ABERTA, StatusSolicitacaoLgpd.EM_ANALISE];
const STATUS_FINAIS: readonly StatusSolicitacaoLgpd[] = [StatusSolicitacaoLgpd.ATENDIDA, StatusSolicitacaoLgpd.NEGADA];
const ESCOPO_DPO: readonly TabelaEscopoAmpliado[] = ['solicitacoes_lgpd'];

/** Protocolo único: prefixo + ano + empresa + sequencial (uq_solicitacoes_lgpd_protocolo). */
export function formatarProtocolo(ano: number, empresaId: number, sequencial: number): string {
  return `LGPD-${ano}-${empresaId}-${String(sequencial).padStart(6, '0')}`;
}

/** Prazo legal de resposta: criação + 15 dias corridos (CA-08). */
export function calcularPrazoResposta(criadoEm: Date): Date {
  return new Date(criadoEm.getTime() + PRAZO_RESPOSTA_LGPD_DIAS * DIA_MS);
}

/** Casos de uso LGPD do titular e do DPO (RF-LGP-01..08). */
export class ServicoLgpd {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioLgpd,
    private readonly parametros: RepositorioParametros,
    private readonly auditoria: RegistradorAuditoria,
    private readonly relogio: Relogio,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>, escopo?: readonly TabelaEscopoAmpliado[]): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId, ...(escopo ? { escopoAmpliado: escopo } : {}) });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: number, antesDepois?: ValorJson): Promise<void> {
    return this.auditoria.registrar(ctx, {
      acao,
      entidade,
      entidadeId: id,
      ...(antesDepois === undefined ? {} : { antesDepois }),
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  private dtoSolicitacao(s: SolicitacaoRegistro): SolicitacaoLgpdDto {
    return {
      id: s.id,
      protocolo: s.protocolo,
      titular_id: s.titularId,
      tipo: s.tipo,
      status: s.status,
      descricao: s.descricao,
      prazo_em: s.prazoEm.toISOString(),
      atrasada: STATUS_PENDENTES.includes(s.status) && s.prazoEm.getTime() < this.relogio.agora().getTime(),
      respondida_em: s.respondidaEm?.toISOString() ?? null,
      resposta: s.resposta,
      responsavel_id: s.responsavelId,
      criado_em: s.criadoEm.toISOString(),
    };
  }

  // -------------------------------------------------------------------------
  // Titular
  // -------------------------------------------------------------------------
  politica(ator: UsuarioAutenticado): Promise<PoliticaPrivacidadeDto> {
    return this.executar(ator, async (ctx) => ({
      politica: await this.repo.politicaVigente(ctx),
      operacoes_tratamento: await this.repo.listarOperacoes(ctx, true),
    }));
  }

  criarSolicitacao(ator: UsuarioAutenticado, entrada: CriarSolicitacaoLgpdEntrada, meta: MetadadosRequisicao): Promise<SolicitacaoLgpdDto> {
    return this.executar(ator, async (ctx) => {
      const agora = this.relogio.agora();
      const sequencial = await this.repo.proximoSequencialProtocolo(ctx, agora.getUTCFullYear());
      const criada = await this.repo.criarSolicitacao(ctx, {
        titularId: ator.usuarioId,
        tipo: entrada.tipo,
        descricao: entrada.descricao ?? null,
        protocolo: formatarProtocolo(agora.getUTCFullYear(), ator.empresaId, sequencial),
        prazoEm: calcularPrazoResposta(agora),
      });
      // Somente metadados (sem a descrição, que pode conter dado pessoal).
      await this.auditar(ctx, meta, 'lgpd.solicitacao.criar', 'solicitacoes_lgpd', criada.id, { tipo: criada.tipo, protocolo: criada.protocolo });
      return this.dtoSolicitacao(criada);
    });
  }

  minhasSolicitacoes(ator: UsuarioAutenticado, query: PaginacaoEntrada) {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.repo.listarSolicitacoes(ctx, { titularId: ator.usuarioId, pagina: query.pagina, por_pagina: query.por_pagina });
      return { itens: pagina.itens.map((s) => this.dtoSolicitacao(s)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
    });
  }

  consentimentos(ator: UsuarioAutenticado): Promise<ConsentimentoDto[]> {
    return this.executar(ator, (ctx) => this.repo.listarConsentimentos(ctx, ator.usuarioId));
  }

  registrarConsentimento(ator: UsuarioAutenticado, entrada: RegistrarConsentimentoEntrada, meta: MetadadosRequisicao): Promise<ConsentimentoDto[]> {
    return this.executar(ator, async (ctx) => {
      const ok = await this.repo.registrarConsentimento(ctx, ator.usuarioId, {
        baseLegalId: entrada.base_legal_id,
        concedido: entrada.concedido,
        versaoTexto: entrada.versao_texto ?? null,
        agora: this.relogio.agora(),
      });
      if (!ok) throw new ErroNaoEncontrado();
      await this.auditar(ctx, meta, entrada.concedido ? 'lgpd.consentimento.conceder' : 'lgpd.consentimento.revogar', 'bases_legais', entrada.base_legal_id);
      return this.repo.listarConsentimentos(ctx, ator.usuarioId);
    });
  }

  exportarMeusDados(ator: UsuarioAutenticado, meta: MetadadosRequisicao): Promise<ExportacaoDadosTitularDto> {
    return this.executar(ator, async (ctx) => {
      const dados = await this.montarExportacao(ctx, ator.usuarioId);
      await this.auditar(ctx, meta, 'lgpd.dados.exportar', 'usuarios', ator.usuarioId);
      return dados;
    });
  }

  private async montarExportacao(ctx: ContextoTransacao, usuarioId: number): Promise<ExportacaoDadosTitularDto> {
    const titular = await this.repo.dadosTitular(ctx, usuarioId);
    if (!titular) throw new ErroNaoEncontrado();
    return {
      gerado_em: this.relogio.agora().toISOString(),
      titular,
      consentimentos: await this.repo.listarConsentimentos(ctx, usuarioId),
      solicitacoes: (await this.repo.todasSolicitacoesDoTitular(ctx, usuarioId)).map((s) => this.dtoSolicitacao(s)),
      comentarios: await this.repo.comentariosDoTitular(ctx, usuarioId),
      notificacoes_total: await this.repo.contarNotificacoes(ctx, usuarioId),
    };
  }

  // -------------------------------------------------------------------------
  // DPO — solicitações
  // -------------------------------------------------------------------------
  listarSolicitacoes(ator: UsuarioAutenticado, query: ListarSolicitacoesLgpdQuery) {
    return this.executar(
      ator,
      async (ctx) => {
        const pagina = await this.repo.listarSolicitacoes(ctx, {
          ...(query.status ? { status: query.status } : {}),
          ...(query.tipo ? { tipo: query.tipo } : {}),
          ...(query.atrasadas ? { vencidasAntesDe: this.relogio.agora() } : {}),
          pagina: query.pagina,
          por_pagina: query.por_pagina,
        });
        return { itens: pagina.itens.map((s) => this.dtoSolicitacao(s)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
      },
      ESCOPO_DPO,
    );
  }

  obterSolicitacao(ator: UsuarioAutenticado, id: number): Promise<SolicitacaoLgpdDto> {
    return this.executar(
      ator,
      async (ctx) => {
        const s = await this.repo.buscarSolicitacao(ctx, id);
        if (!s) throw new ErroNaoEncontrado();
        return this.dtoSolicitacao(s);
      },
      ESCOPO_DPO,
    );
  }

  atualizarSolicitacao(ator: UsuarioAutenticado, id: number, entrada: AtualizarSolicitacaoLgpdEntrada, meta: MetadadosRequisicao): Promise<SolicitacaoLgpdDto> {
    return this.executar(
      ator,
      async (ctx) => {
        const atual = await this.repo.buscarSolicitacao(ctx, id);
        if (!atual) throw new ErroNaoEncontrado();
        if (!STATUS_PENDENTES.includes(atual.status)) throw new ErroConflito('Solicitação já encerrada');
        if (entrada.status && STATUS_FINAIS.includes(entrada.status) && !entrada.resposta) {
          throw new ErroValidacao('Informe a resposta ao titular para encerrar a solicitação');
        }
        if (entrada.responsavel_id && !(await this.repo.dadosTitular(ctx, entrada.responsavel_id))) {
          throw new ErroValidacao('Responsável inexistente');
        }
        const encerra = entrada.status !== undefined && STATUS_FINAIS.includes(entrada.status);
        const nova = await this.repo.atualizarSolicitacao(ctx, id, {
          ...(entrada.status ? { status: entrada.status } : {}),
          ...(entrada.responsavel_id !== undefined ? { responsavelId: entrada.responsavel_id } : {}),
          ...(entrada.resposta ? { resposta: entrada.resposta } : {}),
          ...(encerra ? { respondidaEm: this.relogio.agora() } : {}),
        });
        await this.auditar(ctx, meta, 'lgpd.solicitacao.atualizar', 'solicitacoes_lgpd', id, {
          antes: { status: atual.status, responsavel_id: atual.responsavelId },
          depois: { status: nova.status, responsavel_id: nova.responsavelId },
        });
        return this.dtoSolicitacao(nova);
      },
      ESCOPO_DPO,
    );
  }

  /** Anonimização/exclusão do titular respeitando a guarda legal (RF-LGP-06). */
  eliminarTitular(ator: UsuarioAutenticado, usuarioId: number, entrada: EliminarTitularEntrada, meta: MetadadosRequisicao): Promise<ResultadoEliminacaoDto> {
    return this.executar(
      ator,
      async (ctx) => {
        if (usuarioId === ator.usuarioId) throw new ErroValidacao('O DPO não pode eliminar os próprios dados por esta rota');
        if (!(await this.repo.dadosTitular(ctx, usuarioId))) throw new ErroNaoEncontrado();
        const agora = this.relogio.agora();
        if (entrada.solicitacao_id) {
          const s = await this.repo.buscarSolicitacao(ctx, entrada.solicitacao_id);
          if (!s || s.titularId !== usuarioId) throw new ErroNaoEncontrado();
          if (s.tipo !== TipoSolicitacaoLgpd.ELIMINACAO || !STATUS_PENDENTES.includes(s.status)) {
            throw new ErroConflito('Solicitação não é de eliminação pendente');
          }
          await this.repo.atualizarSolicitacao(ctx, s.id, {
            status: StatusSolicitacaoLgpd.ATENDIDA,
            resposta: entrada.modo === ModoEliminacaoLgpd.EXCLUIR ? 'Dados excluídos, exceto os de guarda legal.' : 'Dados anonimizados.',
            respondidaEm: agora,
          });
        }
        const mantidos = await this.repo.eliminarTitular(ctx, usuarioId, entrada.modo, agora);
        await this.auditar(ctx, meta, 'lgpd.titular.eliminar', 'usuarios', usuarioId, { modo: entrada.modo, mantidos: [...mantidos] });
        return { usuario_id: usuarioId, modo: entrada.modo, mantidos_por_obrigacao_legal: mantidos, executado_em: agora.toISOString() };
      },
      ['solicitacoes_lgpd', 'sessoes', 'credenciais_usuario'],
    );
  }

  /** Leitura auditada dos dados pessoais de um titular pelo DPO (RNF-PRI). */
  lerDadosTitular(ator: UsuarioAutenticado, usuarioId: number, meta: MetadadosRequisicao): Promise<ExportacaoDadosTitularDto> {
    return this.executar(
      ator,
      async (ctx) => {
        const dados = await this.montarExportacao(ctx, usuarioId);
        await this.auditar(ctx, meta, 'lgpd.dados.ler', 'usuarios', usuarioId);
        return dados;
      },
      ESCOPO_DPO,
    );
  }

  // -------------------------------------------------------------------------
  // DPO — operações de tratamento, prazos de guarda e incidentes
  // -------------------------------------------------------------------------
  listarOperacoes(ator: UsuarioAutenticado): Promise<OperacaoTratamentoDto[]> {
    return this.executar(ator, (ctx) => this.repo.listarOperacoes(ctx, false));
  }

  criarOperacao(ator: UsuarioAutenticado, entrada: SalvarOperacaoTratamentoEntrada, meta: MetadadosRequisicao): Promise<OperacaoTratamentoDto> {
    return this.executar(ator, async (ctx) => {
      if (await this.repo.existeTratamento(ctx, entrada.tratamento)) throw new ErroConflito('Tratamento já cadastrado');
      const criada = await this.repo.criarOperacao(ctx, entrada);
      await this.auditar(ctx, meta, 'lgpd.operacao.criar', 'bases_legais', criada.id, paraJson({ depois: criada }));
      return criada;
    });
  }

  atualizarOperacao(ator: UsuarioAutenticado, id: number, entrada: SalvarOperacaoTratamentoEntrada, meta: MetadadosRequisicao): Promise<OperacaoTratamentoDto> {
    return this.executar(ator, async (ctx) => {
      if (await this.repo.existeTratamento(ctx, entrada.tratamento, id)) throw new ErroConflito('Tratamento já cadastrado');
      const nova = await this.repo.atualizarOperacao(ctx, id, entrada);
      if (!nova) throw new ErroNaoEncontrado();
      await this.auditar(ctx, meta, 'lgpd.operacao.atualizar', 'bases_legais', id, paraJson({ depois: nova }));
      return nova;
    });
  }

  prazosGuarda(ator: UsuarioAutenticado): Promise<PrazosGuardaDto> {
    return this.executar(ator, (ctx) => this.prazosGuardaNoContexto(ctx));
  }

  private async prazosGuardaNoContexto(ctx: ContextoTransacao): Promise<PrazosGuardaDto> {
    const salvos = await lerParametro(this.parametros, ctx, ChaveParametro.PRAZOS_GUARDA, prazosGuardaSchema, { itens: [] });
    const categorias = Object.keys(PRAZOS_GUARDA_PADRAO) as (keyof typeof PRAZOS_GUARDA_PADRAO)[];
    return {
      itens: categorias.map((categoria) => ({
        categoria,
        dias: salvos.itens.find((i) => i.categoria === categoria)?.dias ?? PRAZOS_GUARDA_PADRAO[categoria],
      })),
    };
  }

  salvarPrazosGuarda(ator: UsuarioAutenticado, entrada: PrazosGuardaDto, meta: MetadadosRequisicao): Promise<PrazosGuardaDto> {
    const categorias = entrada.itens.map((i) => i.categoria);
    if (new Set(categorias).size !== categorias.length) throw new ErroValidacao('Categoria repetida');
    return this.executar(ator, async (ctx) => {
      await this.parametros.salvar(ctx, ChaveParametro.PRAZOS_GUARDA, { itens: entrada.itens.map((i) => ({ categoria: i.categoria, dias: i.dias })) });
      await this.auditar(ctx, meta, 'lgpd.prazos_guarda.salvar', 'parametros_empresa', ator.empresaId, paraJson({ depois: entrada }));
      return this.prazosGuardaNoContexto(ctx);
    });
  }

  listarIncidentes(ator: UsuarioAutenticado, query: PaginacaoEntrada & { status?: StatusIncidenteLgpd | undefined }) {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.repo.listarIncidentes(ctx, {
        ...(query.status ? { status: query.status } : {}),
        pagina: query.pagina,
        por_pagina: query.por_pagina,
      });
      return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
    });
  }

  criarIncidente(ator: UsuarioAutenticado, entrada: CriarIncidenteLgpdEntrada, meta: MetadadosRequisicao): Promise<IncidenteLgpdDto> {
    return this.executar(ator, async (ctx) => {
      const criado = await this.repo.criarIncidente(ctx, entrada, ator.usuarioId);
      await this.auditar(ctx, meta, 'lgpd.incidente.criar', 'incidentes_lgpd', criado.id, { gravidade: criado.gravidade });
      return criado;
    });
  }

  atualizarIncidente(ator: UsuarioAutenticado, id: number, entrada: AtualizarIncidenteLgpdEntrada, meta: MetadadosRequisicao): Promise<IncidenteLgpdDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.repo.buscarIncidente(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      if (atual.status === StatusIncidenteLgpd.ENCERRADO) throw new ErroConflito('Incidente encerrado');
      const agora = this.relogio.agora();
      const novo = await this.repo.atualizarIncidente(ctx, id, {
        ...(entrada.status ? { status: entrada.status } : {}),
        ...(entrada.gravidade ? { gravidade: entrada.gravidade } : {}),
        ...(entrada.descricao ? { descricao: entrada.descricao } : {}),
        ...(entrada.comunicado_anpd_em !== undefined
          ? { comunicadoAnpdEm: entrada.comunicado_anpd_em === null ? null : new Date(entrada.comunicado_anpd_em) }
          : {}),
        ...(entrada.status === StatusIncidenteLgpd.ENCERRADO ? { encerradoEm: agora } : {}),
      });
      await this.auditar(ctx, meta, 'lgpd.incidente.atualizar', 'incidentes_lgpd', id, {
        antes: { status: atual.status, gravidade: atual.gravidade },
        depois: { status: novo.status, gravidade: novo.gravidade },
      });
      return novo;
    });
  }
}
