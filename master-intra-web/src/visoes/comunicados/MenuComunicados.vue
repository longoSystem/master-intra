<script setup lang="ts">
import { computed } from 'vue';
import { Archive, Inbox, LayoutList, Send } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import { useMensagens } from '@/composables/useMensagens';
import type { CaixaComunicados } from '@/servicos/comunicados';
import { useAuthStore } from '@/stores/auth';

/** RF-COM-10..12/18: navegação entre caixas; saída/arquivo exigem CRIAR, gestão exige GERENCIAR. */
const props = defineProps<{ ativa: CaixaComunicados | null }>();
const t = useMensagens();
const auth = useAuthStore();

const itens = computed(() => {
  const lista: { caixa: CaixaComunicados; icone: typeof Inbox }[] = [{ caixa: 'entrada', icone: Inbox }];
  if (auth.pode('COM', 'CRIAR')) lista.push({ caixa: 'saida', icone: Send }, { caixa: 'arquivo', icone: Archive });
  if (auth.pode('COM', 'GERENCIAR')) lista.push({ caixa: 'gestao', icone: LayoutList });
  return lista;
});
</script>

<template>
  <ul class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="t.comunicados.menu">
    <li v-for="item in itens" :key="item.caixa" class="shrink-0">
      <RouterLink
        :to="{ name: 'comunicados', params: { caixa: item.caixa } }"
        :aria-current="props.ativa === item.caixa ? 'page' : undefined"
        class="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primaria"
        :class="props.ativa === item.caixa ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
      >
        <component :is="item.icone" class="size-4" aria-hidden="true" />
        {{ t.comunicados.caixas[item.caixa] }}
      </RouterLink>
    </li>
  </ul>
</template>
