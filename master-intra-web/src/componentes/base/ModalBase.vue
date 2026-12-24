<script setup lang="ts">
import { ref, toRef, useId } from 'vue';
import { X } from 'lucide-vue-next';
import { useFocoPreso } from '@/composables/useFocoPreso';
import { useMensagens } from '@/composables/useMensagens';

const props = withDefaults(
  defineProps<{
    aberto: boolean;
    titulo: string;
    descricao?: string;
    largura?: 'sm' | 'md' | 'lg' | 'xl';
    fecharAoClicarFora?: boolean;
  }>(),
  { descricao: undefined, largura: 'md', fecharAoClicarFora: true },
);

const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const id = useId();
const painel = ref<HTMLElement | null>(null);

useFocoPreso(painel, toRef(props, 'aberto'), () => emit('fechar'));

const larguras = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' } as const;

function aoClicarFundo(): void {
  if (props.fecharAoClicarFora) emit('fechar');
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0"
    >
      <div v-if="aberto" class="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <div class="absolute inset-0 bg-texto/50" aria-hidden="true" @click="aoClicarFundo" />
        <div
          ref="painel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="`${id}-titulo`"
          :aria-describedby="descricao ? `${id}-descricao` : undefined"
          tabindex="-1"
          class="relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-superficie shadow-xl sm:rounded-2xl"
          :class="larguras[largura]"
        >
          <header class="flex items-start justify-between gap-4 border-b border-borda px-5 py-4">
            <div>
              <h2 :id="`${id}-titulo`" class="text-lg font-semibold text-texto">{{ titulo }}</h2>
              <p v-if="descricao" :id="`${id}-descricao`" class="mt-1 text-sm text-texto-secundario">{{ descricao }}</p>
            </div>
            <button
              type="button"
              class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-texto"
              :aria-label="t.comum.fechar"
              @click="emit('fechar')"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div class="overflow-y-auto px-5 py-4">
            <slot />
          </div>
          <footer v-if="$slots.rodape" class="flex flex-wrap justify-end gap-2 border-t border-borda px-5 py-4">
            <slot name="rodape" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
