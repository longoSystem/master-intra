import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  MARCA_MENSAGEM_REMOVIDA,
  ModuloCodigo,
  StatusPresencaChat,
  TipoConversa,
  TipoEventoChatWs,
  type AtualizarGrupoEntrada,
  type AtualizarPresencaEntrada,
  type AuditoriaConversaEntrada,
  type AuditoriaConversaResposta,
  type BuscarMensagensQuery,
  type ConfirmarLeituraEntrada,
  type ConversaResumoDto,
  type CriarConversaEntrada,
  type CriarReuniaoOnlineEntrada,
  type EnviarMensagemEntrada,
  type GerenciarParticipanteEntrada,
  type Id,
  type ListarMensagensQuery,
  type MensagemChatDto,
  type PaginacaoEntrada,
  type PresencaUsuarioDto,
  type ReuniaoOnlineDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
const iso = (d: Date): string => d.toISOString();
const isoOpt = (d: Date | null): string | null => (d ? d.toISOString() : null);
import type {
  BarramentoChatTempoReal,
  ConversaRegistro,
  MensagemRegistro,
  ProvedorVideoconferencia,
  RepositorioChat,
  ReuniaoOnlineRegistro,
} from './ports.js';
import type { BarramentoChatWebSocket, ConexaoSocket } from './tempoReal.js';

const ENTIDADE_CONVERSA = 'conversas';
const ENTIDADE_MENSAGEM = 'mensagens';
const ENTIDADE_REUNIAO = 'reunioes_online';

