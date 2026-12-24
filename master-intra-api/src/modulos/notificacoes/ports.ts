import type { CanalNotificacao, Id, ModuloCodigo, NotificacaoDto } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface PreferenciaGravada {
  usuarioId: Id;
  modulo: ModuloCodigo;
  canal: CanalNotificacao;
  ativo: boolean;
}

export interface ContatoEmail {
  usuarioId: Id;
  nome: string;
  email: string;
}

export interface NovaNotificacao {
  usuarioId: Id;
  modulo: ModuloCodigo;
  tipo: string;
  titulo: string;
  texto: string | null;
  link: string | null;
  chaveAgrupamento: string | null;
}

export interface FiltroNotificacoes {
  modulo?: ModuloCodigo | undefined;
  naoLidas: boolean;
  pagina: number;
  por_pagina: number;
}

/**
 * Port de notificações. Operações "como usuário" (registrar, contar, expurgar) rodam com o GUC
 * do destinatário em SAVEPOINT, pois a RLS de `notificacoes` é restrita ao titular.
 */
export interface RepositorioNotificacoes {
  listar(ctx: ContextoTransacao, usuarioId: Id, filtro: FiltroNotificacoes): Promise<PaginaRegistros<NotificacaoDto>>;
  contarNaoLidas(ctx: ContextoTransacao, usuarioId: Id, modulo?: ModuloCodigo): Promise<number>;
  marcarLida(ctx: ContextoTransacao, usuarioId: Id, id: Id, quando: Date): Promise<boolean>;
  marcarTodas(ctx: ContextoTransacao, usuarioId: Id, modulo: ModuloCodigo | undefined, quando: Date): Promise<number>;
  /** `usuarioIds` vazio = todos os usuários da empresa. */
  listarPreferencias(ctx: ContextoTransacao, usuarioIds: readonly Id[], modulo?: ModuloCodigo): Promise<PreferenciaGravada[]>;
  salvarPreferencias(ctx: ContextoTransacao, usuarioId: Id, itens: readonly Omit<PreferenciaGravada, 'usuarioId'>[]): Promise<void>;
  contatosEmail(ctx: ContextoTransacao, usuarioIds: readonly Id[]): Promise<ContatoEmail[]>;
  /** Insere ou agrupa (mesma `chaveAgrupamento` não lida → `quantidade + 1`) como o destinatário. */
  registrarComoDestinatario(ctx: ContextoTransacao, nova: NovaNotificacao): Promise<void>;
  /** Não lidas do usuário desde `desde` (resumo diário), consultadas como o próprio usuário. */
  contarNaoLidasDesde(ctx: ContextoTransacao, usuarioId: Id, desde: Date): Promise<number>;
  /** Usuários da empresa com notificações candidatas a expurgo (ids de `usuarios`). */
  usuariosDaEmpresa(ctx: ContextoTransacao): Promise<Id[]>;
  /** Expurga, como o usuário, notificações criadas antes de `antesDe`. */
  expurgarComoUsuario(ctx: ContextoTransacao, usuarioId: Id, antesDe: Date): Promise<number>;
}

/** Port do canal push (adaptador nulo nesta fase). */
export interface CanalPush {
  enviar(ctx: ContextoTransacao, usuarioId: Id, titulo: string, link: string | null): Promise<void>;
}

export class PushNulo implements CanalPush {
  async enviar(): Promise<void> {
    /* sem provedor de push configurado (fase futura) */
  }
}
