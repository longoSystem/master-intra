<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { CalendarDays, MapPin, Users, Video } from 'lucide-vue-next';
import {
  PeriodoEventos,
  SituacaoEvento,
  SituacaoParticipacaoEvento,
  type CategoriaDto,
  type EventoResumoDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarEventos } from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { listarCategorias } from '@/servicos/noticias';
import { useAuthStore } from '@/stores/auth';
import { formatarDataHora } from '@/utils/formatacao';

const t = useMensagens();
const te = t.eventos;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const situacao = ref<SituacaoEvento>(SituacaoEvento.PROXIMO);
const periodo = ref<'TODOS' | PeriodoEventos>('TODOS');
const mesEspecifico = ref('');
const categoriaId = ref<number | null>(null);
const busca = ref('');
const categorias = shallowRef<readonly CategoriaDto[]>([]);
const itens = shallowRef<readonly EventoResumoDto[]>([]);
const pagina = ref(1);
const total = ref(0);
const carregando = ref(false);
const erro = ref<string | null>(null);

const abas: readonly Aba<SituacaoEvento>[] = [
  { valor: SituacaoEvento.PROXIMO, rotulo: te.abas.PROXIMO },
  { valor: SituacaoEvento.EM_ANDAMENTO, rotulo: te.abas.EM_ANDAMENTO },
  { valor: SituacaoEvento.REALIZADO, rotulo: te.abas.REALIZADO },
];

const opcoesPeriodo = [
  { valor: 'TODOS' as const, rotulo: te.periodos.TODOS },
  { valor: PeriodoEventos.HOJE, rotulo: te.periodos.HOJE },
  { valor: PeriodoEventos.ULTIMOS_7_DIAS, rotulo: te.periodos.ULTIMOS_7_DIAS },
  { valor: PeriodoEventos.ESTE_MES, rotulo: te.periodos.ESTE_MES },
  { valor: PeriodoEventos.MES, rotulo: te.periodos.MES },
];

const opcoesCategoria = computed(() => categorias.value.map((c) => ({ valor: c.id, rotulo: c.nome })));

const tomParticipacao: Readonly<Record<SituacaoParticipacaoEvento, TomStatus>> = {
  CONFIRMADO: 'sucesso',
  LISTA_ESPERA: 'alerta',
  RECUSADO: 'neutro',
};

async function carregar(acumular = false): Promise<void> {
  if (periodo.value === PeriodoEventos.MES && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mesEspecifico.value)) {
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarEventos({
      pagina: pagina.value,
      por_pagina: 12,
      situacao: situacao.value,
      periodo: periodo.value === 'TODOS' ? undefined : periodo.value,
      mes: periodo.value === PeriodoEventos.MES ? mesEspecifico.value : undefined,
      categoria_id: categoriaId.value ?? undefined,
      busca: busca.value.trim() || undefined,
    });
    itens.value = acumular ? [...itens.value, ...r.itens] : r.itens;
    total.value = r.paginacao.total;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function reiniciar(): void {
  pagina.value = 1;
  void carregar();
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(reiniciar, 300);
});
watch([situacao, periodo, mesEspecifico, categoriaId], reiniciar, { immediate: true });

onMounted(async () => {
  categorias.value = await listarCategorias('EVE').catch(() => []);
});
</script>

