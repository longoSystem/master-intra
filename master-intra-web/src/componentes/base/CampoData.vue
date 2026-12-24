<script setup lang="ts">
import { computed, useId } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

/**
 * Data ou data/hora local. O componente converte para ISO 8601 UTC ao emitir
 * (RN-GER-04); a exibição usa o fuso do navegador/unidade.
 */
const props = withDefaults(
  defineProps<{
    rotulo: string;
    comHora?: boolean;
    obrigatorio?: boolean;
    erro?: string;
    ajuda?: string;
    minimo?: string;
    maximo?: string;
    desabilitado?: boolean;
  }>(),
  { comHora: false, obrigatorio: false, erro: undefined, ajuda: undefined, minimo: undefined, maximo: undefined, desabilitado: false },
);

const modelo = defineModel<string | null>({ required: true });
const t = useMensagens();
const id = useId();

function paraLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const p = (n: number): string => String(n).padStart(2, '0');
  const dia = `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
  return props.comHora ? `${dia}T${p(data.getHours())}:${p(data.getMinutes())}` : dia;
}

const valorLocal = computed({
  get: () => paraLocal(modelo.value),
  set: (valor: string) => {
    if (!valor) {
      modelo.value = null;
      return;
    }
    const data = new Date(props.comHora ? valor : `${valor}T00:00`);
    modelo.value = Number.isNaN(data.getTime()) ? null : data.toISOString();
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
      v-model="valorLocal"
      :type="comHora ? 'datetime-local' : 'date'"
      :required="obrigatorio"
      :disabled="desabilitado"
      :min="paraLocal(minimo)"
      :max="paraLocal(maximo)"
      :aria-invalid="erro ? 'true' : 'false'"
      :aria-describedby="erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined"
      class="entrada-base numeros"
    />
    <p v-if="ajuda && !erro" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
