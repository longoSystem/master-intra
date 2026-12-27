import type { CargaWebhook, EscopoApi, EventoWebhook, Id, ListarChamadasQuery, ListarEntregasQuery, PaginacaoEntrada, StatusEntregaWebhook } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao, ValorJson } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

// ---------------------------------------------------------------- credenciais e tokens
export interface NovaCredencial {
  nome: string;
  clientId: string;
  segredoHash: string;
  escopos: readonly EscopoApi[];
  limitePorMinuto: number;
  criadaPorId: Id;
  expiraEm: Date | null;
}

export interface CredencialRegistro extends NovaCredencial {
  id: Id;
  revogadaEm: Date | null;
  ultimoUsoEm: Date | null;
  criadoEm: Date;
}

export interface TokenRegistro {
  credencialId: Id;
  escopos: readonly EscopoApi[];
  expiraEm: Date;
  revogadoEm: Date | null;
}

export interface RepositorioCredenciais {
  criarCredencial(ctx: ContextoTransacao, dados: NovaCredencial): Promise<Id>;
  credencial(ctx: ContextoTransacao, id: Id): Promise<CredencialRegistro | null>;
  credencialPorClientId(ctx: ContextoTransacao, clientId: string): Promise<CredencialRegistro | null>;
  listarCredenciais(ctx: ContextoTransacao, filtro: PaginacaoEntrada): Promise<PaginaRegistros<CredencialRegistro>>;
  renovarCredencial(ctx: ContextoTransacao, id: Id, dados: { segredoHash: string; expiraEm: Date | null }): Promise<void>;
  revogarCredencial(ctx: ContextoTransacao, id: Id, porId: Id, em: Date): Promise<void>;
  registrarUso(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  criarToken(ctx: ContextoTransacao, token: { credencialId: Id; hash: string; escopos: readonly EscopoApi[]; expiraEm: Date }): Promise<void>;
  tokenPorHash(ctx: ContextoTransacao, hash: string): Promise<TokenRegistro | null>;
  revogarTokens(ctx: ContextoTransacao, credencialId: Id, em: Date): Promise<void>;
}

// ---------------------------------------------------------------- idempotência e chamadas
export interface NovaChave {
  credencialId: Id;
  chave: string;
  metodo: string;
  rota: string;
  corpoHash: string;
  expiraEm: Date;
}

export interface ChaveRegistro extends NovaChave {
  id: Id;
  statusHttp: number | null;
  resposta: ValorJson;
}

export interface NovaChamada {
  credencialId: Id;
  metodo: string;
  rota: string;
  statusHttp: number;
  duracaoMs: number;
  erroCodigo: string | null;
  ipHash: string | null;
  idRequisicao: string | null;
}

export interface ChamadaRegistro extends Omit<NovaChamada, 'credencialId' | 'ipHash'> {
  id: Id;
  credencialId: Id | null;
  criadoEm: Date;
}

export interface RepositorioChamadas {
  /** Reserva atômica: `nova` quando a chave estava livre ou vencida. */
  reservarChave(ctx: ContextoTransacao, dados: NovaChave, agora: Date): Promise<{ nova: boolean; registro: ChaveRegistro }>;
  chave(ctx: ContextoTransacao, id: Id): Promise<ChaveRegistro | null>;
  concluirChave(ctx: ContextoTransacao, id: Id, dados: { statusHttp: number; resposta: ValorJson; expiraEm: Date }): Promise<void>;
  /** Libera a reserva após uma falha: a mesma chave pode ser reenviada. */
  liberarChave(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  /** Remove chaves e tokens vencidos antes de `limite` (as respostas gravadas podem ter dados pessoais). */
  expurgarVencidos(ctx: ContextoTransacao, limite: Date): Promise<void>;
  registrarChamada(ctx: ContextoTransacao, dados: NovaChamada): Promise<void>;
  listarChamadas(ctx: ContextoTransacao, filtro: ListarChamadasQuery): Promise<PaginaRegistros<ChamadaRegistro>>;
}

// ---------------------------------------------------------------- webhooks
export interface DadosWebhook {
  nome: string;
  url: string;
  eventos: readonly EventoWebhook[];
  ativo: boolean;
}

export interface WebhookRegistro extends DadosWebhook {
  id: Id;
  segredoCifrado: string;
  excluidoEm: Date | null;
  criadoEm: Date;
}

export interface EntregaRegistro {
  id: Id;
  webhookId: Id;
  evento: EventoWebhook;
  eventoUuid: string;
  carga: CargaWebhook;
  status: StatusEntregaWebhook;
  tentativas: number;
  proximaTentativaEm: Date | null;
  ultimoStatusHttp: number | null;
  ultimoErro: string | null;
  entregueEm: Date | null;
  criadoEm: Date;
}

export type ResultadoEntrega = Pick<EntregaRegistro, 'status' | 'tentativas' | 'proximaTentativaEm' | 'ultimoStatusHttp' | 'ultimoErro' | 'entregueEm'>;

export interface RepositorioWebhooks {
  criarWebhook(ctx: ContextoTransacao, dados: DadosWebhook & { segredoCifrado: string; criadoPorId: Id }): Promise<Id>;
  atualizarWebhook(ctx: ContextoTransacao, id: Id, dados: DadosWebhook): Promise<void>;
  excluirWebhook(ctx: ContextoTransacao, id: Id, em: Date): Promise<void>;
  /** Inclui os excluídos (`excluidoEm`): a entrega pendente precisa saber que o destino acabou. */
  webhook(ctx: ContextoTransacao, id: Id): Promise<WebhookRegistro | null>;
  listarWebhooks(ctx: ContextoTransacao, filtro: PaginacaoEntrada): Promise<PaginaRegistros<WebhookRegistro>>;
  ativosPorEvento(ctx: ContextoTransacao, evento: EventoWebhook): Promise<WebhookRegistro[]>;
  criarEntrega(ctx: ContextoTransacao, dados: Pick<EntregaRegistro, 'webhookId' | 'evento' | 'eventoUuid' | 'carga' | 'proximaTentativaEm'>): Promise<Id>;
  entrega(ctx: ContextoTransacao, id: Id): Promise<EntregaRegistro | null>;
  registrarResultado(ctx: ContextoTransacao, id: Id, resultado: ResultadoEntrega): Promise<void>;
  listarEntregas(ctx: ContextoTransacao, filtro: ListarEntregasQuery): Promise<PaginaRegistros<EntregaRegistro>>;
}

/** Saída HTTP do webhook. Nunca lança: falha de rede ou destino recusado vira `erro`. */
export interface TransporteWebhook {
  /** Recusa já no cadastro endereços IP internos e nomes locais (anti-SSRF). */
  destinoPermitido(url: string): boolean;
  enviar(pedido: { url: string; corpo: string; cabecalhos: Readonly<Record<string, string>> }): Promise<{ statusHttp: number } | { erro: string }>;
}

/** RF-API-03: troca o avatar; `null` quando o usuário não existe. */
export interface RepositorioAvatar {
  definir(ctx: ContextoTransacao, usuarioId: Id, chave: string): Promise<{ anterior: string | null } | null>;
}

// ---------------------------------------------------------------- acesso autenticado
/** Chamada autenticada de uma credencial; `ator` só carrega o contexto da empresa, sem permissões. */
export interface AcessoIntegracao {
  credencialId: Id;
  escopos: readonly EscopoApi[];
  ator: UsuarioAutenticado;
}

/** Metadados de auditoria com a credencial responsável. */
export type MetadadosIntegracao = MetadadosRequisicao & { credencialApiId: Id };
