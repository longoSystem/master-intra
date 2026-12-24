<script setup lang="ts">
import { computed } from 'vue';
import { iniciais } from '@/utils/formatacao';

/**
 * Marca da empresa. Enquanto não há endpoint público para servir `logo_chave`,
 * usa um monograma na cor primária configurada + nome de exibição.
 */
const props = withDefaults(defineProps<{ nome: string; grande?: boolean }>(), { grande: false });
const monograma = computed(() => iniciais(props.nome));
</script>

<template>
  <span class="flex items-center gap-2">
    <span
      class="flex shrink-0 items-center justify-center rounded-lg bg-primaria font-titulo font-bold text-white"
      :class="grande ? 'h-11 w-11 text-base' : 'h-9 w-9 text-sm'"
      aria-hidden="true"
    >
      {{ monograma }}
    </span>
    <span class="truncate font-titulo font-bold text-texto" :class="grande ? 'text-xl' : 'hidden text-base sm:inline'">{{ nome }}</span>
  </span>
</template>
