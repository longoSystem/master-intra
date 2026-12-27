<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Activity, AlertTriangle, CheckCircle2, Clock, Edit3, Users } from 'lucide-vue-next';
import {
  SituacaoTarefa,
  type AreaTarefaDto,
  type AtividadeAreaDto,
  type QuadroTarefasDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { formatarMinutosDuracao } from '@/composables/useTarefas';
import { extrairErro } from '@/servicos/erros';
import {
  buscarAreaTarefa,
  listarAreasTarefa,
  listarAtividadesArea,
  moverTarefa,
  obterQuadroTarefas,
} from '@/servicos/tarefas';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil, formatarDataHora } from '@/utils/formatacao';
import ModalAreaTarefa from '@/visoes/tarefas/ModalAreaTarefa.vue';
import ModalTarefa from '@/visoes/tarefas/ModalTarefa.vue';
import QuadroKanban from '@/visoes/tarefas/QuadroKanban.vue';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tt = t.tarefas;

const areaId = computed(() => Number(route.params['id']));
const aba = ref<'home' | 'tarefas' | 'relatorio'>('home');
const area = ref<AreaTarefaDto | null>(null);
const todasAreas = ref<AreaTarefaDto[]>([]);
const atividades = ref<AtividadeAreaDto[]>([]);
const quadro = ref<QuadroTarefasDto>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const movendo = ref(false);
const modalEditarArea = ref(false);
const modalNovaTarefa = ref(false);

const abas: readonly Aba<'home' | 'tarefas' | 'relatorio'>[] = [
  { valor: 'home', rotulo: tt.abasArea.home },
  { valor: 'tarefas', rotulo: tt.abasArea.tarefas },
  { valor: 'relatorio', rotulo: tt.abasArea.relatorio },
];

