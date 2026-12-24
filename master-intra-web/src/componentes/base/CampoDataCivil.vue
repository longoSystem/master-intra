<script setup lang="ts">
import { computed, useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

/** Data civil sem hora (AAAA-MM-DD), como os contratos esperam; vazio vira `null`. */
const props = withDefaults(
  defineProps<{ rotulo: string; obrigatorio?: boolean; ajuda?: string; erro?: string; minimo?: string; maximo?: string }>(),
  { obrigatorio: false, ajuda: undefined, erro: undefined, minimo: undefined, maximo: undefined },
);

const modelo = defineModel<string | null>({ required: true });
const t = useMensagens();
const id = useId();
const descritores = computed(() => [props.ajuda ? `${id}-ajuda` : '', props.erro ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined);

function aoAlterar(evento: Event): void {
  const alvo = evento.target;
  if (alvo instanceof HTMLInputElement) modelo.value = alvo.value || null;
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
      type="date"
      class="entrada-base numeros"
      :value="modelo ?? ''"
      :min="minimo"
      :max="maximo"
      :required="obrigatorio"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="descritores"
      @change="aoAlterar"
    />
    <p v-if="ajuda" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
