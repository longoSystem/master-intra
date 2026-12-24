<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import { useMensagens } from '@/composables/useMensagens';

/** Barra comum das listas da estrutura: busca, inativos e botão de inclusão (só com permissão). */
defineProps<{ rotuloNovo: string; podeGerenciar: boolean }>();
const emit = defineEmits<{ novo: [] }>();
const busca = defineModel<string>('busca', { required: true });
const incluirInativos = defineModel<boolean>('incluirInativos', { required: true });
const t = useMensagens();
</script>

<template>
  <div class="flex w-full flex-wrap items-end gap-3">
    <CampoTexto v-model="busca" class="min-w-0 flex-1 sm:max-w-xs" :rotulo="t.estrutura.comum.buscar" tipo="search" />
    <div class="pb-2"><CaixaSelecao v-model="incluirInativos" :rotulo="t.estrutura.comum.incluirInativos" /></div>
    <BotaoBase v-if="podeGerenciar" class="ml-auto" tamanho="sm" :icone="Plus" @click="emit('novo')">{{ rotuloNovo }}</BotaoBase>
  </div>
</template>
