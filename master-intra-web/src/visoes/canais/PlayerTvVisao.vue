<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { Monitor, WifiOff } from 'lucide-vue-next';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { usePlayerTvOffline } from '@/composables/usePlayerTvOffline';

/** RF-CAN-06/08: Player de TV corporativa em tela cheia com operação offline via cache local. */
const rota = useRoute();
const t = useMensagens();
const ttv = t.canais.tv;

const token = computed(() => {
  const p = rota.params['token'];
  const q = rota.query['token'];
  if (typeof p === 'string' && p.trim()) return p.trim();
  if (typeof q === 'string' && q.trim()) return q.trim();
  return '';
});

const player = usePlayerTvOffline(token.value);

onMounted(() => {
  player.iniciar();
});

onUnmounted(() => {
  player.parar();
});
</script>

<template>
  <main class="flex min-h-screen flex-col justify-between bg-slate-950 p-6 text-white sm:p-10">
    <header class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-primaria text-white">
          <Monitor class="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">MasterIntra TV</p>
          <h1 class="text-lg font-bold">{{ player.playlist.value?.local.nome ?? t.canais.abas.tv }}</h1>
        </div>
      </div>

      <span
        v-if="player.usandoCache.value"
        class="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200"
      >
        <WifiOff class="h-4 w-4" aria-hidden="true" />
        {{ ttv.offlineAtivo }}
      </span>
    </header>

    <section class="my-auto flex flex-col items-center justify-center py-10 text-center">
      <EstadoCarregando v-if="player.carregando.value" :linhas="3" />
      <EstadoErro v-else-if="player.erro.value" @tentar="player.sincronizar" />
      <EstadoVazio v-else-if="!player.itemAtual.value" :titulo="ttv.semProgramacaoPlayer" />
      <article v-else class="max-w-4xl space-y-6">
        <h2 class="text-4xl font-extrabold tracking-tight sm:text-6xl">
          {{ player.itemAtual.value.titulo }}
        </h2>
        <p class="text-sm tabular-nums text-slate-400">
          {{ player.indiceAtual.value + 1 }} / {{ player.itensAtivos.value.length }} ·
          {{ player.itemAtual.value.duracao_segundos }}s
        </p>
      </article>
    </section>

    <footer class="flex items-center justify-between text-xs text-slate-500">
      <span>{{ player.playlist.value?.local.descricao ?? '' }}</span>
      <span class="tabular-nums">{{ player.playlist.value?.gerado_em ?? '' }}</span>
    </footer>
  </main>
</template>
