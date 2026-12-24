<script setup lang="ts">
import { computed } from 'vue';
import { Building2, CircleCheck, Clock } from 'lucide-vue-next';
import type { CompletudePerfilDto, PerfilColaboradorDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import { useMensagens } from '@/composables/useMensagens';

/** Identificação do colaborador + indicador de completude do próprio perfil (RF-PER-17). */
const props = withDefaults(defineProps<{ perfil: PerfilColaboradorDto; completude?: CompletudePerfilDto | null }>(), { completude: null });
const t = useMensagens();

const faltando = computed(() => (props.completude?.faltando ?? []).map((c) => t.perfil.criteriosCompletude[c] ?? c));
const nomeExibido = computed(() => props.perfil.apelido ?? props.perfil.nome);
</script>

<template>
  <section class="superficie flex flex-col gap-5 p-4 sm:flex-row sm:items-center sm:p-5" :aria-label="perfil.nome">
    <div class="flex min-w-0 flex-1 items-center gap-4">
      <Avatar :nome="perfil.nome" tamanho="lg" />
      <div class="min-w-0">
        <p class="truncate text-lg font-semibold text-texto">{{ nomeExibido }}</p>
        <p v-if="perfil.apelido" class="truncate text-sm text-texto-apagado">{{ perfil.nome }}</p>
        <p class="mt-1 text-sm text-texto-secundario">{{ perfil.cargo?.nome ?? t.perfil.semCargo }}</p>
        <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-texto-apagado">
          <li v-if="perfil.departamento" class="flex items-center gap-1.5">
            <Building2 class="h-4 w-4" aria-hidden="true" />{{ perfil.departamento.nome }}
          </li>
          <li v-if="perfil.tempo_casa_anos !== null" class="flex items-center gap-1.5">
            <Clock class="h-4 w-4" aria-hidden="true" />{{ t.perfil.tempoCasa(perfil.tempo_casa_anos) }}
          </li>
        </ul>
      </div>
    </div>

    <div v-if="completude" class="w-full sm:w-64">
      <p class="flex items-center gap-1.5 text-sm font-medium text-texto">
        <CircleCheck v-if="completude.percentual === 100" class="h-4 w-4 text-sucesso" aria-hidden="true" />
        <span class="numeros">{{ t.perfil.completude(completude.percentual) }}</span>
      </p>
      <div
        class="mt-2 h-2 overflow-hidden rounded-full bg-canvas"
        role="progressbar"
        :aria-valuenow="completude.percentual"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="t.perfil.completude(completude.percentual)"
      >
        <div class="h-full rounded-full bg-primaria transition-[width] duration-200 motion-reduce:transition-none" :style="{ width: `${completude.percentual}%` }" />
      </div>
      <p v-if="faltando.length" class="mt-2 text-xs text-texto-apagado">{{ t.perfil.completudeFaltando }} {{ faltando.join(', ') }}.</p>
    </div>
  </section>
</template>
