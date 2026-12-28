import type {
  EventoChatWs,
  Id,
  PaginacaoEntrada,
  StatusPresencaChat,
  TipoConversa,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { ReferenciaDto } from '@master-intra/contratos';

export interface ParticipanteRegistro {
  usuario: ReferenciaDto;
  admin: boolean;
  entrouEm: Date;
  saiuEm: Date | null;
}

export interface ConversaRegistro {
  id: Id;
  tipo: TipoConversa;
  titulo: string | null;
  criadoPorId: Id;
  participantes: ParticipanteRegistro[];
  ultimaMensagemEm: Date | null;
  naoLidas: number;
  criadoEm: Date;
}

export interface ReciboRegistro {
  usuarioId: Id;
  entregueEm: Date | null;
  lidaEm: Date | null;
}

export interface MensagemRegistro {
  id: Id;
  conversaId: Id;
  autor: ReferenciaDto;
  conteudoTexto: string | null;
  respostaAId: Id | null;
  anexoId: Id | null;
  removidaEm: Date | null;
  recibos: ReciboRegistro[];
  criadoEm: Date;
}

export interface ReuniaoOnlineRegistro {
  id: Id;
  conversaId: Id | null;
  agendaEventoId: Id | null;
  criadoPorId: Id;
  titulo: string;
  provedor: string;
  urlExterna: string;
  inicioEm: Date;
  terminoEm: Date | null;
  criadoEm: Date;
}

export interface NovaConversa {
  tipo: TipoConversa;
  titulo: string | null;
  criadoPorId: Id;
  participantes: { usuarioId: Id; admin: boolean }[];
}

export interface NovaMensagem {
  conversaId: Id;
  autorId: Id;
  conteudoTexto: string | null;
  respostaAId: Id | null;
  anexoId: Id | null;
  destinatariosIds: readonly Id[];
}

export interface NovaReuniaoOnline {
  conversaId: Id | null;
  agendaEventoId: Id | null;
  criadoPorId: Id;
  titulo: string;
  provedor: string;
  urlExterna: string;
  inicioEm: Date;
  terminoEm: Date | null;
}

export interface RepositorioChat {
  criarConversa(ctx: ContextoTransacao, dados: NovaConversa): Promise<Id>;
  buscarConversa(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ConversaRegistro | null>;
  buscarConversaIndividual(ctx: ContextoTransacao, usuarioA: Id, usuarioB: Id): Promise<ConversaRegistro | null>;
  listarConversas(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ConversaRegistro>>;
  atualizarTituloGrupo(ctx: ContextoTransacao, conversaId: Id, titulo: string): Promise<void>;
  adicionarParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean, agora: Date): Promise<void>;
  atualizarAdminParticipante(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, admin: boolean): Promise<boolean>;
  sairConversa(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, agora: Date): Promise<boolean>;
  ativosNaEmpresa(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]>;

  criarMensagem(ctx: ContextoTransacao, dados: NovaMensagem): Promise<Id>;
  buscarMensagem(ctx: ContextoTransacao, mensagemId: Id): Promise<MensagemRegistro | null>;
  listarMensagens(
    ctx: ContextoTransacao,
    conversaId: Id,
    paginacao: PaginacaoEntrada,
    aposId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>>;
  buscarNoHistorico(
    ctx: ContextoTransacao,
    usuarioId: Id,
    termo: string,
    paginacao: PaginacaoEntrada,
    conversaId?: Id,
  ): Promise<PaginaRegistros<MensagemRegistro>>;
  marcarMensagemRemovida(ctx: ContextoTransacao, mensagemId: Id, quando: Date): Promise<void>;
  marcarEntregue(ctx: ContextoTransacao, mensagemId: Id, usuarioId: Id, quando: Date): Promise<boolean>;
  marcarLidaAte(ctx: ContextoTransacao, conversaId: Id, usuarioId: Id, ateMensagemId: Id, quando: Date): Promise<number>;

  vincularAnexoMensagem(ctx: ContextoTransacao, anexoId: Id, mensagemId: Id, autorId: Id): Promise<boolean>;
  usuarioPodeAuditar(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean>;

  criarReuniao(ctx: ContextoTransacao, dados: NovaReuniaoOnline): Promise<Id>;
  buscarReuniao(ctx: ContextoTransacao, id: Id): Promise<ReuniaoOnlineRegistro | null>;
  listarReunioes(ctx: ContextoTransacao, usuarioId: Id, paginacao: PaginacaoEntrada): Promise<PaginaRegistros<ReuniaoOnlineRegistro>>;
  agendaEventoAcessivel(ctx: ContextoTransacao, agendaEventoId: Id, usuarioId: Id): Promise<boolean>;
}

/** Port de integração com provedor externo de videoconferência (RN-CHT-03). */
export interface ProvedorVideoconferencia {
  readonly nomePadrao: string;
  prepararSala(entrada: {
    empresaId: Id;
    titulo: string;
    provedor: string;
    urlInformada?: string | undefined;
  }): Promise<{ provedor: string; urlExterna: string }>;
}

/** Port de entrega em tempo real via WebSocket (ou barramento em memória). */
export interface BarramentoChatTempoReal {
  publicarParaUsuarios(empresaId: Id, usuariosIds: readonly Id[], evento: EventoChatWs): void;
  atualizarPresenca(empresaId: Id, usuarioId: Id, status: StatusPresencaChat, quando: Date): void;
  obterPresenca(empresaId: Id, usuarioId: Id): { status: StatusPresencaChat; atualizadoEm: Date } | null;
}
