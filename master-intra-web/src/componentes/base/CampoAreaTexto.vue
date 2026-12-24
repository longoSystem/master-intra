<script setup lang="ts">
import { computed, useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

/** Texto longo com contador de caracteres. */
const props = withDefaults(
  defineProps<{ rotulo: string; obrigatorio?: boolean; ajuda?: string; erro?: string; maxlength?: number; linhas?: number }>(),
  { obrigatorio: false, ajuda: undefined, erro: undefined, maxlength: undefined, linhas: 4 },
);

const modelo = defineModel<string>({ required: true });
const t = useMensagens();
const id = useId();
const descritores = computed(() => [props.ajuda ? `${id}-ajuda` : '', props.erro ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <div>
    <label :for="id" class="rotulo-campo">
      {{ rotulo }}
      <span v-if="obrigatorio" class="text-perigo" aria-hidden="true">*</span>
      <span v-if="obrigatorio" class="sr-only">({{ t.comum.obrigatorio }})</span>
    </label>
    <textarea
      :id="id"
      v-model="modelo"
      :rows="linhas"
      :maxlength="maxlength"
      :required="obrigatorio"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="descritores"
      class="entrada-base min-h-[88px] resize-y"
    />
    <div class="mt-1 flex items-start justify-between gap-3">
      <p v-if="ajuda" :id="`${id}-ajuda`" class="text-sm text-texto-apagado">{{ ajuda }}</p>
      <span v-if="maxlength" class="numeros ml-auto shrink-0 text-xs text-texto-apagado">{{ modelo.length }}/{{ maxlength }}</span>
    </div>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
