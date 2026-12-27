<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  FrequenciaRecorrencia,
  SituacaoDiaRecurso,
  type AnexoDto,
  type DiaRecursoDto,
  type HorarioRecursoDto,
  type RecursoDto,
  type RevisaoReservaDto,
} from '@master-intra/contratos';
import { AlertTriangle, CalendarCheck, ChevronLeft, ChevronRight, Layers } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useImagemProtegida } from '@/composables/useImagemProtegida';
import { useMensagens } from '@/composables/useMensagens';
import {
  ehConflitoReserva,
  formatarMinutosHora,
  hojeCivilIso,
  mesAtualIso,
  somarMesIso,
  validarRepeticaoReserva,
} from '@/composables/useReservas';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  baixarFotoRecurso,
  buscarRecurso,
  consultarCalendarioRecurso,
  consultarHorariosRecurso,
  criarReserva,
  verificarReserva,
} from '@/servicos/reservas';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil } from '@/utils/formatacao';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tr = t.reservas;

const recursoId = computed(() => Number(route.params['id']));
const recurso = ref<RecursoDto | null>(null);
const fotoChave = computed(() => (recurso.value?.tem_foto ? recurso.value.id : null));
const { url: fotoUrl } = useImagemProtegida(fotoChave, baixarFotoRecurso);

const mesAtual = ref(mesAtualIso());
const diasMes = ref<DiaRecursoDto[]>([]);
const dataSelecionada = ref(hojeCivilIso());
const horarios = ref<HorarioRecursoDto[]>([]);
const selecionados = ref<number[]>([]);

const repetir = ref(false);
const frequencia = ref<'DIARIA' | 'SEMANAL' | 'MENSAL'>(FrequenciaRecorrencia.SEMANAL);
const repetirAte = ref<string | null>(null);
const finalidade = ref('');
const observacoes = ref('');
const anexos = ref<AnexoDto[]>([]);
const errosForm = ref<{ finalidade?: string; horarios?: string; repeticao?: string }>({});
const avisoConflito = ref<string | null>(null);

const revisao = ref<RevisaoReservaDto | null>(null);
const somenteLivres = ref(false);
const carregando = ref(true);
const erro = ref<string | null>(null);
const verificando = ref(false);
const confirmando = ref(false);

async function carregarCalendario(): Promise<void> {
  diasMes.value = await consultarCalendarioRecurso(recursoId.value, { mes: mesAtual.value });
}

async function carregarHorarios(): Promise<void> {
  selecionados.value = [];
  horarios.value = await consultarHorariosRecurso(recursoId.value, dataSelecionada.value);
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    recurso.value = await buscarRecurso(recursoId.value);
    await Promise.all([carregarCalendario(), carregarHorarios()]);
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await router.replace({ name: 'sem-acesso' });
      return;
    }
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function classeDia(dia: DiaRecursoDto): string {
  const selecionado = dia.data === dataSelecionada.value;
  const base = selecionado ? 'ring-2 ring-primaria font-bold' : '';
  if (dia.situacao === SituacaoDiaRecurso.DISPONIVEL) return `${base} bg-sucesso-suave text-sucesso`;
  if (dia.situacao === SituacaoDiaRecurso.PARCIAL) return `${base} bg-alerta-suave text-alerta`;
  return `${base} bg-canvas text-texto-apagado`;
}

function alternarHorario(inicioMinutos: number): void {
  avisoConflito.value = null;
  selecionados.value = selecionados.value.includes(inicioMinutos)
    ? selecionados.value.filter((h) => h !== inicioMinutos)
    : [...selecionados.value, inicioMinutos].sort((a, b) => a - b);
}

async function abrirRevisao(): Promise<void> {
  errosForm.value = {};
  avisoConflito.value = null;
  if (selecionados.value.length === 0) {
    errosForm.value.horarios = 'Selecione pelo menos um horário disponível.';
    return;
  }
  if (!finalidade.value.trim()) {
    errosForm.value.finalidade = t.comum.obrigatorio;
    return;
  }
  const erroRep = validarRepeticaoReserva(dataSelecionada.value, repetir.value, repetirAte.value);
  if (erroRep) {
    errosForm.value.repeticao = erroRep;
    return;
  }

  verificando.value = true;
  try {
    revisao.value = await verificarReserva({
      recurso_id: recursoId.value,
      data: dataSelecionada.value,
      horarios: selecionados.value,
      repeticao: repetir.value && repetirAte.value ? { frequencia: frequencia.value, intervalo: 1, ate: repetirAte.value } : null,
    });
    somenteLivres.value = false;
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    verificando.value = false;
  }
}

