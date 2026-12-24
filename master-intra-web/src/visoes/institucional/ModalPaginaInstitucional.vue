<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { AnexoDto, PaginaInstitucionalDto, RegraVisibilidade, SecaoInstitucional } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarPaginaInstitucional } from '@/servicos/institucional';
import { useToastStore } from '@/stores/toast';

/** RF-INS-02/03: edição de Sobre/Missão/Visão/Valores e cadastro de fotos. */
const props = defineProps<{ aberto: boolean; secao: SecaoInstitucional; pagina: PaginaInstitucionalDto | null; tituloModal: string }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const tp = t.institucional.pagina;
const toast = useToastStore();

const titulo = ref('');
const corpo = ref('');
const imagem = ref<AnexoDto[]>([]);
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const erros = ref<{ titulo?: string; imagem?: string }>({});
const salvando = ref(false);
const ehFoto = computed(() => props.secao === 'FOTOS');

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    titulo.value = props.pagina?.titulo ?? '';
    corpo.value = props.pagina?.corpo_html ?? '';
    regra.value = props.pagina?.regra ?? { visibilidade: 'PUBLICO', criterios: [] };
    imagem.value = [];
    erros.value = {};
  },
  { immediate: true },
);

async function salvar(): Promise<void> {
  const e: { titulo?: string; imagem?: string } = {};
  if (titulo.value.trim().length < 2) e.titulo = tp.erros.titulo;
  if (ehFoto.value && !props.pagina && !imagem.value.length) e.imagem = tp.erros.imagem;
  erros.value = e;
  if (Object.keys(e).length) return;
  salvando.value = true;
  try {
    await salvarPaginaInstitucional(props.pagina?.id ?? null, {
      secao: props.secao,
      titulo: titulo.value.trim(),
      corpo_html: ehFoto.value ? undefined : corpo.value,
      ordem: props.pagina?.ordem ?? 0,
      imagem_anexo_id: imagem.value[0]?.id,
      regra: regra.value,
    });
    toast.sucesso(tp.salva);
    emit('salvo');
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tituloModal" largura="lg" @fechar="emit('fechar')">
    <form class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
      <CampoTexto v-model="titulo" :rotulo="tp.titulo" obrigatorio :maxlength="200" :erro="erros.titulo" />
      <EditorRico v-if="!ehFoto" v-model="corpo" :rotulo="tp.texto" />
      <div v-else class="flex flex-col gap-1.5">
        <UploadAnexos v-model="imagem" :rotulo="pagina ? tp.imagem : `${tp.imagem} (${t.comum.obrigatorio})`" :maximo="1" aceitar="image/*" />
        <p v-if="erros.imagem" class="text-sm text-perigo" role="alert">{{ erros.imagem }}</p>
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-1 text-sm font-medium text-texto">{{ tp.visibilidade }}</legend>
        <SeletorVisibilidade v-model="regra" />
      </fieldset>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
