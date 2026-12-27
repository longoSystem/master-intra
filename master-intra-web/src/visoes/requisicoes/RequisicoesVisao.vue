<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  Plus,
  Send,
  Tag,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-vue-next';
import {
  CaixaRequisicao,
  SituacaoListaRequisicao,
  StatusRequisicao,
  type CaixasRequisicaoDto,
  type EtiquetaRequisicaoDto,
  type IndicadoresRequisicoesDto,
  type MeuFluxoDto,
  type RequisicaoResumoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import {
  excluirEtiquetaRequisicao,
  listarEtiquetasRequisicao,
  listarMeusFluxos,
  listarRequisicoes,
  obterCaixasRequisicao,
  obterIndicadoresRequisicoes,
  salvarEtiquetaRequisicao,
} from '@/servicos/requisicoes';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarContador, formatarDataHora } from '@/utils/formatacao';

const router = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const caixaAtual = ref<CaixaRequisicao>(CaixaRequisicao.ENTRADA);
const situacaoAtual = ref<SituacaoListaRequisicao>(SituacaoListaRequisicao.EM_ANDAMENTO);
const fluxoFiltroId = ref<number | undefined>(undefined);
const etiquetaFiltroId = ref<number | undefined>(undefined);
const busca = ref('');

const caixas = ref<CaixasRequisicaoDto | null>(null);
const meusFluxos = ref<MeuFluxoDto[]>([]);
const indicadores = ref<IndicadoresRequisicoesDto | null>(null);
const etiquetas = ref<EtiquetaRequisicaoDto[]>([]);

const modalEtiquetas = ref(false);
const nomeEtiqueta = ref('');
const corEtiqueta = ref('#4338CA');
const salvandoEtiqueta = ref(false);

const lista = useListaPaginada<RequisicaoResumoDto>((pagina) =>
  listarRequisicoes({
    pagina,
    por_pagina: 15,
    caixa: caixaAtual.value,
    situacao: situacaoAtual.value,
    fluxo_id: fluxoFiltroId.value,
    etiqueta_id: etiquetaFiltroId.value,
    busca: busca.value.trim() || undefined,
  }),
);

const colunas: ColunaTabela[] = [
  { chave: 'numero', rotulo: 'Nº' },
  { chave: 'titulo', rotulo: 'Título' },
  { chave: 'fluxo', rotulo: 'Fluxo' },
  { chave: 'etapa', rotulo: 'Etapa / Progresso' },
  { chave: 'status', rotulo: 'Situação' },
  { chave: 'prazo', rotulo: 'Prazo' },
];

const opcoesSituacao = computed(() => [
  { valor: SituacaoListaRequisicao.EM_ANDAMENTO, rotulo: tr.situacoesLista.EM_ANDAMENTO },
  { valor: SituacaoListaRequisicao.ARQUIVADOS, rotulo: tr.situacoesLista.ARQUIVADOS },
  { valor: SituacaoListaRequisicao.TODOS, rotulo: tr.situacoesLista.TODOS },
]);

const maximoPorFluxo = computed(() => {
  const listaFluxos = indicadores.value?.por_fluxo ?? [];
  return Math.max(1, ...listaFluxos.map((f) => f.total));
});

const itensCaixa = computed(() => [
  { valor: CaixaRequisicao.ENTRADA, rotulo: tr.caixas.ENTRADA, icone: Inbox, total: caixas.value?.entrada ?? 0 },
  { valor: CaixaRequisicao.SAIDA, rotulo: tr.caixas.SAIDA, icone: Send, total: caixas.value?.saida ?? 0 },
  { valor: CaixaRequisicao.PENDENTES, rotulo: tr.caixas.PENDENTES, icone: Clock, total: caixas.value?.pendentes ?? 0 },
  { valor: CaixaRequisicao.TODAS, rotulo: tr.caixas.TODAS, icone: Layers, total: caixas.value?.todas ?? 0 },
]);

