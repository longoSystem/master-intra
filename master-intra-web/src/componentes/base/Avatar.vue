<script setup lang="ts">
import { computed } from 'vue';
import { corAvatar, iniciais } from '@/utils/formatacao';

/** RF-PER-01: sem foto, mostra iniciais sobre uma cor própria derivada do nome. */
const props = withDefaults(defineProps<{ nome: string; foto?: string | null; tamanho?: 'sm' | 'md' | 'lg' }>(), {
  foto: null,
  tamanho: 'md',
});

const tamanhos = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-16 w-16 text-xl' } as const;
const fundo = computed(() => corAvatar(props.nome));
</script>

<template>
  <img v-if="foto" :src="foto" :alt="nome" class="shrink-0 rounded-full object-cover" :class="tamanhos[tamanho]" />
  <span
    v-else
    role="img"
    :aria-label="nome"
    class="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white"
    :class="tamanhos[tamanho]"
    :style="{ backgroundColor: fundo }"
  >
    <span aria-hidden="true">{{ iniciais(nome) }}</span>
  </span>
</template>