<template>
  <LayoutModulo
    :titulo="te.titulo"
    :subtitulo="te.subtitulo"
    :migalhas="[{ rotulo: te.titulo }]"
    :pode-adicionar="auth.pode('EVE', 'CRIAR')"
    :rotulo-adicionar="te.adicionarEvento"
    @adicionar="roteador.push({ name: 'evento-novo' })"
  >
    <template #menu>
      <ul class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="te.menu">
        <li
          v-for="sec in [
            { nome: 'eventos', rotulo: te.secoes.eventos },
            { nome: 'eventos-sorteios', rotulo: te.secoes.sorteios },
            { nome: 'eventos-participacoes', rotulo: te.secoes.participacoes },
          ]"
          :key="sec.nome"
        >
          <RouterLink
            :to="{ name: sec.nome }"
            :aria-current="rota.name === sec.nome ? 'page' : undefined"
            class="flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors"
            :class="rota.name === sec.nome ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
          >
            {{ sec.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <div class="space-y-4">
      <AbasSublinhadas v-model="situacao" :abas="abas" :rotulo="te.titulo" />

      <div class="flex flex-wrap items-end gap-3">
        <ControleSegmentado v-model="periodo" :opcoes="opcoesPeriodo" :rotulo="te.periodos.TODOS" />
        <div v-if="periodo === PeriodoEventos.MES" class="w-40">
          <CampoTexto v-model="mesEspecifico" :rotulo="te.periodos.MES" placeholder="AAAA-MM" />
        </div>
        <div class="w-full sm:w-52">
          <CampoSelecao v-model="categoriaId" :rotulo="te.campos.categoria" :opcoes="opcoesCategoria" :vazio="t.comum.todos" />
        </div>
        <div class="min-w-[200px] flex-1">
          <CampoTexto v-model="busca" :rotulo="t.comum.buscar" :placeholder="t.comum.buscar" />
        </div>
      </div>

      <EstadoCarregando v-if="carregando && itens.length === 0" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="reiniciar" />
      <EstadoVazio v-else-if="itens.length === 0" :titulo="te.vazio" :texto="te.vazioTexto" :icone="CalendarDays" />

      <div v-else class="grid gap-4 md:grid-cols-2">
        <article v-for="ev in itens" :key="ev.id" class="superficie flex flex-col justify-between p-5 transition-colors hover:border-primaria/40">
          <div>
            <div class="flex items-start justify-between gap-2">
              <h2 class="text-base font-semibold text-texto">
                <RouterLink :to="{ name: 'evento-detalhe', params: { id: ev.id } }" class="hover:text-primaria">
                  {{ ev.titulo }}
                </RouterLink>
              </h2>
              <EtiquetaStatus
                v-if="ev.minha_situacao"
                :texto="ev.minha_situacao === 'LISTA_ESPERA' && ev.minha_posicao_espera ? te.suaPosicaoEspera(ev.minha_posicao_espera) : te.situacaoParticipacao[ev.minha_situacao]"
                :tom="tomParticipacao[ev.minha_situacao]"
              />
            </div>
            <p class="numeros mt-2 flex items-center gap-2 text-sm text-texto-secundario">
              <CalendarDays class="h-4 w-4 shrink-0 text-texto-apagado" aria-hidden="true" />
              {{ formatarDataHora(ev.inicio_em) }} – {{ formatarDataHora(ev.termino_em) }}
            </p>
            <p class="mt-1 flex items-center gap-2 text-sm text-texto-secundario">
              <component :is="ev.online ? Video : MapPin" class="h-4 w-4 shrink-0 text-texto-apagado" aria-hidden="true" />
              <span class="truncate">{{ ev.local }}</span>
            </p>
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-xs text-texto-apagado">
            <span class="numeros flex items-center gap-1.5">
              <Users class="h-3.5 w-3.5" aria-hidden="true" />
              {{ te.vagas(ev.confirmados, ev.vagas) }}
              <template v-if="ev.em_espera > 0"> · {{ te.espera(ev.em_espera) }}</template>
            </span>
            <RouterLink :to="{ name: 'evento-detalhe', params: { id: ev.id } }" class="font-semibold text-primaria hover:underline">
              {{ t.comum.verDetalhes }}
            </RouterLink>
          </div>
        </article>
      </div>

      <div v-if="itens.length < total" class="flex justify-center pt-2">
        <BotaoBase variante="secundario" :carregando="carregando" @click="pagina += 1; void carregar(true)">
          {{ t.comum.carregarMais }}
        </BotaoBase>
      </div>
    </div>
  </LayoutModulo>
</template>
