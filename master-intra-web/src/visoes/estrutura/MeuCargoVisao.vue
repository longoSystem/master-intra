<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { BriefcaseBusiness, Building2, Network, UserRound } from 'lucide-vue-next';
import type { MeuCargoResposta } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarMeuCargo } from '@/servicos/estrutura';

/** RF-EST-08: o colaborador consulta cargo, lotação, superior e competências esperadas. */
const t = useMensagens();
const tm = t.estrutura.meuCargo;
const dados = shallowRef<MeuCargoResposta | null>(null);
const carregando = ref(true);
const erro = ref<string | null>(null);

const resumo = computed(() => {
  const d = dados.value;
  if (!d) return [];
  return [
    { rotulo: tm.cargo, valor: d.cargo?.nome, icone: BriefcaseBusiness },
    { rotulo: tm.departamento, valor: d.departamento?.nome, icone: Network },
    { rotulo: tm.unidade, valor: d.unidade?.nome, icone: Building2 },
    { rotulo: tm.superior, valor: d.superior?.nome, icone: UserRound },
  ];
});
const textos = computed(() => {
  const c = dados.value?.cargo;
  if (!c) return [];
  return [
    { rotulo: tm.descricao, valor: c.descricao },
    { rotulo: tm.responsabilidades, valor: c.responsabilidades },
    { rotulo: tm.requisitos, valor: c.requisitos },
  ];
});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    dados.value = await buscarMeuCargo();
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="tm.titulo" :subtitulo="tm.subtitulo" :migalhas="[{ rotulo: tm.titulo }]">
    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <template v-else-if="dados">
      <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="r in resumo" :key="r.rotulo" class="superficie flex items-center gap-3 p-4">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primaria-suave text-primaria">
            <component :is="r.icone" class="size-5" aria-hidden="true" />
          </span>
          <div class="min-w-0">
            <dt class="text-xs text-texto-secundario">{{ r.rotulo }}</dt>
            <dd class="truncate font-medium" :class="r.valor ? 'text-texto' : 'text-texto-apagado'">{{ r.valor ?? tm.naoInformado }}</dd>
          </div>
        </div>
      </dl>

      <EstadoVazio v-if="!dados.cargo" class="mt-6" :titulo="tm.semCargo" :icone="BriefcaseBusiness" />
      <div v-else class="mt-6 grid gap-6 lg:grid-cols-3">
        <section class="superficie p-5 lg:col-span-2" :aria-label="dados.cargo.nome">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold text-texto">{{ dados.cargo.nome }}</h2>
            <p v-if="dados.cargo.nivel" class="text-sm text-texto-secundario">{{ tm.nivel }}: {{ dados.cargo.nivel }}</p>
          </div>
          <div v-for="x in textos" :key="x.rotulo" class="mt-5">
            <h3 class="text-sm font-semibold text-texto">{{ x.rotulo }}</h3>
            <p class="mt-1 whitespace-pre-line text-sm" :class="x.valor ? 'text-texto-secundario' : 'text-texto-apagado'">{{ x.valor ?? tm.naoInformado }}</p>
          </div>
        </section>
        <section class="superficie p-5" :aria-labelledby="'titulo-competencias'">
          <h2 id="titulo-competencias" class="text-base font-semibold text-texto">{{ tm.competencias }}</h2>
          <p v-if="dados.cargo.competencias.length === 0" class="mt-3 text-sm text-texto-apagado">{{ t.estrutura.cargos.semCompetencias }}</p>
          <ul v-else class="mt-3 space-y-3">
            <li v-for="c in dados.cargo.competencias" :key="c.competencia_id">
              <p class="text-sm font-medium text-texto">{{ c.nome }}</p>
              <template v-if="c.nivel_esperado !== null">
                <div
                  class="mt-1 flex gap-1"
                  role="meter"
                  :aria-valuenow="c.nivel_esperado"
                  aria-valuemin="0"
                  aria-valuemax="5"
                  :aria-label="tm.nivelEsperado(c.nivel_esperado)"
                >
                  <span v-for="n in 5" :key="n" class="h-1.5 flex-1 rounded-full" :class="n <= (c.nivel_esperado ?? 0) ? 'bg-primaria' : 'bg-borda'" />
                </div>
                <p class="mt-0.5 text-xs text-texto-apagado">{{ tm.nivelEsperado(c.nivel_esperado) }}</p>
              </template>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </LayoutModulo>
</template>
