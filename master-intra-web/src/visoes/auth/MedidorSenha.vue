<script setup lang="ts">
import { computed, toRef } from 'vue';
import { Check, Minus } from 'lucide-vue-next';
import { usePoliticaSenha } from '@/composables/usePoliticaSenha';
import { useMensagens } from '@/composables/useMensagens';

/** Medidor da política de senha (≥ 12 caracteres obrigatório; demais regras aumentam a força). */
const props = defineProps<{ senha: string }>();
const t = useMensagens();
const { avaliacao, tamanhoMinimo } = usePoliticaSenha(toRef(props, 'senha'));
const cores = ['bg-borda', 'bg-perigo', 'bg-alerta', 'bg-primaria', 'bg-sucesso'] as const;

const textos = computed(() => ({
  tamanho: t.auth.politica.tamanho(tamanhoMinimo),
  letras: t.auth.politica.letras,
  numero: t.auth.politica.numero,
  simbolo: t.auth.politica.simbolo,
}));
</script>

<template>
  <div class="rounded-lg bg-canvas p-3">
    <div class="flex items-center justify-between text-xs">
      <span class="font-semibold text-texto-secundario">{{ t.auth.politica.forca }}</span>
      <span class="font-semibold text-texto" aria-live="polite">{{ t.auth.politica.niveis[avaliacao.nivel] }}</span>
    </div>
    <div class="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
      <span v-for="n in 4" :key="n" class="h-1.5 rounded-full" :class="avaliacao.nivel >= n ? cores[avaliacao.nivel] : 'bg-borda'" />
    </div>
    <p class="mt-3 text-xs font-semibold text-texto-secundario">{{ t.auth.politica.titulo }}</p>
    <ul class="mt-1 space-y-1">
      <li v-for="regra in avaliacao.regras" :key="regra.chave" class="flex items-center gap-2 text-xs" :class="regra.atendida ? 'text-sucesso' : 'text-texto-apagado'">
        <Check v-if="regra.atendida" class="h-3.5 w-3.5" aria-hidden="true" />
        <Minus v-else class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ textos[regra.chave] }}<span v-if="regra.obrigatoria" class="sr-only"> ({{ t.comum.obrigatorio }})</span></span>
        <span class="sr-only">{{ regra.atendida ? '✓' : '' }}</span>
      </li>
    </ul>
  </div>
</template>
