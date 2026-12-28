import { computed, onUnmounted, ref } from 'vue';
import { tvPlaylistRespostaSchema, type TvItemDto, type TvPlaylistResposta } from '@master-intra/contratos';
import { obterPlaylistTvPorToken } from '@/servicos/canais';

const CHAVE_CACHE_PREFIXO = 'mi_tv_playlist_';

export function filtrarItensVigentesTv(itens: readonly TvItemDto[], agora: Date = new Date()): TvItemDto[] {
  const ts = agora.getTime();
  return [...itens]
    .filter((item) => {
      if (!item.ativo) return false;
      if (item.inicio_em && Date.parse(item.inicio_em) > ts) return false;
      if (item.termino_em && Date.parse(item.termino_em) < ts) return false;
      return true;
    })
    .sort((a, b) => a.ordem - b.ordem);
}

/**
 * Player de TV corporativa com persistência local da última playlist válida (RF-CAN-08).
 * Quando a rede falha ou fica offline, continua exibindo a programação armazenada.
 */
export function usePlayerTvOffline(
  token: string,
  buscarPlaylist: (t: string) => Promise<TvPlaylistResposta> = obterPlaylistTvPorToken,
) {
  const playlist = ref<TvPlaylistResposta | null>(null);
  const carregando = ref(false);
  const usandoCache = ref(false);
  const erro = ref(false);
  const indiceAtual = ref(0);

  let timerRotacao: ReturnType<typeof setTimeout> | null = null;
  let timerAtualizacao: ReturnType<typeof setInterval> | null = null;

  const itensAtivos = computed(() => filtrarItensVigentesTv(playlist.value?.itens ?? []));
  const itemAtual = computed<TvItemDto | null>(() => {
    const lista = itensAtivos.value;
    if (lista.length === 0) return null;
    return lista[indiceAtual.value % lista.length] ?? null;
  });

  function chaveStorage(): string {
    return `${CHAVE_CACHE_PREFIXO}${token}`;
  }

  function salvarCache(dados: TvPlaylistResposta): void {
    try {
      localStorage.setItem(chaveStorage(), JSON.stringify(dados));
    } catch {
      // Ignora erro de quota
    }
  }

  function lerCache(): TvPlaylistResposta | null {
    try {
      const bruto = localStorage.getItem(chaveStorage());
      if (!bruto) return null;
      const parsed = tvPlaylistRespostaSchema.safeParse(JSON.parse(bruto));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  function agendarProximoSlide(): void {
    if (timerRotacao !== null) {
      clearTimeout(timerRotacao);
      timerRotacao = null;
    }
    const atual = itemAtual.value;
    if (!atual || itensAtivos.value.length <= 1) return;
    const duracaoMs = Math.max(3, atual.duracao_segundos) * 1000;
    timerRotacao = setTimeout(() => {
      indiceAtual.value = (indiceAtual.value + 1) % Math.max(1, itensAtivos.value.length);
      agendarProximoSlide();
    }, duracaoMs);
  }

  async function sincronizar(): Promise<void> {
    if (!token.trim()) {
      erro.value = true;
      return;
    }
    carregando.value = playlist.value === null;
    erro.value = false;
    try {
      const dados = await buscarPlaylist(token);
      playlist.value = dados;
      usandoCache.value = false;
      salvarCache(dados);
    } catch {
      const cache = lerCache();
      if (cache) {
        playlist.value = cache;
        usandoCache.value = true;
        erro.value = false;
      } else {
        erro.value = true;
      }
    } finally {
      carregando.value = false;
      agendarProximoSlide();
    }
  }

  function iniciar(intervaloSyncMs = 60_000): void {
    void sincronizar();
    if (timerAtualizacao === null) {
      timerAtualizacao = setInterval(() => void sincronizar(), intervaloSyncMs);
    }
  }

  function parar(): void {
    if (timerRotacao !== null) {
      clearTimeout(timerRotacao);
      timerRotacao = null;
    }
    if (timerAtualizacao !== null) {
      clearInterval(timerAtualizacao);
      timerAtualizacao = null;
    }
  }

  onUnmounted(parar);

  return {
    playlist,
    itensAtivos,
    itemAtual,
    indiceAtual,
    carregando,
    usandoCache,
    erro,
    sincronizar,
    iniciar,
    parar,
  };
}
