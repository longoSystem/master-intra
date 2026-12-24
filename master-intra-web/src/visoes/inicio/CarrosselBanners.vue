<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-vue-next';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import SlideBanner from '@/visoes/inicio/SlideBanner.vue';
import { useRecurso } from '@/composables/useRecurso';
import { useMensagens } from '@/composables/useMensagens';
import { listarBannersVigentes } from '@/servicos/inicio';

const INTERVALO_MS = 6000;

/** RF-INI-06: carrossel acessível (pausa, indicadores, setas e teclado; para ao focar). */
const t = useMensagens();
const { dados: banners, carregando, erro, carregar } = useRecurso(listarBannersVigentes, []);
const indice = ref(0);
const pausadoUsuario = ref(false);
const emFoco = ref(false);
let temporizador: number | undefined;

const total = computed(() => banners.value.length);
const rodando = computed(() => !pausadoUsuario.value && !emFoco.value && total.value > 1);

function ir(posicao: number): void {
  if (total.value === 0) return;
  indice.value = (posicao + total.value) % total.value;
}

function aoTeclar(evento: KeyboardEvent): void {
  if (evento.key === 'ArrowRight') ir(indice.value + 1);
  else if (evento.key === 'ArrowLeft') ir(indice.value - 1);
}

onMounted(() => {
  pausadoUsuario.value = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  void carregar();
  temporizador = window.setInterval(() => {
    if (rodando.value) ir(indice.value + 1);
  }, INTERVALO_MS);
});
onBeforeUnmount(() => window.clearInterval(temporizador));
</script>

<template>
  <section aria-roledescription="carousel" :aria-label="t.inicio.banners" class="superficie overflow-hidden">
    <div v-if="carregando" class="aspect-[21/9] w-full animate-pulse bg-borda sm:aspect-[3/1]" role="status"><span class="sr-only">{{ t.comum.carregando }}</span></div>
    <EstadoErro v-else-if="erro" compacto @tentar="carregar" />
    <EstadoVazio v-else-if="total === 0" compacto :titulo="t.inicio.semBanners" />
    <div
      v-else
      class="relative aspect-[16/9] w-full sm:aspect-[3/1]"
      @focusin="emFoco = true"
      @focusout="emFoco = false"
      @mouseenter="emFoco = true"
      @mouseleave="emFoco = false"
      @keydown="aoTeclar"
    >
      <div :aria-live="rodando ? 'off' : 'polite'" class="absolute inset-0">
        <SlideBanner
          v-for="(banner, i) in banners"
          :key="banner.id"
          :banner="banner"
          :visivel="i === indice"
          :rotulo-posicao="`${i + 1} / ${total}`"
        />
      </div>
      <div v-if="total > 1" class="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-black/40 p-1 backdrop-blur sm:bottom-4 sm:right-4">
        <button type="button" class="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/20" :aria-label="t.inicio.bannerAnterior" @click="ir(indice - 1)">
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/20"
          :aria-label="pausadoUsuario ? t.comum.reproduzir : t.comum.pausar"
          :aria-pressed="pausadoUsuario"
          @click="pausadoUsuario = !pausadoUsuario"
        >
          <Play v-if="pausadoUsuario" class="h-4 w-4" aria-hidden="true" />
          <Pause v-else class="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" class="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/20" :aria-label="t.inicio.bannerProximo" @click="ir(indice + 1)">
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div v-if="total > 1" class="absolute left-3 top-3 flex gap-0.5 sm:left-4 sm:top-4">
        <button
          v-for="(banner, i) in banners"
          :key="banner.id"
          type="button"
          class="flex h-6 w-6 items-center justify-center"
          :aria-label="t.inicio.bannerIr(i + 1, total)"
          :aria-current="i === indice ? 'true' : undefined"
          @click="ir(i)"
        >
          <span class="h-1.5 rounded-full shadow transition-all" :class="i === indice ? 'w-5 bg-white' : 'w-2.5 bg-white/60'" />
        </button>
      </div>
    </div>
  </section>
</template>
