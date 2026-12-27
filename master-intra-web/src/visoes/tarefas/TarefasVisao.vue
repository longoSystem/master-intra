<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FolderKanban,
  Inbox,
  LayoutGrid,
  List,
  Plus,
  Send,
} from 'lucide-vue-next';
import {
  CaixaTarefa,
  PeriodoTarefa,
  PrioridadeTarefa,
  SituacaoTarefa,
  type AreaTarefaDto,
  type QuadroTarefasDto,
  type ResumoTarefasDto,
  type TarefaDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { formatarMinutosDuracao } from '@/composables/useTarefas';
import { extrairErro } from '@/servicos/erros';
import {
  exportarTarefas,
  listarAreasTarefa,
  listarTarefas,
  moverTarefa,
  obterQuadroTarefas,
  obterResumoTarefas,
} from '@/servicos/tarefas';
import { useToastStore } from '@/stores/toast';
import { formatarContador, formatarDataCivil } from '@/utils/formatacao';
import ModalAreaTarefa from '@/visoes/tarefas/ModalAreaTarefa.vue';
import ModalTarefa from '@/visoes/tarefas/ModalTarefa.vue';
import QuadroKanban from '@/visoes/tarefas/QuadroKanban.vue';

const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tt = t.tarefas;

const caixaAtual = ref<CaixaTarefa>(CaixaTarefa.ENTRADA);
const periodoAtual = ref<PeriodoTarefa>(PeriodoTarefa.TODAS);
const modoVisualizacao = ref<'lista' | 'kanban'>('lista');
const areaFiltroId = ref<number | undefined>(undefined);
const busca = ref('');

const resumo = ref<ResumoTarefasDto | null>(null);
const areas = ref<AreaTarefaDto[]>([]);
const quadro = ref<QuadroTarefasDto>([]);
const carregandoQuadro = ref(false);
const movendo = ref(false);
const exportando = ref(false);

const modalTarefaAberto = ref(false);
const modalAreaAberto = ref(false);

const lista = useListaPaginada<TarefaDto>((pagina) =>
  listarTarefas({
    pagina,
    por_pagina: 15,
    caixa: caixaAtual.value,
    periodo: periodoAtual.value,
    area_id: areaFiltroId.value,
    busca: busca.value.trim() || undefined,
  }),
);

const colunas: ColunaTabela[] = [
  { chave: 'titulo', rotulo: 'Título' },
  { chave: 'area', rotulo: 'Área' },
  { chave: 'responsavel', rotulo: 'Responsável' },
  { chave: 'prioridade', rotulo: 'Prioridade' },
  { chave: 'situacao', rotulo: 'Situação' },
  { chave: 'entrega', rotulo: 'Entrega' },
];

const opcoesPeriodo = computed(() => [
  { valor: PeriodoTarefa.HOJE, rotulo: tt.periodos.HOJE },
  { valor: PeriodoTarefa.SEMANA, rotulo: tt.periodos.SEMANA },
  { valor: PeriodoTarefa.TODAS, rotulo: tt.periodos.TODAS },
]);

const opcoesModo = computed(() => [
  { valor: 'lista' as const, rotulo: tt.modos.lista },
  { valor: 'kanban' as const, rotulo: tt.modos.kanban },
]);

const itensCaixas = computed(() => [
  { caixa: CaixaTarefa.ENTRADA, rotulo: tt.caixas.ENTRADA, total: resumo.value?.entrada ?? 0, icone: Inbox },
  { caixa: CaixaTarefa.SAIDA, rotulo: tt.caixas.SAIDA, total: resumo.value?.saida ?? 0, icone: Send },
  { caixa: CaixaTarefa.VENCIDAS, rotulo: tt.caixas.VENCIDAS, total: resumo.value?.vencidas ?? 0, icone: AlertTriangle },
  { caixa: CaixaTarefa.TODAS, rotulo: tt.caixas.TODAS, total: resumo.value?.todas ?? 0, icone: FolderKanban },
]);

const arcoGrafico = computed(() => {
  const situacoes = resumo.value?.por_situacao ?? [];
  const total = situacoes.reduce((acc, s) => acc + s.total, 0);
  const aFazer = situacoes.find((s) => s.situacao === SituacaoTarefa.A_FAZER)?.total ?? 0;
  const emAndamento = situacoes.find((s) => s.situacao === SituacaoTarefa.EM_ANDAMENTO)?.total ?? 0;
  const concluidas = situacoes.find((s) => s.situacao === SituacaoTarefa.CONCLUIDA)?.total ?? 0;
  return { total, aFazer, emAndamento, concluidas };
});

function tomSituacao(s: SituacaoTarefa): TomStatus {
  if (s === SituacaoTarefa.CONCLUIDA) return 'sucesso';
  if (s === SituacaoTarefa.EM_ANDAMENTO) return 'info';
  if (s === SituacaoTarefa.ARQUIVADA) return 'neutro';
  return 'alerta';
}

function tomPrioridade(p: PrioridadeTarefa): TomStatus {
  if (p === PrioridadeTarefa.URGENTE) return 'perigo';
  if (p === PrioridadeTarefa.ALTA) return 'alerta';
  if (p === PrioridadeTarefa.MEDIA) return 'info';
  return 'neutro';
}

async function carregarPainel(): Promise<void> {
  try {
    const [res, ar] = await Promise.all([obterResumoTarefas(), listarAreasTarefa({ pagina: 1, por_pagina: 50 })]);
    resumo.value = res;
    areas.value = ar.itens;
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  }
}

async function carregarQuadro(): Promise<void> {
  carregandoQuadro.value = true;
  try {
    quadro.value = await obterQuadroTarefas(areaFiltroId.value);
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  } finally {
    carregandoQuadro.value = false;
  }
}

async function aoMoverKanban(tarefaId: number, situacao: SituacaoTarefa, posicao?: number): Promise<void> {
  movendo.value = true;
  try {
    await moverTarefa(tarefaId, { situacao, posicao });
    await Promise.all([carregarQuadro(), carregarPainel(), lista.carregar()]);
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  } finally {
    movendo.value = false;
  }
}

async function exportar(formato: 'csv' | 'xlsx'): Promise<void> {
  exportando.value = true;
  try {
    const blob = await exportarTarefas({
      caixa: caixaAtual.value,
      periodo: periodoAtual.value,
      area_id: areaFiltroId.value,
      busca: busca.value.trim() || undefined,
      formato,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tarefas.${formato}`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  } finally {
    exportando.value = false;
  }
}

function abrirTarefa(id: number): void {
  void router.push(`/tarefas/${id}`);
}

watch([caixaAtual, periodoAtual, areaFiltroId], () => {
  void lista.irPara(1);
  if (modoVisualizacao.value === 'kanban') void carregarQuadro();
});

watch(modoVisualizacao, (novo) => {
  if (novo === 'kanban') void carregarQuadro();
});

onMounted(async () => {
  await Promise.all([carregarPainel(), lista.carregar()]);
});
</script>

<template>
  <LayoutModulo
    :titulo="tt.caixas[caixaAtual]"
    :subtitulo="tt.subtitulo"
    :migalhas="[{ rotulo: tt.titulo }]"
    :pode-adicionar="true"
    :rotulo-adicionar="tt.adicionar"
    @adicionar="modalTarefaAberto = true"
  >
    <template #menu>
      <div class="flex flex-col gap-5">
        <ul class="flex flex-col gap-1" :aria-label="tt.titulo">
          <li v-for="item in itensCaixas" :key="item.caixa">
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
              :class="caixaAtual === item.caixa ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="caixaAtual = item.caixa; areaFiltroId = undefined"
            >
              <span class="inline-flex items-center gap-2">
                <component :is="item.icone" class="h-4 w-4 shrink-0" aria-hidden="true" />
                {{ item.rotulo }}
              </span>
              <span class="numeros text-xs font-semibold">{{ formatarContador(item.total) }}</span>
            </button>
          </li>
        </ul>

        <div class="border-t border-borda pt-4">
          <div class="mb-2 flex items-center justify-between px-1">
            <h2 class="text-xs font-semibold text-texto-secundario">{{ tt.areasProjetos }}</h2>
            <button
              type="button"
              class="inline-flex h-7 w-7 items-center justify-center rounded-lg text-texto-secundario hover:bg-canvas hover:text-primaria"
              :aria-label="tt.novaArea"
              @click="modalAreaAberto = true"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p v-if="areas.length === 0" class="px-2 text-xs text-texto-apagado">{{ tt.semAreas }}</p>
          <ul v-else class="flex flex-col gap-1">
            <li v-for="area in areas" :key="area.id">
              <RouterLink
                :to="`/tarefas/areas/${area.id}`"
                class="flex min-h-[40px] items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm text-texto-secundario hover:bg-canvas hover:text-texto"
              >
                <span class="truncate">{{ area.nome }}</span>
                <span class="numeros text-xs text-texto-apagado">{{ area.totais.a_fazer + area.totais.em_andamento }}</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <div class="flex flex-col gap-5">
      <!-- Resumo visual e KPIs -->
      <section class="superficie grid grid-cols-1 gap-4 p-5 md:grid-cols-4" aria-label="Resumo de tarefas">
        <div class="flex items-center gap-4">
          <svg viewBox="0 0 36 36" class="h-16 w-16 shrink-0" aria-hidden="true">
            <circle cx="18" cy="18" r="14" fill="none" stroke="var(--cor-borda, #E2E8F0)" stroke-width="5" />
            <circle
              v-if="arcoGrafico.total > 0"
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="var(--cor-primaria, #4338CA)"
              stroke-width="5"
              :stroke-dasharray="`${Math.round((arcoGrafico.concluidas / arcoGrafico.total) * 88)} 88`"
              stroke-linecap="round"
              transform="rotate(-90 18 18)"
            />
          </svg>
          <div>
            <p class="text-xs font-medium text-texto-secundario">Total ativo</p>
            <p class="numeros font-titulo text-2xl font-bold text-texto">{{ arcoGrafico.total }}</p>
            <p class="text-xs text-texto-apagado">{{ arcoGrafico.concluidas }} concluídas</p>
          </div>
        </div>

        <div class="flex items-center gap-3 rounded-xl border border-borda bg-canvas p-3">
          <Clock class="h-5 w-5 text-alerta" aria-hidden="true" />
          <div>
            <p class="text-xs text-texto-secundario">{{ tt.situacoes.A_FAZER }}</p>
            <p class="numeros text-xl font-bold text-texto">{{ arcoGrafico.aFazer }}</p>
          </div>
        </div>

        <div class="flex items-center gap-3 rounded-xl border border-borda bg-canvas p-3">
          <AlertTriangle class="h-5 w-5 text-perigo" aria-hidden="true" />
          <div>
            <p class="text-xs text-texto-secundario">{{ tt.caixas.VENCIDAS }}</p>
            <p class="numeros text-xl font-bold text-perigo">{{ resumo?.vencidas ?? 0 }}</p>
          </div>
        </div>

        <div class="flex items-center gap-3 rounded-xl border border-borda bg-canvas p-3">
          <CheckCircle2 class="h-5 w-5 text-sucesso" aria-hidden="true" />
          <div>
            <p class="text-xs text-texto-secundario">{{ tt.areasProjetos }}</p>
            <p class="numeros text-xl font-bold text-texto">{{ areas.length }}</p>
          </div>
        </div>
      </section>

      <!-- Barra de filtros e alternância Lista / Kanban -->
      <section class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <ControleSegmentado v-model="modoVisualizacao" :opcoes="opcoesModo" rotulo="Modo de visualização" />
          <ControleSegmentado v-if="modoVisualizacao === 'lista'" v-model="periodoAtual" :opcoes="opcoesPeriodo" rotulo="Período" />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <form class="flex items-center gap-2" @submit.prevent="lista.irPara(1)">
            <CampoTexto v-model="busca" rotulo="Buscar tarefas" ocultar-rotulo placeholder="Filtrar resultados…" />
            <BotaoBase variacao="secundario" tipo="submit">{{ t.comum.buscar }}</BotaoBase>
          </form>
          <BotaoBase variacao="secundario" :icone="Download" :carregando="exportando" @click="exportar('xlsx')">
            {{ tt.exportarXlsx }}
          </BotaoBase>
          <BotaoBase variacao="fantasma" :carregando="exportando" @click="exportar('csv')">
            {{ tt.exportarCsv }}
          </BotaoBase>
        </div>
      </section>

      <!-- Conteúdo: Lista ou Kanban -->
      <template v-if="modoVisualizacao === 'lista'">
        <EstadoCarregando v-if="lista.carregando.value" />
        <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar()" />
        <EstadoVazio
          v-else-if="lista.itens.value.length === 0"
          :icone="LayoutGrid"
          :titulo="tt.vazioTarefas"
          :acao-rotulo="tt.adicionar"
          @acao="modalTarefaAberto = true"
        />
        <TabelaDados
          v-else
          :colunas="colunas"
          :itens="lista.itens.value"
          :paginacao="lista.paginacao.value"
          legenda="Lista de tarefas"
          @pagina="lista.irPara($event)"
        >
          <template #celula-titulo="{ item }">
            <button type="button" class="text-left font-medium text-primaria hover:underline" @click="abrirTarefa(item.id)">
              {{ item.titulo }}
            </button>
          </template>
          <template #celula-area="{ item }">
            <span class="text-sm text-texto-secundario">{{ item.area?.nome ?? '—' }}</span>
          </template>
          <template #celula-responsavel="{ item }">
            <span class="text-sm text-texto-secundario">{{ item.responsavel?.nome ?? tt.naoAtribuidas }}</span>
          </template>
          <template #celula-prioridade="{ item }">
            <EtiquetaStatus :texto="tt.prioridades[item.prioridade]" :tom="tomPrioridade(item.prioridade)" />
          </template>
          <template #celula-situacao="{ item }">
            <EtiquetaStatus :texto="tt.situacoes[item.situacao]" :tom="tomSituacao(item.situacao)" />
          </template>
          <template #celula-entrega="{ item }">
            <span class="numeros text-sm" :class="item.vencida ? 'font-semibold text-perigo' : 'text-texto-secundario'">
              {{ item.entrega_em ? formatarDataCivil(item.entrega_em) : '—' }}
            </span>
          </template>
        </TabelaDados>
      </template>

      <template v-else>
        <EstadoCarregando v-if="carregandoQuadro" />
        <QuadroKanban v-else :quadro="quadro" :ocupado="movendo" @mover="aoMoverKanban" @abrir="abrirTarefa" />
      </template>
    </div>

    <ModalTarefa
      v-model:aberto="modalTarefaAberto"
      :areas="areas"
      :area-padrao-id="areaFiltroId"
      @salvo="carregarPainel(); lista.carregar(); if (modoVisualizacao === 'kanban') carregarQuadro()"
    />
    <ModalAreaTarefa
      v-model:aberto="modalAreaAberto"
      @salvo="carregarPainel()"
    />
  </LayoutModulo>
</template>
