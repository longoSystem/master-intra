<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import { useMensagens } from '@/composables/useMensagens';

withDefaults(defineProps<{ mensagem?: string; compacto?: boolean }>(), { mensagem: undefined, compacto: false });
defineEmits<{ tentar: [] }>();
const t = useMensagens();
</script>

<template>
  <div role="alert" class="flex flex-col items-center justify-center gap-3 text-center" :class="compacto ? 'py-6' : 'py-12'">
    <span class="flex h-10 w-10 items-center justify-center rounded-full bg-perigo-suave text-perigo">
      <AlertTriangle class="h-5 w-5" aria-hidden="true" />
    </span>
    <p class="max-w-md text-sm text-texto-secundario">{{ mensagem ?? t.erros.carregar }}</p>
    <BotaoBase variante="secundario" tamanho="sm" @click="$emit('tentar')">{{ t.erros.tentarNovamente }}</BotaoBase>
  </div>
</template>
