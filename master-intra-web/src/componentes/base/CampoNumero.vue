<script setup lang="ts">
import { computed, useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

/** Campo numérico com rótulo, ajuda e erro; vazio vira `null`. */
const props = withDefaults(
  defineProps<{
    rotulo: string;
    obrigatorio?: boolean;
    ajuda?: string;
    erro?: string;
    minimo?: number;
    maximo?: number;
    passo?: number;
    desabilitado?: boolean;
  }>(),
  { obrigatorio: false, ajuda: undefined, erro: undefined, minimo: undefined, maximo: undefined, passo: 1, desabilitado: false },
);

const modelo = defineModel<number | null>({ required: true });
const t = useMensagens();
const id = useId();
const descritores = computed(() => [props.ajuda ? `${id}-ajuda` : '', props.erro ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined);

function aoDigitar(evento: Event): void {
  const alvo = evento.target;
  if (!(alvo instanceof HTMLInputElement)) return;
  const numero = alvo.value === '' ? null : Number(alvo.value);
  modelo.value = numero === null || Number.isNaN(numero) ? null : numero;
}
</script>

<template>
  <div>
    <label :for="id" class="rotulo-campo">
      {{ rotulo }}
      <span v-if="obrigatorio" class="text-perigo" aria-hidden="true">*</span>
      <span v-if="obrigatorio" class="sr-only">({{ t.comum.obrigatorio }})</span>
    </label>
    <input
      :id="id"
      type="number"
      inputmode="decimal"
      class="entrada-base numeros"
      :value="modelo ?? ''"
      :min="minimo"
      :max="maximo"
      :step="passo"
      :required="obrigatorio"
      :disabled="desabilitado"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="descritores"
      @input="aoDigitar"
    />
    <p v-if="ajuda" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
