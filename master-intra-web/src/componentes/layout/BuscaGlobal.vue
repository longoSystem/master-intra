<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useRouter } from 'vue-router';
import { Search } from 'lucide-vue-next';
import type { GrupoMenuInicioDto, ModuloCodigo } from '@master-intra/contratos';
import { useMensagens } from '@/composables/useMensagens';

/** RF-INI-05: busca global com seletor de escopo (todos ou um módulo do menu). */
const props = defineProps<{ grupos: readonly GrupoMenuInicioDto[] }>();
const router = useRouter();
const t = useMensagens();
const id = useId();
const termo = ref('');
const escopo = ref<ModuloCodigo | ''>('');
const aviso = ref(false);

const modulos = computed(() => props.grupos.flatMap((g) => g.modulos));

function buscar(): void {
  const q = termo.value.trim();
  if (q.length < 2) {
    aviso.value = true;
    return;
  }
  aviso.value = false;
  void router.push({ name: 'busca', query: escopo.value ? { q, modulo: escopo.value } : { q } });
}
</script>

<template>
  <form role="search" class="relative flex w-full max-w-xl" @submit.prevent="buscar">
    <label :for="`${id}-escopo`" class="sr-only">{{ t.layout.buscaEscopo }}</label>
    <select
      :id="`${id}-escopo`"
      v-model="escopo"
      class="hidden h-10 max-w-[9rem] rounded-l-lg border border-r-0 border-borda bg-canvas px-2 text-sm text-texto-secundario focus:z-10 md:block"
    >
      <option value="">{{ t.layout.buscaTodos }}</option>
      <option v-for="modulo in modulos" :key="modulo.codigo" :value="modulo.codigo">{{ modulo.rotulo }}</option>
    </select>
    <label :for="`${id}-termo`" class="sr-only">{{ t.layout.buscar }}</label>
    <div class="relative flex-1">
      <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-apagado" aria-hidden="true" />
      <input
        :id="`${id}-termo`"
        v-model="termo"
        type="search"
        maxlength="200"
        :placeholder="t.layout.buscar"
        :aria-describedby="aviso ? `${id}-aviso` : undefined"
        class="h-10 w-full rounded-lg border border-borda bg-canvas pl-9 pr-3 text-sm placeholder:text-texto-apagado focus:border-primaria focus:bg-superficie focus:outline-none focus:ring-2 focus:ring-primaria/20 md:rounded-l-none"
      />
    </div>
    <p v-if="aviso" :id="`${id}-aviso`" role="alert" class="absolute left-0 top-full mt-1 rounded-md bg-texto px-2 py-1 text-xs text-white">
      {{ t.layout.buscaMinimo }}
    </p>
  </form>
</template>
