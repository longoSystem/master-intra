<script setup lang="ts">
import { Plus, Settings } from 'lucide-vue-next';
import Breadcrumb, { type ItemMigalha } from '@/componentes/base/Breadcrumb.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import { useMensagens } from '@/composables/useMensagens';

/**
 * Padrão de página (seção 9): breadcrumb, título, menu do módulo com
 * "Adicionar" e "Configurações" no rodapé (exibidos só com permissão).
 */
withDefaults(
  defineProps<{
    titulo: string;
    subtitulo?: string;
    migalhas: readonly ItemMigalha[];
    podeAdicionar?: boolean;
    rotuloAdicionar?: string;
    rotaConfiguracoes?: string | null;
  }>(),
  { subtitulo: undefined, podeAdicionar: false, rotuloAdicionar: undefined, rotaConfiguracoes: null },
);
const emit = defineEmits<{ adicionar: [] }>();
const t = useMensagens();
</script>

<template>
  <div class="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
    <Breadcrumb :itens="migalhas" />
    <div class="mt-2 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-texto">{{ titulo }}</h1>
        <p v-if="subtitulo" class="mt-1 text-sm text-texto-secundario">{{ subtitulo }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="acoes" />
        <BotaoBase v-if="podeAdicionar" :icone="Plus" @click="emit('adicionar')">{{ rotuloAdicionar ?? t.comum.adicionar }}</BotaoBase>
      </div>
    </div>
    <div class="mt-5 flex flex-col gap-5 lg:flex-row">
      <nav v-if="$slots.menu" :aria-label="titulo" class="lg:w-56 lg:shrink-0"><slot name="menu" /></nav>
      <div class="min-w-0 flex-1"><slot /></div>
    </div>
    <footer v-if="rotaConfiguracoes" class="mt-8 border-t border-borda pt-4">
      <RouterLink :to="rotaConfiguracoes" class="inline-flex min-h-[44px] items-center gap-2 rounded-lg text-sm font-medium text-texto-secundario hover:text-primaria">
        <Settings class="h-4 w-4" aria-hidden="true" />{{ t.layout.rodapeModulo }}
      </RouterLink>
    </footer>
  </div>
</template>
