<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch, type Component } from 'vue';
import { ChevronDown, MoreHorizontal } from 'lucide-vue-next';

export interface AcaoMenu {
  readonly rotulo: string;
  readonly icone?: Component;
  readonly perigo?: boolean;
  readonly executar: () => void;
}

/** Disclosure compacto de ações (botão "Editar"/"…" + lista), fecha com Esc ou clique fora. */
const props = withDefaults(defineProps<{ rotulo: string; acoes: readonly AcaoMenu[]; textoVisivel?: boolean; icone?: Component }>(), {
  textoVisivel: false,
  icone: undefined,
});
const aberto = ref(false);
const raiz = ref<HTMLElement | null>(null);
const botao = ref<HTMLButtonElement | null>(null);
const id = useId();

function fechar(devolverFoco = false): void {
  aberto.value = false;
  if (devolverFoco) botao.value?.focus();
}

function executar(acao: AcaoMenu): void {
  fechar(true);
  acao.executar();
}

function aoClicarFora(evento: MouseEvent): void {
  if (raiz.value && evento.target instanceof Node && !raiz.value.contains(evento.target)) fechar();
}

function aoTeclar(evento: KeyboardEvent): void {
  if (evento.key === 'Escape') fechar(true);
}

watch(aberto, (valor) => {
  if (valor) {
    document.addEventListener('mousedown', aoClicarFora);
    document.addEventListener('keydown', aoTeclar);
  } else {
    document.removeEventListener('mousedown', aoClicarFora);
    document.removeEventListener('keydown', aoTeclar);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', aoClicarFora);
  document.removeEventListener('keydown', aoTeclar);
});
</script>

<template>
  <div ref="raiz" class="relative inline-block">
    <button
      ref="botao"
      type="button"
      class="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :class="props.textoVisivel ? 'text-primaria' : 'text-texto-secundario'"
      :aria-expanded="aberto"
      :aria-controls="`${id}-acoes`"
      :aria-label="props.textoVisivel ? undefined : rotulo"
      @click="aberto = !aberto"
    >
      <template v-if="props.textoVisivel">
        <component :is="props.icone" v-if="props.icone" class="h-4 w-4" aria-hidden="true" />
        {{ rotulo }}
        <ChevronDown class="h-4 w-4" aria-hidden="true" />
      </template>
      <MoreHorizontal v-else class="h-5 w-5" aria-hidden="true" />
    </button>
    <ul
      v-show="aberto"
      :id="`${id}-acoes`"
      class="absolute right-0 top-full z-40 mt-1 min-w-[12rem] overflow-hidden rounded-xl border border-borda bg-superficie py-1 shadow-xl"
    >
      <li v-for="acao in acoes" :key="acao.rotulo">
        <button
          type="button"
          class="flex min-h-[44px] w-full items-center gap-2 px-3 text-left text-sm transition-colors duration-150 hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
          :class="acao.perigo ? 'text-perigo' : 'text-texto'"
          @click="executar(acao)"
        >
          <component :is="acao.icone" v-if="acao.icone" class="h-4 w-4 shrink-0" aria-hidden="true" />
          {{ acao.rotulo }}
        </button>
      </li>
    </ul>
  </div>
</template>
