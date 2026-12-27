<script setup lang="ts">
import { ref, watch } from 'vue';
import type { AnotacaoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { salvarAnotacao } from '@/servicos/agenda';
import { extrairErro } from '@/servicos/erros';

const props = withDefaults(defineProps<{ aberto: boolean; anotacaoEdicao?: AnotacaoDto | null }>(), { anotacaoEdicao: null });
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const ta = t.agenda;

const titulo = ref('');
const etiquetasTexto = ref('');
const corpoHtml = ref('');
const salvando = ref(false);
const erro = ref<string | null>(null);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    erro.value = null;
    if (props.anotacaoEdicao) {
      titulo.value = props.anotacaoEdicao.titulo;
      etiquetasTexto.value = props.anotacaoEdicao.etiquetas.join(', ');
      corpoHtml.value = props.anotacaoEdicao.corpo_html ?? '';
    } else {
      titulo.value = '';
      etiquetasTexto.value = '';
      corpoHtml.value = '';
    }
  },
);

async function enviar(): Promise<void> {
  erro.value = null;
  salvando.value = true;
  try {
    const etiquetas = etiquetasTexto.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await salvarAnotacao(props.anotacaoEdicao?.id ?? null, {
      titulo: titulo.value.trim(),
      corpo_html: corpoHtml.value.trim() || null,
      etiquetas,
    });
    emit('salvo');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="anotacaoEdicao ? ta.editarAnotacao : ta.novaAnotacao" :descricao="ta.anotacaoPrivadaAviso" largura="md" @fechar="emit('fechar')">
    <form id="form-anotacao-agenda" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="ta.campos.titulo" obrigatorio />
      <CampoTexto v-model="etiquetasTexto" :rotulo="ta.campos.etiquetas" placeholder="reuniao, meta, pauta" />
      <EditorRico v-model="corpoHtml" :rotulo="ta.campos.corpo" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-anotacao-agenda" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
