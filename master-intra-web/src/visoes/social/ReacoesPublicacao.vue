<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ChevronDown, HandHeart, Heart, Laugh, PartyPopper, ThumbsUp } from 'lucide-vue-next';
import type { ResumoReacoesDto, TipoReacao } from '@master-intra/contratos';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarReacoes, reagir, removerReacao } from '@/servicos/social';
import { useToastStore } from '@/stores/toast';

/** RF-SOC-05: reações da publicação (id da publicação = id do conteúdo). */
const props = defineProps<{ conteudoId: number }>();
const t = useMensagens();
const tr = t.social.reacoes;
const toast = useToastStore();
const resumo = ref<ResumoReacoesDto | null>(null);
const aberto = ref(false);
const enviando = ref(false);

const TIPOS: readonly TipoReacao[] = ['CURTIR', 'AMEI', 'APOIO', 'PARABENS', 'ENGRACADO'];
const ICONES = { CURTIR: ThumbsUp, AMEI: Heart, APOIO: HandHeart, PARABENS: PartyPopper, ENGRACADO: Laugh } as const;

const minha = computed(() => resumo.value?.minha ?? null);
const principais = computed(() => TIPOS.filter((tipo) => (resumo.value?.por_tipo[tipo] ?? 0) > 0));

onMounted(async () => {
  try {
    resumo.value = await buscarReacoes(props.conteudoId);
  } catch {
    resumo.value = null;
  }
});

async function escolher(tipo: TipoReacao): Promise<void> {
  aberto.value = false;
  if (enviando.value) return;
  enviando.value = true;
  try {
    resumo.value = minha.value === tipo ? await removerReacao(props.conteudoId) : await reagir(props.conteudoId, tipo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

function aoTeclar(evento: KeyboardEvent): void {
  if (evento.key === 'Escape') aberto.value = false;
}
</script>

<template>
  <div class="relative flex items-center gap-2" @keydown="aoTeclar">
    <button
      type="button"
      class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :class="minha ? 'text-primaria' : 'text-texto-secundario'"
      :aria-pressed="minha !== null"
      :disabled="enviando"
      @click="escolher(minha ?? 'CURTIR')"
    >
      <component :is="ICONES[minha ?? 'CURTIR']" class="size-4" aria-hidden="true" />
      {{ minha ? tr.tipos[minha] : tr.reagir }}
    </button>
    <button
      type="button"
      class="inline-flex min-h-[36px] items-center rounded-lg px-2 text-xs text-texto-secundario transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :aria-expanded="aberto"
      :aria-label="tr.escolher"
      @click="aberto = !aberto"
    >
      <ChevronDown class="size-4" aria-hidden="true" />
    </button>
    <div v-if="aberto" role="group" :aria-label="tr.escolher" class="absolute bottom-full left-0 z-10 mb-1 flex gap-1 rounded-xl border border-borda bg-superficie p-1 shadow-md">
      <button
        v-for="tipo in TIPOS"
        :key="tipo"
        type="button"
        class="inline-flex size-10 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-primaria-suave focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
        :class="minha === tipo ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario'"
        :aria-label="tr.tipos[tipo]"
        :aria-pressed="minha === tipo"
        :title="tr.tipos[tipo]"
        @click="escolher(tipo)"
      >
        <component :is="ICONES[tipo]" class="size-5" aria-hidden="true" />
      </button>
    </div>
    <p v-if="resumo && resumo.total > 0" class="numeros flex items-center gap-1 text-xs text-texto-apagado">
      <component :is="ICONES[tipo]" v-for="tipo in principais" :key="tipo" class="size-3.5" aria-hidden="true" />
      {{ tr.total(resumo.total) }}
    </p>
  </div>
</template>
