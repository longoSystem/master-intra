<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import LinhaTempo from '@/visoes/social/LinhaTempo.vue';
import ModeracaoSocial from '@/visoes/social/ModeracaoSocial.vue';

type AbaSocial = 'feed' | 'moderacao';

/** Módulo Linha do tempo (SOC): feed completo e, para quem gerencia, a fila de moderação. */
const t = useMensagens();
const ts = t.social;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();
const moderador = computed(() => auth.pode('SOC', 'GERENCIAR'));
const abas = computed(() => {
  const lista: { valor: AbaSocial; rotulo: string }[] = [{ valor: 'feed', rotulo: ts.abas.feed }];
  if (moderador.value) lista.push({ valor: 'moderacao', rotulo: ts.abas.moderacao });
  return lista;
});
const abasRef = ref<{ idPainel: (v: AbaSocial) => string } | null>(null);
const aba = ref<AbaSocial>(rota.params['aba'] === 'moderacao' && moderador.value ? 'moderacao' : 'feed');

watch(aba, (a) => void roteador.replace({ name: 'linha-do-tempo', params: { aba: a === 'feed' ? undefined : a } }));
</script>

<template>
  <LayoutModulo :titulo="ts.titulo" :subtitulo="ts.subtitulo" :migalhas="[{ rotulo: ts.titulo }]">
    <AbasSublinhadas v-if="abas.length > 1" ref="abasRef" v-model="aba" :abas="abas" :rotulo="ts.titulo" class="mb-4" />
    <div :id="abasRef?.idPainel(aba)" :role="abas.length > 1 ? 'tabpanel' : undefined" class="mx-auto max-w-2xl">
      <ModeracaoSocial v-if="aba === 'moderacao'" />
      <LinhaTempo v-else />
    </div>
  </LayoutModulo>
</template>
