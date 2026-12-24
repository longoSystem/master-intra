<script setup lang="ts">
import { computed } from 'vue';
import { formatarContador } from '@/utils/formatacao';

/** RN-INI-02: acima de 99 exibe "99+"; zero não aparece. */
const props = withDefaults(defineProps<{ valor: number; rotulo: string; tom?: 'perigo' | 'primaria' }>(), { tom: 'perigo' });
const texto = computed(() => formatarContador(props.valor));
</script>

<template>
  <span
    v-if="valor > 0"
    class="numeros inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-bold leading-5 text-white"
    :class="tom === 'perigo' ? 'bg-perigo' : 'bg-primaria'"
  >
    <span aria-hidden="true">{{ texto }}</span>
    <span class="sr-only">{{ texto }} {{ rotulo }}</span>
  </span>
</template>
