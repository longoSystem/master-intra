<script setup lang="ts">
import { useMensagens } from '@/composables/useMensagens';

withDefaults(defineProps<{ linhas?: number }>(), { linhas: 3 });
const t = useMensagens();
</script>

<template>
  <div role="status" aria-live="polite" class="space-y-3 py-2">
    <span class="sr-only">{{ t.comum.carregando }}</span>
    <div v-for="n in linhas" :key="n" class="h-4 animate-pulse rounded bg-borda" :style="{ width: `${100 - (n % 3) * 15}%` }" aria-hidden="true" />
  </div>
</template>
