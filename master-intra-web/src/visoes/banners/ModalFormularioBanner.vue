<script setup lang="ts">
import { ref, watch } from 'vue';
import type { AnexoDto, BannerDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarBanner } from '@/servicos/banners';
import { useToastStore } from '@/stores/toast';

/** RF-CAN-01/02: cadastro de banner (formulário curto em modal) com período, ordem e exibição no login. */
const props = defineProps<{ aberto: boolean; banner: BannerDto | null; proximaOrdem: number }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const tf = t.banners.formulario;
const toast = useToastStore();

interface ErrosBanner {
  titulo?: string;
  imagem?: string;
  fim?: string;
  link?: string;
}

const titulo = ref('');
const imagem = ref<AnexoDto[]>([]);
const link = ref('');
const ordem = ref<number | null>(0);
const inicio = ref<string | null>(null);
const fim = ref<string | null>(null);
const exibirLogin = ref(false);
const ativo = ref(true);
const erros = ref<ErrosBanner>({});
const salvando = ref(false);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    const b = props.banner;
    titulo.value = b?.titulo ?? '';
    imagem.value = [];
    link.value = b?.link ?? '';
    ordem.value = b?.ordem ?? props.proximaOrdem;
    inicio.value = b?.inicio_em ?? null;
    fim.value = b?.fim_em ?? null;
    exibirLogin.value = b?.exibir_no_login ?? false;
    ativo.value = b?.ativo ?? true;
    erros.value = {};
  },
  { immediate: true },
);

/** Mesma regra do contrato (linkSchema): http(s) ou caminho interno iniciado por "/". */
function linkValido(valor: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(valor) || /^\/[^\s/][^\s]*$/.test(valor) || valor === '/';
}

async function salvar(): Promise<void> {
  const e: ErrosBanner = {};
  if (titulo.value.trim().length < 2) e.titulo = tf.erros.titulo;
  if (!props.banner && !imagem.value.length) e.imagem = tf.erros.imagem;
  if (inicio.value && fim.value && new Date(fim.value) <= new Date(inicio.value)) e.fim = tf.erros.fim;
  if (link.value.trim() && !linkValido(link.value.trim())) e.link = tf.erros.link;
  erros.value = e;
  if (Object.keys(e).length) return;
  salvando.value = true;
  try {
    await salvarBanner(props.banner?.id ?? null, {
      titulo: titulo.value.trim(),
      categoria_id: props.banner?.categoria_id ?? null,
      imagem_anexo_id: imagem.value[0]?.id,
      link: link.value.trim() || null,
      ordem: ordem.value ?? 0,
      inicio_em: inicio.value,
      fim_em: fim.value,
      exibir_no_login: exibirLogin.value,
      ativo: ativo.value,
    });
    toast.sucesso(tf.salvo);
    emit('salvo');
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="banner ? tf.tituloEditar : tf.tituloNovo" largura="lg" @fechar="emit('fechar')">
    <form class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="salvar">
      <CampoTexto v-model="titulo" class="sm:col-span-2" :rotulo="tf.titulo" obrigatorio :maxlength="150" :erro="erros.titulo" />
      <div class="flex flex-col gap-1.5 sm:col-span-2">
        <UploadAnexos v-model="imagem" :rotulo="banner ? tf.imagem : `${tf.imagem} (${t.comum.obrigatorio})`" :maximo="1" aceitar="image/*" />
        <p class="text-sm text-texto-apagado">{{ tf.ajudaImagem }}</p>
        <p v-if="erros.imagem" class="text-sm text-perigo" role="alert">{{ erros.imagem }}</p>
      </div>
      <CampoTexto v-model="link" class="sm:col-span-2" :rotulo="tf.link" :ajuda="tf.ajudaLink" :maxlength="500" :erro="erros.link" />
      <CampoData v-model="inicio" :rotulo="tf.inicio" com-hora />
      <CampoData v-model="fim" :rotulo="tf.fim" com-hora :erro="erros.fim" />
      <CampoNumero v-model="ordem" :rotulo="tf.ordem" :minimo="0" :maximo="9999" />
      <div class="flex flex-col justify-end gap-3">
        <CaixaSelecao v-model="exibirLogin" :rotulo="tf.exibirLogin" />
        <CaixaSelecao v-model="ativo" :rotulo="tf.ativo" />
      </div>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
