<script setup lang="ts">
import { onMounted } from 'vue';
import { storeToRefs } from 'pinia';
import { Building2 } from 'lucide-vue-next';
import IndicadorStatus from '@/componentes/IndicadorStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useSaudeStore } from '@/stores/saude';

const t = useMensagens();
const saude = useSaudeStore();
const { estado } = storeToRefs(saude);

const rotulos = {
  verificando: t.inicio.verificando,
  disponivel: t.inicio.apiDisponivel,
  indisponivel: t.inicio.apiIndisponivel,
};

onMounted(() => {
  void saude.verificar();
});
</script>

<template>
  <main class="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6">
    <div class="flex items-center gap-3 text-primaria">
      <Building2 class="h-8 w-8" aria-hidden="true" />
      <h1 class="text-3xl font-semibold tracking-tight text-slate-900">{{ t.inicio.titulo }}</h1>
    </div>
    <p class="text-slate-600">{{ t.inicio.subtitulo }}</p>
    <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 class="mb-2 text-sm font-medium text-slate-500">{{ t.inicio.statusApi }}</h2>
      <IndicadorStatus :estado="estado" :rotulos="rotulos" />
    </section>
  </main>
</template>
