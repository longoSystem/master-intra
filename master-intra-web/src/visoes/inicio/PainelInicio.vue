<script setup lang="ts">
import { useId, type Component } from 'vue';
import { ArrowRight } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';

withDefaults(defineProps<{ titulo: string; icone?: Component; linkVerTodos?: string | null }>(), { icone: undefined, linkVerTodos: null });
const t = useMensagens();
const id = useId();
</script>

<template>
  <section class="superficie flex flex-col" :aria-labelledby="id">
    <header class="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
      <h2 :id="id" class="flex items-center gap-2 text-base font-semibold text-texto">
        <component :is="icone" v-if="icone" class="h-4 w-4 text-primaria" aria-hidden="true" />{{ titulo }}
      </h2>
      <RouterLink v-if="linkVerTodos" :to="linkVerTodos" class="inline-flex min-h-[36px] items-center gap-1 rounded text-xs font-semibold text-primaria hover:underline">
        {{ t.comum.verTodos }}<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" /><span class="sr-only">: {{ titulo }}</span>
      </RouterLink>
    </header>
    <div class="flex-1 px-4 pb-4"><slot /></div>
  </section>
</template>
