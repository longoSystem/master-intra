<script setup lang="ts">
import { ref } from 'vue';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Calendar, CheckCircle2, Clock, Flame, GripVertical, MessageSquare, User } from 'lucide-vue-next';
import { PrioridadeTarefa, SituacaoTarefa, type QuadroTarefasDto, type TarefaDto } from '@master-intra/contratos';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { COLUNAS_KANBAN, calcularNovaPosicaoColuna, colunaAdjacenteKanban, formatarMinutosDuracao } from '@/composables/useTarefas';
import { formatarDataCivil } from '@/utils/formatacao';

const props = defineProps<{
  quadro: QuadroTarefasDto;
  ocupado?: boolean;
}>();

const emit = defineEmits<{
  mover: [tarefaId: number, situacao: SituacaoTarefa, posicao?: number];
  abrir: [tarefaId: number];
}>();

const t = useMensagens();
const arrastadaId = ref<number | null>(null);
const colunaAlvo = ref<SituacaoTarefa | null>(null);

function tarefasDaColuna(situacao: SituacaoTarefa): TarefaDto[] {
  return props.quadro.find((c) => c.situacao === situacao)?.tarefas ?? [];
}

function tomPrioridade(p: PrioridadeTarefa): TomStatus {
  if (p === PrioridadeTarefa.URGENTE) return 'perigo';
  if (p === PrioridadeTarefa.ALTA) return 'alerta';
  if (p === PrioridadeTarefa.MEDIA) return 'info';
  return 'neutro';
}

function aoIniciarArrasto(evento: DragEvent, tarefaId: number): void {
  arrastadaId.value = tarefaId;
  if (evento.dataTransfer) {
    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('text/plain', String(tarefaId));
  }
}

function aoSoltarNaColuna(situacao: SituacaoTarefa): void {
  const id = arrastadaId.value;
  arrastadaId.value = null;
  colunaAlvo.value = null;
  if (id !== null) {
    emit('mover', id, situacao, 0);
  }
}

function moverParaColunaAdjacente(tarefa: TarefaDto, direcao: -1 | 1): void {
  const destino = colunaAdjacenteKanban(tarefa.situacao, direcao);
  if (destino) emit('mover', tarefa.id, destino, 0);
}

function reordenarNaColuna(tarefa: TarefaDto, delta: -1 | 1): void {
  const lista = tarefasDaColuna(tarefa.situacao);
  const novaPosicao = calcularNovaPosicaoColuna(lista, tarefa.id, delta);
  if (novaPosicao !== null) emit('mover', tarefa.id, tarefa.situacao, novaPosicao);
}

function aoTeclarCartao(evento: KeyboardEvent, tarefa: TarefaDto): void {
  if (evento.altKey && evento.key === 'ArrowRight') {
    evento.preventDefault();
    moverParaColunaAdjacente(tarefa, 1);
  } else if (evento.altKey && evento.key === 'ArrowLeft') {
    evento.preventDefault();
    moverParaColunaAdjacente(tarefa, -1);
  } else if (evento.altKey && evento.key === 'ArrowUp') {
    evento.preventDefault();
    reordenarNaColuna(tarefa, -1);
  } else if (evento.altKey && evento.key === 'ArrowDown') {
    evento.preventDefault();
    reordenarNaColuna(tarefa, 1);
  }
}

