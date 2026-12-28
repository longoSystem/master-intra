<script setup lang="ts">
import { computed, ref } from 'vue';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import AbaClassificados from '@/visoes/engajamento/AbaClassificados.vue';
import AbaComunidades from '@/visoes/engajamento/AbaComunidades.vue';
import AbaModeracaoEngajamento from '@/visoes/engajamento/AbaModeracaoEngajamento.vue';
import AbaReconhecimentos from '@/visoes/engajamento/AbaReconhecimentos.vue';
import BarraStories from '@/visoes/engajamento/BarraStories.vue';

type AbaEngajamento = 'reconhecimentos' | 'classificados' | 'comunidades' | 'moderacao';

/** RF-ENG-01..06: Stories, Reconhecimentos, Classificados, Comunidades e Moderação. */
const t = useMensagens();
const te = t.engajamento;
const auth = useAuthStore();

const podeGerenciar = computed(() => auth.pode('ENG', 'GERENCIAR'));
const aba = ref<AbaEngajamento>('reconhecimentos');

const abas = computed<Aba<AbaEngajamento>[]>(() => {
  const base: Aba<AbaEngajamento>[] = [
    { valor: 'reconhecimentos', rotulo: te.abas.reconhecimentos },
    { valor: 'classificados', rotulo: te.abas.classificados },
    { valor: 'comunidades', rotulo: te.abas.comunidades },
  ];
  if (podeGerenciar.value) {
    base.push({ valor: 'moderacao', rotulo: te.abas.moderacao });
  }
  return base;
});
</script>

<template>
  <LayoutModulo
    :titulo="te.titulo"
    :subtitulo="te.subtitulo"
    :migalhas="[{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: te.titulo }]"
  >
    <div class="space-y-5">
      <BarraStories />
      <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="te.titulo" />

      <AbaReconhecimentos v-if="aba === 'reconhecimentos'" />
      <AbaClassificados v-else-if="aba === 'classificados'" />
      <AbaComunidades v-else-if="aba === 'comunidades'" />
      <AbaModeracaoEngajamento v-else-if="aba === 'moderacao' && podeGerenciar" />
    </div>
  </LayoutModulo>
</template>
