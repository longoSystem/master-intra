<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { EscopoListaReserva, StatusReserva, type ReservaDto } from '@master-intra/contratos';
import { CheckCircle2, Download, KeyRound, XCircle } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import {
  baixarAnexoReserva,
  cancelarReserva,
  decidirReserva,
  listarReservas,
  registrarDevolucao,
  registrarRetirada,
} from '@/servicos/reservas';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const toast = useToastStore();
const t = useMensagens();
const tr = t.reservas;

const escopo = ref<EscopoListaReserva>(EscopoListaReserva.MINHAS);
const filtroStatus = ref<StatusReserva | 'TODOS'>('TODOS');

const lista = useListaPaginada<ReservaDto>((pagina) =>
  listarReservas({
    pagina,
    por_pagina: 15,
    escopo: escopo.value,
    status: filtroStatus.value === 'TODOS' ? undefined : filtroStatus.value,
  }),
);

const modalCancelar = ref<ReservaDto | null>(null);
const todaSerie = ref(false);
const modalDecidir = ref<{ reserva: ReservaDto; aprovar: boolean } | null>(null);
const motivoDecisao = ref('');
const modalRetirada = ref<{ reserva: ReservaDto; tipo: 'retirada' | 'devolucao' } | null>(null);
const estadoConservacao = ref('');
const quilometragem = ref<number | null>(null);
const processando = ref(false);

const opcoesEscopo = computed(() => [
  { valor: EscopoListaReserva.MINHAS, rotulo: tr.escopos.MINHAS },
  { valor: EscopoListaReserva.A_DECIDIR, rotulo: tr.escopos.A_DECIDIR },
  { valor: EscopoListaReserva.RESPONSAVEL, rotulo: tr.escopos.RESPONSAVEL },
]);

const opcoesStatus = computed(() => [
  { valor: 'TODOS' as const, rotulo: 'Todas' },
  { valor: StatusReserva.APROVADA, rotulo: tr.status.APROVADA },
  { valor: StatusReserva.AGUARDANDO, rotulo: tr.status.AGUARDANDO },
  { valor: StatusReserva.REJEITADA, rotulo: tr.status.REJEITADA },
  { valor: StatusReserva.PENDENTE, rotulo: tr.status.PENDENTE },
]);

function tomStatus(status: StatusReserva): TomStatus {
  if (status === StatusReserva.APROVADA || status === StatusReserva.UTILIZADA) return 'sucesso';
  if (status === StatusReserva.AGUARDANDO || status === StatusReserva.PENDENTE) return 'alerta';
  if (status === StatusReserva.REJEITADA || status === StatusReserva.EXPIRADA) return 'perigo';
  return 'neutro';
}

async function confirmarCancelamento(): Promise<void> {
  if (!modalCancelar.value) return;
  processando.value = true;
  try {
    await cancelarReserva(modalCancelar.value.id, { toda_serie: todaSerie.value });
    modalCancelar.value = null;
    toast.mostrar('Reserva cancelada.', 'sucesso');
    await lista.carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processando.value = false;
  }
}

async function confirmarDecisao(): Promise<void> {
  if (!modalDecidir.value) return;
  if (!modalDecidir.value.aprovar && !motivoDecisao.value.trim()) {
    toast.mostrar('Informe o motivo da rejeição.', 'info');
    return;
  }
  processando.value = true;
  try {
    await decidirReserva(modalDecidir.value.reserva.id, {
      aprovar: modalDecidir.value.aprovar,
      motivo: motivoDecisao.value.trim() || null,
    });
    modalDecidir.value = null;
    motivoDecisao.value = '';
    toast.mostrar('Decisão registrada.', 'sucesso');
    await lista.carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processando.value = false;
  }
}

async function confirmarRetirada(): Promise<void> {
  if (!modalRetirada.value) return;
  processando.value = true;
  const payload = { estado: estadoConservacao.value.trim() || null, quilometragem: quilometragem.value };
  try {
    if (modalRetirada.value.tipo === 'retirada') {
      await registrarRetirada(modalRetirada.value.reserva.id, payload);
    } else {
      await registrarDevolucao(modalRetirada.value.reserva.id, payload);
    }
    modalRetirada.value = null;
    estadoConservacao.value = '';
    quilometragem.value = null;
    toast.mostrar('Registro salvo.', 'sucesso');
    await lista.carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processando.value = false;
  }
}

