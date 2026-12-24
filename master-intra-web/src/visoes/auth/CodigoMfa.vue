<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useMensagens } from '@/composables/useMensagens';

/** Seis campos de um dígito com colagem e navegação por teclado. */
const props = withDefaults(defineProps<{ invalido?: boolean; desabilitado?: boolean }>(), { invalido: false, desabilitado: false });
const emit = defineEmits<{ completo: [codigo: string] }>();
const modelo = defineModel<string>({ required: true });
const t = useMensagens();
const campos = ref<HTMLInputElement[]>([]);
const digitos = computed(() => Array.from({ length: 6 }, (_, i) => modelo.value[i] ?? ''));

function focar(indice: number): void {
  void nextTick(() => campos.value[Math.min(Math.max(indice, 0), 5)]?.focus());
}

function definir(valor: string): void {
  modelo.value = valor.replace(/\D/g, '').slice(0, 6);
  if (modelo.value.length === 6) emit('completo', modelo.value);
}

function aoDigitar(evento: Event, indice: number): void {
  const alvo = evento.target as HTMLInputElement;
  const novos = alvo.value.replace(/\D/g, '');
  if (!novos) {
    alvo.value = digitos.value[indice] ?? '';
    return;
  }
  const lista = [...digitos.value];
  for (let i = 0; i < novos.length && indice + i < 6; i++) lista[indice + i] = novos[i] ?? '';
  definir(lista.join(''));
  focar(indice + novos.length);
}

function aoTeclar(evento: KeyboardEvent, indice: number): void {
  if (evento.key === 'Backspace' && !digitos.value[indice] && indice > 0) {
    evento.preventDefault();
    const lista = [...digitos.value];
    lista[indice - 1] = '';
    modelo.value = lista.join('').slice(0, indice - 1) + lista.slice(indice).join('');
    focar(indice - 1);
  } else if (evento.key === 'Backspace') {
    evento.preventDefault();
    const lista = [...digitos.value];
    lista[indice] = '';
    modelo.value = lista.join('');
  } else if (evento.key === 'ArrowLeft') focar(indice - 1);
  else if (evento.key === 'ArrowRight') focar(indice + 1);
}

function aoColar(evento: ClipboardEvent): void {
  evento.preventDefault();
  definir(evento.clipboardData?.getData('text') ?? '');
  focar(modelo.value.length);
}

onMounted(() => {
  if (!props.desabilitado) focar(0);
});
</script>

<template>
  <div class="flex justify-between gap-2" role="group" :aria-label="t.auth.mfaSubtitulo">
    <input
      v-for="(digito, indice) in digitos"
      :key="indice"
      ref="campos"
      :value="digito"
      type="text"
      inputmode="numeric"
      :autocomplete="indice === 0 ? 'one-time-code' : 'off'"
      maxlength="6"
      :disabled="desabilitado"
      :aria-label="t.auth.mfaDigito(indice + 1)"
      :aria-invalid="invalido ? 'true' : 'false'"
      class="numeros h-14 w-full min-w-0 rounded-lg border bg-superficie text-center text-xl font-semibold focus:outline-none focus:ring-2 focus:ring-primaria/20"
      :class="invalido ? 'border-perigo' : 'border-borda focus:border-primaria'"
      @input="aoDigitar($event, indice)"
      @keydown="aoTeclar($event, indice)"
      @paste="aoColar"
      @focus="($event.target as HTMLInputElement).select()"
    />
  </div>
</template>
