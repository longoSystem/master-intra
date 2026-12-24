<script setup lang="ts" generic="T extends string">
import { ref, useId } from 'vue';

export interface Aba<V> {
  readonly valor: V;
  readonly rotulo: string;
}

const props = defineProps<{ abas: readonly Aba<T>[]; rotulo: string }>();
const modelo = defineModel<T>({ required: true });
const id = useId();
const botoes = ref<HTMLButtonElement[]>([]);

/** Navegação por setas/Home/End (padrão WAI-ARIA Tabs). */
function aoTeclar(evento: KeyboardEvent, indice: number): void {
  const total = props.abas.length;
  const mapa: Record<string, number> = { ArrowRight: (indice + 1) % total, ArrowLeft: (indice - 1 + total) % total, Home: 0, End: total - 1 };
  const destino = mapa[evento.key];
  if (destino === undefined) return;
  evento.preventDefault();
  const aba = props.abas[destino];
  if (!aba) return;
  modelo.value = aba.valor;
  botoes.value[destino]?.focus();
}

function idPainel(valor: T): string {
  return `${id}-painel-${valor}`;
}
defineExpose({ idPainel });
</script>

<template>
  <div role="tablist" :aria-label="rotulo" class="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-borda">
    <button
      v-for="(aba, indice) in abas"
      :id="`${id}-aba-${aba.valor}`"
      :key="aba.valor"
      ref="botoes"
      type="button"
      role="tab"
      :aria-selected="modelo === aba.valor"
      :aria-controls="idPainel(aba.valor)"
      :tabindex="modelo === aba.valor ? 0 : -1"
      class="-mb-px min-h-[44px] whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors"
      :class="modelo === aba.valor ? 'border-primaria text-primaria' : 'border-transparent text-texto-secundario hover:text-texto'"
      @click="modelo = aba.valor"
      @keydown="aoTeclar($event, indice)"
    >
      {{ aba.rotulo }}
    </button>
  </div>
</template>
