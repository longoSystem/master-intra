<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue';
import { AlertOctagon, AlertTriangle, Clock, Inbox } from 'lucide-vue-next';
import { useRoute, useRouter } from 'vue-router';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import PainelIncidentes from '@/visoes/lgpd/PainelIncidentes.vue';
import PainelOperacoes from '@/visoes/lgpd/PainelOperacoes.vue';
import PainelPrazosGuarda from '@/visoes/lgpd/PainelPrazosGuarda.vue';
import PainelSolicitacoesDpo from '@/visoes/lgpd/PainelSolicitacoesDpo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarIncidentes, listarSolicitacoes } from '@/servicos/lgpd';
import { useAuthStore } from '@/stores/auth';

type AbaDpo = 'solicitacoes' | 'operacoes' | 'prazos' | 'incidentes';
const ABAS: readonly AbaDpo[] = ['solicitacoes', 'operacoes', 'prazos', 'incidentes'];

/** Área do encarregado (RF-LGP-04..08): KPIs + tabelas por seção. */
const t = useMensagens();
const auth = useAuthStore();
const rota = useRoute();
const roteador = useRouter();
const podeGerenciar = computed(() => auth.pode('LGP', 'GERENCIAR'));

const abasRef = ref<{ idPainel: (valor: AbaDpo) => string } | null>(null);
const abas = ABAS.map((valor) => ({ valor, rotulo: t.lgpd.abas[valor] }));
const aba = computed<AbaDpo>({
  get: () => {
    const q = rota.query['aba'];
    return typeof q === 'string' && (ABAS as readonly string[]).includes(q) ? (q as AbaDpo) : 'solicitacoes';
  },
  set: (valor) => void roteador.replace({ query: { ...rota.query, aba: valor } }),
});

interface Kpi {
  chave: keyof typeof t.lgpd.kpis;
  valor: number | null;
  icone: Component;
  destaque: boolean;
}
const kpis = ref<Kpi[]>([
  { chave: 'abertas', valor: null, icone: Inbox, destaque: false },
  { chave: 'emAnalise', valor: null, icone: Clock, destaque: false },
  { chave: 'atrasadas', valor: null, icone: AlertTriangle, destaque: true },
  { chave: 'incidentes', valor: null, icone: AlertOctagon, destaque: true },
]);

async function carregarKpis(): Promise<void> {
  const resultados = await Promise.allSettled([
    listarSolicitacoes({ status: 'ABERTA', pagina: 1 }),
    listarSolicitacoes({ status: 'EM_ANALISE', pagina: 1 }),
    listarSolicitacoes({ atrasadas: true, pagina: 1 }),
    listarIncidentes(1, 'ABERTO'),
  ]);
  resultados.forEach((r, i) => {
    const kpi = kpis.value[i];
    if (kpi) kpi.valor = r.status === 'fulfilled' ? r.value.paginacao.total : null;
  });
}

onMounted(carregarKpis);
</script>

<template>
  <LayoutModulo :titulo="t.lgpd.titulo" :subtitulo="t.lgpd.subtitulo" :migalhas="[{ rotulo: t.lgpd.titulo }]">
    <section :aria-label="t.lgpd.titulo" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div v-for="k in kpis" :key="k.chave" class="superficie flex items-center gap-3 p-4">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          :class="k.destaque && (k.valor ?? 0) > 0 ? 'bg-perigo-suave text-perigo' : 'bg-primaria-suave text-primaria'"
        >
          <component :is="k.icone" class="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p class="numeros text-2xl font-semibold text-texto">{{ k.valor ?? '–' }}</p>
          <p class="text-xs text-texto-secundario">{{ t.lgpd.kpis[k.chave] }}</p>
        </div>
      </div>
    </section>

    <div class="mt-6">
      <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="t.lgpd.rotuloAbas" />
      <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-5 focus:outline-none">
        <PainelSolicitacoesDpo v-if="aba === 'solicitacoes'" :pode-gerenciar="podeGerenciar" @alterado="carregarKpis" />
        <PainelOperacoes v-else-if="aba === 'operacoes'" :pode-gerenciar="podeGerenciar" />
        <PainelPrazosGuarda v-else-if="aba === 'prazos'" :pode-gerenciar="podeGerenciar" />
        <PainelIncidentes v-else :pode-gerenciar="podeGerenciar" @alterado="carregarKpis" />
      </div>
    </div>
  </LayoutModulo>
</template>
