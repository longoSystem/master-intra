<script setup lang="ts" generic="T extends string">
import { ref } from 'vue';

/** Controle segmentado acessível (radiogroup com setas, Home e End) para filtros de tela. */
defineProps<{ opcoes: readonly { valor: T; rotulo: string }[]; rotulo: string }>();
const modelo = defineModel<T>({ required: true });
const botoes = ref<HTMLButtonElement[]>([]);

function mover(evento: KeyboardEvent, indice: number, total: number, opcoes: readonly { valor: T }[]): void {
  const mapa: Record<string, number> = { ArrowRight: indice + 1, ArrowDown: indice + 1, ArrowLeft: indice - 1, ArrowUp: indice - 1, Home: 0, End: total - 1 };
  const destino = mapa[evento.key];
  if (destino === undefined) return;
  evento.preventDefault();
  const novo = (destino + total) % total;
  const opcao = opcoes[novo];
  if (!opcao) return;
  modelo.value = opcao.valor;
  botoes.value[novo]?.focus();
}
</script>

<template>
  <div role="radiogroup" :aria-label="rotulo" class="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-borda bg-canvas p-1">
    <button
      v-for="(o, i) in opcoes"
      :key="o.valor"
      ref="botoes"
      type="button"
      role="radio"
      :aria-checked="modelo === o.valor"
      :tabindex="modelo === o.valor ? 0 : -1"
      class="min-h-[36px] rounded-md px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :class="modelo === o.valor ? 'bg-superficie text-primaria shadow-sm' : 'text-texto-secundario hover:text-texto'"
      @click="modelo = o.valor"
      @keydown="mover($event, i, opcoes.length, opcoes)"
    >
      {{ o.rotulo }}
    </button>
  </div>
</template>
