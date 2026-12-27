<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { Calendar, Plus, Trash2 } from 'lucide-vue-next';
import type { FeriadoDto, RelatorioAgendaDto, SituacaoSincronizacaoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  excluirFeriado,
  listarCadastroFeriados,
  relatorioAgenda,
  salvarFeriado,
  situacaoSincronizacao,
} from '@/servicos/agenda';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil } from '@/utils/formatacao';

const t = useMensagens();
const ta = t.agenda;
const auth = useAuthStore();
const toast = useToastStore();

const podeGerirFeriados = auth.pode('AGE', 'GERENCIAR') || auth.pode('ADM', 'GERENCIAR');
const relatorio = ref<RelatorioAgendaDto | null>(null);
const sincronizacao = shallowRef<SituacaoSincronizacaoDto>([]);
const feriados = shallowRef<readonly FeriadoDto[]>([]);

const nomeFeriado = ref('');
const dataFeriado = ref<string | null>(null);
const recorrenteAnual = ref(true);

async function carregar(): Promise<void> {
  const agora = new Date();
  const inicio = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
  const fim = new Date(agora.getFullYear(), agora.getMonth() + 1, 1).toISOString();
  const [rel, sinc, fers] = await Promise.all([
    relatorioAgenda({ de: inicio, ate: fim }).catch(() => null),
    situacaoSincronizacao().catch(() => []),
    listarCadastroFeriados().catch(() => []),
  ]);
  relatorio.value = rel;
  sincronizacao.value = sinc;
  feriados.value = fers;
}

onMounted(() => void carregar());

async function adicionarFeriado(): Promise<void> {
  if (!dataFeriado.value) return;
  try {
    await salvarFeriado(null, {
      nome: nomeFeriado.value.trim(),
      data: dataFeriado.value,
      recorrente_anual: recorrenteAnual.value,
      unidade_id: null,
    });
    nomeFeriado.value = '';
    dataFeriado.value = null;
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="ta.configuracoes.titulo"
    :migalhas="[{ rotulo: ta.titulo, para: '/agenda' }, { rotulo: ta.configuracoes.titulo }]"
  >
    <div class="space-y-6">
      <section v-if="relatorio" class="superficie p-5">
        <h2 class="text-base font-semibold text-texto">{{ ta.configuracoes.relatorio }}</h2>
        <div class="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ ta.configuracoes.totalOcorrencias }}</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ relatorio.total_ocorrencias }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ ta.configuracoes.minutosOcupados }}</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ relatorio.minutos_ocupados }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ ta.configuracoes.comoOrganizador }}</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ relatorio.como_organizador }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ ta.configuracoes.comoConvidado }}</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ relatorio.como_convidado }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ ta.configuracoes.convitesPendentes }}</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ relatorio.convites_pendentes }}</p>
          </div>
        </div>
      </section>

      <section class="superficie p-5">
        <h2 class="text-base font-semibold text-texto">{{ ta.sincronizacaoTitulo }}</h2>
        <div class="mt-3 flex flex-wrap gap-3">
          <div v-for="s in sincronizacao" :key="s.provedor" class="flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm">
            <Calendar class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
            <span class="font-medium">{{ s.provedor }}</span>
            <EtiquetaStatus :texto="s.disponivel ? ta.disponivel : ta.indisponivel" :tom="s.disponivel ? 'sucesso' : 'neutro'" />
          </div>
        </div>
      </section>

      <section class="superficie space-y-4 p-5">
        <h2 class="text-base font-semibold text-texto">{{ ta.configuracoes.feriados }}</h2>
        <form v-if="podeGerirFeriados" class="flex flex-wrap items-end gap-3" @submit.prevent="adicionarFeriado">
          <div class="min-w-[200px] flex-1"><CampoTexto v-model="nomeFeriado" :rotulo="ta.configuracoes.nomeFeriado" obrigatorio /></div>
          <div class="w-44"><CampoDataCivil v-model="dataFeriado" :rotulo="ta.configuracoes.dataFeriado" obrigatorio /></div>
          <div class="pb-2"><CaixaSelecao v-model="recorrenteAnual" :rotulo="ta.configuracoes.recorrenteAnual" /></div>
          <BotaoBase tipo="submit" :icone="Plus">{{ ta.configuracoes.novoFeriado }}</BotaoBase>
        </form>
        <ul class="divide-y divide-borda">
          <li v-for="f in feriados" :key="f.id" class="flex items-center justify-between py-2 text-sm">
            <div>
              <span class="font-medium text-texto">{{ f.nome }}</span>
              <span class="numeros ml-2 text-xs text-texto-apagado">{{ formatarDataCivil(f.data) }}</span>
            </div>
            <button
              v-if="podeGerirFeriados"
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-perigo"
              :aria-label="t.comum.excluir"
              @click="excluirFeriado(f.id).then(() => carregar())"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </LayoutModulo>
</template>
