<script setup lang="ts">
import { computed, useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';
import { mascarar, somenteDigitos, TAMANHO_MAXIMO_MASCARA, type TipoMascara } from '@/utils/formatacao';

/** Exibe com máscara e emite apenas dígitos (dados limpos para a API). */
const props = withDefaults(
  defineProps<{
    rotulo: string;
    mascara: TipoMascara;
    obrigatorio?: boolean;
    erro?: string;
    ajuda?: string;
    desabilitado?: boolean;
    autocomplete?: string;
  }>(),
  { obrigatorio: false, erro: undefined, ajuda: undefined, desabilitado: false, autocomplete: undefined },
);

const modelo = defineModel<string>({ required: true });
const t = useMensagens();
const id = useId();

const exibido = computed({
  get: () => mascarar(modelo.value, props.mascara),
  set: (valor: string) => {
    modelo.value = somenteDigitos(valor).slice(0, TAMANHO_MAXIMO_MASCARA[props.mascara]);
  },
});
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
      v-model="exibido"
      type="text"
      :inputmode="mascara === 'TELEFONE' ? 'tel' : 'numeric'"
      :required="obrigatorio"
      :disabled="desabilitado"
      :autocomplete="autocomplete"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined"
      class="entrada-base numeros"
    />
    <p v-if="ajuda && !erro" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
