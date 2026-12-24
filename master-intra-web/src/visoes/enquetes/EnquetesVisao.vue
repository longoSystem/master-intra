<script setup lang="ts">
import { ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { BarChart3, CalendarClock, CheckCircle2, CircleDot, EyeOff, Lock, Trophy, Users } from 'lucide-vue-next';
import type { EnqueteResumoDto, FiltroEnquetes, SituacaoEnquete, TipoEnquete } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { listarEnquetes } from '@/servicos/enquetes';
import { useAuthStore } from '@/stores/auth';
import { formatarData } from '@/utils/formatacao';
import { TOM_SITUACAO } from '@/visoes/enquetes/regrasEnquete';

/** RF-ENQ-02/04/05/09: lista com situação, participações, período e indicador de anonimato. */
const t = useMensagens();
const te = t.enquetes;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const ICONE_SITUACAO = { AGENDADA: CalendarClock, ABERTA: CircleDot, FECHADA: Lock } as const satisfies Record<SituacaoEnquete, unknown>;
const tipo = ref<TipoEnquete>(rota.query['tipo'] === 'QUIZ' ? 'QUIZ' : 'ENQUETE');
const filtro = ref<FiltroEnquetes>('ABERTAS');
const busca = ref('');
const opcoesFiltro = (['ABERTAS', 'FECHADAS', 'TODAS'] as const).map((valor) => ({ valor, rotulo: te.filtros[valor] }));
const menu = [
  { valor: 'ENQUETE' as const, rotulo: te.tipos.ENQUETE, icone: BarChart3 },
  { valor: 'QUIZ' as const, rotulo: te.tipos.QUIZ, icone: Trophy },
];

const lista = useListaPaginada<EnqueteResumoDto>((pagina) => listarEnquetes({ pagina, filtro: filtro.value, tipo: tipo.value, busca: busca.value }));

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void lista.reiniciar(), 350);
});
watch([tipo, filtro], () => void lista.reiniciar(), { immediate: true });
watch(tipo, (v) => void roteador.replace({ query: v === 'QUIZ' ? { tipo: v } : {} }));
</script>

<template>
  <LayoutModulo
    :titulo="te.titulo"
    :subtitulo="te.subtitulo"
    :migalhas="[{ rotulo: te.titulo }]"
    :pode-adicionar="auth.pode('ENQ', 'CRIAR')"
    :rotulo-adicionar="te.adicionar"
    @adicionar="roteador.push({ name: 'enquete-nova', query: { tipo } })"
  >
    <template #menu>
      <ul class="flex gap-1 lg:flex-col">
        <li v-for="m in menu" :key="m.valor">
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            :class="tipo === m.valor ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
            :aria-current="tipo === m.valor ? 'page' : undefined"
            @click="tipo = m.valor"
          >
            <component :is="m.icone" class="size-4" aria-hidden="true" />{{ m.rotulo }}
          </button>
        </li>
      </ul>
    </template>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <ControleSegmentado v-model="filtro" :opcoes="opcoesFiltro" :rotulo="te.filtroSituacao" />
      <CampoTexto v-model="busca" :rotulo="te.buscar" rotulo-oculto tipo="search" :placeholder="te.buscar" :maxlength="150" class="w-full sm:w-72" />
    </div>

    <div class="mt-4">
      <EstadoCarregando v-if="lista.carregando.value && !lista.itens.value.length" :linhas="4" />
      <EstadoErro v-else-if="lista.erro.value" :mensagem="lista.erro.value" @tentar="lista.carregar" />
      <EstadoVazio v-else-if="!lista.itens.value.length" :icone="BarChart3" :titulo="te.vazio" :texto="te.vazioTexto" />
      <ul v-else class="flex flex-col gap-3">
        <li v-for="e in lista.itens.value" :key="e.id" class="superficie flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div class="min-w-0 flex-1">
            <RouterLink :to="{ name: 'enquete-detalhe', params: { id: e.id } }" class="font-semibold text-texto hover:text-primaria hover:underline">{{ e.titulo }}</RouterLink>
            <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-texto-secundario">
              <span class="numeros">{{ te.periodo(formatarData(e.inicio_em), e.fim_em ? formatarData(e.fim_em) : null) }}</span>
              <span class="numeros inline-flex items-center gap-1"><Users class="size-4" aria-hidden="true" />{{ te.participantes(e.total_participantes) }}</span>
              <span v-if="e.anonima" class="inline-flex items-center gap-1 font-medium text-texto"><EyeOff class="size-4" aria-hidden="true" />{{ te.anonima }}</span>
              <span v-if="e.ja_participou" class="inline-flex items-center gap-1 text-sucesso"><CheckCircle2 class="size-4" aria-hidden="true" />{{ te.jaParticipou }}</span>
            </p>
          </div>
          <EtiquetaStatus :texto="te.situacao[e.situacao]" :tom="TOM_SITUACAO[e.situacao]" :icone="ICONE_SITUACAO[e.situacao]" />
        </li>
      </ul>
      <div v-if="lista.paginacao.value && lista.paginacao.value.total > lista.paginacao.value.por_pagina" class="mt-4 flex justify-center gap-2">
        <BotaoBase variante="secundario" tamanho="sm" :desabilitado="lista.pagina.value <= 1" @click="lista.irPara(lista.pagina.value - 1)">{{ t.comum.anterior }}</BotaoBase>
        <BotaoBase
          variante="secundario"
          tamanho="sm"
          :desabilitado="lista.pagina.value * lista.paginacao.value.por_pagina >= lista.paginacao.value.total"
          @click="lista.irPara(lista.pagina.value + 1)"
        >
          {{ t.comum.proxima }}
        </BotaoBase>
      </div>
    </div>
  </LayoutModulo>
</template>
