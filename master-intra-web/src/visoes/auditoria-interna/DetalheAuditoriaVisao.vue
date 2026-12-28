<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { StatusAuditoriaInterna, StatusNaoConformidade, type RespostaAuditoriaEntrada } from '@master-intra/contratos';
import { CheckCircle2, Plus } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { calcularNotaChecklist, useAuditoriaInterna } from '@/composables/useAuditoriaInterna';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil } from '@/utils/formatacao';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

const route = useRoute();
const t = useMensagens();
const toast = useToastStore();

const {
  modelos,
  auditoriaAtual,
  naoConformidades,
  acoesPorNc,
  relatorio,
  carregando,
  erro,
  naoEncontrado,
  carregarDetalhe,
  executar,
  abrirNaoConformidade,
  carregarAcoes,
  adicionarAcao,
  concluirAcao,
  verificarEficacia,
} = useAuditoriaInterna();

const auditoriaId = computed(() => Number(route.params['id']));
const modeloDaAuditoria = computed(
  () => modelos.value.find((m) => m.id === auditoriaAtual.value?.modelo_id) ?? null,
);

const respostas = ref<RespostaAuditoriaEntrada[]>([]);
const notaPrevista = computed(() => calcularNotaChecklist(modeloDaAuditoria.value, respostas.value));

const ncDescricao = ref('');
const ncResponsavelId = ref(1);
const ncPrazo = ref('2026-12-31');

const acaoDescricaoPorNc = ref<Record<number, string>>({});
const evidenciaPorAcao = ref<Record<number, string>>({});

watch(modeloDaAuditoria, (modelo) => {
  if (!modelo) return;
  respostas.value = modelo.perguntas.map((p) => ({
    pergunta_id: p.id,
    conforme: true,
    evidencia: null,
    observacao: null,
  }));
});

