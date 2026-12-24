<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useMensagens } from '@/composables/useMensagens';
import { LETRAS } from '@/visoes/contatos/regrasContato';

/**
 * RF-CTT-01: índice alfabético em toolbar com foco itinerante (setas, Home, End).
 * Letras sem registro ficam desabilitadas e são puladas pela navegação por teclado.
 */
const props = defineProps<{ disponiveis: readonly string[] | null }>();
const letra = defineModel<string | null>({ required: true });
const t = useMensagens();
const tc = t.contatos;
const botoes = ref<HTMLButtonElement[]>([]);

/** Primeira posição = "Todas" (null). */
const itens = computed(() => [null, ...LETRAS] as const);
const habilitada = (l: string | null): boolean => l === null || props.disponiveis === null || props.disponiveis.includes(l);
const ativo = computed(() => {
  const i = itens.value.indexOf(letra.value ?? null);
  return i >= 0 && habilitada(itens.value[i] ?? null) ? i : 0;
});
const foco = ref<number | null>(null);
const tabindex = (i: number): number => ((foco.value ?? ativo.value) === i ? 0 : -1);

async function focar(i: number): Promise<void> {
  foco.value = i;
  await nextTick();
  botoes.value[i]?.focus();
}

function mover(origem: number, passo: 1 | -1): void {
  const total = itens.value.length;
  for (let n = 1; n <= total; n++) {
    const i = (origem + passo * n + total) % total;
    if (habilitada(itens.value[i] ?? null)) {
      void focar(i);
      return;
    }
  }
}

function aoTeclar(evento: KeyboardEvent, i: number): void {
  if (evento.key === 'ArrowRight' || evento.key === 'ArrowDown') mover(i, 1);
  else if (evento.key === 'ArrowLeft' || evento.key === 'ArrowUp') mover(i, -1);
  else if (evento.key === 'Home') mover(itens.value.length - 1, 1);
  else if (evento.key === 'End') mover(0, -1);
  else return;
  evento.preventDefault();
}

function aoSair(evento: FocusEvent): void {
  const destino = evento.relatedTarget;
  if (!(destino instanceof Node) || !(evento.currentTarget as HTMLElement).contains(destino)) foco.value = null;
}

function escolher(l: string | null, i: number): void {
  if (!habilitada(l)) return;
  foco.value = i;
  letra.value = l;
}
</script>

<template>
  <div role="toolbar" :aria-label="tc.indice" class="flex flex-wrap gap-1" @focusout="aoSair">
    <button
      v-for="(l, i) in itens"
      :key="l ?? 'todas'"
      ref="botoes"
      type="button"
      :tabindex="tabindex(i)"
      :disabled="!habilitada(l)"
      :aria-pressed="(letra ?? null) === l"
      :aria-label="l === null ? tc.todasLetras : habilitada(l) ? tc.letra(l) : tc.semLetra(l)"
      class="numeros min-h-[36px] min-w-[36px] rounded-md px-2 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primaria disabled:cursor-not-allowed disabled:text-texto-apagado/60"
      :class="(letra ?? null) === l ? 'bg-primaria text-white' : 'text-texto hover:bg-primaria-suave'"
      @click="escolher(l, i)"
      @keydown="aoTeclar($event, i)"
    >
      {{ l ?? tc.todasLetras }}
    </button>
  </div>
</template>
