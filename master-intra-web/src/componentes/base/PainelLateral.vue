<script setup lang="ts">
import { ref, toRef, useId } from 'vue';
import { X } from 'lucide-vue-next';
import { useFocoPreso } from '@/composables/useFocoPreso';
import { useMensagens } from '@/composables/useMensagens';

const props = withDefaults(defineProps<{ aberto: boolean; titulo: string; lado?: 'direita' | 'esquerda' }>(), {
  lado: 'direita',
});

const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const id = useId();
const painel = ref<HTMLElement | null>(null);

useFocoPreso(painel, toRef(props, 'aberto'), () => emit('fechar'));
</script>

<template>
  <Teleport to="body">
    <Transition enter-active-class="transition duration-200" enter-from-class="opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div v-if="aberto" class="fixed inset-0 z-50">
        <div class="absolute inset-0 bg-texto/40" aria-hidden="true" @click="emit('fechar')" />
        <aside
          ref="painel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="`${id}-titulo`"
          tabindex="-1"
          class="absolute inset-y-0 flex w-full max-w-md flex-col bg-superficie shadow-xl"
          :class="lado === 'direita' ? 'right-0' : 'left-0'"
        >
          <header class="flex items-center justify-between gap-4 border-b border-borda px-5 py-3">
            <h2 :id="`${id}-titulo`" class="text-lg font-semibold">{{ titulo }}</h2>
            <button
              type="button"
              class="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-texto"
              :aria-label="t.comum.fechar"
              @click="emit('fechar')"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div class="flex-1 overflow-y-auto px-5 py-4"><slot /></div>
          <footer v-if="$slots.rodape" class="flex justify-end gap-2 border-t border-borda px-5 py-3"><slot name="rodape" /></footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>