async function finalizarExecucao(): Promise<void> {
  if (!auditoriaAtual.value || respostas.value.length === 0) return;
  try {
    await executar(auditoriaAtual.value.id, { respostas: respostas.value });
    toast.sucesso('Auditoria executada e nota calculada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function registrarNc(): Promise<void> {
  if (!auditoriaAtual.value || !ncDescricao.value.trim()) return;
  try {
    await abrirNaoConformidade(auditoriaAtual.value.id, {
      descricao: ncDescricao.value.trim(),
      responsavel_id: ncResponsavelId.value,
      prazo: ncPrazo.value,
    });
    ncDescricao.value = '';
    toast.sucesso('Não conformidade registrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function criarAcaoParaNc(ncId: number): Promise<void> {
  const desc = acaoDescricaoPorNc.value[ncId]?.trim();
  if (!desc) return;
  try {
    await adicionarAcao(ncId, {
      descricao: desc,
      responsavel_id: ncResponsavelId.value,
      prazo: ncPrazo.value,
    });
    acaoDescricaoPorNc.value = { ...acaoDescricaoPorNc.value, [ncId]: '' };
    toast.sucesso('Ação corretiva adicionada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function concluir(ncId: number, acaoId: number): Promise<void> {
  const ev = evidenciaPorAcao.value[acaoId]?.trim();
  if (!ev) return;
  try {
    await concluirAcao(ncId, acaoId, ev);
    toast.sucesso('Ação concluída.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function avaliarEficacia(ncId: number, eficaz: boolean): Promise<void> {
  try {
    await verificarEficacia(ncId, eficaz);
    toast.sucesso(eficaz ? 'Não conformidade encerrada.' : 'Não conformidade retornada para tratamento.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(async () => {
  if (!Number.isFinite(auditoriaId.value) || auditoriaId.value <= 0) {
    naoEncontrado.value = true;
    return;
  }
  await carregarDetalhe(auditoriaId.value);
  for (const nc of naoConformidades.value) {
    await carregarAcoes(nc.id);
  }
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="auditoriaAtual?.titulo ?? t.auditoriaInterna.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.auditoriaInterna.titulo, para: '/auditoria' },
      { rotulo: auditoriaAtual?.titulo ?? '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarDetalhe(auditoriaId)" />

    <div v-else-if="auditoriaAtual" class="space-y-6">
      <section class="rounded-xl border border-borda bg-superficie p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm font-semibold text-texto">{{ auditoriaAtual.departamento_nome }}</p>
          <p class="text-xs text-texto-secundario">
            Auditor: {{ auditoriaAtual.auditor_nome }} · Data prevista: {{ formatarDataCivil(auditoriaAtual.data_prevista) }}
          </p>
        </div>
        <div class="flex items-center gap-3">
          <span v-if="auditoriaAtual.nota_final !== null" class="text-xl font-bold tabular-nums text-primaria">
            {{ auditoriaAtual.nota_final }}%
          </span>
          <EtiquetaStatus :texto="auditoriaAtual.status" tom="info" />
        </div>
      </section>

      <section
        v-if="auditoriaAtual.status !== StatusAuditoriaInterna.CONCLUIDA && modeloDaAuditoria"
        class="rounded-xl border border-borda bg-superficie p-5 space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-base font-bold text-texto">{{ t.auditoriaInterna.checklist.executar }}</h2>
          <span class="text-sm font-bold tabular-nums text-primaria">{{ t.auditoriaInterna.checklist.notaPrevista(notaPrevista) }}</span>
        </div>

        <div
          v-for="(perg, idx) in modeloDaAuditoria.perguntas"
          :key="perg.id"
          class="space-y-2 rounded-lg border border-borda bg-canvas p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-texto">{{ perg.texto }}</p>
            <span class="text-xs tabular-nums text-texto-apagado">Peso {{ perg.peso }}</span>
          </div>
          <CaixaSelecao
            v-if="respostas[idx]"
            v-model="respostas[idx].conforme"
            :rotulo="respostas[idx].conforme ? t.auditoriaInterna.checklist.conforme : t.auditoriaInterna.checklist.naoConforme"
          />
          <CampoTexto
            v-if="respostas[idx]"
            :model-value="respostas[idx].evidencia ?? ''"
            :rotulo="t.auditoriaInterna.checklist.evidencia"
            @update:model-value="respostas[idx].evidencia = $event || null"
          />
        </div>

        <BotaoBase :icone="CheckCircle2" @click="finalizarExecucao">{{ t.auditoriaInterna.checklist.finalizar }}</BotaoBase>
      </section>

      <section class="rounded-xl border border-borda bg-superficie p-5 space-y-4">
        <h2 class="text-base font-bold text-texto">{{ t.auditoriaInterna.naoConformidades.titulo }}</h2>
        <form class="grid gap-3 rounded-lg bg-canvas p-4 sm:grid-cols-3" @submit.prevent="registrarNc">
          <CampoAreaTexto v-model="ncDescricao" :rotulo="t.auditoriaInterna.naoConformidades.descricao" obrigatorio :linhas="2" class="sm:col-span-3" />
          <CampoNumero v-model="ncResponsavelId" rotulo="ID do responsável" :min="1" />
          <CampoDataCivil v-model="ncPrazo" :rotulo="t.auditoriaInterna.naoConformidades.prazo" obrigatorio />
          <div class="flex items-end">
            <BotaoBase type="submit" :icone="Plus">{{ t.auditoriaInterna.naoConformidades.nova }}</BotaoBase>
          </div>
        </form>

        <ul class="space-y-3">
          <li v-for="nc in naoConformidades" :key="nc.id" class="rounded-xl border border-borda p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-texto">{{ nc.descricao }}</p>
              <EtiquetaStatus
                :texto="nc.status"
                :tom="nc.status === StatusNaoConformidade.ENCERRADA ? 'sucesso' : 'alerta'"
              />
            </div>

            <ul v-if="(acoesPorNc[nc.id]?.length ?? 0) > 0" class="space-y-2">
              <li v-for="ac in acoesPorNc[nc.id]" :key="ac.id" class="rounded-lg bg-canvas p-3 text-sm space-y-2">
                <p class="font-medium text-texto">{{ ac.descricao }}</p>
                <p v-if="ac.concluida_em" class="text-xs text-sucesso">Concluída — Evidência: {{ ac.evidencia }}</p>
                <div v-else class="flex gap-2">
                  <CampoTexto
                    :model-value="evidenciaPorAcao[ac.id] ?? ''"
                    rotulo="Evidência de conclusão"
                    class="flex-1"
                    @update:model-value="evidenciaPorAcao = { ...evidenciaPorAcao, [ac.id]: $event }"
                  />
                  <div class="flex items-end">
                    <BotaoBase tamanho="sm" @click="concluir(nc.id, ac.id)">{{ t.auditoriaInterna.naoConformidades.concluirAcao }}</BotaoBase>
                  </div>
                </div>
              </li>
            </ul>

            <div class="flex gap-2">
              <CampoTexto
                :model-value="acaoDescricaoPorNc[nc.id] ?? ''"
                :rotulo="t.auditoriaInterna.naoConformidades.novaAcao"
                class="flex-1"
                @update:model-value="acaoDescricaoPorNc = { ...acaoDescricaoPorNc, [nc.id]: $event }"
              />
              <div class="flex items-end">
                <BotaoBase tamanho="sm" variante="secundario" @click="criarAcaoParaNc(nc.id)">{{ t.comum.adicionar }}</BotaoBase>
              </div>
            </div>

            <div v-if="nc.status === StatusNaoConformidade.AGUARDANDO_VERIFICACAO" class="flex gap-2 pt-2 border-t border-borda">
              <BotaoBase tamanho="sm" @click="avaliarEficacia(nc.id, true)">{{ t.auditoriaInterna.naoConformidades.eficaz }}</BotaoBase>
              <BotaoBase tamanho="sm" variante="perigo" @click="avaliarEficacia(nc.id, false)">
                {{ t.auditoriaInterna.naoConformidades.ineficaz }}
              </BotaoBase>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="relatorio" class="rounded-xl border border-borda bg-superficie p-5 space-y-3">
        <h2 class="text-base font-bold text-texto">{{ t.auditoriaInterna.relatorio.titulo }}</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">Conformes</p>
            <p class="text-lg font-bold tabular-nums text-sucesso">{{ relatorio.conformes }}/{{ relatorio.total_perguntas }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">NCs abertas</p>
            <p class="text-lg font-bold tabular-nums text-alerta">{{ relatorio.nao_conformidades_abertas }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">NCs encerradas</p>
            <p class="text-lg font-bold tabular-nums text-texto">{{ relatorio.nao_conformidades_encerradas }}</p>
          </div>
        </div>
        <div v-if="relatorio.historico_departamento.length">
          <h3 class="text-xs font-semibold text-texto-secundario">{{ t.auditoriaInterna.relatorio.historico }}</h3>
          <ul class="mt-2 space-y-1 text-xs text-texto-secundario">
            <li v-for="h in relatorio.historico_departamento" :key="h.auditoria_id" class="flex justify-between">
              <span>{{ h.titulo }}</span>
              <span class="font-bold tabular-nums">{{ h.nota_final !== null ? `${h.nota_final}%` : '-' }}</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </LayoutModulo>
</template>
