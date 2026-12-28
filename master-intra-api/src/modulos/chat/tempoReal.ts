import { StatusPresencaChat, type EventoChatWs, type Id } from '@master-intra/contratos';
import type { BarramentoChatTempoReal } from './ports.js';

export interface ConexaoSocket {
  send(dados: string): void;
  readyState: number;
}

const SOCKET_ABERTO = 1;

/**
 * Gerenciador de conexões WebSocket em memória por tenant/usuário + presença (RF-CHT-04).
 */
export class BarramentoChatWebSocket implements BarramentoChatTempoReal {
  private readonly conexoes = new Map<string, Set<ConexaoSocket>>();
  private readonly presencas = new Map<string, { status: StatusPresencaChat; atualizadoEm: Date }>();

  private chave(empresaId: Id, usuarioId: Id): string {
    return `${empresaId}:${usuarioId}`;
  }

  registrarConexao(empresaId: Id, usuarioId: Id, socket: ConexaoSocket, agora: Date): () => void {
    const key = this.chave(empresaId, usuarioId);
    let conjunto = this.conexoes.get(key);
    if (!conjunto) {
      conjunto = new Set();
      this.conexoes.set(key, conjunto);
    }
    conjunto.add(socket);
    this.atualizarPresenca(empresaId, usuarioId, StatusPresencaChat.ONLINE, agora);

    return () => {
      const atual = this.conexoes.get(key);
      if (!atual) return;
      atual.delete(socket);
      if (atual.size === 0) {
        this.conexoes.delete(key);
        this.atualizarPresenca(empresaId, usuarioId, StatusPresencaChat.OFFLINE, new Date());
      }
    };
  }

  publicarParaUsuarios(empresaId: Id, usuariosIds: readonly Id[], evento: EventoChatWs): void {
    const payload = JSON.stringify(evento);
    for (const usuarioId of usuariosIds) {
      const conjunto = this.conexoes.get(this.chave(empresaId, usuarioId));
      if (!conjunto) continue;
      for (const socket of conjunto) {
        if (socket.readyState === SOCKET_ABERTO) {
          socket.send(payload);
        }
      }
    }
  }

  atualizarPresenca(empresaId: Id, usuarioId: Id, status: StatusPresencaChat, quando: Date): void {
    this.presencas.set(this.chave(empresaId, usuarioId), { status, atualizadoEm: quando });
  }

  obterPresenca(empresaId: Id, usuarioId: Id): { status: StatusPresencaChat; atualizadoEm: Date } | null {
    return this.presencas.get(this.chave(empresaId, usuarioId)) ?? null;
  }
}
