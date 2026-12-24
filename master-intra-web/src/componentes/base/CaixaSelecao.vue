<script setup lang="ts">
import { useId } from 'vue';

withDefaults(defineProps<{ rotulo: string; descricao?: string; desabilitado?: boolean }>(), {
  descricao: undefined,
  desabilitado: false,
});

const modelo = defineModel<boolean>({ required: true });
const id = useId();
</script>

<template>
  <div class="flex min-h-[44px] items-start gap-3 py-1">
    <input
      :id="id"
      v-model="modelo"
      type="checkbox"
      :disabled="desabilitado"
      :aria-describedby="descricao ? `${id}-desc` : undefined"
      class="mt-0.5 h-5 w-5 shrink-0 rounded border-borda text-primaria accent-[rgb(var(--cor-primaria))] focus-visible:outline-primaria disabled:opacity-60"
    />
    <div class="text-sm">
      <label :for="id" class="font-medium text-texto">{{ rotulo }}</label>
      <p v-if="descricao" :id="`${id}-desc`" class="text-texto-apagado">{{ descricao }}</p>
    </div>
  </div>
</template>
