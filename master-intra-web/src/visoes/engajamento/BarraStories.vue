<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ChevronLeft, ChevronRight, Pause, Play, Plus, Trash2, X } from 'lucide-vue-next';
import type { StoryDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useStoriesViewer } from '@/composables/useStoriesViewer';
import { enviarAnexo } from '@/servicos/comuns';
import { excluirStory, listarStories, publicarStory } from '@/servicos/engajamento';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-ENG-01, RN-ENG-01: Barra de stories (24h) + visualizador com pausa e navegação por teclado. */
const t = useMensagens();
const ts = t.engajamento.stories;
const auth = useAuthStore();
const toast = useToastStore();

const stories = ref<StoryDto[]>([]);
const carregando = ref(true);
const modalPublicar = ref(false);
const legenda = ref('');
const anexoId = ref<number | null>(null);
const nomeArquivo = ref<string | null>(null);
const salvando = ref(false);

const viewer = useStoriesViewer(stories);
const podeCriar = computed(() => auth.pode('ENG', 'CRIAR'));

async function carregar(): Promise<void> {
  carregando.value = true;
  try {
    stories.value = await listarStories();
  } catch {
    stories.value = [];
  } finally {
    carregando.value = false;
  }
}

async function aoSelecionarArquivo(ev: Event): Promise<void> {
  const alvo = ev.target as HTMLInputElement;
  const arq = alvo.files?.[0];
  alvo.value = '';
  if (!arq) return;
  try {
    const res = await enviarAnexo(arq);
    anexoId.value = res.id;
    nomeArquivo.value = res.nome_original;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarStory(): Promise<void> {
  if (!anexoId.value) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    const criado = await publicarStory({
      anexo_id: anexoId.value,
      legenda: legenda.value.trim() || null,
    });
    stories.value.unshift(criado);
    modalPublicar.value = false;
    legenda.value = '';
    anexoId.value = null;
    nomeArquivo.value = null;
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function remover(id: number): Promise<void> {
  try {
    await excluirStory(id);
    stories.value = stories.value.filter((s) => s.id !== id);
    viewer.fechar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregar();
  window.addEventListener('keydown', viewer.tratarTeclado);
});

onUnmounted(() => {
  window.removeEventListener('keydown', viewer.tratarTeclado);
});
</script>

<template>
  <section class="superficie p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 class="text-sm font-bold text-texto">{{ ts.titulo }}</h2>
      <BotaoBase v-if="podeCriar" variante="secundario" tamanho="sm" :icone="Plus" @click="modalPublicar = true">
        {{ ts.publicar }}
      </BotaoBase>
    </div>

    <EstadoVazio v-if="!carregando && viewer.storiesVigentes.value.length === 0" :titulo="ts.vazio" />

    <div v-else class="flex gap-3 overflow-x-auto pb-1">
      <button
        v-for="s in viewer.storiesVigentes.value"
        :key="s.id"
        type="button"
        class="group flex w-20 shrink-0 flex-col items-center gap-1.5 rounded-xl p-1.5 hover:bg-canvas"
        @click="viewer.abrir(s.id)"
      >
        <span class="rounded-full p-0.5 ring-2 ring-primaria">
          <Avatar :nome="s.autor.nome" tamanho="md" />
        </span>
        <span class="w-full truncate text-center text-xs font-medium text-texto">{{ s.autor.nome }}</span>
      </button>
    </div>

    <!-- Visualizador de Story -->
    <Teleport to="body">
      <div
        v-if="viewer.aberto.value && viewer.atual.value"
        role="dialog"
        aria-modal="true"
        :aria-label="ts.titulo"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 text-white"
      >
        <div class="relative flex w-full max-w-md flex-col rounded-2xl bg-slate-900 p-5 shadow-2xl">
          <div class="mb-3 flex gap-1">
            <span
              v-for="(s, idx) in viewer.storiesVigentes.value"
              :key="s.id"
              class="h-1 flex-1 rounded-full"
              :class="idx <= viewer.indice.value ? 'bg-white' : 'bg-white/25'"
            />
          </div>

          <header class="mb-4 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <Avatar :nome="viewer.atual.value.autor.nome" tamanho="sm" />
              <div>
                <p class="text-sm font-bold">{{ viewer.atual.value.autor.nome }}</p>
                <p class="text-xs text-slate-400">
                  {{ ts.expiraEm }} {{ formatarDataHora(viewer.atual.value.expira_em) }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="rounded-lg p-2 hover:bg-white/10"
                :aria-label="viewer.pausado.value ? ts.retomar : ts.pausar"
                @click="viewer.alternarPausa"
              >
                <Play v-if="viewer.pausado.value" class="h-4 w-4" aria-hidden="true" />
                <Pause v-else class="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                v-if="viewer.atual.value.autor.id === auth.usuario?.id"
                type="button"
                class="rounded-lg p-2 text-rose-300 hover:bg-white/10"
                :aria-label="t.comum.excluir"
                @click="remover(viewer.atual.value.id)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="rounded-lg p-2 hover:bg-white/10"
                :aria-label="ts.fechar"
                @click="viewer.fechar"
              >
                <X class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div class="flex min-h-[260px] flex-col items-center justify-center rounded-xl bg-slate-800 p-6 text-center">
            <p class="text-xs uppercase tracking-wider text-slate-400">Anexo #{{ viewer.atual.value.anexo_id }}</p>
            <p v-if="viewer.atual.value.legenda" class="mt-3 text-base font-medium">{{ viewer.atual.value.legenda }}</p>
          </div>

          <div class="mt-4 flex items-center justify-between">
            <button
              type="button"
              class="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-medium hover:bg-white/10 disabled:opacity-30"
              :disabled="viewer.indice.value === 0"
              :aria-label="ts.anterior"
              @click="viewer.voltar"
            >
              <ChevronLeft class="h-4 w-4" aria-hidden="true" />
              {{ ts.anterior }}
            </button>
            <button
              type="button"
              class="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-medium hover:bg-white/10"
              :aria-label="ts.proximo"
              @click="viewer.avancar"
            >
              {{ ts.proximo }}
              <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <ModalBase :aberto="modalPublicar" :titulo="ts.publicar" @fechar="modalPublicar = false">
      <form class="space-y-4" @submit.prevent="salvarStory">
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            Mídia (foto ou vídeo) <span class="text-perigo">*</span>
          </label>
          <input type="file" accept="image/*,video/*" @change="aoSelecionarArquivo" />
          <p v-if="nomeArquivo" class="mt-1 text-xs text-primaria">{{ nomeArquivo }}</p>
        </div>
        <CampoTexto v-model="legenda" :rotulo="ts.legenda" />
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalPublicar = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ ts.publicar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
