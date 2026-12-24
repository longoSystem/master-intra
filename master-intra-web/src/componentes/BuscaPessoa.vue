<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import { X } from 'lucide-vue-next';
import Avatar from '@/componentes/base/Avatar.vue';
import { useMensagens } from '@/composables/useMensagens';

export interface PessoaEncontrada {
  readonly id: number;
  readonly nome: string;
  readonly detalhe?: string | null;
}

/** Combobox acessível de pessoas: a fonte de busca vem por prop (perfil, usuários etc.). */
const props = withDefaults(
  defineProps<{
    rotulo: string;
    buscar: (termo: string) => Promise<readonly PessoaEncontrada[]>;
    obrigatorio?: boolean;
    erro?: string;
    ajuda?: string;
    ignorar?: readonly number[];
  }>(),
  { obrigatorio: false, erro: undefined, ajuda: undefined, ignorar: () => [] },
);

const modelo = defineModel<PessoaEncontrada | null>({ required: true });
const t = useMensagens();
const id = useId();
const termo = ref('');
const resultados = ref<readonly PessoaEncontrada[]>([]);
const aberto = ref(false);
const ativo = ref(-1);
const buscando = ref(false);
let temporizador: ReturnType<typeof setTimeout> | undefined;

const visiveis = computed(() => resultados.value.filter((p) => !props.ignorar.includes(p.id)));
const descritores = computed(() => [props.ajuda ? `${id}-ajuda` : '', props.erro ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined);

watch(termo, (valor) => {
  clearTimeout(temporizador);
  if (valor.trim().length < 2) {
    resultados.value = [];
    aberto.value = false;
    return;
  }
  temporizador = setTimeout(async () => {
    buscando.value = true;
    try {
      resultados.value = await props.buscar(valor.trim());
      aberto.value = true;
      ativo.value = -1;
    } catch {
      resultados.value = [];
    } finally {
      buscando.value = false;
    }
  }, 250);
});

onBeforeUnmount(() => clearTimeout(temporizador));

function escolher(pessoa: PessoaEncontrada): void {
  modelo.value = pessoa;
  termo.value = '';
  aberto.value = false;
}

function aoTeclar(evento: KeyboardEvent): void {
  if (!aberto.value || visiveis.value.length === 0) return;
  if (evento.key === 'ArrowDown') {
    evento.preventDefault();
    ativo.value = (ativo.value + 1) % visiveis.value.length;
  } else if (evento.key === 'ArrowUp') {
    evento.preventDefault();
    ativo.value = ativo.value <= 0 ? visiveis.value.length - 1 : ativo.value - 1;
  } else if (evento.key === 'Enter' && ativo.value >= 0) {
    evento.preventDefault();
    const pessoa = visiveis.value[ativo.value];
    if (pessoa) escolher(pessoa);
  } else if (evento.key === 'Escape') {
    aberto.value = false;
  }
}
</script>

<template>
  <div class="relative">
    <label :for="id" class="rotulo-campo">
      {{ rotulo }}
      <span v-if="obrigatorio" class="text-perigo" aria-hidden="true">*</span>
      <span v-if="obrigatorio" class="sr-only">({{ t.comum.obrigatorio }})</span>
    </label>
    <div v-if="modelo" class="flex min-h-[44px] items-center gap-3 rounded-lg border border-borda bg-canvas px-3">
      <Avatar :nome="modelo.nome" tamanho="sm" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium text-texto">{{ modelo.nome }}</p>
        <p v-if="modelo.detalhe" class="truncate text-xs text-texto-apagado">{{ modelo.detalhe }}</p>
      </div>
      <button
        type="button"
        class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-apagado hover:text-texto"
        :aria-label="t.perfil.ficha.trocarColega"
        @click="modelo = null"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
    <template v-else>
      <input
        :id="id"
        v-model="termo"
        type="search"
        role="combobox"
        autocomplete="off"
        class="entrada-base"
        :placeholder="t.admin.usuarios.digiteParaBuscar"
        :aria-expanded="aberto"
        :aria-controls="`${id}-lista`"
        :aria-activedescendant="ativo >= 0 ? `${id}-op-${ativo}` : undefined"
        :aria-invalid="erro ? 'true' : 'false'"
        :aria-describedby="descritores"
        :aria-busy="buscando"
        @keydown="aoTeclar"
      />
      <ul
        v-show="aberto"
        :id="`${id}-lista`"
        role="listbox"
        class="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-borda bg-superficie py-1 shadow-lg"
      >
        <li v-if="visiveis.length === 0" class="px-3 py-2 text-sm text-texto-apagado">{{ t.comum.nenhumResultado }}</li>
        <li
          v-for="(pessoa, indice) in visiveis"
          :id="`${id}-op-${indice}`"
          :key="pessoa.id"
          role="option"
          :aria-selected="indice === ativo"
          class="flex min-h-[44px] cursor-pointer items-center gap-3 px-3 py-1.5 text-sm"
          :class="indice === ativo ? 'bg-primaria-suave' : 'hover:bg-canvas'"
          @mousedown.prevent="escolher(pessoa)"
        >
          <Avatar :nome="pessoa.nome" tamanho="sm" />
          <span class="min-w-0">
            <span class="block truncate font-medium text-texto">{{ pessoa.nome }}</span>
            <span v-if="pessoa.detalhe" class="block truncate text-xs text-texto-apagado">{{ pessoa.detalhe }}</span>
          </span>
        </li>
      </ul>
    </template>
    <p v-if="ajuda" :id="`${id}-ajuda`" class="mt-1 text-sm text-texto-apagado">{{ ajuda }}</p>
    <p v-if="erro" :id="`${id}-erro`" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
