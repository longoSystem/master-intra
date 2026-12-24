<script setup lang="ts">
import { ref, watch } from 'vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';

/** Motivo obrigatório para denúncia (RF-SOC-10) e decisão de moderação (RF-SOC-11). */
const props = withDefaults(
  defineProps<{ aberto: boolean; titulo: string; descricao?: string; rotuloConfirmar?: string; carregando?: boolean; perigo?: boolean }>(),
  { descricao: undefined, rotuloConfirmar: undefined, carregando: false, perigo: false },
);
const emit = defineEmits<{ fechar: []; confirmar: [motivo: string] }>();
const t = useMensagens();
const tm = t.social.motivo;
const motivo = ref('');
const erro = ref<string | undefined>();

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    motivo.value = '';
    erro.value = undefined;
  },
);

function confirmar(): void {
  const limpo = motivo.value.trim();
  if (limpo.length < 3) {
    erro.value = tm.erroMotivo;
    return;
  }
  emit('confirmar', limpo);
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="titulo" :descricao="descricao" largura="sm" @fechar="emit('fechar')">
    <form novalidate @submit.prevent="confirmar">
      <CampoAreaTexto v-model="motivo" :rotulo="tm.motivo" obrigatorio :maxlength="500" :linhas="3" :erro="erro" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :variante="perigo ? 'perigo' : 'primario'" :carregando="carregando" @click="confirmar">{{ rotuloConfirmar ?? tm.enviar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
