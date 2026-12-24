<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import ListaNotificacoes from '@/visoes/notificacoes/ListaNotificacoes.vue';
import PreferenciasNotificacoes from '@/visoes/notificacoes/PreferenciasNotificacoes.vue';
import { useMensagens } from '@/composables/useMensagens';

type AbaNotificacoes = 'lista' | 'preferencias';

/** Central de notificações (página): aba ativa espelhada em `?aba=`. */
const t = useMensagens();
const rota = useRoute();
const roteador = useRouter();
const abasRef = ref<{ idPainel: (valor: AbaNotificacoes) => string } | null>(null);

const abas = computed(() => [
  { valor: 'lista' as const, rotulo: t.notificacoes.abas.lista },
  { valor: 'preferencias' as const, rotulo: t.notificacoes.abas.preferencias },
]);
const aba = computed<AbaNotificacoes>({
  get: () => (rota.query['aba'] === 'preferencias' ? 'preferencias' : 'lista'),
  set: (valor) => void roteador.replace({ query: { ...rota.query, aba: valor } }),
});
const migalhas = computed(() => [{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: t.notificacoes.titulo }]);
</script>

<template>
  <LayoutModulo :titulo="t.notificacoes.titulo" :subtitulo="t.notificacoes.subtitulo" :migalhas="migalhas">
    <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="t.notificacoes.titulo" />
    <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-5 focus:outline-none">
      <ListaNotificacoes v-if="aba === 'lista'" />
      <PreferenciasNotificacoes v-else />
    </div>
  </LayoutModulo>
</template>
