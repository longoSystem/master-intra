<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ModuloCodigo, StatusChamado } from '@master-intra/contratos';
import { Clock, Lock, Send } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { calcularSlaVisual, useHelpDesk } from '@/composables/useHelpDesk';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

const route = useRoute();
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  chamadoAtual,
  interacoes,
  carregando,
  erro,
  naoEncontrado,
  carregarDetalhe,
  assumir,
  pausar,
  retomar,
  resolver,
  reabrir,
  enviarInteracao,
  avaliar,
} = useHelpDesk();

const chamadoId = computed(() => Number(route.params['id']));
const podeAtender = computed(() => auth.pode(ModuloCodigo.HLP, 'GERENCIAR'));

const mensagem = ref('');
const notaInterna = ref(false);
const notaSatisfacao = ref(5);
const comentarioSatisfacao = ref('');

async function executarAcao(op: () => Promise<void>, sucessoMsg: string): Promise<void> {
  try {
    await op();
    toast.sucesso(sucessoMsg);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function postarMensagem(): Promise<void> {
  if (!chamadoAtual.value || !mensagem.value.trim()) return;
  try {
    await enviarInteracao(chamadoAtual.value.id, {
      mensagem: mensagem.value.trim(),
      interna: notaInterna.value,
    });
    mensagem.value = '';
    notaInterna.value = false;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function enviarAvaliacao(): Promise<void> {
  if (!chamadoAtual.value) return;
  try {
    await avaliar(chamadoAtual.value.id, {
      nota: notaSatisfacao.value,
      comentario: comentarioSatisfacao.value.trim() || null,
    });
    toast.sucesso('Avaliação registrada. Obrigado!');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  if (Number.isFinite(chamadoId.value) && chamadoId.value > 0) {
    void carregarDetalhe(chamadoId.value);
  } else {
    naoEncontrado.value = true;
  }
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="chamadoAtual ? `#${chamadoAtual.numero} · ${chamadoAtual.titulo}` : t.helpdesk.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.helpdesk.titulo, para: '/help-desk' },
      { rotulo: chamadoAtual ? `#${chamadoAtual.numero}` : '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarDetalhe(chamadoId)" />

    <div v-else-if="chamadoAtual" class="space-y-5">
      <section class="rounded-xl border border-borda bg-superficie p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <EtiquetaStatus
              :texto="calcularSlaVisual(chamadoAtual).texto"
              :tom="calcularSlaVisual(chamadoAtual).tom"
              :icone="Clock"
            />
            <EtiquetaStatus :texto="chamadoAtual.status" tom="info" />
            <span class="text-xs text-texto-apagado">Prioridade {{ chamadoAtual.prioridade }}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <BotaoBase
              v-if="podeAtender && !chamadoAtual.atendente_id"
              tamanho="sm"
              @click="executarAcao(() => assumir(chamadoAtual!.id), 'Chamado assumido.')"
            >
              {{ t.helpdesk.acoes.assumir }}
            </BotaoBase>
            <BotaoBase
              v-if="podeAtender && chamadoAtual.status === StatusChamado.EM_ATENDIMENTO"
              tamanho="sm"
              variante="secundario"
              @click="executarAcao(() => pausar(chamadoAtual!.id), 'SLA pausado aguardando solicitante.')"
            >
              {{ t.helpdesk.acoes.pausar }}
            </BotaoBase>
            <BotaoBase
              v-if="podeAtender && chamadoAtual.status === StatusChamado.AGUARDANDO_SOLICITANTE"
              tamanho="sm"
              variante="secundario"
              @click="executarAcao(() => retomar(chamadoAtual!.id), 'Atendimento retomado.')"
            >
              {{ t.helpdesk.acoes.retomar }}
            </BotaoBase>
            <BotaoBase
              v-if="podeAtender && chamadoAtual.status !== StatusChamado.RESOLVIDO && chamadoAtual.status !== StatusChamado.ENCERRADO"
              tamanho="sm"
              @click="executarAcao(() => resolver(chamadoAtual!.id), 'Chamado resolvido.')"
            >
              {{ t.helpdesk.acoes.resolver }}
            </BotaoBase>
            <BotaoBase
              v-if="chamadoAtual.status === StatusChamado.RESOLVIDO"
              tamanho="sm"
              variante="secundario"
              @click="executarAcao(() => reabrir(chamadoAtual!.id), 'Chamado reaberto.')"
            >
              {{ t.helpdesk.acoes.reabrir }}
            </BotaoBase>
          </div>
        </div>

        <p class="whitespace-pre-line text-sm text-texto">{{ chamadoAtual.descricao_html }}</p>
        <p class="text-xs text-texto-secundario">
          Solicitante: {{ chamadoAtual.solicitante_nome }} · Grupo: {{ chamadoAtual.grupo_nome }} ·
          Atendente: {{ chamadoAtual.atendente_nome ?? 'Não atribuído' }}
        </p>
      </section>

      <section class="rounded-xl border border-borda bg-superficie p-5 space-y-4">
        <h2 class="text-base font-bold text-texto">{{ t.helpdesk.interacoes.titulo }}</h2>
        <ul class="space-y-3">
          <li
            v-for="item in interacoes"
            :key="item.id"
            class="rounded-xl border p-3 text-sm"
            :class="item.interna ? 'border-alerta/40 bg-alerta-suave/50' : 'border-borda bg-canvas'"
          >
            <div class="flex items-center justify-between gap-2 text-xs text-texto-secundario">
              <span class="font-semibold text-texto">{{ item.autor_nome }}</span>
              <div class="flex items-center gap-2">
                <EtiquetaStatus v-if="item.interna" :texto="t.helpdesk.interacoes.etiquetaInterna" tom="alerta" :icone="Lock" />
                <span class="tabular-nums">{{ formatarDataHora(item.criado_em) }}</span>
              </div>
            </div>
            <p class="mt-1 whitespace-pre-line text-texto">{{ item.mensagem }}</p>
          </li>
        </ul>

        <form class="space-y-3 border-t border-borda pt-4" @submit.prevent="postarMensagem">
          <CampoAreaTexto v-model="mensagem" :rotulo="t.helpdesk.interacoes.mensagem" obrigatorio :linhas="3" />
          <div class="flex flex-wrap items-center justify-between gap-3">
            <CaixaSelecao v-if="podeAtender" v-model="notaInterna" :rotulo="t.helpdesk.interacoes.notaInterna" />
            <BotaoBase tipo="submit" :icone="Send">{{ t.helpdesk.interacoes.enviar }}</BotaoBase>
          </div>
        </form>
      </section>

      <section
        v-if="chamadoAtual.status === StatusChamado.RESOLVIDO || chamadoAtual.status === StatusChamado.ENCERRADO"
        class="rounded-xl border border-borda bg-superficie p-5 space-y-3"
      >
        <h2 class="text-base font-bold text-texto">{{ t.helpdesk.avaliacao.titulo }}</h2>
        <form class="space-y-3" @submit.prevent="enviarAvaliacao">
          <CampoNumero v-model="notaSatisfacao" :rotulo="t.helpdesk.avaliacao.nota" :min="1" :max="5" />
          <CampoAreaTexto v-model="comentarioSatisfacao" :rotulo="t.helpdesk.avaliacao.comentario" :linhas="2" />
          <BotaoBase tipo="submit">{{ t.helpdesk.avaliacao.enviar }}</BotaoBase>
        </form>
      </section>
    </div>
  </LayoutModulo>
</template>
