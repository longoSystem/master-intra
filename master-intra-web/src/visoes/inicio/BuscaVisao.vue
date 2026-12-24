<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Search } from 'lucide-vue-next';
import { ModuloCodigo, type PaginacaoMeta, type ResultadoBuscaDto } from '@master-intra/contratos';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarGlobal } from '@/servicos/comuns';
import { formatarData } from '@/utils/formatacao';
import { ROTA_MODULO, ROTULO_MODULO, iconeModulo } from '@/utils/modulos';

/** RF-INI-05: resultados da busca global (já filtrados por visibilidade na API). */
const t = useMensagens();
const rota = useRoute();
const roteador = useRouter();

const itens = ref<ResultadoBuscaDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref(false);
const termoLocal = ref('');

const termo = computed(() => (typeof rota.query['q'] === 'string' ? rota.query['q'].trim() : ''));
const modulo = computed<ModuloCodigo | undefined>(() => {
  const valor = rota.query['modulo'];
  return typeof valor === 'string' && valor in ModuloCodigo ? (valor as ModuloCodigo) : undefined;
});
const migalhas = computed(() => [{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: t.layout.buscar }]);
const faixa = computed(() => {
  const p = paginacao.value;
  return p && p.total > 0 ? t.comum.faixa(p.faixa_inicio, p.faixa_fim, p.total) : '';
});

async function carregar(pagina = 1): Promise<void> {
  termoLocal.value = termo.value;
  if (termo.value.length < 2) {
    itens.value = [];
    paginacao.value = null;
    return;
  }
  carregando.value = true;
  erro.value = false;
  try {
    const resposta = await buscarGlobal(termo.value, pagina, modulo.value);
    itens.value = resposta.itens;
    paginacao.value = resposta.paginacao;
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

function pesquisar(): void {
  const q = termoLocal.value.trim();
  if (q.length < 2) return;
  void roteador.push({ name: 'busca', query: { q, ...(modulo.value ? { modulo: modulo.value } : {}) } });
}

function linkResultado(item: ResultadoBuscaDto): string {
  return `${ROTA_MODULO[item.modulo]}/${item.id}`;
}

watch([termo, modulo], () => void carregar(), { immediate: true });
</script>

<template>
  <LayoutModulo :titulo="termo ? t.inicio.buscaTitulo(termo) : t.layout.buscar" :subtitulo="t.inicio.buscaSubtitulo" :migalhas="migalhas">
    <form role="search" class="mb-5 flex gap-2" @submit.prevent="pesquisar">
      <label for="busca-pagina" class="sr-only">{{ t.layout.buscar }}</label>
      <input id="busca-pagina" v-model="termoLocal" type="search" minlength="2" maxlength="150" class="entrada-base flex-1" :placeholder="t.layout.buscarPlaceholder" />
      <BotaoBase tipo="submit" :icone="Search">{{ t.layout.buscar }}</BotaoBase>
    </form>

    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" @tentar="carregar()" />
    <EstadoVazio v-else-if="itens.length === 0" :icone="Search" :titulo="t.inicio.buscaVazia" />
    <template v-else>
      <ul class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
        <li v-for="item in itens" :key="`${item.tipo}-${item.id}`">
          <RouterLink :to="linkResultado(item)" class="flex items-start gap-3 p-4 hover:bg-canvas">
            <component :is="iconeModulo(item.modulo)" class="mt-0.5 h-5 w-5 shrink-0 text-primaria" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <span class="block font-semibold text-texto">{{ item.titulo }}</span>
              <span v-if="item.resumo" class="mt-0.5 line-clamp-2 block text-sm text-texto-secundario">{{ item.resumo }}</span>
              <span class="mt-1 block text-xs text-texto-apagado">
                {{ ROTULO_MODULO[item.modulo] ?? item.modulo }}<template v-if="item.publicado_em"> · {{ formatarData(item.publicado_em) }}</template>
              </span>
            </span>
          </RouterLink>
        </li>
      </ul>
      <nav v-if="paginacao" :aria-label="t.comum.paginacao" class="mt-4 flex items-center justify-between gap-3 text-sm">
        <span class="numeros text-texto-secundario">{{ faixa }}</span>
        <span class="flex gap-2">
          <BotaoBase variante="secundario" tamanho="sm" :desabilitado="paginacao.pagina <= 1" @click="carregar(paginacao.pagina - 1)">{{ t.comum.anterior }}</BotaoBase>
          <BotaoBase variante="secundario" tamanho="sm" :desabilitado="paginacao.pagina * paginacao.por_pagina >= paginacao.total" @click="carregar(paginacao.pagina + 1)">{{ t.comum.proxima }}</BotaoBase>
        </span>
      </nav>
    </template>
  </LayoutModulo>
</template>
