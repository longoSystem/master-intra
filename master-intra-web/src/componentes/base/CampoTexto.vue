<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { Eye, EyeOff } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';

const props = withDefaults(
  defineProps<{
    rotulo: string;
    tipo?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
    obrigatorio?: boolean;
    ajuda?: string;
    erro?: string;
    placeholder?: string;
    autocomplete?: string;
    desabilitado?: boolean;
    maxlength?: number;
    inputmode?: 'text' | 'email' | 'numeric' | 'tel' | 'search' | 'url';
    rotuloOculto?: boolean;
  }>(),
  {
    tipo: 'text',
    obrigatorio: false,
    ajuda: undefined,
    erro: undefined,
    placeholder: undefined,
    autocomplete: undefined,
    desabilitado: false,
    maxlength: undefined,
    inputmode: undefined,
    rotuloOculto: false,
  },
);

const modelo = defineModel<string>({ required: true });
const t = useMensagens();
const id = useId();
const senhaVisivel = ref(false);
const tipoEfetivo = computed(() => (props.tipo === 'password' && senhaVisivel.value ? 'text' : props.tipo));
const descritores = computed(() => [props.ajuda ? `${id}-ajuda` : '', props.erro ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <div>
    <label :for="id" :class="rotuloOculto ? 'sr-only' : 'rotulo-campo'">
      {{ rotulo }}
      <span v-if="obrigatorio" class="text-perigo" aria-hidden="true">*</span>
      <span v-if="obrigatorio" class="sr-only">({{ t.comum.obrigatorio }})</span>
    </label>
    <div class="relative">
      <input
        :id="id"
        v-model="modelo"
        :type="tipoEfetivo"
        :required="obrigatorio"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        :disabled="desabilitado"
        :maxlength="maxlength"
        :inputmode="inputmode"
        :aria-invalid="erro ? 'true' : 'false'"
        :aria-describedby="descritores"
        class="entrada-base"
        :class="tipo === 'password' ? 'pr-11' : ''"
      />
      <button
        v-if="tipo === 'password'"
        type="button"
        class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-texto-apagado hover:text-texto"
        :aria-label="senhaVisivel ? t.comum.ocultarSenha : t.comum.mostrarSenha"
        :aria-pressed="senhaVisivel"
        @click="senhaVisivel = !senhaVisivel"
      >
        <EyeOff v-if="senhaVisivel" class="h-4 w-4" aria-hidden="true" />
        <Eye v-else class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
    <p v-if="ajuda" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
