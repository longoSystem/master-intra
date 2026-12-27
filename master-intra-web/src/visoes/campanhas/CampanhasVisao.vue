<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { CalendarDays, CheckCircle2, Clock, PauseCircle, Sparkles, Trash2 } from 'lucide-vue-next';
import type {
  AutomacaoDto,
  CampanhaCalendarioDto,
  CampanhaProntaDto,
  ExecucaoAutomacaoDto,
  PublicacaoPrevistaDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { formatarMinutosParaHora } from '@/composables/useCampanhas';
import { useMensagens } from '@/composables/useMensagens';
import {
  adiarPublicacaoPrevista,
  adotarCampanhasProntas,
  ativarAutomacao,
  cancelarPublicacaoPrevista,
  excluirAutomacao,
  excluirCampanhaCalendario,
  listarAutomacoes,
  listarCampanhasCalendario,
  listarCampanhasProntas,
  listarExecucoesCampanhas,
  listarPublicacoesPrevistas,
} from '@/servicos/campanhas';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalAutomacao from '@/visoes/campanhas/ModalAutomacao.vue';
import ModalCampanhaCalendario from '@/visoes/campanhas/ModalCampanhaCalendario.vue';

const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const tc = t.campanhas;

const aba = ref<'automacoes' | 'calendario' | 'previstas' | 'execucoes'>('automacoes');
const automacoes = ref<AutomacaoDto[]>([]);
const calendario = ref<CampanhaCalendarioDto[]>([]);
const prontas = ref<CampanhaProntaDto[]>([]);
const previstas = ref<PublicacaoPrevistaDto[]>([]);
const execucoes = ref<ExecucaoAutomacaoDto[]>([]);

const carregando = ref(true);
const erro = ref<string | null>(null);
const selecionadasProntas = ref<string[]>([]);

const modalAutomacao = ref(false);
const automacaoEdicao = ref<AutomacaoDto | null>(null);
const modalCalendario = ref(false);
const campanhaEdicao = ref<CampanhaCalendarioDto | null>(null);

const previstaAdiar = ref<PublicacaoPrevistaDto | null>(null);
const novaDataAdiar = ref('');

const podeGerir = computed(() => auth.pode('CPA', 'GERENCIAR'));

const abas: readonly Aba<'automacoes' | 'calendario' | 'previstas' | 'execucoes'>[] = [
  { valor: 'automacoes', rotulo: tc.abas.automacoes },
  { valor: 'calendario', rotulo: tc.abas.calendario },
  { valor: 'previstas', rotulo: tc.abas.previstas },
  { valor: 'execucoes', rotulo: tc.abas.execucoes },
];

async function carregarTudo(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [a, c, p, pr, ex] = await Promise.all([
      listarAutomacoes(1, 50),
      listarCampanhasCalendario(1, 50),
      listarCampanhasProntas(),
      listarPublicacoesPrevistas({ pagina: 1, por_pagina: 30 }),
      listarExecucoesCampanhas({ pagina: 1, por_pagina: 30 }),
    ]);
    automacoes.value = a.itens;
    calendario.value = c.itens;
    prontas.value = p;
    previstas.value = pr.itens;
    execucoes.value = ex.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function alternarAtivacao(item: AutomacaoDto): Promise<void> {
  try {
    await ativarAutomacao(item.id, !item.ativa);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerAutomacao(id: number): Promise<void> {
  try {
    await excluirAutomacao(id);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerCampanha(id: number): Promise<void> {
  try {
    await excluirCampanhaCalendario(id);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function adotarSelecionadas(): Promise<void> {
  if (selecionadasProntas.value.length === 0) return;
  try {
    await adotarCampanhasProntas({ codigos: selecionadasProntas.value, automacao_id: null });
    selecionadasProntas.value = [];
    toast.sucesso(t.comum.salvo);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarAdiar(): Promise<void> {
  if (!previstaAdiar.value || !novaDataAdiar.value) return;
  try {
    await adiarPublicacaoPrevista(previstaAdiar.value.id, {
      prevista_para: new Date(novaDataAdiar.value).toISOString(),
    });
    previstaAdiar.value = null;
    toast.sucesso(t.comum.salvo);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function cancelarPrevista(id: number): Promise<void> {
  try {
    await cancelarPublicacaoPrevista(id);
    toast.sucesso(t.comum.salvo);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(aba, () => {
  // Mantém dados sincronizados quando necessário
});

onMounted(carregarTudo);
</script>

<template>
  <LayoutModulo
    :titulo="tc.titulo"
    :subtitulo="tc.subtitulo"
    :migalhas="[{ rotulo: tc.titulo }]"
    :pode-adicionar="podeGerir"
    :rotulo-adicionar="aba === 'calendario' ? tc.novaCampanha : tc.novaAutomacao"
    @adicionar="aba === 'calendario' ? (campanhaEdicao = null, modalCalendario = true) : (automacaoEdicao = null, modalAutomacao = true)"
  >
    <div class="flex flex-col gap-5">
      <AbasSublinhadas v-model="aba" :abas="abas" rotulo="Seções de campanhas" />

      <EstadoCarregando v-if="carregando" />
      <EstadoErro v-else-if="erro" @tentar="carregarTudo" />

      <!-- Automações -->
      <template v-else-if="aba === 'automacoes'">
        <EstadoVazio v-if="automacoes.length === 0" :icone="Sparkles" :titulo="tc.vazioAutomacoes" />
        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article v-for="item in automacoes" :key="item.id" class="superficie flex flex-col justify-between gap-3 p-5">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h2 class="text-base font-semibold text-texto">{{ item.nome }}</h2>
                  <p class="text-xs text-texto-secundario">{{ tc.tipos[item.tipo] }}</p>
                </div>
                <EtiquetaStatus
                  :texto="item.ativa ? tc.ativa : tc.inativa"
                  :tom="item.ativa ? 'sucesso' : 'neutro'"
                  :icone="item.ativa ? CheckCircle2 : PauseCircle"
                />
              </div>
              <p class="mt-3 text-sm text-texto-secundario">{{ item.modelo_titulo }}</p>
              <p class="numeros mt-1 text-xs text-texto-apagado">
                {{ tc.horarioPublicacao }}: {{ formatarMinutosParaHora(item.horario_minutos) }} · Público: {{ item.regra.visibilidade }}
              </p>
            </div>
            <div v-if="podeGerir" class="flex flex-wrap items-center gap-2 border-t border-borda pt-3">
              <BotaoBase variacao="secundario" @click="alternarAtivacao(item)">
                {{ item.ativa ? 'Pausar' : 'Ativar' }}
              </BotaoBase>
              <BotaoBase variacao="fantasma" @click="automacaoEdicao = item; modalAutomacao = true">
                {{ t.comum.editar }}
              </BotaoBase>
              <BotaoBase variacao="fantasma" :icone="Trash2" @click="removerAutomacao(item.id)">
                {{ t.comum.excluir }}
              </BotaoBase>
            </div>
          </article>
        </div>
      </template>

      <!-- Calendário anual -->
      <template v-else-if="aba === 'calendario'">
        <EstadoVazio v-if="calendario.length === 0" :icone="CalendarDays" :titulo="tc.vazioCalendario" />
        <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <article v-for="c in calendario" :key="c.id" class="superficie flex flex-col justify-between gap-2 p-4">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="h-3 w-3 shrink-0 rounded-full" :style="{ backgroundColor: c.cor }" />
                <h3 class="text-sm font-semibold text-texto">{{ c.nome }}</h3>
              </div>
              <EtiquetaStatus :texto="c.ativa ? tc.ativa : tc.inativa" :tom="c.ativa ? 'sucesso' : 'neutro'" />
            </div>
            <p class="numeros text-xs text-texto-secundario">
              {{ String(c.dia_inicio).padStart(2, '0') }}/{{ String(c.mes_inicio).padStart(2, '0') }} –
              {{ String(c.dia_fim).padStart(2, '0') }}/{{ String(c.mes_fim).padStart(2, '0') }}
            </p>
            <div v-if="podeGerir" class="flex gap-2 pt-2">
              <BotaoBase variacao="fantasma" @click="campanhaEdicao = c; modalCalendario = true">{{ t.comum.editar }}</BotaoBase>
              <BotaoBase variacao="fantasma" @click="removerCampanha(c.id)">{{ t.comum.excluir }}</BotaoBase>
            </div>
          </article>
        </div>

        <section v-if="prontas.length > 0" class="superficie p-5">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-semibold text-texto">{{ tc.campanhasProntas }}</h2>
            <BotaoBase v-if="podeGerir" :disabled="selecionadasProntas.length === 0" @click="adotarSelecionadas">
              {{ tc.adotarSelecionadas }}
            </BotaoBase>
          </div>
          <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <li v-for="p in prontas" :key="p.codigo" class="flex items-center gap-2 rounded-lg border border-borda bg-canvas p-3 text-sm">
              <input
                v-model="selecionadasProntas"
                type="checkbox"
                :value="p.codigo"
                :disabled="p.adotada || !podeGerir"
                class="h-4 w-4 rounded border-borda text-primaria"
              />
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-texto">{{ p.nome }}</p>
                <p class="numeros text-xs text-texto-apagado">
                  {{ String(p.dia_inicio).padStart(2, '0') }}/{{ String(p.mes_inicio).padStart(2, '0') }}
                  <span v-if="p.adotada"> · Já adotada</span>
                </p>
              </div>
            </li>
          </ul>
        </section>
      </template>

      <!-- Publicações previstas -->
      <template v-else-if="aba === 'previstas'">
        <EstadoVazio v-if="previstas.length === 0" :icone="Clock" :titulo="tc.vazioPrevistas" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="p in previstas" :key="p.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-medium text-texto">{{ p.automacao.nome }}</p>
              <p class="text-xs text-texto-secundario">
                {{ p.usuario?.nome ?? p.campanha?.nome ?? tc.tipos[p.tipo] }} ·
                <span class="numeros">{{ formatarDataHora(p.prevista_para) }}</span>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <EtiquetaStatus
                :texto="tc.statusPrevista[p.status]"
                :tom="p.status === 'PUBLICADA' ? 'sucesso' : p.status === 'CANCELADA' ? 'perigo' : 'alerta'"
              />
              <template v-if="podeGerir && (p.status === 'PREVISTA' || p.status === 'ADIADA')">
                <BotaoBase variacao="fantasma" @click="previstaAdiar = p; novaDataAdiar = p.prevista_para.slice(0, 16)">
                  {{ tc.adiar }}
                </BotaoBase>
                <BotaoBase variacao="fantasma" @click="cancelarPrevista(p.id)">{{ tc.cancelarPrevista }}</BotaoBase>
              </template>
            </div>
          </li>
        </ul>
      </template>

      <!-- Histórico de execuções -->
      <template v-else>
        <EstadoVazio v-if="execucoes.length === 0" :icone="Clock" :titulo="tc.vazioExecucoes" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="ex in execucoes" :key="ex.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-medium text-texto">{{ ex.automacao.nome }}</p>
              <p class="text-xs text-texto-secundario">
                {{ ex.usuario?.nome ?? ex.campanha?.nome ?? ex.chave_periodo }} ·
                <span class="numeros">{{ formatarDataHora(ex.executada_em) }}</span>
              </p>
              <p v-if="ex.motivo" class="text-xs text-texto-apagado">{{ ex.motivo }}</p>
            </div>
            <EtiquetaStatus
              :texto="tc.statusExecucao[ex.status]"
              :tom="ex.status === 'PUBLICADA' ? 'sucesso' : ex.status === 'FALHOU' ? 'perigo' : 'neutro'"
            />
          </li>
        </ul>
      </template>
    </div>

    <ModalAutomacao v-model:aberto="modalAutomacao" :automacao="automacaoEdicao" @salvo="carregarTudo" />
    <ModalCampanhaCalendario v-model:aberto="modalCalendario" :automacoes="automacoes" :campanha="campanhaEdicao" @salvo="carregarTudo" />

    <ModalBase :aberto="previstaAdiar !== null" :titulo="tc.adiar" largura="sm" @update:aberto="!$event && (previstaAdiar = null)">
      <form class="flex flex-col gap-4" @submit.prevent="confirmarAdiar">
        <div>
          <label for="nova-data-prevista" class="mb-1.5 block text-sm font-medium text-texto">Nova data e hora</label>
          <input id="nova-data-prevista" v-model="novaDataAdiar" type="datetime-local" required class="h-11 w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto" />
        </div>
        <div class="flex justify-end gap-2">
          <BotaoBase variacao="fantasma" @click="previstaAdiar = null">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
