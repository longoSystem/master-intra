<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Clock, StickyNote, Trash2 } from 'lucide-vue-next';
import {
  SituacaoConvite,
  type AnotacaoDto,
  type CompromissoDetalheDto,
  type DisponibilidadeDto,
  type FeriadoDto,
  type OcorrenciaDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { chaveDiaLocal, useCalendarioAgenda, type VisaoCalendario } from '@/composables/useCalendarioAgenda';
import { useMensagens } from '@/composables/useMensagens';
import {
  buscarCompromisso,
  consultarDisponibilidade,
  excluirAnotacao,
  listarAnotacoes,
  listarConvites,
  listarFeriados,
  listarOcorrencias,
  listarProximos,
  responderConvite,
} from '@/servicos/agenda';
import { extrairErro } from '@/servicos/erros';
import { listarColaboradores } from '@/servicos/contatos';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalAnotacaoAgenda from '@/visoes/agenda/ModalAnotacaoAgenda.vue';
import ModalDetalheEventoAgenda from '@/visoes/agenda/ModalDetalheEventoAgenda.vue';
import ModalEventoAgenda from '@/visoes/agenda/ModalEventoAgenda.vue';

const t = useMensagens();
const ta = t.agenda;
const toast = useToastStore();

const cal = useCalendarioAgenda();
const ocorrencias = shallowRef<readonly OcorrenciaDto[]>([]);
const proximos = shallowRef<readonly OcorrenciaDto[]>([]);
const convites = shallowRef<readonly CompromissoDetalheDto[]>([]);
const feriados = shallowRef<readonly FeriadoDto[]>([]);
const anotacoes = shallowRef<readonly AnotacaoDto[]>([]);
const buscaAnotacao = ref('');

const carregando = ref(true);
const erro = ref<string | null>(null);

const menuAdicionarAberto = ref(false);
const modalEventoAberto = ref(false);
const modalAnotacaoAberto = ref(false);
const eventoEdicao = ref<CompromissoDetalheDto | null>(null);
const anotacaoEdicao = ref<AnotacaoDto | null>(null);
const compromissoDetalhe = ref<CompromissoDetalheDto | null>(null);
const dataInicialEvento = ref<Date | null>(null);

const colegaSelecionado = ref<PessoaEncontrada | null>(null);
const disponibilidadeColega = ref<DisponibilidadeDto | null>(null);

const opcoesVisao: readonly { valor: VisaoCalendario; rotulo: string }[] = [
  { valor: 'semana', rotulo: ta.visoes.semana },
  { valor: 'dia', rotulo: ta.visoes.dia },
  { valor: 'mes', rotulo: ta.visoes.mes },
  { valor: 'lista', rotulo: ta.visoes.lista },
];

const horasDia = Array.from({ length: 13 }, (_, i) => i + 7);
const horaAtual = computed(() => new Date().getHours());
const hojeChave = computed(() => chaveDiaLocal(new Date()));

async function carregarCalendario(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [oc, fer, prox, conv] = await Promise.all([
      listarOcorrencias(cal.intervalo.value),
      listarFeriados(cal.intervalo.value),
      listarProximos(),
      listarConvites(),
    ]);
    ocorrencias.value = oc;
    feriados.value = fer;
    proximos.value = prox;
    convites.value = conv;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function carregarAnotacoes(): Promise<void> {
  try {
    const r = await listarAnotacoes({ busca: buscaAnotacao.value.trim() || undefined, por_pagina: 20 });
    anotacoes.value = r.itens;
  } catch {
    anotacoes.value = [];
  }
}

watch(cal.intervalo, () => void carregarCalendario(), { immediate: true });
onMounted(() => void carregarAnotacoes());

let temporizadorAnotacao: ReturnType<typeof setTimeout> | undefined;
watch(buscaAnotacao, () => {
  clearTimeout(temporizadorAnotacao);
  temporizadorAnotacao = setTimeout(() => void carregarAnotacoes(), 300);
});

watch([colegaSelecionado, cal.intervalo], async ([colega]) => {
  if (!colega) {
    disponibilidadeColega.value = null;
    return;
  }
  try {
    disponibilidadeColega.value = await consultarDisponibilidade(colega.id, cal.intervalo.value);
  } catch {
    disponibilidadeColega.value = null;
  }
});

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const r = await listarColaboradores({ pagina: 1, escopo: 'TODOS', nome: termo });
  return r.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.cargo?.nome ?? null }));
}

