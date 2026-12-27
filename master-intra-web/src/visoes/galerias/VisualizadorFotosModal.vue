<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight, Flag, Trash2 } from 'lucide-vue-next';
import type { AlvoRemocaoImagem, FotoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { pedirRemocaoImagem } from '@/servicos/galerias';
import { useToastStore } from '@/stores/toast';

const props = withDefaults(
  defineProps<{
    fotos: readonly FotoDto[];
    indiceInicial: number;
    baixar: (fotoId: number) => Promise<Blob>;
    alvoRemocao: AlvoRemocaoImagem;
    podeGerenciar?: boolean;
    podeExcluir?: boolean;
  }>(),
  { podeGerenciar: false, podeExcluir: false },
);

const emit = defineEmits<{
  fechar: [];
  excluir: [fotoId: number];
  legendar: [fotoId: number, legenda: string | null];
}>();

const t = useMensagens();
const tg = t.galerias;
const toast = useToastStore();

const indice = ref(props.indiceInicial);
const urlImagem = ref<string | null>(null);
const pedindoRemocao = ref(false);
const motivoRemocao = ref('');
const enviandoPedido = ref(false);
const legendaEdicao = ref('');

const fotoAtual = computed(() => props.fotos[indice.value] ?? null);

function revogar(): void {
  if (urlImagem.value) URL.revokeObjectURL(urlImagem.value);
  urlImagem.value = null;
}

watch(
  fotoAtual,
  async (foto) => {
    revogar();
    pedindoRemocao.value = false;
    motivoRemocao.value = '';
    legendaEdicao.value = foto?.legenda ?? '';
    if (!foto) return;
    try {
      urlImagem.value = URL.createObjectURL(await props.baixar(foto.id));
    } catch {
      urlImagem.value = null;
    }
  },
  { immediate: true },
);

onBeforeUnmount(revogar);

function anterior(): void {
  if (props.fotos.length === 0) return;
  indice.value = (indice.value - 1 + props.fotos.length) % props.fotos.length;
}

function proxima(): void {
  if (props.fotos.length === 0) return;
  indice.value = (indice.value + 1) % props.fotos.length;
}

function aoTeclar(evento: KeyboardEvent): void {
  if (evento.key === 'ArrowLeft') {
    evento.preventDefault();
    anterior();
  } else if (evento.key === 'ArrowRight') {
    evento.preventDefault();
    proxima();
  }
}

onMounted(() => window.addEventListener('keydown', aoTeclar));
onBeforeUnmount(() => window.removeEventListener('keydown', aoTeclar));

async function enviarPedidoRemocao(): Promise<void> {
  if (!fotoAtual.value || motivoRemocao.value.trim().length < 3) return;
  enviandoPedido.value = true;
  try {
    await pedirRemocaoImagem({
      alvo: props.alvoRemocao,
      alvo_id: fotoAtual.value.id,
      motivo: motivoRemocao.value.trim(),
    });
    toast.mostrar(tg.pedidoEnviado, 'sucesso');
    pedindoRemocao.value = false;
    motivoRemocao.value = '';
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    enviandoPedido.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="fotoAtual !== null" :titulo="`${indice + 1} / ${fotos.length}`" largura="xl" @fechar="emit('fechar')">
    <div v-if="fotoAtual" class="space-y-4">
      <div class="relative flex min-h-[300px] items-center justify-center rounded-xl bg-canvas p-2">
        <button
          v-if="fotos.length > 1"
          type="button"
          class="absolute left-2 flex h-11 w-11 items-center justify-center rounded-full bg-superficie/90 text-texto shadow hover:bg-superficie"
          :aria-label="tg.fotoAnterior"
          @click="anterior"
        >
          <ChevronLeft class="h-5 w-5" aria-hidden="true" />
        </button>

        <img v-if="urlImagem" :src="urlImagem" :alt="fotoAtual.legenda ?? tg.abrirFoto(indice + 1)" class="max-h-[60vh] rounded-lg object-contain" />
        <p v-else class="text-sm text-texto-apagado">{{ t.comum.carregando }}</p>

        <button
          v-if="fotos.length > 1"
          type="button"
          class="absolute right-2 flex h-11 w-11 items-center justify-center rounded-full bg-superficie/90 text-texto shadow hover:bg-superficie"
          :aria-label="tg.proximaFoto"
          @click="proxima"
        >
          <ChevronRight class="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <p v-if="fotoAtual.legenda && !podeGerenciar" class="text-sm text-texto-secundario">{{ fotoAtual.legenda }}</p>

      <div v-if="podeGerenciar" class="flex flex-wrap items-end gap-2">
        <div class="flex-1"><CampoTexto v-model="legendaEdicao" :rotulo="tg.legenda" /></div>
        <BotaoBase variante="secundario" @click="emit('legendar', fotoAtual.id, legendaEdicao.trim() || null)">{{ tg.salvarLegenda }}</BotaoBase>
      </div>

      <form v-if="pedindoRemocao" class="space-y-3 rounded-lg border border-borda bg-canvas p-3" @submit.prevent="enviarPedidoRemocao">
        <CampoAreaTexto v-model="motivoRemocao" :rotulo="tg.motivoRemocao" :linhas="2" obrigatorio />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="secundario" @click="pedindoRemocao = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="enviandoPedido">{{ t.comum.enviar }}</BotaoBase>
        </div>
      </form>
    </div>

    <template #rodape>
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <BotaoBase variante="secundario" :icone="Flag" @click="pedindoRemocao = !pedindoRemocao">{{ tg.pedirRemocao }}</BotaoBase>
          <BotaoBase v-if="podeExcluir && fotoAtual" variante="perigo" :icone="Trash2" @click="emit('excluir', fotoAtual.id)">{{ t.comum.excluir }}</BotaoBase>
        </div>
        <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
      </div>
    </template>
  </ModalBase>
</template>
