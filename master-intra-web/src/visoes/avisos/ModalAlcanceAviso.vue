<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import type { AlcanceAvisoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarAlcanceAviso } from '@/servicos/avisos';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-AVI-08: alcance com percentual, quem viu e quem ainda não viu. */
const props = defineProps<{ avisoId: number | null }>();
const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const tl = t.avisos.alcance;

const alcance = shallowRef<AlcanceAvisoDto | null>(null);
const carregando = ref(false);
const falhou = ref(false);

async function carregar(): Promise<void> {
  if (props.avisoId === null) return;
  carregando.value = true;
  falhou.value = false;
  try {
    alcance.value = await buscarAlcanceAviso(props.avisoId);
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

watch(
  () => props.avisoId,
  (id) => {
    alcance.value = null;
    if (id !== null) void carregar();
  },
  { immediate: true },
);
</script>

<template>
  <ModalBase :aberto="avisoId !== null" :titulo="tl.titulo" largura="md" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" :linhas="3" />
    <EstadoErro v-else-if="falhou" compacto @tentar="carregar" />
    <div v-else-if="alcance" class="flex flex-col gap-5">
      <div>
        <p class="text-2xl font-semibold tabular-nums text-texto">{{ tl.percentual(alcance.percentual) }}</p>
        <p class="text-sm text-texto-secundario">{{ tl.resumo(alcance.vistos, alcance.total) }}</p>
        <div class="mt-2 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" :aria-label="tl.titulo" :aria-valuenow="alcance.percentual" aria-valuemin="0" aria-valuemax="100">
          <div class="h-full rounded-full bg-primaria" :style="{ width: `${alcance.percentual}%` }" />
        </div>
      </div>
      <section>
        <h3 class="text-sm font-semibold text-texto">{{ tl.viram }} <span class="font-normal tabular-nums text-texto-apagado">({{ alcance.viram.length }})</span></h3>
        <ul v-if="alcance.viram.length" class="mt-2 max-h-48 divide-y divide-borda overflow-y-auto text-sm">
          <li v-for="v in alcance.viram" :key="v.usuario.id" class="flex justify-between gap-2 py-1.5">
            <span class="text-texto">{{ v.usuario.nome }}</span>
            <span class="tabular-nums text-texto-secundario">{{ formatarDataHora(v.visto_em) }}</span>
          </li>
        </ul>
        <p v-else class="mt-1 text-sm text-texto-apagado">{{ tl.ninguem }}</p>
      </section>
      <section>
        <h3 class="text-sm font-semibold text-texto">{{ tl.naoViram }} <span class="font-normal tabular-nums text-texto-apagado">({{ alcance.nao_viram.length }})</span></h3>
        <ul v-if="alcance.nao_viram.length" class="mt-2 max-h-48 divide-y divide-borda overflow-y-auto text-sm">
          <li v-for="p in alcance.nao_viram" :key="p.id" class="py-1.5 text-texto">{{ p.nome }}</li>
        </ul>
        <p v-else class="mt-1 text-sm text-texto-apagado">{{ tl.ninguem }}</p>
      </section>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
