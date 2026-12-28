import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import {
  ModeracaoPublicacao,
  TipoEventoChatWs,
  type EventoChatWs,
  type StoryDto,
  type TvPlaylistResposta,
} from '@master-intra/contratos';
import { useChatTempoReal, type SocketLike } from '@/composables/useChatTempoReal';
import { filtrarItensVigentesTv, usePlayerTvOffline } from '@/composables/usePlayerTvOffline';
import { storyEstaExpirado, useStoriesViewer } from '@/composables/useStoriesViewer';

class MockWebSocket implements SocketLike {
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  fechado = false;

  emitirAbertura(): void {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }

  emitirMensagem(evento: EventoChatWs): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(evento) }));
  }

  emitirQueda(): void {
    this.readyState = 3;
    this.onclose?.(new CloseEvent('close'));
  }

  close(): void {
    this.fechado = true;
    this.readyState = 3;
  }
}

describe('useChatTempoReal (RF-CHT-01/04)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('conecta via WebSocket, recebe eventos e alterna para polling sem perder mensagens quando a conexão cai', async () => {
    const sockets: MockWebSocket[] = [];
    const eventosRecebidos: EventoChatWs[] = [];
    let sincronizacoes = 0;

    const chat = useChatTempoReal({
      obterUrlWs: () => 'wss://localhost/api/v1/chat/ws?token=abc',
      criarSocket: () => {
        const ws = new MockWebSocket();
        sockets.push(ws);
        return ws;
      },
      aoEvento: (ev) => eventosRecebidos.push(ev),
      aoSincronizarPolling: () => {
        sincronizacoes += 1;
      },
      intervaloPollingMs: 1_000,
      atrasoReconexaoBaseMs: 5_000,
    });

    chat.iniciar();
    expect(sockets).toHaveLength(1);
    sockets[0]!.emitirAbertura();
    expect(chat.estado.value).toBe('websocket');
    expect(sincronizacoes).toBe(1);

    sockets[0]!.emitirMensagem({
      tipo: TipoEventoChatWs.MENSAGEM_ENVIADA,
      conversa_id: 10,
      mensagem: {
        id: 101,
        conversa_id: 10,
        autor: { id: 2, nome: 'Camila' },
        conteudo_texto: 'Olá via WS',
        resposta_a_id: null,
        anexo_id: null,
        removida: false,
        removida_em: null,
        recibos: [],
        criado_em: '2026-12-27T12:00:00.000Z',
      },
    });
    expect(eventosRecebidos).toHaveLength(1);

    // Derruba conexão WS -> deve entrar em polling imediatamente e continuar sincronizando
    sockets[0]!.emitirQueda();
    expect(chat.estado.value).toBe('polling');
    expect(sincronizacoes).toBe(2);

    await vi.advanceTimersByTimeAsync(2_100);
    expect(sincronizacoes).toBeGreaterThanOrEqual(4);

    chat.parar();
    expect(chat.estado.value).toBe('desconectado');
  });
});

describe('usePlayerTvOffline (RF-CAN-07/08)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mantém a última programação em exibição quando a rede está desligada', async () => {
    const playlistMock: TvPlaylistResposta = {
      local: {
        id: 1,
        nome: 'Recepção Matriz',
        unidade_id: 1,
        descricao: 'Hall principal',
        ativo: true,
        criado_em: '2026-12-27T10:00:00.000Z',
      },
      gerado_em: '2026-12-27T12:00:00.000Z',
      itens: [
        {
          id: 11,
          programacao_id: 3,
          conteudo_id: null,
          anexo_id: null,
          titulo: 'Boas-vindas à equipe',
          ordem: 0,
          duracao_segundos: 15,
          inicio_em: null,
          termino_em: null,
          ativo: true,
        },
        {
          id: 12,
          programacao_id: 3,
          conteudo_id: null,
          anexo_id: null,
          titulo: 'Item expirado',
          ordem: 1,
          duracao_segundos: 15,
          inicio_em: null,
          termino_em: '2020-01-01T00:00:00.000Z',
          ativo: true,
        },
      ],
    };

    let online = true;
    const buscarMock = vi.fn(async () => {
      if (!online) throw new Error('Network offline');
      return playlistMock;
    });

    const player = usePlayerTvOffline('token-tv-recepcao', buscarMock);
    await player.sincronizar();

    expect(player.usandoCache.value).toBe(false);
    expect(player.itensAtivos.value).toHaveLength(1);
    expect(player.itemAtual.value?.titulo).toBe('Boas-vindas à equipe');

    // Simula rede desligada em nova instância do player
    online = false;
    const playerOffline = usePlayerTvOffline('token-tv-recepcao', buscarMock);
    await playerOffline.sincronizar();

    expect(playerOffline.erro.value).toBe(false);
    expect(playerOffline.usandoCache.value).toBe(true);
    expect(playerOffline.itemAtual.value?.titulo).toBe('Boas-vindas à equipe');
    expect(filtrarItensVigentesTv(playlistMock.itens)).toHaveLength(1);
  });
});

describe('useStoriesViewer (RF-ENG-01, RN-ENG-01)', () => {
  it('filtra stories expirados, suporta pausa e navegação por teclado', () => {
    const agora = Date.now();
    const stories = ref<StoryDto[]>([
      {
        id: 1,
        autor: { id: 1, nome: 'Ana' },
        anexo_id: 10,
        legenda: 'Vigente 1',
        expira_em: new Date(agora + 3600_000).toISOString(),
        moderacao: ModeracaoPublicacao.VISIVEL,
        criado_em: new Date(agora).toISOString(),
      },
      {
        id: 2,
        autor: { id: 2, nome: 'Bruno' },
        anexo_id: 11,
        legenda: 'Expirado',
        expira_em: new Date(agora - 3600_000).toISOString(),
        moderacao: ModeracaoPublicacao.VISIVEL,
        criado_em: new Date(agora - 86400_000).toISOString(),
      },
      {
        id: 3,
        autor: { id: 3, nome: 'Clara' },
        anexo_id: 12,
        legenda: 'Vigente 2',
        expira_em: new Date(agora + 7200_000).toISOString(),
        moderacao: ModeracaoPublicacao.VISIVEL,
        criado_em: new Date(agora).toISOString(),
      },
    ]);

    expect(storyEstaExpirado(stories.value[1]!)).toBe(true);
    expect(storyEstaExpirado(stories.value[0]!)).toBe(false);

    const viewer = useStoriesViewer(stories);
    expect(viewer.storiesVigentes.value).toHaveLength(2);

    viewer.abrir(1);
    expect(viewer.aberto.value).toBe(true);
    expect(viewer.atual.value?.id).toBe(1);

    viewer.tratarTeclado(new KeyboardEvent('keydown', { key: ' ' }));
    expect(viewer.pausado.value).toBe(true);

    viewer.tratarTeclado(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(viewer.atual.value?.id).toBe(3);

    viewer.tratarTeclado(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(viewer.atual.value?.id).toBe(1);

    viewer.tratarTeclado(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(viewer.aberto.value).toBe(false);
  });
});
