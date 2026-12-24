<script setup lang="ts">
import { computed, type Component } from 'vue';
import { AlertCircle, CheckCircle2, Circle, Clock, XCircle } from 'lucide-vue-next';

export type TomStatus = 'sucesso' | 'alerta' | 'perigo' | 'neutro' | 'info';

/** Status sempre com ícone + texto (não depender só de cor — WCAG 1.4.1). */
const props = withDefaults(defineProps<{ texto: string; tom?: TomStatus; icone?: Component }>(), { tom: 'neutro', icone: undefined });

const estilos: Readonly<Record<TomStatus, { classe: string; icone: Component }>> = {
  sucesso: { classe: 'bg-sucesso-suave text-sucesso', icone: CheckCircle2 },
  alerta: { classe: 'bg-alerta-suave text-alerta', icone: Clock },
  perigo: { classe: 'bg-perigo-suave text-perigo', icone: XCircle },
  info: { classe: 'bg-primaria-suave text-primaria', icone: AlertCircle },
  neutro: { classe: 'bg-canvas text-texto-secundario border border-borda', icone: Circle },
};
const estilo = computed(() => estilos[props.tom]);
</script>

<template>
  <span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold" :class="estilo.classe">
    <component :is="icone ?? estilo.icone" class="h-3.5 w-3.5" aria-hidden="true" />
    {{ texto }}
  </span>
</template>
