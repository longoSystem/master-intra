<script setup lang="ts">
import { ref, watch } from 'vue';
import type { TipoMensagemAniversario } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { enviarParabens } from '@/servicos/aniversariantes';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

/** RF-ANI-03: mensagem de parabéns publicada na linha do tempo do homenageado. */
const props = defineProps<{ pessoa: { id: number; nome: string } | null; tipo: TipoMensagemAniversario }>();
const emit = defineEmits<{ fechar: []; enviado: [] }>();
const t = useMensagens();
const tm = t.aniversariantes.modal;
const toast = useToastStore();
const texto = ref('');
const erro = ref<string | undefined>();
const enviando = ref(false);

watch(
  () => props.pessoa,
  (p) => {
    if (!p) return;
    texto.value = props.tipo === 'TEMPO_CASA' ? tm.sugestaoTempoCasa : tm.sugestaoAniversario;
    erro.value = undefined;
  },
);

async function enviar(): Promise<void> {
  if (!props.pessoa) return;
  if (texto.value.trim().length < 2) {
    erro.value = tm.erroTexto;
    return;
  }
  enviando.value = true;
  try {
    await enviarParabens(props.pessoa.id, props.tipo, texto.value.trim());
    toast.sucesso(tm.enviado);
    emit('enviado');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="pessoa !== null" :titulo="pessoa ? tm.titulo(pessoa.nome) : ''" largura="md" @fechar="emit('fechar')">
    <form novalidate @submit.prevent="enviar">
      <CampoAreaTexto v-model="texto" :rotulo="tm.mensagem" obrigatorio :maxlength="1000" :linhas="4" :ajuda="tm.ajuda" :erro="erro" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="enviando" @click="enviar">{{ tm.enviar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
