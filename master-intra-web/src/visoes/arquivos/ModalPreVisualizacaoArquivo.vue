<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { Download, ShieldAlert } from 'lucide-vue-next';
import type { ArquivoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { arquivoDisponivelParaLeitura, tipoPreVisualizacaoArquivo } from '@/composables/useArquivos';
import { useMensagens } from '@/composables/useMensagens';
import { baixarArquivoBlob, preVisualizarArquivoBlob } from '@/servicos/arquivos';
import { extrairErro } from '@/servicos/erros';

const props = defineProps<{
  aberto: boolean;
  arquivo: ArquivoDto | null;
}>();

const emit = defineEmits<{ 'update:aberto': [valor: boolean] }>();
const t = useMensagens();
const ta = t.arquivos;

const carregando = ref(false);
const erro = ref<string | null>(null);
const urlObjeto = ref<string | null>(null);
const textoConteudo = ref<string | null>(null);

function limparObjeto(): void {
  if (urlObjeto.value) {
    URL.revokeObjectURL(urlObjeto.value);
    urlObjeto.value = null;
  }
  textoConteudo.value = null;
}

async function carregar(): Promise<void> {
  limparObjeto();
  erro.value = null;
  if (!props.arquivo) return;
  if (!arquivoDisponivelParaLeitura(props.arquivo)) {
    erro.value = ta.antivirusBloqueado;
    return;
  }
  const tipo = tipoPreVisualizacaoArquivo(props.arquivo.mime);
  if (tipo === 'outro') return;

  carregando.value = true;
  try {
    const blob = await preVisualizarArquivoBlob(props.arquivo.id);
    if (tipo === 'texto') {
      textoConteudo.value = await blob.text();
    } else {
      urlObjeto.value = URL.createObjectURL(blob);
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function baixar(): Promise<void> {
  if (!props.arquivo) return;
  const blob = await baixarArquivoBlob(props.arquivo.id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = props.arquivo.nome;
  a.click();
  URL.revokeObjectURL(url);
}

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) void carregar();
    else limparObjeto();
  },
);

onBeforeUnmount(limparObjeto);
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="arquivo?.nome ?? ta.preVisualizar" largura="xl" @update:aberto="emit('update:aberto', $event)">
    <div v-if="arquivo" class="flex flex-col gap-4">
      <EstadoCarregando v-if="carregando" />
      <div v-else-if="erro" class="flex items-center gap-3 rounded-lg border border-perigo/30 bg-perigo-suave p-4 text-sm text-perigo">
        <ShieldAlert class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{{ erro }}</span>
      </div>
      <template v-else>
        <iframe
          v-if="tipoPreVisualizacaoArquivo(arquivo.mime) === 'pdf' && urlObjeto"
          :src="urlObjeto"
          :title="arquivo.nome"
          class="h-[65vh] w-full rounded-lg border border-borda"
        />
        <img
          v-else-if="tipoPreVisualizacaoArquivo(arquivo.mime) === 'imagem' && urlObjeto"
          :src="urlObjeto"
          :alt="arquivo.nome"
          class="mx-auto max-h-[65vh] rounded-lg object-contain"
        />
        <video
          v-else-if="tipoPreVisualizacaoArquivo(arquivo.mime) === 'video' && urlObjeto"
          :src="urlObjeto"
          controls
          class="mx-auto max-h-[65vh] w-full rounded-lg bg-black"
        />
        <pre
          v-else-if="tipoPreVisualizacaoArquivo(arquivo.mime) === 'texto' && textoConteudo !== null"
          class="max-h-[65vh] overflow-auto rounded-lg border border-borda bg-canvas p-4 text-xs text-texto"
        >{{ textoConteudo }}</pre>
        <EstadoErro v-else :mensagem="ta.semPreVisualizacao" @tentar="baixar" />
      </template>

      <div class="flex justify-end gap-2 border-t border-borda pt-3">
        <BotaoBase variacao="secundario" :icone="Download" @click="baixar">{{ ta.baixar }}</BotaoBase>
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.fechar }}</BotaoBase>
      </div>
    </div>
  </ModalBase>
</template>
