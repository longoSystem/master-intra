<script setup lang="ts">
import { computed } from 'vue';
import type { EstadoApi } from '@/stores/saude';

const props = defineProps<{
  estado: EstadoApi;
  rotulos: Record<EstadoApi, string>;
}>();

const classeCor = computed<string>(() => {
  if (props.estado === 'disponivel') return 'bg-emerald-500';
  if (props.estado === 'indisponivel') return 'bg-rose-500';
  return 'bg-slate-400 animate-pulse';
});
</script>

<template>
  <span class="inline-flex items-center gap-2 text-sm text-slate-700" role="status" aria-live="polite">
    <span class="h-2.5 w-2.5 rounded-full" :class="classeCor" aria-hidden="true" />
    {{ props.rotulos[props.estado] }}
  </span>
</template>
