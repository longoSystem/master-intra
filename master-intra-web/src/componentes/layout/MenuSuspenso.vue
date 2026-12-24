<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue';

/** Disclosure acessível (botão + painel) que fecha com Esc ou clique fora. */
withDefaults(defineProps<{ rotulo: string; alinhamento?: 'direita' | 'esquerda' }>(), { alinhamento: 'direita' });
const emit = defineEmits<{ abrir: [] }>();
const aberto = ref(false);
const raiz = ref<HTMLElement | null>(null);
const botao = ref<HTMLButtonElement | null>(null);
const id = useId();

function fechar(devolverFoco = false): void {
  aberto.value = false;
  if (devolverFoco) botao.value?.focus();
}

function alternar(): void {
  aberto.value = !aberto.value;
}

function aoClicarFora(evento: MouseEvent): void {
  if (raiz.value && evento.target instanceof Node && !raiz.value.contains(evento.target)) fechar();
}

function aoTeclar(evento: KeyboardEvent): void {
  if (evento.key === 'Escape') fechar(true);
}

watch(aberto, (valor) => {
  if (valor) {
    emit('abrir');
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
  <div ref="raiz" class="relative">
    <button
      ref="botao"
      type="button"
      class="relative flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-lg px-2 text-texto-secundario hover:bg-canvas hover:text-texto"
      :aria-expanded="aberto"
      :aria-controls="`${id}-painel`"
      :aria-label="rotulo"
      @click="alternar"
    >
      <slot name="gatilho" />
    </button>
    <div
      v-show="aberto"
      :id="`${id}-painel`"
      class="absolute top-full z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-borda bg-superficie shadow-xl"
      :class="alinhamento === 'direita' ? 'right-0' : 'left-0'"
    >
      <slot :fechar="fechar" />
    </div>
  </div>
</template>