const graficoArea = computed(() => {
  if (!area.value) return { total: 0, concluidas: 0 };
  const t = area.value.totais;
  const total = t.a_fazer + t.em_andamento + t.concluidas;
  return { total, concluidas: t.concluidas };
});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [det, ativ, qdr, listaAreas] = await Promise.all([
      buscarAreaTarefa(areaId.value),
      listarAtividadesArea(areaId.value),
      obterQuadroTarefas(areaId.value),
      listarAreasTarefa({ pagina: 1, por_pagina: 50 }),
    ]);
    area.value = det;
    atividades.value = ativ.itens;
    quadro.value = qdr;
    todasAreas.value = listaAreas.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function aoMover(tarefaId: number, situacao: SituacaoTarefa, posicao?: number): Promise<void> {
  movendo.value = true;
  try {
    await moverTarefa(tarefaId, { situacao, posicao });
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    movendo.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo
    :titulo="area?.nome ?? tt.titulo"
    :migalhas="[{ rotulo: tt.titulo, para: '/tarefas' }, { rotulo: area?.nome ?? 'Área' }]"
    :pode-adicionar="true"
    :rotulo-adicionar="tt.adicionar"
    @adicionar="modalNovaTarefa = true"
  >
    <template #acoes>
      <BotaoBase v-if="area?.pode_gerenciar" variacao="secundario" :icone="Edit3" @click="modalEditarArea = true">
        {{ tt.editarArea }}
      </BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro || !area" @tentar="carregar" />
    <div v-else class="flex flex-col gap-5">
      <AbasSublinhadas v-model="aba" :abas="abas" rotulo="Seções da área" />

      <div v-if="aba === 'home'" class="flex flex-col gap-5">
        <section class="superficie grid grid-cols-2 gap-4 p-5 lg:grid-cols-6">
          <div class="col-span-2 flex items-center gap-3 lg:col-span-1">
            <svg viewBox="0 0 36 36" class="h-14 w-14 shrink-0" aria-hidden="true">
              <circle cx="18" cy="18" r="14" fill="none" stroke="var(--cor-borda, #E2E8F0)" stroke-width="5" />
              <circle
                v-if="graficoArea.total > 0"
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--cor-sucesso, #047857)"
                stroke-width="5"
                :stroke-dasharray="`${Math.round((graficoArea.concluidas / graficoArea.total) * 88)} 88`"
                stroke-linecap="round"
                transform="rotate(-90 18 18)"
              />
            </svg>
            <div>
              <p class="text-xs text-texto-secundario">Concluídas</p>
              <p class="numeros text-lg font-bold text-texto">{{ area.totais.concluidas }}</p>
            </div>
          </div>

          <div class="rounded-lg border border-borda bg-canvas p-3">
            <p class="text-xs text-texto-secundario">{{ tt.situacoes.A_FAZER }}</p>
            <p class="numeros mt-1 text-xl font-bold text-texto">{{ area.totais.a_fazer }}</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-3">
            <p class="text-xs text-texto-secundario">{{ tt.situacoes.EM_ANDAMENTO }}</p>
            <p class="numeros mt-1 text-xl font-bold text-primaria">{{ area.totais.em_andamento }}</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-3">
            <p class="text-xs text-texto-secundario">{{ tt.caixas.VENCIDAS }}</p>
            <p class="numeros mt-1 text-xl font-bold text-perigo">{{ area.totais.vencidas }}</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-3">
            <p class="text-xs text-texto-secundario">{{ tt.naoAtribuidas }}</p>
            <p class="numeros mt-1 text-xl font-bold text-texto">{{ area.totais.nao_atribuidas }}</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-3">
            <p class="text-xs text-texto-secundario">{{ tt.situacoes.ARQUIVADA }}</p>
            <p class="numeros mt-1 text-xl font-bold text-texto-apagado">{{ area.totais.arquivadas }}</p>
          </div>
        </section>

        <div class="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section class="superficie p-5 lg:col-span-2">
            <h2 class="mb-4 flex items-center gap-2 text-base font-semibold text-texto">
              <Activity class="h-4 w-4 text-primaria" aria-hidden="true" />
              Últimas atividades
            </h2>
            <EstadoVazio v-if="atividades.length === 0" compacto :icone="Activity" :titulo="tt.vazioAtividades" />
            <ul v-else class="divide-y divide-borda">
              <li v-for="item in atividades" :key="item.id" class="flex items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p class="text-texto">
                    <span class="font-medium">{{ item.ator?.nome ?? 'Sistema' }}</span>
                    — {{ item.tipo }}
                    <span v-if="item.tarefa" class="font-medium text-primaria">({{ item.tarefa.titulo }})</span>
                  </p>
                  <p v-if="item.detalhe" class="mt-0.5 text-xs text-texto-secundario">{{ item.detalhe }}</p>
                </div>
                <span class="numeros shrink-0 text-xs text-texto-apagado">{{ formatarDataHora(item.criado_em) }}</span>
              </li>
            </ul>
          </section>

          <aside class="superficie flex flex-col gap-4 p-5">
            <h2 class="text-base font-semibold text-texto">{{ tt.detalhesArea }}</h2>
            <p v-if="area.descricao" class="text-sm text-texto-secundario">{{ area.descricao }}</p>
            <dl class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-xs text-texto-apagado">{{ tt.horasEstimadas }}</dt>
                <dd class="numeros font-semibold text-texto">{{ area.horas_estimadas ?? 0 }}h</dd>
              </div>
              <div>
                <dt class="text-xs text-texto-apagado">{{ tt.horasExecutadas }}</dt>
                <dd class="numeros font-semibold text-texto">{{ formatarMinutosDuracao(area.minutos_executados) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-texto-apagado">Início</dt>
                <dd class="numeros text-texto">{{ area.inicio_em ? formatarDataCivil(area.inicio_em) : '—' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-texto-apagado">Término</dt>
                <dd class="numeros text-texto">{{ area.termino_em ? formatarDataCivil(area.termino_em) : '—' }}</dd>
              </div>
            </dl>
            <div>
              <p class="text-xs text-texto-apagado">Status</p>
              <div class="mt-1">
                <EtiquetaStatus
                  :texto="area.status"
                  :tom="area.status === 'ATIVA' ? 'sucesso' : area.status === 'PAUSADA' ? 'alerta' : 'neutro'"
                  :icone="area.status === 'ATIVA' ? CheckCircle2 : area.status === 'PAUSADA' ? AlertTriangle : Clock"
                />
              </div>
            </div>
            <div>
              <p class="text-xs text-texto-apagado">Responsável</p>
              <p class="mt-1 text-sm font-medium text-texto">{{ area.responsavel.nome }}</p>
            </div>
            <div>
              <p class="mb-2 flex items-center gap-1 text-xs text-texto-apagado">
                <Users class="h-3.5 w-3.5" aria-hidden="true" />
                Participantes ({{ area.participantes.length }})
              </p>
              <ul class="flex flex-wrap gap-1.5">
                <li
                  v-for="p in area.participantes"
                  :key="p.id"
                  class="rounded-lg border border-borda bg-canvas px-2 py-1 text-xs text-texto"
                >
                  {{ p.nome }}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <QuadroKanban
        v-else-if="aba === 'tarefas'"
        :quadro="quadro"
        :ocupado="movendo"
        @mover="aoMover"
        @abrir="router.push(`/tarefas/${$event}`)"
      />

      <section v-else class="superficie p-5">
        <h2 class="mb-3 text-base font-semibold text-texto">Relatório da área</h2>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="rounded-lg border border-borda bg-canvas p-4">
            <p class="text-xs text-texto-secundario">Total de horas executadas</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ formatarMinutosDuracao(area.minutos_executados) }}</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-4">
            <p class="text-xs text-texto-secundario">Horas estimadas</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ area.horas_estimadas ?? 0 }}h</p>
          </div>
          <div class="rounded-lg border border-borda bg-canvas p-4">
            <p class="text-xs text-texto-secundario">Taxa de conclusão</p>
            <p class="numeros mt-1 text-2xl font-bold text-sucesso">
              {{ graficoArea.total > 0 ? Math.round((graficoArea.concluidas / graficoArea.total) * 100) : 0 }}%
            </p>
          </div>
        </div>
      </section>
    </div>

    <ModalAreaTarefa v-model:aberto="modalEditarArea" :area="area" @salvo="carregar()" />
    <ModalTarefa v-model:aberto="modalNovaTarefa" :areas="todasAreas" :area-padrao-id="areaId" @salvo="carregar()" />
  </LayoutModulo>
</template>
