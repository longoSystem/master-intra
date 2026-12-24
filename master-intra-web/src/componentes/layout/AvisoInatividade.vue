<script setup lang="ts">
import ModalBase from '@/componentes/base/ModalBase.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import { useMensagens } from '@/composables/useMensagens';

/** RNF-SEG-06: aviso antes do encerramento por inatividade. */
defineProps<{ aberto: boolean; segundos: number }>();
const emit = defineEmits<{ continuar: []; sair: [] }>();
const t = useMensagens();
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="t.auth.inatividadeTitulo" largura="sm" :fechar-ao-clicar-fora="false" @fechar="emit('continuar')">
    <p class="text-sm text-texto-secundario" aria-live="polite">
      <span class="numeros">{{ t.auth.inatividadeTexto(segundos) }}</span>
    </p>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('sair')">{{ t.auth.sair }}</BotaoBase>
      <BotaoBase data-foco-inicial @click="emit('continuar')">{{ t.auth.continuarConectado }}</BotaoBase>
    </template>
  </ModalBase>
</template>
