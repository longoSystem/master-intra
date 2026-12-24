<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Pause, Play } from 'lucide-vue-next';
import MarcaEmpresa from '@/componentes/layout/MarcaEmpresa.vue';
import { useEmpresaStore } from '@/stores/empresa';
import { useMensagens } from '@/composables/useMensagens';
import { urlImagemBannerLogin } from '@/servicos/auth';

const INTERVALO_MS = 7000;

/** Tela de entrada: painel de marca com banners do login (RF-AUT-09) + cartão do formulário. */
const empresa = useEmpresaStore();
const t = useMensagens();
const indice = ref(0);
const pausado = ref(false);
let temporizador: number | undefined;

const banners = computed(() => empresa.banners);
const atual = computed(() => banners.value[indice.value % Math.max(banners.value.length, 1)] ?? null);

function avancar(): void {
  if (banners.value.length > 1) indice.value = (indice.value + 1) % banners.value.length;
}

onMounted(() => {
  pausado.value = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  temporizador = window.setInterval(() => {
    if (!pausado.value) avancar();
  }, INTERVALO_MS);
});
onBeforeUnmount(() => window.clearInterval(temporizador));
</script>

<template>
  <div class="grid min-h-screen grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
    <section class="relative hidden overflow-hidden bg-primaria lg:flex lg:flex-col lg:justify-between" :aria-label="t.inicio.banners">
      <img
        v-if="atual && empresa.codigo"
        :key="atual.id"
        :src="urlImagemBannerLogin(atual.id, empresa.codigo)"
        alt=""
        class="absolute inset-0 h-full w-full object-cover opacity-90"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10" aria-hidden="true" />
      <div class="relative p-10">
        <span class="inline-flex rounded-xl bg-white/95 px-3 py-2"><MarcaEmpresa :nome="empresa.nomeExibicao" grande /></span>
      </div>
      <div class="relative p-10 text-white">
        <p v-if="atual" class="max-w-lg font-titulo text-3xl font-bold leading-tight" aria-live="polite">
          <a v-if="atual.link" :href="atual.link" target="_blank" rel="noopener" class="hover:underline">{{ atual.titulo }}</a>
          <template v-else>{{ atual.titulo }}</template>
        </p>
        <div v-if="banners.length > 1" class="mt-6 flex items-center gap-3">
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
            :aria-label="pausado ? t.comum.reproduzir : t.comum.pausar"
            :aria-pressed="pausado"
            @click="pausado = !pausado"
          >
            <Play v-if="pausado" class="h-4 w-4" aria-hidden="true" />
            <Pause v-else class="h-4 w-4" aria-hidden="true" />
          </button>
          <div class="flex gap-1">
            <button
              v-for="(banner, i) in banners"
              :key="banner.id"
              type="button"
              class="flex h-11 w-8 items-center justify-center"
              :aria-label="t.inicio.bannerIr(i + 1, banners.length)"
              :aria-current="i === indice ? 'true' : undefined"
              @click="indice = i"
            >
              <span class="h-1.5 rounded-full transition-all" :class="i === indice ? 'w-6 bg-white' : 'w-3 bg-white/50'" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <div class="flex items-center justify-center px-4 py-10 sm:px-6">
      <div class="w-full max-w-md">
        <div class="mb-6 lg:hidden"><MarcaEmpresa :nome="empresa.nomeExibicao" grande /></div>
        <main class="rounded-2xl border border-borda bg-superficie p-6 shadow-sm sm:p-8">
          <RouterView />
        </main>
      </div>
    </div>
  </div>
</template>
