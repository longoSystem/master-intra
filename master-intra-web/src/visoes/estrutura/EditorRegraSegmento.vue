<script setup lang="ts">
import { Plus, X } from 'lucide-vue-next';
import { CampoRegraSegmento } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import { useMensagens } from '@/composables/useMensagens';
import { novaCondicao, type CondicaoEditavel } from '@/visoes/estrutura/regraSegmento';

type CampoLista = Exclude<CampoRegraSegmento, 'ADMISSAO'>;
export type OpcoesRegra = Readonly<Record<CampoLista, readonly { valor: number; rotulo: string }[]>>;

/** RF-EST-06: critérios do segmento (E entre critérios, OU entre valores marcados). */
defineProps<{ opcoes: OpcoesRegra }>();
const condicoes = defineModel<CondicaoEditavel[]>({ required: true });
const t = useMensagens();
const ts = t.estrutura.segmentos;
const MAXIMO = 10;

const opcoesCampo = Object.values(CampoRegraSegmento).map((v) => ({ valor: v, rotulo: ts.campoRegra[v] }));

function trocarCampo(indice: number, campo: CampoRegraSegmento | null): void {
  if (!campo) return;
  condicoes.value = condicoes.value.map((c, i) => (i === indice ? novaCondicao(campo) : c));
}

function marcar(c: CondicaoEditavel, id: number, ligado: boolean): void {
  c.ids = ligado ? [...c.ids, id] : c.ids.filter((x) => x !== id);
}
</script>

<template>
  <fieldset>
    <legend class="rotulo-campo">{{ ts.condicoes }}</legend>
    <p class="mb-3 text-sm text-texto-secundario">{{ ts.ajudaCondicoes }}</p>
    <ol class="space-y-3">
      <li v-for="(c, i) in condicoes" :key="i" class="rounded-lg border border-borda p-3">
        <fieldset>
          <legend class="sr-only">{{ ts.criterio(i + 1) }}</legend>
          <div class="flex items-end gap-2">
            <CampoSelecao
              :model-value="c.campo"
              class="min-w-0 flex-1"
              :opcoes="opcoesCampo"
              :rotulo="ts.criterio(i + 1)"
              @update:model-value="(v) => trocarCampo(i, v)"
            />
            <button
              v-if="condicoes.length > 1"
              type="button"
              class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo focus-visible:outline-2 focus-visible:outline-primaria"
              :aria-label="ts.removerCondicao(i + 1)"
              @click="condicoes = condicoes.filter((_, j) => j !== i)"
            >
              <X class="size-4" aria-hidden="true" />
            </button>
          </div>

          <div v-if="c.campo === 'ADMISSAO'" class="mt-3 grid gap-3 sm:grid-cols-3">
            <CampoNumero v-model="c.ultimos_dias" :rotulo="ts.ultimosDias" :minimo="1" :maximo="36500" />
            <CampoDataCivil v-model="c.desde" :rotulo="ts.desde" />
            <CampoDataCivil v-model="c.ate" :rotulo="ts.ate" :minimo="c.desde ?? undefined" />
          </div>
          <fieldset v-else class="mt-3">
            <legend class="text-sm font-medium text-texto">{{ ts.valores }}</legend>
            <p class="text-xs text-texto-apagado">{{ ts.ajudaValores }}</p>
            <p v-if="opcoes[c.campo].length === 0" class="mt-2 text-sm text-texto-secundario">{{ t.estrutura.comum.vazio }}</p>
            <div v-else class="mt-2 grid max-h-48 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
              <CaixaSelecao
                v-for="o in opcoes[c.campo]"
                :key="o.valor"
                :model-value="c.ids.includes(o.valor)"
                :rotulo="o.rotulo"
                @update:model-value="(v: boolean) => marcar(c, o.valor, v)"
              />
            </div>
          </fieldset>
        </fieldset>
      </li>
    </ol>
    <BotaoBase
      v-if="condicoes.length < MAXIMO"
      class="mt-3"
      variante="secundario"
      tamanho="sm"
      :icone="Plus"
      @click="condicoes = [...condicoes, novaCondicao()]"
    >
      {{ ts.adicionarCondicao }}
    </BotaoBase>
  </fieldset>
</template>
