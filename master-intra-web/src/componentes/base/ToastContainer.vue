<script setup lang="ts">
import { CheckCircle2, Info, X, XCircle } from 'lucide-vue-next';
import { useToastStore } from '@/stores/toast';
import { useMensagens } from '@/composables/useMensagens';

const toast = useToastStore();
const t = useMensagens();
const icones = { sucesso: CheckCircle2, erro: XCircle, info: Info } as const;
const cores = { sucesso: 'text-sucesso', erro: 'text-perigo', info: 'text-primaria' } as const;
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end" aria-live="polite" aria-atomic="false">
    <TransitionGroup enter-active-class="transition duration-200" enter-from-class="translate-y-2 opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div
        v-for="item in toast.itens"
        :key="item.id"
        :role="item.tipo === 'erro' ? 'alert' : 'status'"
        class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-borda bg-superficie p-3 shadow-lg"
      >
        <component :is="icones[item.tipo]" class="mt-0.5 h-5 w-5 shrink-0" :class="cores[item.tipo]" aria-hidden="true" />
        <p class="flex-1 text-sm text-texto">{{ item.mensagem }}</p>
        <button
          type="button"
          class="-m-1 flex h-8 w-8 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas"
          :aria-label="t.comum.fechar"
          @click="toast.remover(item.id)"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