function abrirNovoEvento(dia?: Date): void {
  menuAdicionarAberto.value = false;
  eventoEdicao.value = null;
  dataInicialEvento.value = dia ?? null;
  modalEventoAberto.value = true;
}

function abrirNovaAnotacao(): void {
  menuAdicionarAberto.value = false;
  anotacaoEdicao.value = null;
  modalAnotacaoAberto.value = true;
}

async function abrirCompromisso(id: number): Promise<void> {
  try {
    compromissoDetalhe.value = await buscarCompromisso(id);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function responderConviteDireto(id: number, aceito: boolean): Promise<void> {
  await responderConvite(id, { situacao: aceito ? SituacaoConvite.ACEITO : SituacaoConvite.RECUSADO });
  await carregarCalendario();
}

function aoTeclarDia(evento: KeyboardEvent, dia: Date): void {
  if (evento.key === 'Enter' || evento.key === ' ') {
    evento.preventDefault();
    abrirNovoEvento(dia);
    return;
  }
  const novoFoco = cal.moverFocoTeclado(evento.key);
  if (novoFoco) {
    evento.preventDefault();
    const el = document.querySelector<HTMLElement>(`[data-dia="${novoFoco}"]`);
    el?.focus();
  }
}

function nomeDiaCurto(d: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit' }).format(d);
}
</script>

<template>
  <LayoutModulo
    :titulo="ta.titulo"
    :subtitulo="ta.subtitulo"
    :migalhas="[{ rotulo: ta.titulo }]"
    rota-configuracoes="/agenda/configuracoes"
  >
    <template #acoes>
      <div class="relative">
        <BotaoBase :icone="ChevronDown" aria-haspopup="menu" :aria-expanded="menuAdicionarAberto" @click="menuAdicionarAberto = !menuAdicionarAberto">
          {{ ta.adicionar }}
        </BotaoBase>
        <div
          v-if="menuAdicionarAberto"
          role="menu"
          class="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-borda bg-superficie p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-texto hover:bg-canvas"
            @click="abrirNovoEvento()"
          >
            <Calendar class="h-4 w-4 text-primaria" aria-hidden="true" />
            {{ ta.novoEvento }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-texto hover:bg-canvas"
            @click="abrirNovaAnotacao()"
          >
            <StickyNote class="h-4 w-4 text-destaque" aria-hidden="true" />
            {{ ta.novaAnotacao }}
          </button>
        </div>
      </div>
    </template>

    <div class="grid gap-6 xl:grid-cols-4">
      <div class="space-y-4 xl:col-span-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <BotaoBase variante="secundario" :icone="ChevronLeft" :aria-label="ta.anterior" @click="cal.navegar(-1)" />
            <BotaoBase variante="secundario" @click="cal.irHoje()">{{ ta.hoje }}</BotaoBase>
            <BotaoBase variante="secundario" :icone="ChevronRight" :aria-label="ta.proximo" @click="cal.navegar(1)" />
            <h2 class="ml-2 text-base font-semibold capitalize text-texto">{{ cal.tituloPeriodo.value }}</h2>
          </div>
          <ControleSegmentado v-model="cal.visao.value" :opcoes="opcoesVisao" :rotulo="ta.titulo" />
        </div>

        <EstadoCarregando v-if="carregando" :linhas="6" />
        <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarCalendario" />

        <!-- Visão em Lista acessível (RF-AGE / WCAG) -->
        <div v-else-if="cal.visao.value === 'lista'" class="superficie p-4">
          <EstadoVazio v-if="ocorrencias.length === 0" :titulo="ta.semProximos" :icone="Calendar" />
          <ul v-else class="divide-y divide-borda">
            <li v-for="(oc, idx) in ocorrencias" :key="`${oc.id}-${idx}`" class="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <button type="button" class="text-left font-semibold text-texto hover:text-primaria" @click="abrirCompromisso(oc.id)">
                  {{ oc.titulo }}
                </button>
                <p class="numeros text-xs text-texto-secundario">
                  {{ oc.dia_inteiro ? ta.diaInteiro : `${formatarDataHora(oc.inicio_em)} – ${formatarDataHora(oc.termino_em)}` }}
                  <span v-if="oc.local"> · {{ oc.local }}</span>
                </p>
              </div>
              <span class="text-xs text-texto-apagado">{{ ta.origem[oc.origem] }}</span>
            </li>
          </ul>
        </div>

        <!-- Grade Mensal -->
        <div v-else-if="cal.visao.value === 'mes'" class="superficie overflow-hidden">
          <div class="grid grid-cols-7 gap-px bg-borda" role="grid" :aria-label="ta.titulo">
            <div
              v-for="dia in cal.diasVisiveis.value"
              :key="chaveDiaLocal(dia)"
              :data-dia="chaveDiaLocal(dia)"
              :tabindex="cal.diaFocado.value === chaveDiaLocal(dia) ? 0 : -1"
              role="gridcell"
              class="min-h-[96px] bg-superficie p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primaria"
              @keydown="aoTeclarDia($event, dia)"
            >
              <div class="flex items-center justify-between">
                <span
                  class="numeros text-xs font-semibold"
                  :class="chaveDiaLocal(dia) === hojeChave ? 'rounded-full bg-primaria px-1.5 py-0.5 text-white' : 'text-texto-secundario'"
                >
                  {{ dia.getDate() }}
                </span>
              </div>
              <div v-for="f in cal.feriadosDoDia(feriados, chaveDiaLocal(dia))" :key="f.id" class="mt-1 truncate rounded bg-alerta-suave px-1 py-0.5 text-[11px] font-medium text-alerta">
                {{ f.nome }}
              </div>
              <button
                v-for="oc in cal.ocorrenciasDoDia(ocorrencias, chaveDiaLocal(dia)).slice(0, 3)"
                :key="`${oc.id}-${oc.inicio_em}`"
                type="button"
                class="mt-1 block w-full truncate rounded bg-primaria-suave px-1.5 py-0.5 text-left text-[11px] font-medium text-primaria hover:bg-primaria hover:text-white"
                @click="abrirCompromisso(oc.id)"
              >
                {{ oc.titulo }}
              </button>
            </div>
          </div>
        </div>

        <!-- Grade Semanal / Diária por hora + faixa de dia inteiro -->
        <div v-else class="superficie overflow-x-auto">
          <div class="min-w-[640px]" role="grid" :aria-label="ta.titulo">
            <!-- Cabeçalho de dias -->
            <div class="grid border-b border-borda" :style="{ gridTemplateColumns: `64px repeat(${cal.diasVisiveis.value.length}, minmax(0, 1fr))` }">
              <div class="p-2 text-xs text-texto-apagado" />
              <div
                v-for="dia in cal.diasVisiveis.value"
                :key="chaveDiaLocal(dia)"
                :data-dia="chaveDiaLocal(dia)"
                :tabindex="cal.diaFocado.value === chaveDiaLocal(dia) ? 0 : -1"
                role="columnheader"
                class="border-l border-borda p-2 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primaria"
                @keydown="aoTeclarDia($event, dia)"
              >
                <span
                  class="numeros text-xs font-semibold capitalize"
                  :class="chaveDiaLocal(dia) === hojeChave ? 'text-primaria' : 'text-texto'"
                >
                  {{ nomeDiaCurto(dia) }}
                </span>
              </div>
            </div>

            <!-- Faixa de dia inteiro e feriados -->
            <div class="grid border-b border-borda bg-canvas/60" :style="{ gridTemplateColumns: `64px repeat(${cal.diasVisiveis.value.length}, minmax(0, 1fr))` }">
              <div class="p-2 text-[11px] font-medium text-texto-apagado">{{ ta.diaInteiro }}</div>
              <div v-for="dia in cal.diasVisiveis.value" :key="`all-${chaveDiaLocal(dia)}`" class="space-y-1 border-l border-borda p-1">
                <div v-for="f in cal.feriadosDoDia(feriados, chaveDiaLocal(dia))" :key="f.id" class="truncate rounded bg-alerta-suave px-1.5 py-0.5 text-[11px] font-medium text-alerta">
                  {{ ta.feriado }}: {{ f.nome }}
                </div>
                <button
                  v-for="oc in cal.ocorrenciasDoDia(ocorrencias, chaveDiaLocal(dia)).filter((o) => o.dia_inteiro)"
                  :key="`ai-${oc.id}`"
                  type="button"
                  class="block w-full truncate rounded bg-primaria-suave px-1.5 py-0.5 text-left text-[11px] font-medium text-primaria"
                  @click="abrirCompromisso(oc.id)"
                >
                  {{ oc.titulo }}
                </button>
              </div>
            </div>

            <!-- Grade por hora -->
            <div v-for="hora in horasDia" :key="hora" class="grid border-b border-borda/60" :style="{ gridTemplateColumns: `64px repeat(${cal.diasVisiveis.value.length}, minmax(0, 1fr))` }">
              <div class="numeros relative p-2 text-right text-xs text-texto-apagado">
                {{ String(hora).padStart(2, '0') }}:00
                <span v-if="hora === horaAtual" class="absolute right-0 top-1/2 h-0.5 w-2 bg-perigo" aria-hidden="true" />
              </div>
              <div
                v-for="dia in cal.diasVisiveis.value"
                :key="`h-${hora}-${chaveDiaLocal(dia)}`"
                class="relative min-h-[48px] border-l border-borda p-1"
              >
                <div v-if="hora === horaAtual && chaveDiaLocal(dia) === hojeChave" class="absolute inset-x-0 top-1/2 border-t-2 border-perigo" aria-hidden="true" />
                <button
                  v-for="oc in cal.ocorrenciasDoDia(ocorrencias, chaveDiaLocal(dia)).filter((o) => !o.dia_inteiro && new Date(o.inicio_em).getHours() === hora)"
                  :key="`o-${oc.id}-${oc.inicio_em}`"
                  type="button"
                  class="mb-1 block w-full truncate rounded bg-primaria-suave px-1.5 py-1 text-left text-xs font-medium text-primaria hover:bg-primaria hover:text-white"
                  @click="abrirCompromisso(oc.id)"
                >
                  {{ oc.titulo }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Painel lateral: Próximos 30 dias, Convites, Disponibilidade, Anotações -->
      <aside class="space-y-4">
        <section class="superficie p-4">
          <h2 class="text-sm font-semibold text-texto">{{ ta.proximos30 }}</h2>
          <p v-if="proximos.length === 0" class="mt-2 text-xs text-texto-apagado">{{ ta.semProximos }}</p>
          <ul v-else class="mt-2 space-y-2">
            <li v-for="(oc, idx) in proximos.slice(0, 6)" :key="`p-${oc.id}-${idx}`">
              <button type="button" class="w-full rounded-lg bg-canvas p-2 text-left text-xs hover:bg-primaria-suave" @click="abrirCompromisso(oc.id)">
                <p class="truncate font-semibold text-texto">{{ oc.titulo }}</p>
                <p class="numeros text-texto-apagado">{{ formatarDataHora(oc.inicio_em) }}</p>
              </button>
            </li>
          </ul>
        </section>

        <section v-if="convites.length > 0" class="superficie p-4">
          <h2 class="text-sm font-semibold text-texto">{{ ta.convitesPendentes }}</h2>
          <ul class="mt-2 space-y-2">
            <li v-for="c in convites" :key="c.id" class="rounded-lg border border-borda p-2.5 text-xs">
              <p class="font-semibold text-texto">{{ c.titulo }}</p>
              <p class="numeros text-texto-apagado">{{ formatarDataHora(c.inicio_em) }}</p>
              <div class="mt-2 flex gap-2">
                <BotaoBase tamanho="sm" @click="responderConviteDireto(c.id, true)">{{ ta.aceitar }}</BotaoBase>
                <BotaoBase tamanho="sm" variante="secundario" @click="responderConviteDireto(c.id, false)">{{ ta.recusar }}</BotaoBase>
              </div>
            </li>
          </ul>
        </section>

        <section class="superficie space-y-2 p-4">
          <h2 class="text-sm font-semibold text-texto">{{ ta.disponibilidadeTitulo }}</h2>
          <p class="text-xs text-texto-apagado">{{ ta.disponibilidadeAjuda }}</p>
          <BuscaPessoa v-model="colegaSelecionado" :rotulo="ta.disponibilidadeTitulo" :buscar="buscarColegas" />
          <div v-if="disponibilidadeColega" class="rounded-lg bg-canvas p-2.5 text-xs">
            <p v-if="disponibilidadeColega.ocupado.length === 0" class="font-medium text-sucesso">{{ ta.livre }}</p>
            <template v-else>
              <p class="font-semibold text-texto">{{ ta.ocupadoEm }}:</p>
              <ul class="mt-1 space-y-1">
                <li v-for="(faixa, i) in disponibilidadeColega.ocupado" :key="i" class="numeros flex items-center gap-1 text-alerta">
                  <Clock class="h-3 w-3" aria-hidden="true" />
                  {{ formatarDataHora(faixa.inicio_em) }} – {{ formatarDataHora(faixa.termino_em) }}
                </li>
              </ul>
            </template>
          </div>
        </section>

        <section class="superficie space-y-3 p-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-texto">{{ ta.anotacoesTitulo }}</h2>
            <button type="button" class="text-xs font-semibold text-primaria hover:underline" @click="abrirNovaAnotacao()">
              {{ ta.novaAnotacao }}
            </button>
          </div>
          <CampoTexto v-model="buscaAnotacao" :rotulo="t.comum.buscar" :placeholder="t.comum.buscar" />
          <p v-if="anotacoes.length === 0" class="text-xs text-texto-apagado">{{ ta.anotacoesVazio }}</p>
          <ul v-else class="space-y-2">
            <li v-for="an in anotacoes" :key="an.id" class="flex items-start justify-between gap-2 rounded-lg bg-canvas p-2.5 text-xs">
              <button type="button" class="min-w-0 flex-1 text-left" @click="anotacaoEdicao = an; modalAnotacaoAberto = true">
                <p class="truncate font-semibold text-texto">{{ an.titulo }}</p>
                <p v-if="an.etiquetas.length > 0" class="truncate text-texto-apagado">{{ an.etiquetas.join(', ') }}</p>
              </button>
              <button
                type="button"
                class="text-texto-apagado hover:text-perigo"
                :aria-label="t.comum.excluir"
                @click="excluirAnotacao(an.id).then(() => carregarAnotacoes())"
              >
                <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
      </aside>
    </div>

    <ModalEventoAgenda
      :aberto="modalEventoAberto"
      :evento-edicao="eventoEdicao"
      :data-inicial="dataInicialEvento"
      @fechar="modalEventoAberto = false"
      @salvo="modalEventoAberto = false; void carregarCalendario()"
    />
    <ModalAnotacaoAgenda
      :aberto="modalAnotacaoAberto"
      :anotacao-edicao="anotacaoEdicao"
      @fechar="modalAnotacaoAberto = false"
      @salvo="modalAnotacaoAberto = false; void carregarAnotacoes()"
    />
    <ModalDetalheEventoAgenda
      :compromisso="compromissoDetalhe"
      @fechar="compromissoDetalhe = null"
      @atualizado="compromissoDetalhe = null; void carregarCalendario()"
      @editar="(c) => { compromissoDetalhe = null; eventoEdicao = c; modalEventoAberto = true; }"
    />
  </LayoutModulo>
</template>
