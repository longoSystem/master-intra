<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import { useMensagens } from '@/composables/useMensagens';

const props = withDefaults(
  defineProps<{ aberto: boolean; titulo?: string; texto?: string; exigirDigitacao?: boolean; carregando?: boolean; rotuloConfirmar?: string }>(),
  { titulo: undefined, texto: undefined, exigirDigitacao: false, carregando: false, rotuloConfirmar: undefined },
);
const emit = defineEmits<{ fechar: []; confirmar: [] }>();
const t = useMensagens();
const digitado = ref('');

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) digitado.value = '';
  },
);

const liberado = computed(() => !props.exigirDigitacao || digitado.value.trim().toUpperCase() === t.confirmacaoExclusao.palavra);
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="titulo ?? t.confirmacaoExclusao.titulo" largura="sm" @fechar="emit('fechar')">
    <p class="text-sm text-texto-secundario">{{ texto ?? t.confirmacaoExclusao.texto }}</p>
    <div v-if="exigirDigitacao" class="mt-4">
      <CampoTexto v-model="digitado" :rotulo="t.confirmacaoExclusao.digite(t.confirmacaoExclusao.palavra)" autocomplete="off" />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" data-foco-inicial @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase variante="perigo" :desabilitado="!liberado" :carregando="carregando" @click="emit('confirmar')">{{ rotuloConfirmar ?? t.comum.excluir }}</BotaoBase>
    </template>
  </ModalBase>
</template>
