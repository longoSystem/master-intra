import { onUnmounted, ref } from 'vue';
import { eventoChatWsSchema, type EventoChatWs } from '@master-intra/contratos';
import { urlWebSocketChat } from '@/servicos/chat';

export type EstadoConexaoChat = 'desconectado' | 'conectando' | 'websocket' | 'polling';

export interface SocketLike {
  readonly readyState: number;
  onopen: ((ev: Event) => void) | null;
  onmessage: ((ev: MessageEvent<string>) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onclose: ((ev: CloseEvent) => void) | null;
  close(): void;
}

export interface OpcoesChatTempoReal {
  aoEvento: (evento: EventoChatWs) => void;
  aoSincronizarPolling: () => Promise<void> | void;
  obterUrlWs?: () => string | null;
  criarSocket?: (url: string) => SocketLike;
  intervaloPollingMs?: number;
  atrasoReconexaoBaseMs?: number;
}

/**
 * Cliente WebSocket com reconexão exponencial e fallback automático para polling
 * (RF-CHT-01/04): ao cair a conexão WS, alterna para polling sem perder mensagens.
 */
export function useChatTempoReal(opcoes: OpcoesChatTempoReal) {
  const estado = ref<EstadoConexaoChat>('desconectado');
  const ativo = ref(false);

  const intervaloPollingMs = opcoes.intervaloPollingMs ?? 3_000;
  const atrasoBaseMs = opcoes.atrasoReconexaoBaseMs ?? 2_000;
  const obterUrlWs = opcoes.obterUrlWs ?? urlWebSocketChat;
  const criarSocket =
    opcoes.criarSocket ?? ((url: string): SocketLike => new WebSocket(url));

  let socket: SocketLike | null = null;
  let timerPolling: ReturnType<typeof setInterval> | null = null;
  let timerReconexao: ReturnType<typeof setTimeout> | null = null;
  let tentativas = 0;

  function pararPolling(): void {
    if (timerPolling !== null) {
      clearInterval(timerPolling);
      timerPolling = null;
    }
  }

  function iniciarPolling(): void {
    if (!ativo.value) return;
    estado.value = 'polling';
    if (timerPolling !== null) return;
    void opcoes.aoSincronizarPolling();
    timerPolling = setInterval(() => {
      if (ativo.value) void opcoes.aoSincronizarPolling();
    }, intervaloPollingMs);
  }

  function agendarReconexao(): void {
    if (!ativo.value || timerReconexao !== null) return;
    const atraso = Math.min(atrasoBaseMs * 2 ** tentativas, 30_000);
    tentativas += 1;
    timerReconexao = setTimeout(() => {
      timerReconexao = null;
      if (ativo.value) conectarWs();
    }, atraso);
  }

  function conectarWs(): void {
    if (!ativo.value) return;
    const url = obterUrlWs();
    if (!url || (typeof WebSocket === 'undefined' && !opcoes.criarSocket)) {
      iniciarPolling();
      return;
    }
    estado.value = timerPolling ? 'polling' : 'conectando';
    try {
      const ws = criarSocket(url);
      socket = ws;

      ws.onopen = () => {
        if (!ativo.value) {
          ws.close();
          return;
        }
        tentativas = 0;
        pararPolling();
        estado.value = 'websocket';
        // Sincroniza uma última vez para recuperar mensagens enviadas durante a transição
        void opcoes.aoSincronizarPolling();
      };

      ws.onmessage = (ev) => {
        try {
          const bruto: unknown = JSON.parse(ev.data);
          const parsed = eventoChatWsSchema.safeParse(bruto);
          if (parsed.success) opcoes.aoEvento(parsed.data);
        } catch {
          // Ignora frames malformados
        }
      };

      ws.onerror = () => {
        iniciarPolling();
      };

      ws.onclose = () => {
        if (socket === ws) socket = null;
        if (!ativo.value) {
          estado.value = 'desconectado';
          return;
        }
        iniciarPolling();
        agendarReconexao();
      };
    } catch {
      iniciarPolling();
      agendarReconexao();
    }
  }

  function iniciar(): void {
    if (ativo.value) return;
    ativo.value = true;
    tentativas = 0;
    conectarWs();
  }

  function parar(): void {
    ativo.value = false;
    pararPolling();
    if (timerReconexao !== null) {
      clearTimeout(timerReconexao);
      timerReconexao = null;
    }
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
      socket = null;
    }
    estado.value = 'desconectado';
  }

  onUnmounted(parar);

  return { estado, ativo, iniciar, parar };
}
