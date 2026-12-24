import { CanalNotificacao, type Id, type ModuloCodigo } from '@master-intra/contratos';
import type { LoggerWorker } from '../../compartilhado/fila/worker.js';
import { modulosObrigatorios, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type {
  ContextoTransacao,
  EventoNotificacao,
  FilaTarefas,
  IsoladorTransacao,
  Notificador,
  ResultadoNotificacao,
} from '../../compartilhado/ports/index.js';
import type { CanalPush, PreferenciaGravada, RepositorioNotificacoes } from './ports.js';

export const TAREFA_EMAIL_NOTIFICACAO = 'notificacao.email';
/** Até 5 tentativas com intervalos crescentes (backoff do worker). */
export const MAX_TENTATIVAS_EMAIL = 5;

/** Padrão quando o usuário não registrou preferência. */
export const PREFERENCIA_PADRAO: Readonly<Record<CanalNotificacao, boolean>> = {
  IN_APP: true,
  EMAIL: true,
  PUSH: false,
  RESUMO_DIARIO: false,
};

export function canalAtivo(
  prefs: readonly PreferenciaGravada[],
  usuarioId: Id,
  modulo: ModuloCodigo,
  canal: CanalNotificacao,
  obrigatorio: boolean,
): boolean {
  if (obrigatorio && canal !== CanalNotificacao.RESUMO_DIARIO) return true;
  return prefs.find((p) => p.usuarioId === usuarioId && p.modulo === modulo && p.canal === canal)?.ativo ?? PREFERENCIA_PADRAO[canal];
}

/**
 * Notificador multicanal (RF-NOT): in-app + e-mail enfileirado + push (nulo).
 * - nunca notifica o autor (RN-NOT-01);
 * - cada canal/destinatário roda isolado em SAVEPOINT: a falha de um não bloqueia os demais;
 * - avisos obrigatórios ignoram o opt-out (RN-NOT-02).
 * Os destinatários já devem vir filtrados pelo serviço de visibilidade (CA-04).
 */
export class NotificadorMulticanal implements Notificador {
  constructor(
    private readonly repo: RepositorioNotificacoes,
    private readonly parametros: RepositorioParametros,
    private readonly fila: FilaTarefas,
    private readonly isolador: IsoladorTransacao,
    private readonly push: CanalPush,
    private readonly logger: LoggerWorker,
  ) {}

  private async tentar(ctx: ContextoTransacao, canal: string, usuarioId: Id, fn: () => Promise<void>): Promise<boolean> {
    try {
      await this.isolador.isolar(ctx, fn);
      return true;
    } catch (erro) {
      this.logger.error({ canal, usuarioId, erro: erro instanceof Error ? erro.message : 'erro' }, 'notificador: falha no canal');
      return false;
    }
  }

  async notificar(ctx: ContextoTransacao, evento: EventoNotificacao): Promise<ResultadoNotificacao> {
    const destinatarios = [...new Set(evento.destinatarios)].filter((id) => id !== evento.autorId);
    if (destinatarios.length === 0) return { destinatarios: 0, emailsEnfileirados: 0 };

    const obrigatorio = (await modulosObrigatorios(this.parametros, ctx)).includes(evento.modulo);
    const prefs = await this.repo.listarPreferencias(ctx, destinatarios, evento.modulo);
    const ativo = (u: Id, c: CanalNotificacao) => canalAtivo(prefs, u, evento.modulo, c, obrigatorio);

    let entregues = 0;
    for (const usuarioId of destinatarios) {
      if (!ativo(usuarioId, CanalNotificacao.IN_APP)) continue;
      const ok = await this.tentar(ctx, CanalNotificacao.IN_APP, usuarioId, () =>
        this.repo.registrarComoDestinatario(ctx, {
          usuarioId,
          modulo: evento.modulo,
          tipo: evento.tipo,
          titulo: evento.titulo.slice(0, 200),
          texto: evento.texto ? evento.texto.slice(0, 500) : null,
          link: evento.link ?? null,
          chaveAgrupamento: evento.chaveAgrupamento ?? null,
        }),
      );
      if (ok) entregues += 1;
    }

    let emails = 0;
    for (const usuarioId of destinatarios.filter((u) => evento.canalEmail !== false && ativo(u, CanalNotificacao.EMAIL))) {
      const ok = await this.tentar(ctx, CanalNotificacao.EMAIL, usuarioId, () =>
        this.fila.enfileirar(ctx, {
          tipo: TAREFA_EMAIL_NOTIFICACAO,
          maxTentativas: MAX_TENTATIVAS_EMAIL,
          carga: { usuario_id: usuarioId, assunto: evento.titulo.slice(0, 200), texto: evento.texto ?? '', link: evento.link ?? null },
        }),
      );
      if (ok) emails += 1;
    }

    for (const usuarioId of destinatarios.filter((u) => ativo(u, CanalNotificacao.PUSH))) {
      await this.tentar(ctx, CanalNotificacao.PUSH, usuarioId, () => this.push.enviar(ctx, usuarioId, evento.titulo, evento.link ?? null));
    }

    return { destinatarios: entregues, emailsEnfileirados: emails };
  }
}
