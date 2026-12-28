<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ModuloCodigo } from '@master-intra/contratos';
import { ArrowLeft, ArrowRight, MessageSquarePlus, UserPlus } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useQuadroRecrutamento } from '@/composables/useQuadroRecrutamento';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

const route = useRoute();
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  vagaAtual,
  quadro,
  indicacoes,
  avaliacoesPorCandidatura,
  carregando,
  erro,
  naoEncontrado,
  carregarDetalheVaga,
  candidatar,
  moverParaEtapa,
  moverCandidaturaPorTeclado,
  carregarIndicacoes,
  indicarPessoa,
  carregarAvaliacoes,
  avaliar,
} = useQuadroRecrutamento();

const vagaId = computed(() => Number(route.params['id']));
const podeVerQuadro = computed(() => auth.pode(ModuloCodigo.REC, 'VISUALIZAR'));
const podeMover = computed(() => auth.pode(ModuloCodigo.REC, 'GERENCIAR'));

const modalIndicarAberto = ref(false);
const indNome = ref('');
const indEmail = ref('');
const indObs = ref('');

const modalAvaliarAberto = ref(false);
const candAvaliarId = ref<number | null>(null);
const avNota = ref(5);
const avComentario = ref('');
const avRecomendacao = ref('');

async function candidatarSe(): Promise<void> {
  try {
    await candidatar(vagaId.value);
    toast.sucesso(t.recrutamento.vaga.jaCandidatado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function enviarIndicacao(): Promise<void> {
  if (!indNome.value.trim() || !indEmail.value.trim()) return;
  try {
    await indicarPessoa(vagaId.value, {
      nome_indicado: indNome.value.trim(),
      email_indicado: indEmail.value.trim(),
      observacoes: indObs.value.trim() || null,
    });
    modalIndicarAberto.value = false;
    indNome.value = '';
    indEmail.value = '';
    indObs.value = '';
    toast.sucesso('Indicação registrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function abrirAvaliacao(candidaturaId: number): Promise<void> {
  candAvaliarId.value = candidaturaId;
  await carregarAvaliacoes(candidaturaId);
  modalAvaliarAberto.value = true;
}

async function salvarAvaliacao(): Promise<void> {
  if (!candAvaliarId.value) return;
  try {
    await avaliar(candAvaliarId.value, {
      nota: avNota.value,
      comentario: avComentario.value.trim() || null,
      recomendacao: avRecomendacao.value.trim() || null,
    });
    avComentario.value = '';
    avRecomendacao.value = '';
    toast.sucesso('Avaliação registrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoTeclarCard(evento: KeyboardEvent, candidaturaId: number): Promise<void> {
  if (!podeMover.value) return;
  if (evento.key === 'ArrowRight') {
    evento.preventDefault();
    await moverCandidaturaPorTeclado(candidaturaId, 'proxima');
  } else if (evento.key === 'ArrowLeft') {
    evento.preventDefault();
    await moverCandidaturaPorTeclado(candidaturaId, 'anterior');
  }
}

onMounted(async () => {
  if (!Number.isFinite(vagaId.value) || vagaId.value <= 0) {
    naoEncontrado.value = true;
    return;
  }
  await carregarDetalheVaga(vagaId.value, podeVerQuadro.value);
  if (podeMover.value) await carregarIndicacoes(vagaId.value);
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="vagaAtual?.titulo ?? t.recrutamento.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.recrutamento.titulo, para: '/recrutamento' },
      { rotulo: vagaAtual?.titulo ?? '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarDetalheVaga(vagaId, podeVerQuadro)" />

    <div v-else-if="vagaAtual" class="space-y-6">
      <section class="rounded-xl border border-borda bg-superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <EtiquetaStatus :texto="vagaAtual.status" tom="info" />
          <div class="flex flex-wrap gap-2">
            <BotaoBase variante="secundario" :icone="UserPlus" @click="modalIndicarAberto = true">
              {{ t.recrutamento.vaga.indicar }}
            </BotaoBase>
            <BotaoBase v-if="vagaAtual.status === 'ABERTA'" @click="candidatarSe">
              {{ t.recrutamento.vaga.candidatar }}
            </BotaoBase>
          </div>
        </div>
        <p class="mt-3 whitespace-pre-line text-sm text-texto">{{ vagaAtual.descricao_html }}</p>
        <p v-if="vagaAtual.requisitos_html" class="mt-3 whitespace-pre-line text-sm text-texto-secundario">
          {{ vagaAtual.requisitos_html }}
        </p>
        <p class="mt-3 text-xs text-texto-apagado">{{ t.recrutamento.vaga.avisoSigilo }}</p>
      </section>

      <section v-if="quadro" class="space-y-3">
        <div>
          <h2 class="text-lg font-bold text-texto">{{ t.recrutamento.quadro.titulo }}</h2>
          <p class="text-xs text-texto-secundario">{{ t.recrutamento.quadro.instrucaoTeclado }}</p>
        </div>

        <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div
            v-for="(col, colIdx) in quadro.colunas"
            :key="col.etapa.id"
            class="flex flex-col gap-2 rounded-xl border border-borda bg-canvas p-3"
          >
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-texto">{{ col.etapa.nome }}</h3>
              <span class="text-xs font-semibold tabular-nums text-texto-apagado">{{ col.candidaturas.length }}</span>
            </div>

            <p v-if="col.candidaturas.length === 0" class="py-4 text-center text-xs text-texto-apagado">
              {{ t.recrutamento.quadro.vazioColuna }}
            </p>

            <article
              v-for="cand in col.candidaturas"
              :key="cand.id"
              tabindex="0"
              :aria-label="`${cand.nome_candidato} — ${col.etapa.nome}`"
              class="rounded-lg border border-borda bg-superficie p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
              @keydown="aoTeclarCard($event, cand.id)"
            >
              <p class="text-sm font-semibold text-texto">{{ cand.nome_candidato }}</p>
              <p class="text-xs text-texto-apagado">{{ cand.interna ? 'Interno' : 'Externo' }}</p>

              <div class="mt-2 flex flex-wrap items-center gap-1">
                <BotaoBase
                  v-if="podeMover && colIdx > 0"
                  tamanho="sm"
                  variante="fantasma"
                  :icone="ArrowLeft"
                  :aria-label="`${t.recrutamento.quadro.moverAnterior}: ${cand.nome_candidato}`"
                  @click="moverCandidaturaPorTeclado(cand.id, 'anterior')"
                />
                <BotaoBase
                  v-if="podeMover && colIdx < quadro.colunas.length - 1"
                  tamanho="sm"
                  variante="fantasma"
                  :icone="ArrowRight"
                  :aria-label="`${t.recrutamento.quadro.moverProxima}: ${cand.nome_candidato}`"
                  @click="moverCandidaturaPorTeclado(cand.id, 'proxima')"
                />
                <select
                  v-if="podeMover"
                  :aria-label="`${t.recrutamento.quadro.moverPara}: ${cand.nome_candidato}`"
                  :value="col.etapa.id"
                  class="min-h-[36px] rounded border border-borda bg-superficie px-2 text-xs text-texto"
                  @change="moverParaEtapa(cand.id, Number(($event.target as HTMLSelectElement).value))"
                >
                  <option v-for="et in quadro.colunas" :key="et.etapa.id" :value="et.etapa.id">
                    {{ et.etapa.nome }}
                  </option>
                </select>
                <BotaoBase tamanho="sm" variante="secundario" :icone="MessageSquarePlus" @click="abrirAvaliacao(cand.id)">
                  {{ t.recrutamento.quadro.avaliar }}
                </BotaoBase>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section v-if="podeMover && indicacoes.length" class="rounded-xl border border-borda bg-superficie p-4">
        <h2 class="text-sm font-bold text-texto">Indicações recebidas</h2>
        <ul class="mt-2 space-y-1 text-sm">
          <li v-for="ind in indicacoes" :key="ind.id" class="text-texto-secundario">
            {{ ind.nome_indicado }} ({{ ind.email_indicado }})
          </li>
        </ul>
      </section>
    </div>

    <ModalBase :aberto="modalIndicarAberto" :titulo="t.recrutamento.vaga.indicar" @fechar="modalIndicarAberto = false">
      <form class="space-y-4" @submit.prevent="enviarIndicacao">
        <CampoTexto v-model="indNome" :rotulo="t.recrutamento.vaga.indicadoNome" obrigatorio />
        <CampoTexto v-model="indEmail" tipo="email" :rotulo="t.recrutamento.vaga.indicadoEmail" obrigatorio />
        <CampoAreaTexto v-model="indObs" :rotulo="t.recrutamento.vaga.indicadoObs" :linhas="3" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalIndicarAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.enviar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalAvaliarAberto" :titulo="t.recrutamento.quadro.avaliar" @fechar="modalAvaliarAberto = false">
      <div class="space-y-4">
        <ul v-if="candAvaliarId && (avaliacoesPorCandidatura[candAvaliarId]?.length ?? 0) > 0" class="space-y-2">
          <li
            v-for="av in avaliacoesPorCandidatura[candAvaliarId]"
            :key="av.id"
            class="rounded-lg bg-canvas p-3 text-sm"
          >
            <p class="font-semibold text-texto">Nota: {{ av.nota ?? '-' }}/5 · {{ av.recomendacao ?? '' }}</p>
            <p v-if="av.comentario" class="text-texto-secundario">{{ av.comentario }}</p>
          </li>
        </ul>
        <form class="space-y-3" @submit.prevent="salvarAvaliacao">
          <CampoNumero v-model="avNota" :rotulo="t.recrutamento.quadro.nota" :min="1" :max="5" />
          <CampoTexto v-model="avRecomendacao" :rotulo="t.recrutamento.quadro.recomendacao" placeholder="Avançar para entrevista" />
          <CampoAreaTexto v-model="avComentario" :rotulo="t.recrutamento.quadro.comentario" :linhas="3" />
          <div class="flex justify-end gap-2">
            <BotaoBase variante="fantasma" @click="modalAvaliarAberto = false">{{ t.comum.fechar }}</BotaoBase>
            <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
          </div>
        </form>
      </div>
    </ModalBase>
  </LayoutModulo>
</template>