async function confirmar(): Promise<void> {
  if (!revisao.value) return;
  confirmando.value = true;
  try {
    await criarReserva({
      recurso_id: recursoId.value,
      data: dataSelecionada.value,
      horarios: selecionados.value,
      repeticao: repetir.value && repetirAte.value ? { frequencia: frequencia.value, intervalo: 1, ate: repetirAte.value } : null,
      finalidade: finalidade.value.trim(),
      observacoes: observacoes.value.trim() || null,
      anexo_id: anexos.value[0]?.id ?? null,
      somente_livres: somenteLivres.value,
    });
    revisao.value = null;
    toast.mostrar('Reserva registrada com sucesso.', 'sucesso');
    await router.push('/reservas/minhas');
  } catch (e) {
    if (ehConflitoReserva(e)) {
      revisao.value = null;
      avisoConflito.value = tr.reserva.conflito409;
      await Promise.all([carregarCalendario(), carregarHorarios()]);
      return;
    }
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    confirmando.value = false;
  }
}

watch(mesAtual, () => {
  void carregarCalendario();
});

watch(dataSelecionada, () => {
  void carregarHorarios();
});

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="recurso?.nome ?? tr.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/reservas' },
      { rotulo: recurso?.nome ?? '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="8" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else-if="recurso" class="grid gap-6 lg:grid-cols-12">
      <aside class="space-y-4 lg:col-span-5">
        <div class="overflow-hidden rounded-xl border border-borda bg-superficie">
          <div class="h-48 w-full bg-canvas">
            <img v-if="fotoUrl" :src="fotoUrl" :alt="recurso.nome" class="h-full w-full object-cover" />
            <div v-else class="flex h-full items-center justify-center text-texto-apagado">
              <Layers class="h-10 w-10" aria-hidden="true" />
            </div>
          </div>
          <div class="p-4 space-y-2 text-sm">
            <p v-if="recurso.descricao" class="text-texto">{{ recurso.descricao }}</p>
            <p class="text-xs text-texto-secundario">
              {{ recurso.exige_aprovacao ? tr.reserva.exigeAutorizacao : tr.reserva.aprovacaoAutomatica }}
            </p>
            <div v-if="recurso.regras_uso" class="rounded-lg border border-borda bg-canvas p-3 text-xs text-texto-secundario">
              <p class="font-semibold text-texto">Regras de uso</p>
              <p class="mt-1 whitespace-pre-line">{{ recurso.regras_uso }}</p>
            </div>
          </div>
        </div>

        <section class="rounded-xl border border-borda bg-superficie p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-texto">Calendário ({{ mesAtual }})</h2>
            <div class="flex gap-1">
              <BotaoBase variante="secundario" :icone="ChevronLeft" aria-label="Mês anterior" @click="mesAtual = somarMesIso(mesAtual, -1)" />
              <BotaoBase variante="secundario" :icone="ChevronRight" aria-label="Próximo mês" @click="mesAtual = somarMesIso(mesAtual, 1)" />
            </div>
          </div>

          <div class="grid grid-cols-7 gap-1.5">
            <button
              v-for="dia in diasMes"
              :key="dia.data"
              type="button"
              class="numeros flex min-h-[40px] items-center justify-center rounded-lg text-xs transition-colors"
              :class="classeDia(dia)"
              @click="dataSelecionada = dia.data"
            >
              {{ dia.data.slice(8, 10) }}
            </button>
          </div>

          <div class="flex flex-wrap gap-3 pt-2 text-xs text-texto-secundario">
            <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-sucesso" /> {{ tr.calendario.disponivel }}</span>
            <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-alerta" /> {{ tr.calendario.parcial }}</span>
            <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-borda" /> {{ tr.calendario.indisponivel }}</span>
          </div>
        </section>
      </aside>

      <section class="space-y-5 lg:col-span-7">
        <div v-if="avisoConflito" role="alert" class="flex items-start gap-3 rounded-xl border border-perigo bg-perigo-suave p-4 text-sm text-perigo">
          <AlertTriangle class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{{ avisoConflito }}</p>
        </div>

        <div class="rounded-xl border border-borda bg-superficie p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-texto">
              {{ tr.reserva.selecionarHorarios }} — <span class="numeros">{{ formatarDataCivil(dataSelecionada) }}</span>
            </h2>
          </div>

          <div class="grid gap-2 sm:grid-cols-2">
            <button
              v-for="slot in horarios"
              :key="slot.inicio_minutos"
              type="button"
              :disabled="!slot.disponivel"
              class="flex flex-col items-start rounded-lg border p-3 text-left text-sm transition-colors"
              :class="
                !slot.disponivel
                  ? 'cursor-not-allowed border-borda bg-canvas text-texto-apagado'
                  : selecionados.includes(slot.inicio_minutos)
                    ? 'border-primaria bg-primaria-suave text-primaria'
                    : 'border-borda hover:bg-canvas'
              "
              @click="alternarHorario(slot.inicio_minutos)"
            >
              <span class="numeros font-semibold">
                {{ formatarMinutosHora(slot.inicio_minutos) }} – {{ formatarMinutosHora(slot.fim_minutos) }}
              </span>
              <span v-if="slot.reserva" class="mt-1 text-xs">
                {{ slot.reserva.solicitante.nome }} · {{ tr.status[slot.reserva.status] }} — {{ slot.reserva.finalidade }}
              </span>
              <span v-else class="mt-1 text-xs text-sucesso">Livre</span>
            </button>
          </div>
          <p v-if="errosForm.horarios" class="text-sm text-perigo" role="alert">{{ errosForm.horarios }}</p>
        </div>

        <form class="space-y-4 rounded-xl border border-borda bg-superficie p-5" @submit.prevent="abrirRevisao">
          <CampoTexto v-model="finalidade" :rotulo="tr.reserva.finalidade" obrigatorio :erro="errosForm.finalidade" />
          <CampoAreaTexto v-model="observacoes" :rotulo="tr.reserva.observacoes" />

          <div class="space-y-3 border-t border-borda pt-3">
            <CaixaSelecao v-model="repetir" :rotulo="tr.reserva.repetir" />
            <div v-if="repetir" class="grid gap-3 sm:grid-cols-2">
              <CampoSelecao
                v-model="frequencia"
                :rotulo="tr.reserva.frequencia"
                :opcoes="[
                  { valor: FrequenciaRecorrencia.DIARIA, rotulo: 'Diária' },
                  { valor: FrequenciaRecorrencia.SEMANAL, rotulo: 'Semanal' },
                  { valor: FrequenciaRecorrencia.MENSAL, rotulo: 'Mensal' },
                ]"
              />
              <CampoDataCivil v-model="repetirAte" :rotulo="tr.reserva.ate" obrigatorio :erro="errosForm.repeticao" />
            </div>
          </div>

          <UploadAnexos v-model="anexos" :maximo="1" :rotulo="tr.reserva.anexo" />

          <div class="flex justify-end border-t border-borda pt-4">
            <BotaoBase tipo="submit" :icone="CalendarCheck" :carregando="verificando">
              {{ tr.reserva.revisar }}
            </BotaoBase>
          </div>
        </form>
      </section>
    </div>

    <ModalBase v-if="revisao" :aberto="revisao !== null" :titulo="tr.reserva.revisar" largura="lg" @fechar="revisao = null">
      <div class="space-y-4 text-sm">
        <p class="font-medium text-texto">Recurso: {{ revisao.recurso.nome }}</p>
        <p class="text-xs text-texto-secundario">
          Datas livres: <span class="numeros font-semibold">{{ revisao.datas_livres.map(formatarDataCivil).join(', ') || 'Nenhuma' }}</span>
        </p>
        <div v-if="revisao.conflitos.length" class="rounded-lg border border-alerta bg-alerta-suave p-3 space-y-2">
          <p class="font-semibold text-alerta">Conflitos encontrados:</p>
          <ul class="list-disc pl-5 text-xs text-texto">
            <li v-for="c in revisao.conflitos" :key="c.data">{{ formatarDataCivil(c.data) }} — {{ c.motivo }}</li>
          </ul>
          <CaixaSelecao v-model="somenteLivres" :rotulo="tr.reserva.seguirSomenteLivres" />
        </div>
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="revisao = null">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase
          :desabilitado="revisao.datas_livres.length === 0 || (revisao.conflitos.length > 0 && !somenteLivres)"
          :carregando="confirmando"
          @click="confirmar"
        >
          {{ tr.reserva.confirmar }}
        </BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