function tomStatus(status: StatusRequisicao): TomStatus {
  if (status === StatusRequisicao.CONCLUIDA) return 'sucesso';
  if (status === StatusRequisicao.REPROVADA || status === StatusRequisicao.CANCELADA) return 'perigo';
  if (status === StatusRequisicao.DEVOLVIDA) return 'alerta';
  if (status === StatusRequisicao.EM_ANDAMENTO) return 'info';
  return 'neutro';
}

async function carregarPainel(): Promise<void> {
  try {
    const [c, mf, ind, etq] = await Promise.all([
      obterCaixasRequisicao(),
      listarMeusFluxos(),
      obterIndicadoresRequisicoes(),
      listarEtiquetasRequisicao(),
    ]);
    caixas.value = c;
    meusFluxos.value = mf;
    indicadores.value = ind;
    etiquetas.value = etq;
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

watch([caixaAtual, situacaoAtual, fluxoFiltroId, etiquetaFiltroId], () => {
  void lista.reiniciar();
});

onMounted(() => {
  void carregarPainel();
  void lista.carregar();
});

async function criarEtiqueta(): Promise<void> {
  if (!nomeEtiqueta.value.trim()) return;
  salvandoEtiqueta.value = true;
  try {
    await salvarEtiquetaRequisicao(null, { nome: nomeEtiqueta.value.trim(), cor: corEtiqueta.value });
    nomeEtiqueta.value = '';
    etiquetas.value = await listarEtiquetasRequisicao();
    toast.mostrar('Etiqueta criada.', 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvandoEtiqueta.value = false;
  }
}

async function removerEtiqueta(id: number): Promise<void> {
  try {
    await excluirEtiquetaRequisicao(id);
    if (etiquetaFiltroId.value === id) etiquetaFiltroId.value = undefined;
    etiquetas.value = await listarEtiquetasRequisicao();
    await lista.carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="tr.titulo"
    :subtitulo="tr.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: tr.titulo }]"
    :pode-adicionar="auth.pode('REQ', 'CRIAR')"
    :rotulo-adicionar="tr.nova"
    :rota-configuracoes="auth.pode('REQ', 'CRIAR') ? '/requisicoes/configuracoes' : null"
    @adicionar="router.push('/requisicoes/nova')"
  >
    <template #acoes>
      <BotaoBase variante="secundario" :icone="UserCheck" @click="router.push('/requisicoes/delegacoes')">
        {{ tr.delegacoes }}
      </BotaoBase>
      <BotaoBase variante="secundario" :icone="Tag" @click="modalEtiquetas = true">
        {{ tr.etiquetas.titulo }}
      </BotaoBase>
    </template>

    <template #menu>
      <div class="space-y-5">
        <ul class="space-y-1">
          <li v-for="c in itensCaixa" :key="c.valor">
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors"
              :class="caixaAtual === c.valor && !fluxoFiltroId ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="fluxoFiltroId = undefined; caixaAtual = c.valor"
            >
              <span class="flex items-center gap-2.5">
                <component :is="c.icone" class="h-4 w-4 shrink-0" aria-hidden="true" />
                {{ c.rotulo }}
              </span>
              <span v-if="c.valor === CaixaRequisicao.PENDENTES && c.total > 0" class="numeros rounded-full bg-primaria px-2 py-0.5 text-xs font-semibold text-white">
                {{ formatarContador(c.total) }}
              </span>
              <span v-else class="numeros text-xs text-texto-apagado">{{ c.total }}</span>
            </button>
          </li>
        </ul>

        <section v-if="meusFluxos.length" class="border-t border-borda pt-4">
          <h2 class="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-texto-apagado">{{ tr.meusFluxos }}</h2>
          <ul class="space-y-1">
            <li v-for="mf in meusFluxos" :key="mf.id" class="flex items-center justify-between gap-1">
              <button
                type="button"
                class="flex min-h-[40px] flex-1 items-center justify-between rounded-lg px-3 text-left text-sm transition-colors"
                :class="fluxoFiltroId === mf.id ? 'bg-primaria-suave font-semibold text-primaria' : 'text-texto-secundario hover:bg-canvas'"
                @click="fluxoFiltroId = fluxoFiltroId === mf.id ? undefined : mf.id"
              >
                <span class="truncate">{{ mf.nome }}</span>
                <span class="numeros text-xs text-texto-apagado">{{ mf.em_andamento }}</span>
              </button>
              <RouterLink
                v-if="mf.gestor || auth.pode('REQ', 'GERENCIAR')"
                :to="`/requisicoes/fluxos/${mf.id}`"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-primaria"
                :title="tr.relatorio.titulo"
                :aria-label="`${tr.relatorio.titulo}: ${mf.nome}`"
              >
                <BarChart3 class="h-4 w-4" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
        </section>

        <section v-if="etiquetas.length" class="border-t border-borda pt-4">
          <h2 class="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-texto-apagado">{{ tr.etiquetas.titulo }}</h2>
          <ul class="space-y-1">
            <li v-for="etq in etiquetas" :key="etq.id">
              <button
                type="button"
                class="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors"
                :class="etiquetaFiltroId === etq.id ? 'bg-primaria-suave font-semibold text-primaria' : 'text-texto-secundario hover:bg-canvas'"
                @click="etiquetaFiltroId = etiquetaFiltroId === etq.id ? undefined : etq.id"
              >
                <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: etq.cor }" aria-hidden="true" />
                <span class="truncate">{{ etq.nome }}</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>

    <div class="space-y-5">
      <div v-if="indicadores && caixaAtual === CaixaRequisicao.ENTRADA && !fluxoFiltroId" class="grid gap-4 lg:grid-cols-4">
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-sm font-medium text-texto-secundario">{{ tr.indicadores.atribuidasAMim }}</p>
          <p class="numeros mt-1 text-2xl font-bold text-texto">{{ indicadores.atribuidas_a_mim }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-sm font-medium text-texto-secundario">{{ tr.indicadores.pendentes }}</p>
          <p class="numeros mt-1 text-2xl font-bold text-alerta">{{ indicadores.pendentes }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-sm font-medium text-texto-secundario">{{ tr.indicadores.todas }}</p>
          <p class="numeros mt-1 text-2xl font-bold text-primaria">{{ indicadores.todas }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4 lg:col-span-1">
          <p class="text-sm font-medium text-texto-secundario">{{ tr.indicadores.porFluxo }}</p>
          <div class="mt-2 space-y-1.5">
            <div v-for="item in indicadores.por_fluxo.slice(0, 3)" :key="item.fluxo.id" class="space-y-0.5">
              <div class="flex justify-between text-xs text-texto-secundario">
                <span class="truncate">{{ item.fluxo.nome }}</span>
                <span class="numeros font-semibold">{{ item.total }}</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                <div class="h-full rounded-full bg-primaria" :style="{ width: `${Math.round((item.total / maximoPorFluxo) * 100)}%` }" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4">
        <ControleSegmentado v-model="situacaoAtual" :opcoes="opcoesSituacao" :rotulo="tr.situacoesLista.EM_ANDAMENTO" />
        <form class="flex flex-1 items-center justify-end gap-2 sm:max-w-xs" @submit.prevent="lista.reiniciar()">
          <input
            v-model="busca"
            type="search"
            class="entrada-base min-h-[40px]"
            :placeholder="t.comum.buscar"
            :aria-label="t.comum.buscar"
          />
          <BotaoBase tipo="submit" variante="secundario">{{ t.comum.buscar }}</BotaoBase>
        </form>
      </div>

      <TabelaDados
        :itens="lista.itens.value"
        :colunas="colunas"
        :legenda="tr.titulo"
        :paginacao="lista.paginacao.value"
        :carregando="lista.carregando.value"
        :erro="lista.erro.value"
        :texto-vazio="tr.vazio"
        @pagina="lista.irPara($event)"
        @tentar="lista.carregar()"
      >
        <template #celula-numero="{ item }">
          <RouterLink :to="`/requisicoes/${item.id}`" class="numeros font-semibold text-primaria hover:underline">
            #{{ item.numero }}
          </RouterLink>
        </template>

        <template #celula-titulo="{ item }">
          <div class="space-y-1">
            <RouterLink :to="`/requisicoes/${item.id}`" class="font-medium text-texto hover:text-primaria hover:underline">
              {{ item.titulo }}
            </RouterLink>
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                v-for="etq in item.etiquetas"
                :key="etq.id"
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-white"
                :style="{ backgroundColor: etq.cor }"
              >
                {{ etq.nome }}
              </span>
              <span
                v-if="item.dias_sem_atualizacao !== null && item.dias_sem_atualizacao >= 3"
                class="inline-flex items-center gap-1 text-xs font-medium text-alerta"
              >
                <AlertTriangle class="h-3.5 w-3.5" aria-hidden="true" />
                {{ tr.detalhe.semAtualizacao(item.dias_sem_atualizacao) }}
              </span>
            </div>
          </div>
        </template>

        <template #celula-fluxo="{ item }">
          <span class="text-sm text-texto-secundario">{{ item.fluxo.nome }}</span>
        </template>

        <template #celula-etapa="{ item }">
          <div class="space-y-1">
            <p class="text-xs font-medium text-texto">{{ item.etapa?.nome ?? '—' }}</p>
            <div class="flex items-center gap-1" :aria-label="tr.detalhe.progresso">
              <span v-for="passo in item.progresso" :key="passo.id" :title="`${passo.nome}: ${passo.situacao}`">
                <CheckCircle2 v-if="passo.situacao === 'CONCLUIDA'" class="h-3.5 w-3.5 text-sucesso" aria-hidden="true" />
                <XCircle v-else-if="passo.situacao === 'REPROVADA'" class="h-3.5 w-3.5 text-perigo" aria-hidden="true" />
                <Clock v-else-if="passo.situacao === 'ATUAL'" class="h-3.5 w-3.5 text-primaria" aria-hidden="true" />
                <span v-else class="inline-block h-2.5 w-2.5 rounded-full border border-borda bg-canvas" aria-hidden="true" />
              </span>
            </div>
          </div>
        </template>

        <template #celula-status="{ item }">
          <EtiquetaStatus :texto="tr.status[item.status]" :tom="tomStatus(item.status)" />
        </template>

        <template #celula-prazo="{ item }">
          <span v-if="item.prazo_em" class="numeros text-xs" :class="item.atrasada ? 'font-semibold text-perigo' : 'text-texto-secundario'">
            {{ formatarDataHora(item.prazo_em) }}
          </span>
          <span v-else class="text-xs text-texto-apagado">—</span>
        </template>
      </TabelaDados>
    </div>

    <ModalBase :aberto="modalEtiquetas" :titulo="tr.etiquetas.titulo" @fechar="modalEtiquetas = false">
      <div class="space-y-4">
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="criarEtiqueta">
          <div class="flex-1">
            <CampoTexto v-model="nomeEtiqueta" :rotulo="tr.etiquetas.nome" obrigatorio />
          </div>
          <div>
            <label class="rotulo-campo">{{ tr.etiquetas.cor }}</label>
            <input v-model="corEtiqueta" type="color" class="h-11 w-14 cursor-pointer rounded-lg border border-borda bg-superficie p-1" />
          </div>
          <BotaoBase tipo="submit" :icone="Plus" :carregando="salvandoEtiqueta">{{ tr.etiquetas.nova }}</BotaoBase>
        </form>
        <ul v-if="etiquetas.length" class="divide-y divide-borda rounded-lg border border-borda">
          <li v-for="etq in etiquetas" :key="etq.id" class="flex items-center justify-between px-3 py-2.5">
            <span class="flex items-center gap-2 text-sm font-medium text-texto">
              <span class="h-3 w-3 rounded-full" :style="{ backgroundColor: etq.cor }" aria-hidden="true" />
              {{ etq.nome }}
            </span>
            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-lg text-texto-apagado hover:bg-perigo-suave hover:text-perigo"
              :aria-label="`${t.comum.excluir} ${etq.nome}`"
              @click="removerEtiqueta(etq.id)"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <p v-else class="text-sm text-texto-secundario">{{ tr.etiquetas.vazio }}</p>
      </div>
    </ModalBase>
  </LayoutModulo>
</template>