async function baixarAnexo(id: number): Promise<void> {
  try {
    const blob = await baixarAnexoReserva(id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reserva-${id}-anexo`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

watch([escopo, filtroStatus], () => {
  void lista.reiniciar();
});

onMounted(() => {
  void lista.carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="tr.minhas"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/reservas' },
      { rotulo: tr.minhas },
    ]"
  >
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4">
        <ControleSegmentado v-model="escopo" :opcoes="opcoesEscopo" :rotulo="tr.minhas" />
        <ControleSegmentado v-model="filtroStatus" :opcoes="opcoesStatus" rotulo="Situação" />
      </div>

      <EstadoCarregando v-if="lista.carregando.value" :linhas="5" />
      <EstadoErro v-else-if="lista.erro.value" :mensagem="lista.erro.value" @tentar="lista.carregar()" />
      <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tr.vazioReservas" />

      <ul v-else class="space-y-3">
        <li v-for="r in lista.itens.value" :key="r.id" class="rounded-xl border border-borda bg-superficie p-4 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-semibold text-texto">{{ r.recurso.nome }}</span>
                <EtiquetaStatus :texto="tr.status[r.status]" :tom="tomStatus(r.status)" />
              </div>
              <p class="mt-1 text-sm text-texto-secundario">{{ r.finalidade }} · Solicitante: {{ r.solicitante.nome }}</p>
              <p v-if="r.horarios.length" class="numeros mt-1 text-xs text-texto-apagado">
                {{ formatarDataHora(r.horarios[0]?.inicio_em) }} – {{ formatarDataHora(r.horarios[r.horarios.length - 1]?.fim_em) }}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <BotaoBase v-if="r.tem_anexo" variante="secundario" :icone="Download" @click="baixarAnexo(r.id)">Anexo</BotaoBase>
              <BotaoBase v-if="r.pode_decidir" variante="primario" :icone="CheckCircle2" @click="modalDecidir = { reserva: r, aprovar: true }">
                Aprovar
              </BotaoBase>
              <BotaoBase v-if="r.pode_decidir" variante="perigo" :icone="XCircle" @click="modalDecidir = { reserva: r, aprovar: false }">
                Rejeitar
              </BotaoBase>
              <BotaoBase
                v-if="r.controla_retirada && r.status === StatusReserva.APROVADA && !r.retirada"
                variante="secundario"
                :icone="KeyRound"
                @click="modalRetirada = { reserva: r, tipo: 'retirada' }"
              >
                {{ tr.retirada.retirar }}
              </BotaoBase>
              <BotaoBase
                v-if="r.controla_retirada && r.retirada && !r.retirada.devolvido_em"
                variante="secundario"
                :icone="KeyRound"
                @click="modalRetirada = { reserva: r, tipo: 'devolucao' }"
              >
                {{ tr.retirada.devolver }}
              </BotaoBase>
              <BotaoBase v-if="r.pode_cancelar" variante="secundario" @click="todaSerie = false; modalCancelar = r">
                Cancelar
              </BotaoBase>
            </div>
          </div>
          <p v-if="r.motivo_decisao" class="rounded bg-canvas px-3 py-2 text-xs text-texto-secundario">
            Motivo: {{ r.motivo_decisao }}
          </p>
        </li>
      </ul>
    </div>

    <ModalBase :aberto="modalCancelar !== null" titulo="Cancelar reserva" @fechar="modalCancelar = null">
      <div class="space-y-3 text-sm">
        <p>Confirma o cancelamento desta reserva?</p>
        <CaixaSelecao v-if="modalCancelar?.serie_id" v-model="todaSerie" rotulo="Cancelar toda a série recorrente" />
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalCancelar = null">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase variante="perigo" :carregando="processando" @click="confirmarCancelamento">{{ t.comum.confirmar }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase
      :aberto="modalDecidir !== null"
      :titulo="modalDecidir?.aprovar ? 'Aprovar reserva' : 'Rejeitar reserva'"
      @fechar="modalDecidir = null"
    >
      <CampoAreaTexto v-model="motivoDecisao" rotulo="Motivo / observação" :obrigatorio="!modalDecidir?.aprovar" />
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalDecidir = null">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase
          :variante="modalDecidir?.aprovar ? 'primario' : 'perigo'"
          :carregando="processando"
          @click="confirmarDecisao"
        >
          {{ t.comum.confirmar }}
        </BotaoBase>
      </template>
    </ModalBase>

    <ModalBase
      :aberto="modalRetirada !== null"
      :titulo="modalRetirada?.tipo === 'retirada' ? tr.retirada.retirar : tr.retirada.devolver"
      @fechar="modalRetirada = null"
    >
      <div class="space-y-4">
        <CampoTexto v-model="estadoConservacao" :rotulo="tr.retirada.estado" />
        <CampoNumero v-model="quilometragem" :rotulo="tr.retirada.quilometragem" />
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalRetirada = null">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="processando" @click="confirmarRetirada">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
