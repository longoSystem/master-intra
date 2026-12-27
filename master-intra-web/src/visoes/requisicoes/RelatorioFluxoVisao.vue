<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  FormatoExportacao,
  type IndicadoresFluxoDto,
  type LinhaRelatorioFluxoDto,
  type ProdutividadeFluxoDto,
} from '@master-intra/contratos';
import { Download } from 'lucide-vue-next';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { hojeCivilIso } from '@/composables/useReservas';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  exportarFluxo,
  listarRelatorioFluxo,
  obterIndicadoresFluxo,
  obterProdutividadeFluxo,
} from '@/servicos/requisicoes';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const fluxoId = computed(() => Number(route.params['id']));
const aba = ref<'relatorio' | 'indicadores' | 'produtividade'>('relatorio');

const hoje = hojeCivilIso();
const trintaDiasAtras = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
const de = ref<string | null>(trintaDiasAtras);
const ate = ref<string | null>(hoje);

const indicadores = ref<IndicadoresFluxoDto | null>(null);
const produtividade = ref<ProdutividadeFluxoDto>([]);
const carregandoExtra = ref(false);
const erroExtra = ref<string | null>(null);

const lista = useListaPaginada<LinhaRelatorioFluxoDto>((pagina) =>
  listarRelatorioFluxo(fluxoId.value, {
    pagina,
    por_pagina: 20,
    de: de.value ?? trintaDiasAtras,
    ate: ate.value ?? hoje,
  }),
);

const colunasRelatorio: ColunaTabela[] = [
  { chave: 'numero', rotulo: 'Nº' },
  { chave: 'titulo', rotulo: 'Título' },
  { chave: 'solicitante', rotulo: 'Solicitante' },
  { chave: 'status', rotulo: 'Situação' },
  { chave: 'etapa', rotulo: 'Etapa' },
  { chave: 'criado_em', rotulo: 'Abertura' },
];

const colunasProdutividade: ColunaTabela[] = [
  { chave: 'responsavel', rotulo: 'Responsável' },
  { chave: 'aprovadas', rotulo: 'Aprovadas' },
  { chave: 'reprovadas', rotulo: 'Reprovadas' },
  { chave: 'devolvidas', rotulo: 'Devolvidas' },
  { chave: 'encaminhadas', rotulo: 'Encaminhadas' },
  { chave: 'media_horas_decisao', rotulo: 'Média (h)' },
];

async function carregarAba(): Promise<void> {
  if (!de.value || !ate.value) return;
  if (aba.value === 'relatorio') {
    await lista.reiniciar();
    return;
  }
  carregandoExtra.value = true;
  erroExtra.value = null;
  try {
    if (aba.value === 'indicadores') {
      indicadores.value = await obterIndicadoresFluxo(fluxoId.value, { de: de.value, ate: ate.value });
    } else {
      produtividade.value = await obterProdutividadeFluxo(fluxoId.value, { de: de.value, ate: ate.value });
    }
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await router.replace({ name: 'sem-acesso' });
      return;
    }
    erroExtra.value = extrairErro(e).mensagem;
  } finally {
    carregandoExtra.value = false;
  }
}

