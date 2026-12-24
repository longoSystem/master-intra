<script setup lang="ts">
import { SearchX } from 'lucide-vue-next';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';

/** CA-04: 404 e "sem permissão" exibem exatamente a mesma tela (não revela existência). */
const t = useMensagens();
</script>

<template>
  <div class="flex min-h-[60vh] items-center justify-center px-6 py-12">
    <EstadoVazio :icone="SearchX" :titulo="t.erros.naoEncontradoTitulo" :texto="t.erros.naoEncontradoTexto">
      <RouterLink to="/" class="mt-2 inline-flex min-h-[44px] items-center rounded-lg bg-primaria px-4 text-sm font-semibold text-white hover:bg-primaria-forte">
        {{ t.erros.voltarInicio }}
      </RouterLink>
    </EstadoVazio>
  </div>
</template>
