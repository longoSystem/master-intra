<script setup lang="ts">
import { computed, type Component } from 'vue';
import { Loader2 } from 'lucide-vue-next';

export type VarianteBotao = 'primario' | 'secundario' | 'fantasma' | 'perigo';

const props = withDefaults(
  defineProps<{
    variante?: VarianteBotao;
    tipo?: 'button' | 'submit' | 'reset';
    tamanho?: 'md' | 'sm';
    carregando?: boolean;
    desabilitado?: boolean;
    icone?: Component;
    blocoInteiro?: boolean;
  }>(),
  { variante: 'primario', tipo: 'button', tamanho: 'md', carregando: false, desabilitado: false, icone: undefined, blocoInteiro: false },
);

defineEmits<{ click: [evento: MouseEvent] }>();

const classes = computed(() => [
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow] duration-150 disabled:cursor-not-allowed disabled:opacity-60',
  props.tamanho === 'md' ? 'min-h-[44px] px-4 text-sm' : 'min-h-[36px] px-3 text-sm',
  props.blocoInteiro ? 'w-full' : '',
  {
    primario: 'bg-primaria text-white hover:bg-primaria-forte',
    secundario: 'border border-borda bg-superficie text-texto hover:bg-canvas',
    fantasma: 'text-texto-secundario hover:bg-canvas hover:text-texto',
    perigo: 'bg-perigo text-white hover:bg-perigo/90',
  }[props.variante],
]);
</script>

<template>
  <button
    :type="tipo"
    :class="classes"
    :disabled="desabilitado || carregando"
    :aria-busy="carregando || undefined"
    @click="$emit('click', $event)"
  >
    <Loader2 v-if="carregando" class="h-4 w-4 animate-spin" aria-hidden="true" />
    <component :is="icone" v-else-if="icone" class="h-4 w-4" aria-hidden="true" />
    <slot />
  </button>
</template>