async function baixarExportacao(formato: FormatoExportacao): Promise<void> {
  if (!de.value || !ate.value) return;
  try {
    const blob = await exportarFluxo(fluxoId.value, { de: de.value, ate: ate.value, formato });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `requisicoes-fluxo-${fluxoId.value}.${formato.toLowerCase()}`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

watch([aba, de, ate], () => {
  void carregarAba();
});

onMounted(() => {
  void carregarAba();
});
</script>

<template>
  <LayoutModulo
    :titulo="tr.relatorio.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: tr.relatorio.titulo },
    ]"
  >
    <template #acoes>
      <BotaoBase variante="secundario" :icone="Download" @click="baixarExportacao(FormatoExportacao.CSV)">
        {{ tr.relatorio.exportarCsv }}
      </BotaoBase>
      <BotaoBase :icone="Download" @click="baixarExportacao(FormatoExportacao.XLSX)">
        {{ tr.relatorio.exportarXlsx }}
      </BotaoBase>
    </template>

    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-borda bg-superficie p-4">
        <AbasSublinhadas
          v-model="aba"
          :rotulo="tr.relatorio.titulo"
          :abas="[
            { valor: 'relatorio', rotulo: tr.relatorio.abas.relatorio },
            { valor: 'indicadores', rotulo: tr.relatorio.abas.indicadores },
            { valor: 'produtividade', rotulo: tr.relatorio.abas.produtividade },
          ]"
        />
        <div class="flex flex-wrap gap-3">
          <CampoDataCivil v-model="de" rotulo="De" />
          <CampoDataCivil v-model="ate" rotulo="Até" />
        </div>
      </div>

      <TabelaDados
        v-if="aba === 'relatorio'"
        :itens="lista.itens.value"
        :colunas="colunasRelatorio"
        :legenda="tr.relatorio.abas.relatorio"
        :paginacao="lista.paginacao.value"
        :carregando="lista.carregando.value"
        :erro="lista.erro.value"
        :texto-vazio="tr.vazio"
        @pagina="lista.irPara($event)"
        @tentar="carregarAba"
      >
        <template #celula-numero="{ item }">
          <RouterLink :to="`/requisicoes/${item.id}`" class="numeros font-semibold text-primaria hover:underline">
            #{{ item.numero }}
          </RouterLink>
        </template>
        <template #celula-titulo="{ item }">
          {{ item.restrito ? tr.relatorio.restrito : (item.titulo ?? '—') }}
        </template>
        <template #celula-solicitante="{ item }">
          {{ item.solicitante?.nome ?? '—' }}
        </template>
        <template #celula-status="{ item }">
          {{ tr.status[item.status] }}
        </template>
        <template #celula-etapa="{ item }">
          {{ item.etapa ?? '—' }}
        </template>
        <template #celula-criado_em="{ item }">
          <span class="numeros text-xs">{{ formatarDataHora(item.criado_em) }}</span>
        </template>
      </TabelaDados>

      <div v-else-if="aba === 'indicadores'">
        <EstadoCarregando v-if="carregandoExtra" :linhas="4" />
        <EstadoErro v-else-if="erroExtra" :mensagem="erroExtra" @tentar="carregarAba" />
        <div v-else-if="indicadores" class="space-y-4">
          <div class="grid gap-4 sm:grid-cols-3">
            <div class="rounded-xl border border-borda bg-superficie p-4">
              <p class="text-sm text-texto-secundario">Total no período</p>
              <p class="numeros mt-1 text-2xl font-bold text-texto">{{ indicadores.total }}</p>
            </div>
            <div class="rounded-xl border border-borda bg-superficie p-4">
              <p class="text-sm text-texto-secundario">Atrasadas</p>
              <p class="numeros mt-1 text-2xl font-bold text-perigo">{{ indicadores.atrasadas }}</p>
            </div>
            <div class="rounded-xl border border-borda bg-superficie p-4">
              <p class="text-sm text-texto-secundario">Média de conclusão</p>
              <p class="numeros mt-1 text-2xl font-bold text-primaria">
                {{ indicadores.media_horas_conclusao !== null ? `${indicadores.media_horas_conclusao.toFixed(1)}h` : '—' }}
              </p>
            </div>
          </div>
          <div class="grid gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-borda bg-superficie p-4">
              <h3 class="text-sm font-semibold text-texto">Por situação</h3>
              <ul class="mt-3 space-y-2 text-sm">
                <li v-for="s in indicadores.por_status" :key="s.status" class="flex justify-between">
                  <span>{{ tr.status[s.status] }}</span>
                  <span class="numeros font-semibold">{{ s.total }}</span>
                </li>
              </ul>
            </div>
            <div class="rounded-xl border border-borda bg-superficie p-4">
              <h3 class="text-sm font-semibold text-texto">Por etapa</h3>
              <ul class="mt-3 space-y-2 text-sm">
                <li v-for="e in indicadores.por_etapa" :key="e.etapa" class="flex justify-between">
                  <span>{{ e.etapa }}</span>
                  <span class="numeros font-semibold">{{ e.total }}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div v-else>
        <EstadoCarregando v-if="carregandoExtra" :linhas="4" />
        <EstadoErro v-else-if="erroExtra" :mensagem="erroExtra" @tentar="carregarAba" />
        <TabelaDados
          v-else
          :itens="produtividade.map((p) => ({ ...p, id: p.responsavel.id }))"
          :colunas="colunasProdutividade"
          :legenda="tr.relatorio.abas.produtividade"
          @tentar="carregarAba"
        >
          <template #celula-responsavel="{ item }">
            <span class="font-medium text-texto">{{ item.responsavel.nome }}</span>
          </template>
          <template #celula-media_horas_decisao="{ item }">
            <span class="numeros">{{ item.media_horas_decisao.toFixed(1) }}h</span>
          </template>
        </TabelaDados>
      </div>
    </div>
  </LayoutModulo>
</template>
