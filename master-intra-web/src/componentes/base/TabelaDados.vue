<script setup lang="ts" generic="T extends { readonly id: number | string }">
import { computed } from 'vue';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-vue-next';
import type { PaginacaoMeta } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';

export interface ColunaTabela {
  readonly chave: string;
  readonly rotulo: string;
  readonly ordenavel?: boolean;
  readonly classe?: string;
}

export interface Ordenacao {
  readonly coluna: string;
  readonly direcao: 'asc' | 'desc';
}

export type ModoVisualizacao = 'lista' | 'grade';

/** RF-GER-06..08: ordenação, paginação "1–10 de N" e alternância grade/lista. */
const props = withDefaults(
  defineProps<{
    itens: readonly T[];
    colunas: readonly ColunaTabela[];
    legenda: string;
    paginacao?: PaginacaoMeta | null;
    carregando?: boolean;
    erro?: string | null;
    textoVazio?: string;
    permitirGrade?: boolean;
  }>(),
  { paginacao: null, carregando: false, erro: null, textoVazio: undefined, permitirGrade: false },
);

const emit = defineEmits<{ pagina: [pagina: number]; tentar: [] }>();
const ordenacao = defineModel<Ordenacao | null>('ordenacao', { default: null });
const modo = defineModel<ModoVisualizacao>('modo', { default: 'lista' });
const t = useMensagens();

const totalPaginas = computed(() => (props.paginacao ? Math.max(1, Math.ceil(props.paginacao.total / props.paginacao.por_pagina)) : 1));

function valorCelula(item: T, chave: string): string {
  const valor: unknown = (item as Record<string, unknown>)[chave];
  return valor === null || valor === undefined ? '—' : String(valor);
}

function alternarOrdem(coluna: ColunaTabela): void {
  if (!coluna.ordenavel) return;
  const atual = ordenacao.value;
  ordenacao.value = atual?.coluna === coluna.chave && atual.direcao === 'asc' ? { coluna: coluna.chave, direcao: 'desc' } : { coluna: coluna.chave, direcao: 'asc' };
}

function ariaSort(coluna: ColunaTabela): 'ascending' | 'descending' | 'none' | undefined {
  if (!coluna.ordenavel) return undefined;
  if (ordenacao.value?.coluna !== coluna.chave) return 'none';
  return ordenacao.value.direcao === 'asc' ? 'ascending' : 'descending';
}
</script>

<template>
  <div class="superficie overflow-hidden">
    <div v-if="permitirGrade || $slots.ferramentas" class="flex flex-wrap items-center justify-between gap-2 border-b border-borda px-4 py-2">
      <div class="flex flex-wrap items-center gap-2"><slot name="ferramentas" /></div>
      <div v-if="permitirGrade" class="flex gap-1" role="group" :aria-label="legenda">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg"
          :class="modo === 'lista' ? 'bg-primaria-suave text-primaria' : 'text-texto-apagado hover:bg-canvas'"
          :aria-pressed="modo === 'lista'"
          :aria-label="t.comum.visualizacaoLista"
          @click="modo = 'lista'"
        >
          <List class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg"
          :class="modo === 'grade' ? 'bg-primaria-suave text-primaria' : 'text-texto-apagado hover:bg-canvas'"
          :aria-pressed="modo === 'grade'"
          :aria-label="t.comum.visualizacaoGrade"
          @click="modo = 'grade'"
        >
          <LayoutGrid class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div v-if="carregando" class="px-4 py-4"><EstadoCarregando :linhas="5" /></div>
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="emit('tentar')" />
    <EstadoVazio v-else-if="itens.length === 0" :titulo="textoVazio ?? t.comum.nenhumResultado" />

    <ul v-else-if="modo === 'grade'" class="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="item in itens" :key="item.id"><slot name="cartao" :item="item" /></li>
    </ul>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <caption class="sr-only">{{ legenda }}</caption>
        <thead class="bg-canvas text-xs font-semibold uppercase tracking-wide text-texto-apagado">
          <tr>
            <th v-for="coluna in colunas" :key="coluna.chave" scope="col" class="px-4 py-3" :class="coluna.classe" :aria-sort="ariaSort(coluna)">
              <button
                v-if="coluna.ordenavel"
                type="button"
                class="inline-flex items-center gap-1 rounded uppercase hover:text-texto"
                :aria-label="t.comum.ordenarPor(coluna.rotulo)"
                @click="alternarOrdem(coluna)"
              >
                {{ coluna.rotulo }}
                <ArrowUp v-if="ordenacao?.coluna === coluna.chave && ordenacao.direcao === 'asc'" class="h-3.5 w-3.5" aria-hidden="true" />
                <ArrowDown v-else-if="ordenacao?.coluna === coluna.chave" class="h-3.5 w-3.5" aria-hidden="true" />
                <ArrowUpDown v-else class="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
              </button>
              <template v-else>{{ coluna.rotulo }}</template>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-borda">
          <tr v-for="item in itens" :key="item.id" class="hover:bg-canvas/60">
            <td v-for="coluna in colunas" :key="coluna.chave" class="px-4 py-3 align-middle" :class="coluna.classe">
              <slot :name="`celula-${coluna.chave}`" :item="item">{{ valorCelula(item, coluna.chave) }}</slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav
      v-if="paginacao && paginacao.total > 0 && !carregando && !erro"
      :aria-label="t.comum.paginacao"
      class="flex items-center justify-between gap-2 border-t border-borda px-4 py-2 text-sm text-texto-secundario"
    >
      <span class="numeros" aria-live="polite">{{ t.comum.faixa(paginacao.faixa_inicio, paginacao.faixa_fim, paginacao.total) }}</span>
      <div class="flex gap-1">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-canvas disabled:opacity-40"
          :disabled="paginacao.pagina <= 1"
          :aria-label="t.comum.anterior"
          @click="emit('pagina', paginacao.pagina - 1)"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-canvas disabled:opacity-40"
          :disabled="paginacao.pagina >= totalPaginas"
          :aria-label="t.comum.proxima"
          @click="emit('pagina', paginacao.pagina + 1)"
        >
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  </div>
</template>
