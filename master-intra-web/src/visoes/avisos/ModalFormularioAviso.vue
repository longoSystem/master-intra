<script setup lang="ts">
import { ref, watch } from 'vue';
import type { RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarAviso, salvarAviso } from '@/servicos/avisos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

/** RF-AVI-07: criação/edição com público-alvo, agendamento e encerramento. */
const props = defineProps<{ aberto: boolean; avisoId: number | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const tf = t.avisos.formulario;
const toast = useToastStore();

const titulo = ref('');
const corpo = ref('');
const publicadoEm = ref<string | null>(null);
const expiraEm = ref<string | null>(null);
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const erros = ref<Partial<Record<'titulo' | 'corpo' | 'expira', string>>>({});
const carregando = ref(false);
const salvando = ref(false);

watch(
  () => [props.aberto, props.avisoId] as const,
  async ([aberto, id]) => {
    if (!aberto) return;
    erros.value = {};
    titulo.value = '';
    corpo.value = '';
    publicadoEm.value = null;
    expiraEm.value = null;
    regra.value = { visibilidade: 'PUBLICO', criterios: [] };
    if (id === null) return;
    carregando.value = true;
    try {
      const a = await buscarAviso(id);
      titulo.value = a.titulo;
      corpo.value = a.corpo_html;
      publicadoEm.value = a.publicado_em;
      expiraEm.value = a.expira_em;
      regra.value = a.regra;
    } catch (e) {
      toast.erro(extrairErro(e).mensagem);
      emit('fechar');
    } finally {
      carregando.value = false;
    }
  },
  { immediate: true },
);

function validar(): boolean {
  const e: typeof erros.value = {};
  if (titulo.value.trim().length < 3) e.titulo = tf.erros.titulo;
  if (!corpo.value.replace(/<[^>]*>/g, '').trim()) e.corpo = tf.erros.corpo;
  const inicio = publicadoEm.value ? new Date(publicadoEm.value) : new Date();
  if (expiraEm.value && new Date(expiraEm.value) <= inicio) e.expira = tf.erros.expira;
  erros.value = e;
  return Object.keys(e).length === 0;
}

async function salvar(): Promise<void> {
  if (!validar()) return;
  salvando.value = true;
  try {
    await salvarAviso(props.avisoId, {
      titulo: titulo.value.trim(),
      corpo_html: corpo.value,
      publicado_em: publicadoEm.value,
      expira_em: expiraEm.value,
      regra: regra.value,
    });
    toast.sucesso(tf.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="avisoId ? tf.tituloEditar : tf.tituloNovo" largura="lg" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
      <CampoTexto v-model="titulo" :rotulo="tf.titulo" obrigatorio :maxlength="150" :erro="erros.titulo" />
      <EditorRico v-model="corpo" :rotulo="`${tf.corpo} (${t.comum.obrigatorio})`" :erro="erros.corpo" />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoData v-model="publicadoEm" :rotulo="tf.publicadoEm" com-hora :ajuda="tf.ajudaPublicacao" />
        <CampoData v-model="expiraEm" :rotulo="tf.expiraEm" com-hora :erro="erros.expira" />
      </div>
      <fieldset>
        <legend class="rotulo-campo">{{ tf.publico }}</legend>
        <SeletorVisibilidade v-model="regra" />
      </fieldset>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" :desabilitado="carregando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