export interface DependenciasServicoChat {
  uow: UnidadeTrabalho;
  repo: RepositorioChat;
  verificador: VerificadorModulo;
  notificador: Notificador;
  provedorVideo: ProvedorVideoconferencia;
  tempoReal: BarramentoChatTempoReal;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

function participanteAtivo(conversa: ConversaRegistro, usuarioId: Id): boolean {
  return conversa.participantes.some((p) => p.usuario.id === usuarioId && p.saiuEm === null);
}

function ehAdminGrupo(conversa: ConversaRegistro, usuarioId: Id): boolean {
  return conversa.participantes.some((p) => p.usuario.id === usuarioId && p.saiuEm === null && p.admin);
}

function idsAtivos(conversa: ConversaRegistro): Id[] {
  return conversa.participantes.filter((p) => p.saiuEm === null).map((p) => p.usuario.id);
}

/** Chat em tempo real, histórico, auditoria restrita e reuniões online (RF-CHT-01..08). */
export class ServicoChat {
  constructor(private readonly d: DependenciasServicoChat) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id, depois?: Record<string, string | number | boolean | null>): Promise<void> {
    return this.d.auditoria.registrar(ctx, {
      acao,
      entidade,
      entidadeId: id,
      ...(depois ? { depois } : {}),
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  private paraConversaDto(empresaId: Id, c: ConversaRegistro): ConversaResumoDto {
    return {
      id: c.id,
      tipo: c.tipo,
      titulo: c.titulo,
      criado_por_id: c.criadoPorId,
      participantes: c.participantes.map((p) => {
        const presenca = this.d.tempoReal.obterPresenca(empresaId, p.usuario.id);
        return {
          usuario: p.usuario,
          admin: p.admin,
          entrou_em: iso(p.entrouEm),
          saiu_em: isoOpt(p.saiuEm),
          presenca: presenca?.status ?? StatusPresencaChat.OFFLINE,
        };
      }),
      ultima_mensagem_em: isoOpt(c.ultimaMensagemEm),
      nao_lidas: c.naoLidas,
      criado_em: iso(c.criadoEm),
    };
  }

  private paraMensagemDto(m: MensagemRegistro): MensagemChatDto {
    const removida = m.removidaEm !== null;
    return {
      id: m.id,
      conversa_id: m.conversaId,
      autor: m.autor,
      conteudo_texto: removida ? MARCA_MENSAGEM_REMOVIDA : m.conteudoTexto,
      resposta_a_id: m.respostaAId,
      anexo_id: removida ? null : m.anexoId,
      removida,
      removida_em: isoOpt(m.removidaEm),
      recibos: m.recibos.map((r) => ({
        usuario_id: r.usuarioId,
        entregue_em: isoOpt(r.entregueEm),
        lida_em: isoOpt(r.lidaEm),
      })),
      criado_em: iso(m.criadoEm),
    };
  }

  private paraReuniaoDto(r: ReuniaoOnlineRegistro): ReuniaoOnlineDto {
    return {
      id: r.id,
      conversa_id: r.conversaId,
      agenda_evento_id: r.agendaEventoId,
      criado_por_id: r.criadoPorId,
      titulo: r.titulo,
      provedor: r.provedor,
      url_externa: r.urlExterna,
      inicio_em: iso(r.inicioEm),
      termino_em: isoOpt(r.terminoEm),
      criado_em: iso(r.criadoEm),
    };
  }

  private async exigirConversaParticipante(ctx: ContextoTransacao, ator: UsuarioAutenticado, conversaId: Id): Promise<ConversaRegistro> {
    const c = await this.d.repo.buscarConversa(ctx, conversaId, ator.usuarioId);
    if (!c || !participanteAtivo(c, ator.usuarioId)) {
      throw new ErroNaoEncontrado('Conversa não encontrada.');
    }
    return c;
  }

  registrarConexaoSocket(ator: UsuarioAutenticado, socket: ConexaoSocket): () => void {
    const agora = this.d.relogio.agora();
    if ('registrarConexao' in this.d.tempoReal && typeof (this.d.tempoReal as BarramentoChatWebSocket).registrarConexao === 'function') {
      return (this.d.tempoReal as BarramentoChatWebSocket).registrarConexao(ator.empresaId, ator.usuarioId, socket, agora);
    }
    this.d.tempoReal.atualizarPresenca(ator.empresaId, ator.usuarioId, StatusPresencaChat.ONLINE, agora);
    return () => {
      this.d.tempoReal.atualizarPresenca(ator.empresaId, ator.usuarioId, StatusPresencaChat.OFFLINE, this.d.relogio.agora());
    };
  }

  async criarConversa(ator: UsuarioAutenticado, entrada: CriarConversaEntrada, meta: MetadadosRequisicao): Promise<ConversaResumoDto> {
    const outrosIds = [...new Set(entrada.participantes_ids.filter((id) => id !== ator.usuarioId))];
    if (outrosIds.length === 0) {
      throw new ErroValidacao(undefined, { participantes_ids: ['Selecione ao menos outro participante ativo'] });
    }

    const conversa = await this.executar(ator, async (ctx) => {
      const ativos = await this.d.repo.ativosNaEmpresa(ctx, outrosIds);
      if (ativos.length !== outrosIds.length) {
        throw new ErroValidacao(undefined, { participantes_ids: ['Um ou mais participantes não estão ativos na empresa'] });
      }

      if (entrada.tipo === TipoConversa.INDIVIDUAL) {
        const destinatarioId = outrosIds[0];
        if (destinatarioId === undefined) throw new ErroValidacao(undefined, { participantes_ids: ['Destinatário inválido'] });
        const existente = await this.d.repo.buscarConversaIndividual(ctx, ator.usuarioId, destinatarioId);
        if (existente) return existente;
      }

      const participantes = [
        { usuarioId: ator.usuarioId, admin: entrada.tipo === TipoConversa.GRUPO },
        ...outrosIds.map((usuarioId) => ({ usuarioId, admin: false })),
      ];
      const id = await this.d.repo.criarConversa(ctx, {
        tipo: entrada.tipo,
        titulo: entrada.tipo === TipoConversa.GRUPO ? (entrada.titulo ?? 'Grupo') : null,
        criadoPorId: ator.usuarioId,
        participantes,
      });
      await this.auditar(ctx, meta, 'chat.conversa_criar', ENTIDADE_CONVERSA, id, { tipo: entrada.tipo });
      const criada = await this.d.repo.buscarConversa(ctx, id, ator.usuarioId);
      if (!criada) throw new ErroNaoEncontrado('Conversa não encontrada.');
      return criada;
    });

    return this.paraConversaDto(ator.empresaId, conversa);
  }

  async listarConversas(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<ConversaResumoDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarConversas(ctx, ator.usuarioId, paginacao));
    return { itens: r.itens.map((c) => this.paraConversaDto(ator.empresaId, c)), paginacao: calcularPaginacaoMeta(paginacao, r.total) };
  }

  async detalharConversa(ator: UsuarioAutenticado, conversaId: Id): Promise<ConversaResumoDto> {
    const c = await this.executar(ator, (ctx) => this.exigirConversaParticipante(ctx, ator, conversaId));
    return this.paraConversaDto(ator.empresaId, c);
  }

  async atualizarGrupo(ator: UsuarioAutenticado, conversaId: Id, entrada: AtualizarGrupoEntrada, meta: MetadadosRequisicao): Promise<ConversaResumoDto> {
    const c = await this.executar(ator, async (ctx) => {
      const atual = await this.exigirConversaParticipante(ctx, ator, conversaId);
      if (atual.tipo !== TipoConversa.GRUPO) throw new ErroConflito('Apenas grupos possuem título editável.');
      if (!ehAdminGrupo(atual, ator.usuarioId)) throw new ErroProibido('Apenas administradores do grupo podem alterá-lo.');
      await this.d.repo.atualizarTituloGrupo(ctx, conversaId, entrada.titulo);
      await this.auditar(ctx, meta, 'chat.grupo_atualizar', ENTIDADE_CONVERSA, conversaId);
      return (await this.d.repo.buscarConversa(ctx, conversaId, ator.usuarioId))!;
    });
    return this.paraConversaDto(ator.empresaId, c);
  }

  async adicionarParticipante(
    ator: UsuarioAutenticado,
    conversaId: Id,
    entrada: GerenciarParticipanteEntrada,
    meta: MetadadosRequisicao,
  ): Promise<ConversaResumoDto> {
    const agora = this.d.relogio.agora();
    const c = await this.executar(ator, async (ctx) => {
      const atual = await this.exigirConversaParticipante(ctx, ator, conversaId);
      if (atual.tipo !== TipoConversa.GRUPO) throw new ErroConflito('Não é possível adicionar participantes em conversa individual.');
      if (!ehAdminGrupo(atual, ator.usuarioId)) throw new ErroProibido('Apenas administradores do grupo podem adicionar participantes.');
      const ativos = await this.d.repo.ativosNaEmpresa(ctx, [entrada.usuario_id]);
      if (ativos.length === 0) throw new ErroValidacao(undefined, { usuario_id: ['Usuário inválido ou inativo'] });

      await this.d.repo.adicionarParticipante(ctx, conversaId, entrada.usuario_id, entrada.admin, agora);
      await this.auditar(ctx, meta, 'chat.participante_adicionar', ENTIDADE_CONVERSA, conversaId, { usuario_id: entrada.usuario_id });
      return (await this.d.repo.buscarConversa(ctx, conversaId, ator.usuarioId))!;
    });

    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, idsAtivos(c), {
      tipo: TipoEventoChatWs.PARTICIPANTE_ALTERADO,
      conversa_id: conversaId,
      usuario_id: entrada.usuario_id,
      acao: 'ENTROU',
    });
    return this.paraConversaDto(ator.empresaId, c);
  }

  async alterarAdminParticipante(
    ator: UsuarioAutenticado,
    conversaId: Id,
    entrada: GerenciarParticipanteEntrada,
    meta: MetadadosRequisicao,
  ): Promise<ConversaResumoDto> {
    const c = await this.executar(ator, async (ctx) => {
      const atual = await this.exigirConversaParticipante(ctx, ator, conversaId);
      if (atual.tipo !== TipoConversa.GRUPO) throw new ErroConflito('Apenas grupos possuem administradores.');
      if (!ehAdminGrupo(atual, ator.usuarioId)) throw new ErroProibido('Apenas administradores do grupo podem alterar papéis.');
      const ok = await this.d.repo.atualizarAdminParticipante(ctx, conversaId, entrada.usuario_id, entrada.admin);
      if (!ok) throw new ErroNaoEncontrado('Participante não encontrado na conversa.');
      await this.auditar(ctx, meta, 'chat.participante_admin', ENTIDADE_CONVERSA, conversaId, { usuario_id: entrada.usuario_id, admin: entrada.admin });
      return (await this.d.repo.buscarConversa(ctx, conversaId, ator.usuarioId))!;
    });

    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, idsAtivos(c), {
      tipo: TipoEventoChatWs.PARTICIPANTE_ALTERADO,
      conversa_id: conversaId,
      usuario_id: entrada.usuario_id,
      acao: 'ADMIN_ALTERADO',
    });
    return this.paraConversaDto(ator.empresaId, c);
  }

