<script setup lang="ts">
import { ref, watch } from 'vue';
import { Copy } from 'lucide-vue-next';
import type { AnexoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { enviarIdeia } from '@/servicos/ideias';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{ aberto: boolean; campanhaId: number; aceitaAnonimo: boolean }>();
const emit = defineEmits<{ fechar: []; enviada: [] }>();
const t = useMensagens();
const ti = t.ideias;
const toast = useToastStore();

const titulo = ref('');
const descricaoHtml = ref('');
const anonima = ref(false);
const anexos = ref<AnexoDto[]>([]);
const codigoAcompanhamento = ref<string | null>(null);
const salvando = ref(false);
const erro = ref<string | null>(null);

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      titulo.value = '';
      descricaoHtml.value = '';
      anonima.value = false;
      anexos.value = [];
      codigoAcompanhamento.value = null;
      erro.value = null;
    }
  },
);

watch(anonima, (v) => {
  if (v) anexos.value = [];
});

async function copiarCodigo(): Promise<void> {
  if (!codigoAcompanhamento.value) return;
  await navigator.clipboard?.writeText(codigoAcompanhamento.value);
  toast.mostrar(ti.codigoCopiado, 'sucesso');
}

async function enviar(): Promise<void> {
  erro.value = null;
  if (titulo.value.trim().length < 3 || descricaoHtml.value.trim().length < 3) {
    erro.value = t.validacao.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const resp = await enviarIdeia(props.campanhaId, {
      titulo: titulo.value.trim(),
      descricao_html: descricaoHtml.value,
      anonima: props.aceitaAnonimo ? anonima.value : false,
      anexo_id: anonima.value ? null : (anexos.value[0]?.id ?? null),
    });
    if (resp.codigo_acompanhamento) {
      codigoAcompanhamento.value = resp.codigo_acompanhamento;
    } else {
      emit('enviada');
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="ti.enviarIdeia" largura="lg" @fechar="codigoAcompanhamento ? emit('enviada') : emit('fechar')">
    <div v-if="codigoAcompanhamento" class="space-y-4">
      <p class="text-sm font-semibold text-texto">{{ ti.codigoAcompanhamentoTitulo }}</p>
      <p class="text-sm text-texto-secundario">{{ ti.codigoAcompanhamentoAviso }}</p>
      <div class="flex items-center gap-2 rounded-lg border border-borda bg-canvas p-3">
        <code class="numeros flex-1 break-all text-sm font-semibold text-primaria">{{ codigoAcompanhamento }}</code>
        <BotaoBase variante="secundario" tamanho="sm" :icone="Copy" @click="copiarCodigo">{{ ti.copiarCodigo }}</BotaoBase>
      </div>
    </div>

    <form v-else id="form-enviar-ideia" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="ti.campos.titulo" obrigatorio />
      <EditorRico v-model="descricaoHtml" :rotulo="ti.campos.descricao" />
      <CaixaSelecao v-if="aceitaAnonimo" v-model="anonima" :rotulo="ti.campos.enviarAnonima" />
      <UploadAnexos v-if="!anonima" v-model="anexos" :maximo="1" :rotulo="ti.campos.anexo" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>

    <template #rodape>
      <template v-if="codigoAcompanhamento">
        <BotaoBase @click="emit('enviada')">{{ t.comum.fechar }}</BotaoBase>
      </template>
      <template v-else>
        <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" form="form-enviar-ideia" :carregando="salvando">{{ t.comum.enviar }}</BotaoBase>
      </template>
    </template>
  </ModalBase>
</template>
