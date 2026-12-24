<script setup lang="ts">
import { computed } from 'vue';
import { ImageOff } from 'lucide-vue-next';
import { useImagemProtegida } from '@/composables/useImagemProtegida';

/** Imagem protegida (capa, logotipo ou foto) com placeholder acessível enquanto carrega ou se falhar. */
const props = withDefaults(defineProps<{ chave: number | null; baixar: (id: number) => Promise<Blob>; alt: string; classe?: string }>(), {
  classe: 'aspect-video',
});
const { url, falhou } = useImagemProtegida(
  computed(() => props.chave),
  (id) => props.baixar(id),
);
</script>

<template>
  <img v-if="url" :src="url" :alt="alt" class="w-full object-cover" :class="classe" />
  <div v-else class="grid w-full place-items-center bg-canvas text-texto-apagado" :class="[classe, { 'animate-pulse': !falhou && chave !== null }]" role="img" :aria-label="alt">
    <ImageOff v-if="falhou || chave === null" class="size-8" aria-hidden="true" />
  </div>
</template>
