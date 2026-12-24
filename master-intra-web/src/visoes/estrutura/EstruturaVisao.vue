<script setup lang="ts">
import { computed, ref } from 'vue';
import { BriefcaseBusiness } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import PainelCargos from '@/visoes/estrutura/PainelCargos.vue';
import PainelCompetencias from '@/visoes/estrutura/PainelCompetencias.vue';
import PainelDepartamentos from '@/visoes/estrutura/PainelDepartamentos.vue';
import PainelSegmentos from '@/visoes/estrutura/PainelSegmentos.vue';
import PainelUnidades from '@/visoes/estrutura/PainelUnidades.vue';

type AbaEstrutura = 'unidades' | 'departamentos' | 'cargos' | 'competencias' | 'segmentos';
const ABAS: readonly AbaEstrutura[] = ['unidades', 'departamentos', 'cargos', 'competencias', 'segmentos'];

/** RF-EST-01..07: cadastros da estrutura organizacional; a aba fica na URL (/estrutura/:aba). */
const t = useMensagens();
const rota = useRoute();
const roteador = useRouter();
const abasRef = ref<{ idPainel: (valor: AbaEstrutura) => string } | null>(null);
const abas = ABAS.map((valor) => ({ valor, rotulo: t.estrutura.abas[valor] }));

const aba = computed<AbaEstrutura>({
  get: () => {
    const p = rota.params['aba'];
    return typeof p === 'string' && (ABAS as readonly string[]).includes(p) ? (p as AbaEstrutura) : 'unidades';
  },
  set: (valor) => void roteador.replace({ name: 'estrutura', params: { aba: valor } }),
});
</script>

<template>
  <LayoutModulo :titulo="t.estrutura.titulo" :subtitulo="t.estrutura.subtitulo" :migalhas="[{ rotulo: t.estrutura.titulo }]">
    <template #acoes>
      <RouterLink
        to="/estrutura/meu-cargo"
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-borda bg-superficie px-4 text-sm font-medium text-texto transition-colors duration-150 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primaria"
      >
        <BriefcaseBusiness class="size-4" aria-hidden="true" />
        {{ t.estrutura.meuCargo.titulo }}
      </RouterLink>
    </template>
    <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="t.estrutura.rotuloAbas" />
    <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-5 focus:outline-none">
      <PainelUnidades v-if="aba === 'unidades'" />
      <PainelDepartamentos v-else-if="aba === 'departamentos'" />
      <PainelCargos v-else-if="aba === 'cargos'" />
      <PainelCompetencias v-else-if="aba === 'competencias'" />
      <PainelSegmentos v-else />
    </div>
  </LayoutModulo>
</template>
