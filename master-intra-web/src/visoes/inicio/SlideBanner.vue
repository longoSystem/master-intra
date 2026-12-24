<script setup lang="ts">
import { toRef } from 'vue';
import { ImageOff } from 'lucide-vue-next';
import type { BannerDto } from '@master-intra/contratos';
import { useImagemProtegida } from '@/composables/useImagemProtegida';
import { useMensagens } from '@/composables/useMensagens';
import { baixarImagemBanner } from '@/servicos/inicio';
import { linkInterno } from '@/utils/modulos';

const props = defineProps<{ banner: BannerDto; visivel: boolean; rotuloPosicao: string }>();
const t = useMensagens();
const { url, falhou } = useImagemProtegida(toRef(() => props.banner.id), baixarImagemBanner);
</script>

<template>
  <div
    role="group"
    aria-roledescription="slide"
    :aria-label="rotuloPosicao"
    :aria-hidden="!visivel"
    :inert="!visivel || undefined"
    class="absolute inset-0 transition-opacity duration-500"
    :class="visivel ? 'opacity-100' : 'pointer-events-none opacity-0'"
  >
    <img v-if="url" :src="url" alt="" class="h-full w-full object-cover" />
    <div v-else class="flex h-full w-full items-center justify-center bg-gradient-to-br from-primaria to-destaque text-white/80">
      <span v-if="falhou" class="flex items-center gap-2 text-sm"><ImageOff class="h-4 w-4" aria-hidden="true" />{{ t.inicio.bannerSemImagem }}</span>
    </div>
    <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pr-28 sm:p-6 sm:pr-32">
      <p class="font-titulo text-lg font-bold text-white sm:text-2xl">{{ banner.titulo }}</p>
      <template v-if="banner.link">
        <RouterLink v-if="linkInterno(banner.link)" :to="banner.link" class="mt-2 inline-flex min-h-[36px] items-center rounded-lg bg-white px-3 text-sm font-semibold text-texto hover:bg-white/90">
          {{ t.inicio.abrirBanner }}<span class="sr-only">: {{ banner.titulo }}</span>
        </RouterLink>
        <a v-else :href="banner.link" target="_blank" rel="noopener" class="mt-2 inline-flex min-h-[36px] items-center rounded-lg bg-white px-3 text-sm font-semibold text-texto hover:bg-white/90">
          {{ t.inicio.abrirBanner }}<span class="sr-only">: {{ banner.titulo }}</span>
        </a>
      </template>
    </div>
  </div>
</template>
