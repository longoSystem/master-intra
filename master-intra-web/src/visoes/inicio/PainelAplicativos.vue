<script setup lang="ts">
import { onMounted } from 'vue';
import { Smartphone } from 'lucide-vue-next';
import type { LinkAplicativoDto } from '@master-intra/contratos';
import { useRecurso } from '@/composables/useRecurso';
import { useMensagens } from '@/composables/useMensagens';
import { listarAplicativos } from '@/servicos/inicio';

/** RF-INI-12: atalhos para os aplicativos móveis (some quando não configurado). */
const t = useMensagens();
const { dados, carregar } = useRecurso<LinkAplicativoDto[]>(listarAplicativos, []);
onMounted(carregar);
</script>

<template>
  <section v-if="dados.length > 0" class="superficie flex flex-col gap-3 p-4" :aria-label="t.inicio.aplicativos">
    <p class="flex items-center gap-2 text-sm font-semibold text-texto">
      <Smartphone class="h-4 w-4 text-primaria" aria-hidden="true" />{{ t.inicio.aplicativos }}
    </p>
    <div class="flex flex-wrap gap-2">
      <a
        v-for="app in dados"
        :key="app.plataforma"
        :href="app.url"
        target="_blank"
        rel="noopener"
        class="inline-flex min-h-[44px] items-center rounded-lg bg-texto px-4 text-sm font-semibold text-white hover:bg-texto/90"
      >
        {{ t.inicio.plataformas[app.plataforma] }}
      </a>
    </div>
  </section>
</template>
