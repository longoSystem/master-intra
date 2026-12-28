import {
  AcaoPermissao,
  AVISO_NAO_INTERMEDIACAO_CLASSIFICADO,
  calcularPaginacaoMeta,
  DecisaoModeracao,
  DURACAO_CLASSIFICADO_DIAS,
  DURACAO_STORY_HORAS,
  LIMITE_MENSAL_RECONHECIMENTOS,
  ModeracaoPublicacao,
  ModuloCodigo,
  PapelComunidade,
  StatusMembroComunidade,
  TipoComunidade,
  TipoPendencia,
  Visibilidade,
  type ClassificadoDto,
  type ComunidadeDto,
  type ComunidadeMembroDto,
  type ConvidarMembroComunidadeEntrada,
  type CriarReconhecimentoEntrada,
  type CriarStoryEntrada,
  type Id,
  type ListarClassificadosQuery,
  type ModerarEngajamentoEntrada,
  type PaginacaoEntrada,
  type ReconhecimentoDto,
  type ResponderIngressoComunidadeEntrada,
  type SalvarClassificadoEntrada,
  type SalvarComunidadeEntrada,
  type SeloPerfilDto,
  type StoryDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroLimiteTaxa, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
const iso = (d: Date): string => d.toISOString();
import type { PublicadorLinhaDoTempo } from '../aniversariantes/ports.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  ClassificadoRegistro,
  ComunidadeRegistro,
  ReconhecimentoRegistro,
  RepositorioEngajamento,
  SeloPerfilRegistro,
  StoryRegistro,
  TipoRecursoEngajamento,
} from './ports.js';

const HORA_MS = 3_600_000;
const DIA_MS = 86_400_000;

export interface DependenciasServicoEngajamento {
  uow: UnidadeTrabalho;
  repo: RepositorioEngajamento;
  verificador: VerificadorModulo;
  notificador: Notificador;
  linhaDoTempo?: Pick<PublicadorLinhaDoTempo, 'publicarNoContexto'> | undefined;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

function competenciaAtual(agora: Date): Date {
  return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1));
}

function statusModeracaoParaDecisao(decisao: DecisaoModeracao): ModeracaoPublicacao {
  if (decisao === DecisaoModeracao.REMOVER) return ModeracaoPublicacao.REMOVIDA;
  return ModeracaoPublicacao.VISIVEL;
}

