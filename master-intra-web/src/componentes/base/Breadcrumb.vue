<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';

export interface ItemMigalha {
  readonly rotulo: string;
  readonly para?: string;
}

defineProps<{ itens: readonly ItemMigalha[] }>();
const t = useMensagens();
</script>

<template>
  <nav :aria-label="t.comum.migalhas">
    <ol class="flex flex-wrap items-center gap-1 text-sm text-texto-apagado">
      <li v-for="(item, indice) in itens" :key="`${indice}-${item.rotulo}`" class="flex items-center gap-1">
        <ChevronRight v-if="indice > 0" class="h-3.5 w-3.5" aria-hidden="true" />
        <RouterLink v-if="item.para && indice < itens.length - 1" :to="item.para" class="rounded hover:text-primaria hover:underline">
          {{ item.rotulo }}
        </RouterLink>
        <span v-else :aria-current="indice === itens.length - 1 ? 'page' : undefined" class="font-medium text-texto-secundario">
          {{ item.rotulo }}
        </span>
      </li>
    </ol>
  </nav>
</template>