function aoSelecionarSituacao(tarefaId: number, evento: Event): void {
  const valor = (evento.target as HTMLSelectElement).value as SituacaoTarefa;
  if (valor) emit('mover', tarefaId, valor, 0);
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4" role="region" :aria-label="t.tarefas.modos.kanban">
    <section
      v-for="situacao in COLUNAS_KANBAN"
      :key="situacao"
      class="flex min-h-[260px] flex-col rounded-xl border bg-canvas p-3 transition-[border-color,background-color] duration-150"
      :class="colunaAlvo === situacao ? 'border-primaria bg-primaria-suave/40' : 'border-borda'"
      :aria-label="t.tarefas.situacoes[situacao]"
      @dragover.prevent="colunaAlvo = situacao"
      @dragleave="colunaAlvo = null"
      @drop.prevent="aoSoltarNaColuna(situacao)"
    >
      <header class="mb-3 flex items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-2">
          <CheckCircle2 v-if="situacao === 'CONCLUIDA'" class="h-4 w-4 text-sucesso" aria-hidden="true" />
          <Clock v-else class="h-4 w-4 text-texto-secundario" aria-hidden="true" />
          <h3 class="text-sm font-semibold text-texto">{{ t.tarefas.situacoes[situacao] }}</h3>
        </div>
        <span class="numeros rounded-md bg-superficie px-2 py-0.5 text-xs font-semibold text-texto-secundario border border-borda">
          {{ tarefasDaColuna(situacao).length }}
        </span>
      </header>

      <div class="flex flex-1 flex-col gap-2.5">
        <p v-if="tarefasDaColuna(situacao).length === 0" class="rounded-lg border border-dashed border-borda p-4 text-center text-xs text-texto-apagado">
          {{ t.tarefas.vazioTarefas }}
        </p>

        <article
          v-for="(tarefa, indice) in tarefasDaColuna(situacao)"
          :key="tarefa.id"
          draggable="true"
          tabindex="0"
          class="group rounded-xl border border-borda bg-superficie p-3 shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-primaria/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          @dragstart="aoIniciarArrasto($event, tarefa.id)"
          @dragend="arrastadaId = null; colunaAlvo = null"
          @keydown="aoTeclarCartao($event, tarefa)"
        >
          <div class="flex items-start justify-between gap-2">
            <button
              type="button"
              class="text-left text-sm font-semibold text-texto hover:text-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
              @click="emit('abrir', tarefa.id)"
            >
              {{ tarefa.titulo }}
            </button>
            <GripVertical class="h-4 w-4 shrink-0 text-texto-apagado" aria-hidden="true" />
          </div>

          <div class="mt-2 flex flex-wrap items-center gap-1.5">
            <EtiquetaStatus
              :texto="t.tarefas.prioridades[tarefa.prioridade]"
              :tom="tomPrioridade(tarefa.prioridade)"
              :icone="tarefa.prioridade === 'URGENTE' ? Flame : undefined"
            />
            <EtiquetaStatus v-if="tarefa.vencida" :texto="t.tarefas.vencida" tom="perigo" />
          </div>

          <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-texto-secundario">
            <span class="inline-flex items-center gap-1 truncate">
              <User class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {{ tarefa.responsavel?.nome ?? t.tarefas.naoAtribuidas }}
            </span>
            <span v-if="tarefa.entrega_em" class="numeros inline-flex items-center gap-1">
              <Calendar class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {{ formatarDataCivil(tarefa.entrega_em) }}
            </span>
          </div>

          <div v-if="tarefa.estimativa_minutos || tarefa.minutos_executados > 0" class="mt-1.5 flex items-center gap-2 text-xs text-texto-apagado">
            <span class="numeros inline-flex items-center gap-1">
              <Clock class="h-3 w-3" aria-hidden="true" />
              {{ formatarMinutosDuracao(tarefa.minutos_executados) }}
              <template v-if="tarefa.estimativa_minutos"> / {{ formatarMinutosDuracao(tarefa.estimativa_minutos) }}</template>
            </span>
            <span v-if="tarefa.recorrente" class="inline-flex items-center gap-1">
              <MessageSquare class="h-3 w-3" aria-hidden="true" />
              {{ t.tarefas.recorrencia }}
            </span>
          </div>

          <!-- Alternativa acessível por teclado/menu para mover sem mouse -->
          <div class="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-borda pt-2">
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="inline-flex h-7 w-7 items-center justify-center rounded border border-borda text-texto-secundario hover:bg-canvas hover:text-texto disabled:opacity-40"
                :disabled="ocupado || situacao === COLUNAS_KANBAN[0]"
                :aria-label="`${t.tarefas.moverPara} coluna anterior`"
                @click="moverParaColunaAdjacente(tarefa, -1)"
              >
                <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="inline-flex h-7 w-7 items-center justify-center rounded border border-borda text-texto-secundario hover:bg-canvas hover:text-texto disabled:opacity-40"
                :disabled="ocupado || situacao === COLUNAS_KANBAN[COLUNAS_KANBAN.length - 1]"
                :aria-label="`${t.tarefas.moverPara} próxima coluna`"
                @click="moverParaColunaAdjacente(tarefa, 1)"
              >
                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="inline-flex h-7 w-7 items-center justify-center rounded border border-borda text-texto-secundario hover:bg-canvas hover:text-texto disabled:opacity-40"
                :disabled="ocupado || indice === 0"
                aria-label="Mover para cima"
                @click="reordenarNaColuna(tarefa, -1)"
              >
                <ArrowUp class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="inline-flex h-7 w-7 items-center justify-center rounded border border-borda text-texto-secundario hover:bg-canvas hover:text-texto disabled:opacity-40"
                :disabled="ocupado || indice === tarefasDaColuna(situacao).length - 1"
                aria-label="Mover para baixo"
                @click="reordenarNaColuna(tarefa, 1)"
              >
                <ArrowDown class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <select
              :value="tarefa.situacao"
              :disabled="ocupado"
              :aria-label="`${t.tarefas.moverPara} (${tarefa.titulo})`"
              class="h-7 rounded border border-borda bg-canvas px-1.5 text-xs text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
              @change="aoSelecionarSituacao(tarefa.id, $event)"
            >
              <option v-for="s in COLUNAS_KANBAN" :key="s" :value="s">{{ t.tarefas.situacoes[s] }}</option>
            </select>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