/** Stories (24h), Reconhecimentos, Classificados (30d) e Comunidades (RF-ENG-01..06). */
export class ServicoEngajamento {
  constructor(private readonly d: DependenciasServicoEngajamento) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private moderador(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.ENG, AcaoPermissao.GERENCIAR);
  }

  private paraStoryDto(s: StoryRegistro): StoryDto {
    return {
      id: s.id,
      autor: s.autor,
      anexo_id: s.anexoId,
      legenda: s.legenda,
      expira_em: iso(s.expiraEm),
      moderacao: s.moderacao,
      criado_em: iso(s.criadoEm),
    };
  }

  private paraReconhecimentoDto(r: ReconhecimentoRegistro): ReconhecimentoDto {
    return {
      id: r.id,
      remetente: r.remetente,
      destinatario: r.destinatario,
      valor_empresa: r.valorEmpresa,
      mensagem: r.mensagem,
      compartilhar_feed: r.compartilharFeed,
      conteudo_id: r.conteudoId,
      competencia_referencia: r.competenciaReferencia.toISOString().slice(0, 10),
      moderacao: r.moderacao,
      criado_em: iso(r.criadoEm),
    };
  }

  private paraSeloDto(s: SeloPerfilRegistro): SeloPerfilDto {
    return {
      id: s.id,
      usuario_id: s.usuarioId,
      reconhecimento_id: s.reconhecimentoId,
      valor_empresa: s.valorEmpresa,
      concedido_em: iso(s.concedidoEm),
    };
  }

  private paraClassificadoDto(c: ClassificadoRegistro): ClassificadoDto {
    return {
      id: c.id,
      autor: c.autor,
      titulo: c.titulo,
      categoria: c.categoria,
      descricao: c.descricao,
      preco_centavos: c.precoCentavos,
      contato: c.contato,
      anexo_id: c.anexoId,
      expira_em: iso(c.expiraEm),
      aviso_nao_intermediacao: AVISO_NAO_INTERMEDIACAO_CLASSIFICADO,
      moderacao: c.moderacao,
      criado_em: iso(c.criadoEm),
    };
  }

  private paraComunidadeDto(c: ComunidadeRegistro): ComunidadeDto {
    return {
      id: c.id,
      nome: c.nome,
      slug: c.slug,
      descricao: c.descricao,
      tipo: c.tipo,
      criado_por_id: c.criadoPorId,
      moderacao: c.moderacao,
      total_membros_ativos: c.totalMembrosAtivos,
      meu_status: c.meuStatus,
      meu_papel: c.meuPapel,
      criado_em: iso(c.criadoEm),
    };
  }

  // -------------------------------------------------------------------------
  // Stories (RF-ENG-01, RN-ENG-01)
  // -------------------------------------------------------------------------

  async publicarStory(ator: UsuarioAutenticado, entrada: CriarStoryEntrada, meta: MetadadosRequisicao): Promise<StoryDto> {
    const agora = this.d.relogio.agora();
    const expiraEm = new Date(agora.getTime() + DURACAO_STORY_HORAS * HORA_MS);
    const story = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarStory(ctx, {
        autorId: ator.usuarioId,
        anexoId: entrada.anexo_id,
        legenda: entrada.legenda ?? null,
        expiraEm,
      });
      const ok = await this.d.repo.vincularAnexoMidiaStory(ctx, entrada.anexo_id, id, ator.usuarioId);
      if (!ok) {
        throw new ErroValidacao(undefined, { anexo_id: ['Anexo deve ser imagem ou vídeo válido e disponível do próprio autor'] });
      }
      await this.auditar(ctx, meta, 'engajamento.story_criar', 'stories', id);
      return (await this.d.repo.buscarStory(ctx, id))!;
    });
    return this.paraStoryDto(story);
  }

  async listarStories(ator: UsuarioAutenticado): Promise<StoryDto[]> {
    const agora = this.d.relogio.agora();
    const itens = await this.executar(ator, (ctx) => this.d.repo.listarStoriesAtivos(ctx, agora, this.moderador(ator), ator.usuarioId));
    return itens.map((s) => this.paraStoryDto(s));
  }

  async excluirStory(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    const agora = this.d.relogio.agora();
    await this.executar(ator, async (ctx) => {
      const s = await this.d.repo.buscarStory(ctx, id);
      if (!s || s.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Story não encontrado.');
      if (s.autor.id !== ator.usuarioId && !this.moderador(ator)) throw new ErroProibido();
      await this.d.repo.excluirStory(ctx, id, agora);
      await this.auditar(ctx, meta, 'engajamento.story_excluir', 'stories', id);
    });
  }

  // -------------------------------------------------------------------------
  // Reconhecimentos & Selos (RF-ENG-02/03, RN-ENG-02)
  // -------------------------------------------------------------------------

  async criarReconhecimento(ator: UsuarioAutenticado, entrada: CriarReconhecimentoEntrada, meta: MetadadosRequisicao): Promise<ReconhecimentoDto> {
    if (entrada.destinatario_id === ator.usuarioId) {
      throw new ErroValidacao('Não é permitido reconhecer a si mesmo.', {
        destinatario_id: ['Selecione um colega diferente de você'],
      });
    }

    const agora = this.d.relogio.agora();
    const competencia = competenciaAtual(agora);

    const rec = await this.executar(ator, async (ctx) => {
      const destinoAtivo = await this.d.repo.usuarioAtivo(ctx, entrada.destinatario_id);
      if (!destinoAtivo) throw new ErroValidacao(undefined, { destinatario_id: ['Destinatário inválido ou inativo'] });

      const totalMes = await this.d.repo.contarReconhecimentosMes(ctx, ator.usuarioId, competencia);
      if (totalMes >= LIMITE_MENSAL_RECONHECIMENTOS) {
        throw new ErroLimiteTaxa(`Limite mensal de ${LIMITE_MENSAL_RECONHECIMENTOS} reconhecimentos atingido.`);
      }

      let conteudoId: Id | null = null;
      if (entrada.compartilhar_feed && this.d.linhaDoTempo) {
        conteudoId = await this.d.linhaDoTempo.publicarNoContexto(ctx, {
          autorId: ator.usuarioId,
          alvoId: entrada.destinatario_id,
          texto: `Reconhecimento (${entrada.valor_empresa}): ${entrada.mensagem}`,
          mencoes: [],
          regra: { visibilidade: Visibilidade.PUBLICO, criterios: [] },
          publicadoEm: agora,
        });
      }

      const id = await this.d.repo.criarReconhecimento(ctx, {
        remetenteId: ator.usuarioId,
        destinatarioId: entrada.destinatario_id,
        valorEmpresa: entrada.valor_empresa,
        mensagem: entrada.mensagem,
        compartilharFeed: entrada.compartilhar_feed,
        conteudoId,
        competenciaReferencia: competencia,
        agora,
      });

      await this.d.notificador.notificar(ctx, {
        autorId: ator.usuarioId,
        destinatarios: [entrada.destinatario_id],
        modulo: ModuloCodigo.ENG,
        tipo: 'RECONHECIMENTO_RECEBIDO',
        titulo: `Você recebeu um reconhecimento em ${entrada.valor_empresa}`,
        texto: entrada.mensagem.slice(0, 140),
        link: `/engajamento/reconhecimentos/${id}`,
        chaveAgrupamento: null,
      });

      await this.auditar(ctx, meta, 'engajamento.reconhecimento_criar', 'reconhecimentos', id);
      return (await this.d.repo.buscarReconhecimento(ctx, id))!;
    });

    return this.paraReconhecimentoDto(rec);
  }

  async listarReconhecimentos(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<ReconhecimentoDto>> {
    const r = await this.executar(ator, (ctx) =>
      this.d.repo.listarReconhecimentos(ctx, this.moderador(ator), ator.usuarioId, paginacao),
    );
    return { itens: r.itens.map((x) => this.paraReconhecimentoDto(x)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async listarSelosUsuario(ator: UsuarioAutenticado, usuarioId: Id): Promise<SeloPerfilDto[]> {
    const selos = await this.executar(ator, (ctx) => this.d.repo.listarSelosUsuario(ctx, usuarioId));
    return selos.map((s) => this.paraSeloDto(s));
  }

  // -------------------------------------------------------------------------
  // Classificados (RF-ENG-04, RN-ENG-03)
  // -------------------------------------------------------------------------

  async criarClassificado(ator: UsuarioAutenticado, entrada: SalvarClassificadoEntrada, meta: MetadadosRequisicao): Promise<ClassificadoDto> {
    const agora = this.d.relogio.agora();
    const expiraEm = new Date(agora.getTime() + DURACAO_CLASSIFICADO_DIAS * DIA_MS);
    const item = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarClassificado(ctx, {
        autorId: ator.usuarioId,
        titulo: entrada.titulo,
        categoria: entrada.categoria,
        descricao: entrada.descricao,
        precoCentavos: entrada.preco_centavos ?? null,
        contato: entrada.contato,
        anexoId: entrada.anexo_id ?? null,
        expiraEm,
      });
      await this.auditar(ctx, meta, 'engajamento.classificado_criar', 'classificados', id);
      return (await this.d.repo.buscarClassificado(ctx, id))!;
    });
    return this.paraClassificadoDto(item);
  }

  async atualizarClassificado(ator: UsuarioAutenticado, id: Id, entrada: SalvarClassificadoEntrada, meta: MetadadosRequisicao): Promise<ClassificadoDto> {
    const item = await this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarClassificado(ctx, id);
      if (!atual || atual.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Classificado não encontrado.');
      if (atual.autor.id !== ator.usuarioId && !this.moderador(ator)) throw new ErroProibido();
      await this.d.repo.atualizarClassificado(ctx, id, {
        titulo: entrada.titulo,
        categoria: entrada.categoria,
        descricao: entrada.descricao,
        precoCentavos: entrada.preco_centavos ?? null,
        contato: entrada.contato,
      });
      await this.auditar(ctx, meta, 'engajamento.classificado_atualizar', 'classificados', id);
      return (await this.d.repo.buscarClassificado(ctx, id))!;
    });
    return this.paraClassificadoDto(item);
  }

  async listarClassificados(ator: UsuarioAutenticado, query: ListarClassificadosQuery): Promise<ResultadoPaginado<ClassificadoDto>> {
    const agora = this.d.relogio.agora();
    const r = await this.executar(ator, (ctx) => this.d.repo.listarClassificados(ctx, agora, this.moderador(ator), ator.usuarioId, query));
    return { itens: r.itens.map((c) => this.paraClassificadoDto(c)), paginacao: calcularPaginacaoMeta(query, r.total) };
  }

  async excluirClassificado(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    const agora = this.d.relogio.agora();
    await this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarClassificado(ctx, id);
      if (!atual || atual.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Classificado não encontrado.');
      if (atual.autor.id !== ator.usuarioId && !this.moderador(ator)) throw new ErroProibido();
      await this.d.repo.excluirClassificado(ctx, id, agora);
      await this.auditar(ctx, meta, 'engajamento.classificado_excluir', 'classificados', id);
    });
  }

  // -------------------------------------------------------------------------
  // Comunidades (RF-ENG-05)
  // -------------------------------------------------------------------------

  async criarComunidade(ator: UsuarioAutenticado, entrada: SalvarComunidadeEntrada, meta: MetadadosRequisicao): Promise<ComunidadeDto> {
    const c = await this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarComunidade(ctx, {
        nome: entrada.nome,
        slug: entrada.slug,
        descricao: entrada.descricao ?? null,
        tipo: entrada.tipo,
        criadoPorId: ator.usuarioId,
      });
      await this.d.repo.upsertMembroComunidade(ctx, id, ator.usuarioId, PapelComunidade.ADMIN, StatusMembroComunidade.ATIVO);
      await this.auditar(ctx, meta, 'engajamento.comunidade_criar', 'comunidades', id);
      return (await this.d.repo.buscarComunidade(ctx, id, ator.usuarioId))!;
    });
    return this.paraComunidadeDto(c);
  }

  async listarComunidades(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<ComunidadeDto>> {
    const r = await this.executar(ator, (ctx) =>
      this.d.repo.listarComunidades(ctx, this.moderador(ator), ator.usuarioId, paginacao),
    );
    return { itens: r.itens.map((c) => this.paraComunidadeDto(c)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async ingressarComunidade(ator: UsuarioAutenticado, comunidadeId: Id, meta: MetadadosRequisicao): Promise<ComunidadeDto> {
    const c = await this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarComunidade(ctx, comunidadeId, ator.usuarioId);
      if (!atual || atual.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Comunidade não encontrada.');
      if (atual.meuStatus === StatusMembroComunidade.ATIVO) return atual;
      if (atual.tipo === TipoComunidade.CONVITE && atual.meuStatus !== StatusMembroComunidade.PENDENTE) {
        throw new ErroProibido('Comunidade fechada exige convite de um administrador.');
      }
      await this.d.repo.upsertMembroComunidade(
        ctx,
        comunidadeId,
        ator.usuarioId,
        atual.meuPapel ?? PapelComunidade.MEMBRO,
        StatusMembroComunidade.ATIVO,
      );
      await this.auditar(ctx, meta, 'engajamento.comunidade_ingressar', 'comunidades', comunidadeId);
      return (await this.d.repo.buscarComunidade(ctx, comunidadeId, ator.usuarioId))!;
    });
    return this.paraComunidadeDto(c);
  }

  async convidarMembro(
    ator: UsuarioAutenticado,
    comunidadeId: Id,
    entrada: ConvidarMembroComunidadeEntrada,
    meta: MetadadosRequisicao,
  ): Promise<ComunidadeMembroDto[]> {
    return this.executar(ator, async (ctx) => {
      const com = await this.d.repo.buscarComunidade(ctx, comunidadeId, ator.usuarioId);
      if (!com || com.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Comunidade não encontrada.');
      const podeConvidar =
        com.meuPapel === PapelComunidade.ADMIN || com.meuPapel === PapelComunidade.MODERADOR || this.moderador(ator);
      if (!podeConvidar) throw new ErroProibido('Apenas administradores ou moderadores da comunidade podem convidar.');
      const ativo = await this.d.repo.usuarioAtivo(ctx, entrada.usuario_id);
      if (!ativo) throw new ErroValidacao(undefined, { usuario_id: ['Usuário inválido ou inativo'] });

      await this.d.repo.upsertMembroComunidade(ctx, comunidadeId, entrada.usuario_id, entrada.papel, StatusMembroComunidade.PENDENTE);
      await this.d.notificador.notificar(ctx, {
        autorId: ator.usuarioId,
        destinatarios: [entrada.usuario_id],
        modulo: ModuloCodigo.ENG,
        tipo: 'COMUNIDADE_CONVITE',
        titulo: `Convite para a comunidade ${com.nome}`,
        texto: null,
        link: `/engajamento/comunidades/${comunidadeId}`,
        chaveAgrupamento: null,
      });
      await this.auditar(ctx, meta, 'engajamento.comunidade_convidar', 'comunidades', comunidadeId);
      const membros = await this.d.repo.listarMembrosComunidade(ctx, comunidadeId);
      return membros.map((m) => ({
        usuario: m.usuario,
        papel: m.papel,
        status: m.status,
        criado_em: iso(m.criadoEm),
      }));
    });
  }

  async responderConviteComunidade(
    ator: UsuarioAutenticado,
    comunidadeId: Id,
    entrada: ResponderIngressoComunidadeEntrada,
    meta: MetadadosRequisicao,
  ): Promise<ComunidadeDto> {
    const c = await this.executar(ator, async (ctx) => {
      const membro = await this.d.repo.buscarMembroComunidade(ctx, comunidadeId, ator.usuarioId);
      if (!membro || membro.status !== StatusMembroComunidade.PENDENTE) {
        throw new ErroConflito('Não há convite pendente para esta comunidade.');
      }
      const novoStatus = entrada.aceitar ? StatusMembroComunidade.ATIVO : StatusMembroComunidade.RECUSADO;
      await this.d.repo.upsertMembroComunidade(ctx, comunidadeId, ator.usuarioId, membro.papel, novoStatus);
      await this.auditar(ctx, meta, 'engajamento.comunidade_responder', 'comunidades', comunidadeId);
      return (await this.d.repo.buscarComunidade(ctx, comunidadeId, ator.usuarioId))!;
    });
    return this.paraComunidadeDto(c);
  }

  async sairComunidade(ator: UsuarioAutenticado, comunidadeId: Id, meta: MetadadosRequisicao): Promise<void> {
    await this.executar(ator, async (ctx) => {
      const com = await this.d.repo.buscarComunidade(ctx, comunidadeId, ator.usuarioId);
      if (!com) throw new ErroNaoEncontrado('Comunidade não encontrada.');
      await this.d.repo.removerMembroComunidade(ctx, comunidadeId, ator.usuarioId);
      await this.auditar(ctx, meta, 'engajamento.comunidade_sair', 'comunidades', comunidadeId);
    });
  }

  // -------------------------------------------------------------------------
  // Moderação unificada (RF-ENG-06)
  // -------------------------------------------------------------------------

  async moderarRecurso(
    ator: UsuarioAutenticado,
    tipo: TipoRecursoEngajamento,
    id: Id,
    entrada: ModerarEngajamentoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<{ id: Id; moderacao: ModeracaoPublicacao }> {
    const status = statusModeracaoParaDecisao(entrada.decisao);
    await this.executar(ator, async (ctx) => {
      const ok = await this.d.repo.atualizarModeracao(ctx, tipo, id, status);
      if (!ok) throw new ErroNaoEncontrado('Recurso não encontrado.');
      await this.auditar(ctx, meta, `engajamento.moderar_${tipo.toLowerCase()}`, tipo.toLowerCase(), id);
    });
    return { id, moderacao: status };
  }

  /** Convites pendentes de comunidades para o painel Minhas Pendências (RF-INI-11). */
  async listarPendencias(ator: UsuarioAutenticado) {
    const convites = await this.executar(ator, (ctx) => this.d.repo.listarConvitesPendentes(ctx, ator.usuarioId));
    return convites.map((c) => ({
      tipo: TipoPendencia.COMUNIDADE,
      id: c.comunidadeId,
      titulo: `Convite: ${c.nome}`,
      prazo: null,
      link: `/engajamento/comunidades/${c.comunidadeId}`,
      criadoEm: c.criadoEm,
    }));
  }
}

export function provedorPendenciasEngajamento(servico: ServicoEngajamento): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.ENG,
    listar: (ator) => servico.listarPendencias(ator),
  };
}
