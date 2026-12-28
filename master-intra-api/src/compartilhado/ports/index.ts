/**
 * Ports (interfaces) da camada de aplicação — DIP: services dependem destas
 * abstrações, nunca diretamente do Prisma ou de SDKs externos.
 */
import type { EventoWebhook, Id, ModuloCodigo, PaginacaoEntrada, PaginacaoMeta, StatusAntivirus } from '@master-intra/contratos';

export interface ResultadoPaginado<T> {
  itens: T[];
  paginacao: PaginacaoMeta;
}

/** Repositório base de leitura com escopo de empresa (tenant — LAC-03/LAC-11). */
export interface RepositorioLeitura<T> {
  buscarPorId(empresaId: Id, id: Id): Promise<T | null>;
  listar(empresaId: Id, paginacao: PaginacaoEntrada): Promise<ResultadoPaginado<T>>;
}

export interface RepositorioEscrita<T, TCriar, TAtualizar> {
  criar(empresaId: Id, dados: TCriar): Promise<T>;
  atualizar(empresaId: Id, id: Id, dados: TAtualizar): Promise<T>;
}

/** Contexto transacional opaco, implementado pela infraestrutura. */
export interface ContextoTransacao {
  readonly empresaId: Id;
  /** Usuário autenticado (GUC `app.usuario_id_atual`, usado pelas políticas do titular). */
  readonly usuarioId: Id | null;
}

/** Opções do contexto RLS da transação. */
export interface OpcoesContextoTransacao {
  usuarioId?: Id;
  /**
   * Tabelas liberadas além do titular (GUC `app.escopo_ampliado`), restrito a
   * `credenciais_usuario`, `sessoes` e `solicitacoes_lgpd`. Nunca afeta a ficha médica.
   */
  escopoAmpliado?: readonly TabelaEscopoAmpliado[];
}

export type TabelaEscopoAmpliado =
  | 'credenciais_usuario'
  | 'sessoes'
  | 'solicitacoes_lgpd'
  | 'conversas'
  | 'mensagens'
  | 'holerites'
  | 'holerite_ciencias'
  | 'holerite_divergencias';

export interface UnidadeTrabalho {
  executar<T>(
    empresaId: Id,
    operacao: (contexto: ContextoTransacao) => Promise<T>,
    opcoes?: OpcoesContextoTransacao,
  ): Promise<T>;
}

export interface Relogio {
  agora(): Date;
}

export interface MensagemEmail {
  para: string[];
  assunto: string;
  html: string;
  texto: string;
}

export interface ServicoEmail {
  enviar(mensagem: MensagemEmail): Promise<void>;
}

export interface ArquivoArmazenado {
  chave: string;
  tamanhoBytes: number;
  tipoMime: string;
}

export interface ArmazenamentoArquivos {
  salvar(chave: string, conteudo: Buffer, tipoMime: string): Promise<ArquivoArmazenado>;
  ler(chave: string): Promise<Buffer>;
  remover(chave: string): Promise<void>;
}

/**
 * Resultado da varredura: LIMPO/INFECTADO quando há motor; NAO_VERIFICADO com driver `none`;
 * PENDENTE quando o motor falhou (nova tentativa via fila).
 */
export type ResultadoAntivirus =
  | { status: Extract<StatusAntivirus, 'LIMPO' | 'NAO_VERIFICADO' | 'PENDENTE'> }
  | { status: Extract<StatusAntivirus, 'INFECTADO'>; ameaca: string };

export interface Antivirus {
  verificar(conteudo: Buffer): Promise<ResultadoAntivirus>;
}

/** Carga de tarefa: objeto JSON (gravado em `tarefas_fila.payload`). */
export type CargaTarefa = { [chave: string]: ValorJson };

export interface TarefaFila<TCarga extends CargaTarefa> {
  tipo: string;
  carga: TCarga;
  executarEm?: Date;
  maxTentativas?: number;
}

/** Fila transacional (`tarefas_fila`): a tarefa só existe se a transação do contexto confirmar. */
export interface FilaTarefas {
  enfileirar<TCarga extends CargaTarefa>(contexto: ContextoTransacao, tarefa: TarefaFila<TCarga>): Promise<void>;
}

/** Evento de domínio a notificar (RF-NOT-01..08). */
export interface EventoNotificacao {
  modulo: ModuloCodigo;
  tipo: string;
  titulo: string;
  texto?: string | null;
  link?: string | null;
  /** Autor da ação — nunca é notificado (RN-NOT-01). */
  autorId: Id | null;
  destinatarios: readonly Id[];
  /** Notificações não lidas com a mesma chave são agrupadas (RF-NOT-08). */
  chaveAgrupamento?: string | null;
  /** `false` suprime o canal de e-mail deste evento (ex.: comunicado sem "avisar por e-mail"). */
  canalEmail?: boolean;
  /** Aviso obrigatório deste evento: ignora as preferências do destinatário (RF-NOT-07). */
  obrigatorio?: boolean;
}

export interface ResultadoNotificacao {
  destinatarios: number;
  emailsEnfileirados: number;
}

/** Port de notificação usado por qualquer módulo (in-app + e-mail enfileirado + push nulo). */
export interface Notificador {
  notificar(contexto: ContextoTransacao, evento: EventoNotificacao): Promise<ResultadoNotificacao>;
}

export interface CifraCampos {
  cifrar(textoPuro: string): string;
  decifrar(textoCifrado: string): string;
}

/** Valor serializável em JSON (sem `any`). */
export type ValorJson = string | number | boolean | null | ValorJson[] | { [chave: string]: ValorJson };

/** Registro de auditoria gravado na MESMA transação da mutação (logs_auditoria, append-only). */
export interface EntradaAuditoria {
  acao: string;
  entidade: string;
  entidadeId?: string | number | null;
  antesDepois?: ValorJson;
  idRequisicao?: string | null;
  /** Integração que originou a operação (RF-API-01). */
  credencialApiId?: Id;
  ipHash?: string | null;
  /** Sobrescreve o ator do contexto (ex.: login, quando o GUC de usuário ainda não existe). */
  atorId?: Id | null;
}

export interface RegistradorAuditoria {
  registrar(contexto: ContextoTransacao, entrada: EntradaAuditoria): Promise<void>;
}

/** Executa `fn` em SAVEPOINT: a falha isolada não aborta a transação externa. */
export interface IsoladorTransacao {
  isolar<T>(contexto: ContextoTransacao, fn: () => Promise<T>): Promise<T>;
}

/** Evento de domínio oferecido às integrações por webhook (RF-API-06), na transação de quem o gerou. */
export interface PublicadorEventosIntegracao {
  /** `dados`: só identificadores e campos não sensíveis. */
  publicar(contexto: ContextoTransacao, evento: EventoWebhook, dados: Readonly<Record<string, string | number | boolean | null>>): Promise<void>;
}
