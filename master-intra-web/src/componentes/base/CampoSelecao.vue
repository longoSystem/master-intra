<script setup lang="ts" generic="T extends string | number">
import { useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

export interface OpcaoSelecao<V> {
  readonly valor: V;
  readonly rotulo: string;
}

withDefaults(
  defineProps<{
    rotulo: string;
    opcoes: readonly OpcaoSelecao<T>[];
    obrigatorio?: boolean;
    erro?: string;
    ajuda?: string;
    placeholder?: string;
    desabilitado?: boolean;
    rotuloOculto?: boolean;
  }>(),
  { obrigatorio: false, erro: undefined, ajuda: undefined, placeholder: undefined, desabilitado: false, rotuloOculto: false },
);

const modelo = defineModel<T | null>({ required: true });
const t = useMensagens();
const id = useId();
</script>

<template>
  <div>
    <label :for="id" :class="rotuloOculto ? 'sr-only' : 'rotulo-campo'">
      {{ rotulo }}
      <span v-if="obrigatorio" class="text-perigo" aria-hidden="true">*</span>
      <span v-if="obrigatorio" class="sr-only">({{ t.comum.obrigatorio }})</span>
    </label>
    <select
      :id="id"
      v-model="modelo"
      :required="obrigatorio"
      :disabled="desabilitado"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined"
      class="entrada-base pr-8"
    >
      <option v-if="placeholder !== undefined" :value="null" disabled>{{ placeholder || t.comum.selecione }}</option>
      <option v-for="opcao in opcoes" :key="String(opcao.valor)" :value="opcao.valor">{{ opcao.rotulo }}</option>
    </select>
    <p v-if="ajuda && !erro" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
