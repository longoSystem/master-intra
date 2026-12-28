<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ExternalLink, Video } from 'lucide-vue-next';
import type { ReuniaoOnlineDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { criarReuniao, listarReunioes } from '@/servicos/chat';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const props = defineProps<{ aberto: boolean; conversaId?: number | null }>();
const emit = defineEmits<{ fechar: []; criada: [reuniao: ReuniaoOnlineDto] }>();

const t = useMensagens();
const tm = t.chat.modalReuniao;
const toast = useToastStore();

const titulo = ref('');
const provedor = ref('LINK_CONFIGURAVEL');
const urlExterna = ref('');
const inicioEm = ref('');
const terminoEm = ref('');
const reunioes = ref<ReuniaoOnlineDto[]>([]);
const carregando = ref(false);
const salvando = ref(false);

async function carregarReunioes(): Promise<void> {
  carregando.value = true;
  try {
    const res = await listarReunioes(1);
    reunioes.value = res.itens;
  } catch {
    reunioes.value = [];
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  if (!titulo.value.trim() || !inicioEm.value) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    const criada = await criarReuniao({
      titulo: titulo.value.trim(),
      provedor: provedor.value.trim() || 'LINK_CONFIGURAVEL',
      url_externa: urlExterna.value.trim() || undefined,
      conversa_id: props.conversaId ?? null,
      participantes_ids: [],
      inicio_em: new Date(inicioEm.value).toISOString(),
      termino_em: terminoEm.value ? new Date(terminoEm.value).toISOString() : null,
    });
    reunioes.value.unshift(criada);
    emit('criada', criada);
    titulo.value = '';
    urlExterna.value = '';
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(() => {
  const agora = new Date(Date.now() + 15 * 60_000);
  inicioEm.value = agora.toISOString().slice(0, 16);
  void carregarReunioes();
});
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tm.titulo" largura="lg" @fechar="emit('fechar')">
    <div class="space-y-6">
      <form class="space-y-4" @submit.prevent="salvar">
        <CampoTexto v-model="titulo" :rotulo="tm.tituloReuniao" obrigatorio />
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoTexto v-model="provedor" :rotulo="tm.provedor" />
          <CampoTexto v-model="urlExterna" :rotulo="tm.linkExterno" tipo="url" placeholder="https://..." />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-texto">
              {{ tm.inicio }} <span class="text-perigo">*</span>
            </label>
            <input
              v-model="inicioEm"
              type="datetime-local"
              required
              class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto focus:border-primaria focus:outline-none"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-texto">{{ tm.termino }}</label>
            <input
              v-model="terminoEm"
              type="datetime-local"
              class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto focus:border-primaria focus:outline-none"
            />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :icone="Video" :carregando="salvando">{{ tm.criar }}</BotaoBase>
        </div>
      </form>

      <section class="border-t border-borda pt-4">
        <h3 class="mb-3 text-sm font-semibold text-texto">{{ tm.proximasReunioes }}</h3>
        <EstadoVazio v-if="!carregando && reunioes.length === 0" :titulo="tm.vazioReunioes" />
        <ul v-else class="space-y-2">
          <li
            v-for="r in reunioes"
            :key="r.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-borda bg-canvas px-3 py-2.5"
          >
            <div>
              <p class="text-sm font-semibold text-texto">{{ r.titulo }}</p>
              <p class="text-xs tabular-nums text-texto-secundario">{{ formatarDataHora(r.inicio_em) }}</p>
            </div>
            <a
              :href="r.url_externa"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-primaria px-3 text-xs font-semibold text-white hover:bg-primaria-hover"
            >
              <ExternalLink class="h-3.5 w-3.5" aria-hidden="true" />
              {{ tm.abrirSala }}
            </a>
          </li>
        </ul>
      </section>
    </div>
  </ModalBase>
</template>