  async removerOuSairParticipante(ator: UsuarioAutenticado, conversaId: Id, usuarioId: Id, meta: MetadadosRequisicao): Promise<void> {
    const agora = this.d.relogio.agora();
    const destinatarios = await this.executar(ator, async (ctx) => {
      const atual = await this.exigirConversaParticipante(ctx, ator, conversaId);
      if (atual.tipo !== TipoConversa.GRUPO) throw new ErroConflito('Não é possível sair de conversa individual.');
      if (usuarioId !== ator.usuarioId && !ehAdminGrupo(atual, ator.usuarioId)) {
        throw new ErroProibido('Apenas administradores podem remover outros participantes.');
      }
      const saiu = await this.d.repo.sairConversa(ctx, conversaId, usuarioId, agora);
      if (!saiu) throw new ErroNaoEncontrado('Participante não encontrado na conversa.');
      await this.auditar(ctx, meta, 'chat.participante_sair', ENTIDADE_CONVERSA, conversaId, { usuario_id: usuarioId });
      return idsAtivos(atual);
    });

    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, destinatarios, {
      tipo: TipoEventoChatWs.PARTICIPANTE_ALTERADO,
      conversa_id: conversaId,
      usuario_id: usuarioId,
      acao: 'SAIU',
    });
  }

  async enviarMensagem(
    ator: UsuarioAutenticado,
    conversaId: Id,
    entrada: EnviarMensagemEntrada,
    meta: MetadadosRequisicao,
  ): Promise<MensagemChatDto> {
    const resultado = await this.executar(ator, async (ctx) => {
      const conversa = await this.exigirConversaParticipante(ctx, ator, conversaId);
      if (entrada.resposta_a_id) {
        const alvo = await this.d.repo.buscarMensagem(ctx, entrada.resposta_a_id);
        if (!alvo || alvo.conversaId !== conversaId) {
          throw new ErroValidacao(undefined, { resposta_a_id: ['Mensagem de resposta não pertence a esta conversa'] });
        }
      }

      const destinatarios = idsAtivos(conversa).filter((id) => id !== ator.usuarioId);
      const mensagemId = await this.d.repo.criarMensagem(ctx, {
        conversaId,
        autorId: ator.usuarioId,
        conteudoTexto: entrada.conteudo_texto ?? null,
        respostaAId: entrada.resposta_a_id ?? null,
        anexoId: entrada.anexo_id ?? null,
        destinatariosIds: destinatarios,
      });

      if (entrada.anexo_id) {
        const vinculado = await this.d.repo.vincularAnexoMensagem(ctx, entrada.anexo_id, mensagemId, ator.usuarioId);
        if (!vinculado) {
          throw new ErroValidacao(undefined, { anexo_id: ['Anexo inválido, indisponível ou reprovado pelo antivírus'] });
        }
      }

      await this.auditar(ctx, meta, 'chat.mensagem_enviar', ENTIDADE_MENSAGEM, mensagemId, { conversa_id: conversaId });
      const msg = await this.d.repo.buscarMensagem(ctx, mensagemId);
      if (!msg) throw new ErroNaoEncontrado('Mensagem não encontrada.');

      // Notifica destinatários offline (RF-CHT / diagrama de sequência)
      const offline = destinatarios.filter((id) => this.d.tempoReal.obterPresenca(ator.empresaId, id)?.status !== StatusPresencaChat.ONLINE);
      if (offline.length > 0) {
        await this.d.notificador.notificar(ctx, {
          autorId: ator.usuarioId,
          destinatarios: offline,
          modulo: ModuloCodigo.CHT,
          tipo: 'CHAT_MENSAGEM',
          titulo: 'Nova mensagem no chat',
          texto: entrada.conteudo_texto ? entrada.conteudo_texto.slice(0, 120) : 'Arquivo recebido',
          link: `/chat/${conversaId}`,
          chaveAgrupamento: `chat:${conversaId}`,
        });
      }

      return { msg, participantes: idsAtivos(conversa) };
    });

    const dto = this.paraMensagemDto(resultado.msg);
    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, resultado.participantes, {
      tipo: TipoEventoChatWs.MENSAGEM_ENVIADA,
      conversa_id: conversaId,
      mensagem: dto,
    });
    return dto;
  }

  async listarMensagens(ator: UsuarioAutenticado, conversaId: Id, query: ListarMensagensQuery): Promise<ResultadoPaginado<MensagemChatDto>> {
    const pagina = await this.executar(ator, async (ctx) => {
      await this.exigirConversaParticipante(ctx, ator, conversaId);
      return this.d.repo.listarMensagens(ctx, conversaId, query, query.apos_id);
    });
    return { itens: pagina.itens.map((m) => this.paraMensagemDto(m)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  async buscarMensagens(ator: UsuarioAutenticado, query: BuscarMensagensQuery): Promise<ResultadoPaginado<MensagemChatDto>> {
    const pagina = await this.executar(ator, async (ctx) => {
      if (query.conversa_id !== undefined) {
        await this.exigirConversaParticipante(ctx, ator, query.conversa_id);
      }
      return this.d.repo.buscarNoHistorico(ctx, ator.usuarioId, query.termo, query, query.conversa_id);
    });
    return { itens: pagina.itens.map((m) => this.paraMensagemDto(m)), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  async apagarMensagem(ator: UsuarioAutenticado, conversaId: Id, mensagemId: Id, meta: MetadadosRequisicao): Promise<MensagemChatDto> {
    const agora = this.d.relogio.agora();
    const resultado = await this.executar(ator, async (ctx) => {
      const conversa = await this.exigirConversaParticipante(ctx, ator, conversaId);
      const msg = await this.d.repo.buscarMensagem(ctx, mensagemId);
      if (!msg || msg.conversaId !== conversaId) throw new ErroNaoEncontrado('Mensagem não encontrada.');
      if (msg.autor.id !== ator.usuarioId && !ehAdminGrupo(conversa, ator.usuarioId)) {
        throw new ErroProibido('Apenas o autor ou administrador do grupo pode remover esta mensagem.');
      }
      if (msg.removidaEm === null) {
        await this.d.repo.marcarMensagemRemovida(ctx, mensagemId, agora);
        await this.auditar(ctx, meta, 'chat.mensagem_remover', ENTIDADE_MENSAGEM, mensagemId, { conversa_id: conversaId });
      }
      const atualizada = await this.d.repo.buscarMensagem(ctx, mensagemId);
      return { msg: atualizada!, participantes: idsAtivos(conversa) };
    });

    const dto = this.paraMensagemDto(resultado.msg);
    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, resultado.participantes, {
      tipo: TipoEventoChatWs.MENSAGEM_REMOVIDA,
      conversa_id: conversaId,
      mensagem_id: mensagemId,
      removida_em: dto.removida_em ?? iso(agora),
    });
    return dto;
  }

  async confirmarEntrega(ator: UsuarioAutenticado, conversaId: Id, mensagemId: Id): Promise<void> {
    const agora = this.d.relogio.agora();
    const participantes = await this.executar(ator, async (ctx) => {
      const conversa = await this.exigirConversaParticipante(ctx, ator, conversaId);
      const msg = await this.d.repo.buscarMensagem(ctx, mensagemId);
      if (!msg || msg.conversaId !== conversaId) throw new ErroNaoEncontrado('Mensagem não encontrada.');
      await this.d.repo.marcarEntregue(ctx, mensagemId, ator.usuarioId, agora);
      return idsAtivos(conversa);
    });

    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, participantes, {
      tipo: TipoEventoChatWs.MENSAGEM_ENTREGUE,
      conversa_id: conversaId,
      mensagem_id: mensagemId,
      usuario_id: ator.usuarioId,
      entregue_em: iso(agora),
    });
  }

  async confirmarLeitura(ator: UsuarioAutenticado, conversaId: Id, entrada: ConfirmarLeituraEntrada): Promise<{ atualizadas: number }> {
    const agora = this.d.relogio.agora();
    const resultado = await this.executar(ator, async (ctx) => {
      const conversa = await this.exigirConversaParticipante(ctx, ator, conversaId);
      const atualizadas = await this.d.repo.marcarLidaAte(ctx, conversaId, ator.usuarioId, entrada.ate_mensagem_id, agora);
      return { atualizadas, participantes: idsAtivos(conversa) };
    });

    this.d.tempoReal.publicarParaUsuarios(ator.empresaId, resultado.participantes, {
      tipo: TipoEventoChatWs.MENSAGEM_LIDA,
      conversa_id: conversaId,
      ate_mensagem_id: entrada.ate_mensagem_id,
      usuario_id: ator.usuarioId,
      lida_em: iso(agora),
    });
    return { atualizadas: resultado.atualizadas };
  }

  atualizarPresenca(ator: UsuarioAutenticado, entrada: AtualizarPresencaEntrada): PresencaUsuarioDto {
    const agora = this.d.relogio.agora();
    this.d.tempoReal.atualizarPresenca(ator.empresaId, ator.usuarioId, entrada.status, agora);
    return { usuario_id: ator.usuarioId, status: entrada.status, atualizado_em: iso(agora) };
  }

  /** RN-CHT-01: acesso por auditoria exige permissão CHT/GERENCIAR + AUD, motivo e dupla autorização. */
  async auditarConversa(
    ator: UsuarioAutenticado,
    conversaId: Id,
    entrada: AuditoriaConversaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<AuditoriaConversaResposta> {
    if (
      !this.d.verificador.podeNoModulo(ator, ModuloCodigo.CHT, AcaoPermissao.GERENCIAR) ||
      !this.d.verificador.podeNoModulo(ator, ModuloCodigo.AUD, AcaoPermissao.VISUALIZAR)
    ) {
      throw new ErroProibido('Acesso de auditoria exige permissão em CHT (gerenciar) e AUD (visualizar).');
    }
    if (entrada.segundo_autorizador_id === ator.usuarioId) {
      throw new ErroValidacao(undefined, { segundo_autorizador_id: ['A dupla autorização exige outro responsável'] });
    }

    const r = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const autorizadorOk = await this.d.repo.usuarioPodeAuditar(ctx, entrada.segundo_autorizador_id);
        if (!autorizadorOk) {
          throw new ErroProibido('Segundo autorizador não possui permissão ou está inativo.');
        }
        const conversa = await this.d.repo.buscarConversa(ctx, conversaId, ator.usuarioId);
        if (!conversa) throw new ErroNaoEncontrado('Conversa não encontrada.');
        const mensagens = await this.d.repo.listarMensagens(ctx, conversaId, { pagina: 1, por_pagina: 100 });
        await this.auditar(ctx, meta, 'chat.auditoria_acesso', ENTIDADE_CONVERSA, conversaId, {
          motivo: entrada.motivo,
          segundo_autorizador_id: entrada.segundo_autorizador_id,
        });
        return { conversa, mensagens: mensagens.itens };
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['conversas', 'mensagens'] },
    );

    return {
      conversa: this.paraConversaDto(ator.empresaId, r.conversa),
      mensagens: r.mensagens.map((m) => this.paraMensagemDto(m)),
      motivo_registrado: entrada.motivo,
    };
  }

  // -------------------------------------------------------------------------
  // Reuniões Online (RF-CHT-07/08, RN-CHT-03)
  // -------------------------------------------------------------------------

  async criarReuniao(ator: UsuarioAutenticado, entrada: CriarReuniaoOnlineEntrada, meta: MetadadosRequisicao): Promise<ReuniaoOnlineDto> {
    const sala = await this.d.provedorVideo.prepararSala({
      empresaId: ator.empresaId,
      titulo: entrada.titulo,
      provedor: entrada.provedor,
      urlInformada: entrada.url_externa,
    });

    const reuniao = await this.executar(ator, async (ctx) => {
      if (entrada.conversa_id) {
        await this.exigirConversaParticipante(ctx, ator, entrada.conversa_id);
      }
      if (entrada.agenda_evento_id) {
        const acessivel = await this.d.repo.agendaEventoAcessivel(ctx, entrada.agenda_evento_id, ator.usuarioId);
        if (!acessivel) throw new ErroNaoEncontrado('Compromisso da agenda não encontrado.');
      }
      const id = await this.d.repo.criarReuniao(ctx, {
        conversaId: entrada.conversa_id ?? null,
        agendaEventoId: entrada.agenda_evento_id ?? null,
        criadoPorId: ator.usuarioId,
        titulo: entrada.titulo,
        provedor: sala.provedor,
        urlExterna: sala.urlExterna,
        inicioEm: new Date(entrada.inicio_em),
        terminoEm: entrada.termino_em ? new Date(entrada.termino_em) : null,
      });

      const participantesNotificar = entrada.participantes_ids.filter((uid) => uid !== ator.usuarioId);
      if (participantesNotificar.length > 0) {
        await this.d.notificador.notificar(ctx, {
          autorId: ator.usuarioId,
          destinatarios: participantesNotificar,
          modulo: ModuloCodigo.CHT,
          tipo: 'REUNIAO_ONLINE',
          titulo: `Reunião online: ${entrada.titulo}`,
          texto: `Link disponível via ${sala.provedor}`,
          link: sala.urlExterna,
          chaveAgrupamento: `reuniao:${id}`,
        });
      }

      await this.auditar(ctx, meta, 'chat.reuniao_criar', ENTIDADE_REUNIAO, id, { provedor: sala.provedor });
      return (await this.d.repo.buscarReuniao(ctx, id))!;
    });

    return this.paraReuniaoDto(reuniao);
  }

  async listarReunioes(ator: UsuarioAutenticado, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<ReuniaoOnlineDto>> {
    const r = await this.executar(ator, (ctx) => this.d.repo.listarReunioes(ctx, ator.usuarioId, paginacao));
    return {
      itens: r.itens.map((item) => this.paraReuniaoDto(item)),
      paginacao: calcularPaginacaoMeta(paginacao, r.total),
    };
  }
}
