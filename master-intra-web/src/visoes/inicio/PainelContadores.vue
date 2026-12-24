<script setup lang="ts">
import { computed } from 'vue';
import { Bell, CalendarDays, Megaphone } from 'lucide-vue-next';
import { useLayoutStore } from '@/stores/layout';
import { useMensagens } from '@/composables/useMensagens';
import { formatarContador } from '@/utils/formatacao';

/** Resumo numérico do que está pendente (mesma fonte dos contadores do cabeçalho). */
const layout = useLayoutStore();
const t = useMensagens();
const itens = computed(() => [
  { chave: 'avisos', rotulo: t.layout.avisos, valor: layout.contadores.avisos, para: '/avisos', icone: Megaphone },
  { chave: 'agenda', rotulo: t.layout.agenda, valor: layout.contadores.agenda, para: '/agenda', icone: CalendarDays },
  { chave: 'notificacoes', rotulo: t.layout.notificacoes, valor: layout.contadores.notificacoes, para: '/notificacoes', icone: Bell },
]);
</script>

<template>
  <section :aria-label="t.inicio.contadores" class="grid grid-cols-3 gap-3">
    <RouterLink v-for="item in itens" :key="item.chave" :to="item.para" class="superficie flex flex-col gap-2 p-3 hover:border-primaria/40 sm:p-4">
      <component :is="item.icone" class="h-5 w-5 text-primaria" aria-hidden="true" />
      <span class="numeros font-titulo text-2xl font-bold text-texto">{{ formatarContador(item.valor) }}</span>
      <span class="text-xs leading-tight text-texto-secundario">{{ item.rotulo }}</span>
    </RouterLink>
  </section>
</template>
