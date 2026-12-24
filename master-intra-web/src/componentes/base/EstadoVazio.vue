<script setup lang="ts">
import type { Component } from 'vue';
import { Inbox } from 'lucide-vue-next';

withDefaults(defineProps<{ titulo: string; texto?: string; icone?: Component; compacto?: boolean }>(), {
  texto: undefined,
  icone: undefined,
  compacto: false,
});
</script>

<template>
  <div class="flex flex-col items-center justify-center text-center" :class="compacto ? 'gap-2 py-6' : 'gap-3 py-12'">
    <span class="flex items-center justify-center rounded-full bg-primaria-suave text-primaria" :class="compacto ? 'h-10 w-10' : 'h-14 w-14'">
      <component :is="icone ?? Inbox" :class="compacto ? 'h-5 w-5' : 'h-7 w-7'" aria-hidden="true" />
    </span>
    <p class="font-semibold text-texto" :class="compacto ? 'text-sm' : 'text-base'">{{ titulo }}</p>
    <p v-if="texto" class="max-w-md text-sm text-texto-secundario">{{ texto }}</p>
    <div v-if="$slots.default" class="mt-1"><slot /></div>
  </div>
</template>
