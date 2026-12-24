<script setup lang="ts">
import { AppWindow, ExternalLink, Link2, Star, TriangleAlert } from 'lucide-vue-next';
import type { SoftwareDto } from '@master-intra/contratos';
import { useMensagens } from '@/composables/useMensagens';

/** RF-SOF-02/04/05: abre em nova aba (noopener/noreferrer), favorito por estrela e alerta de link quebrado. */
defineProps<{ software: SoftwareDto; favorito: boolean }>();
const emit = defineEmits<{ abrir: [software: SoftwareDto]; favoritar: [software: SoftwareDto] }>();
const t = useMensagens();
const ts = t.softwares;
</script>

<template>
  <div class="superficie flex items-start gap-3 p-4 transition-colors duration-150 hover:border-primaria/50">
    <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primaria-suave text-primaria" aria-hidden="true">
      <component :is="software.tipo === 'LINK' ? Link2 : AppWindow" class="size-5" />
    </span>
    <div class="min-w-0 flex-1">
      <a
        :href="software.url"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex max-w-full items-center gap-1.5 font-semibold text-texto hover:text-primaria hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
        :aria-label="ts.abrir(software.nome)"
        @click="emit('abrir', software)"
      >
        <span class="line-clamp-2 min-w-0 break-words">{{ software.nome }}</span><ExternalLink class="size-3.5 shrink-0" aria-hidden="true" />
      </a>
      <p v-if="software.descricao" class="mt-0.5 line-clamp-2 text-sm text-texto-secundario">{{ software.descricao }}</p>
      <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-apagado">
        <span class="numeros">{{ ts.acessos(software.acessos) }}</span>
        <span v-if="software.link_ok === false" class="inline-flex items-center gap-1 font-medium text-alerta">
          <TriangleAlert class="size-3.5" aria-hidden="true" />{{ ts.linkQuebrado }}
        </span>
      </p>
    </div>
    <button
      type="button"
      class="flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :class="favorito ? 'text-alerta' : 'text-texto-apagado'"
      :aria-pressed="favorito"
      :aria-label="favorito ? ts.desfavoritar(software.nome) : ts.favoritar(software.nome)"
      @click="emit('favoritar', software)"
    >
      <Star class="size-5" :fill="favorito ? 'currentColor' : 'none'" aria-hidden="true" />
    </button>
  </div>
</template>
