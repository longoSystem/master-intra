<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CheckCircle2, Clock, Mail, Plus, Send, XCircle } from 'lucide-vue-next';
import { StatusNewsletter, type NewsletterDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { criarNewsletter, enviarNewsletterAgora, listarNewsletters } from '@/servicos/canais';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-CAN-04/05: Newsletters com editor, agendamento, envio e métricas. */
const t = useMensagens();
const tn = t.canais.newsletters;
const auth = useAuthStore();
const toast = useToastStore();

const podeGerenciar = computed(() => auth.pode('CAN', 'GERENCIAR'));
const lista = useListaPaginada<NewsletterDto>((p) => listarNewsletters(p));

const modalAberto = ref(false);
const titulo = ref('');
const assunto = ref('');
const corpoHtml = ref('');
const agendadaEm = ref('');
const salvando = ref(false);

function badgeStatus(status: StatusNewsletter): { texto: string; tom: TomStatus; icone: typeof CheckCircle2 } {
  if (status === StatusNewsletter.ENVIADA) return { texto: tn.status.ENVIADA, tom: 'sucesso', icone: CheckCircle2 };
  if (status === StatusNewsletter.CANCELADA) return { texto: tn.status.CANCELADA, tom: 'perigo', icone: XCircle };
  if (status === StatusNewsletter.AGENDADA || status === StatusNewsletter.ENVIANDO) {
    return { texto: tn.status[status], tom: 'alerta', icone: Clock };
  }
  return { texto: tn.status.RASCUNHO, tom: 'neutro', icone: Mail };
}

async function salvar(): Promise<void> {
  if (!titulo.value.trim() || !assunto.value.trim() || !corpoHtml.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    await criarNewsletter({
      titulo: titulo.value.trim(),
      assunto: assunto.value.trim(),
      corpo_html: corpoHtml.value.trim(),
      agendada_em: agendadaEm.value ? new Date(agendadaEm.value).toISOString() : null,
    });
    modalAberto.value = false;
    titulo.value = '';
    assunto.value = '';
    corpoHtml.value = '';
    agendadaEm.value = '';
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function dispararAgora(n: NewsletterDto): Promise<void> {
  try {
    await enviarNewsletterAgora(n.id, {});
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  if (podeGerenciar.value) void lista.carregar();
});
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ t.canais.abas.newsletters }}</h2>
      <BotaoBase v-if="podeGerenciar" :icone="Plus" @click="modalAberto = true">{{ tn.nova }}</BotaoBase>
    </div>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tn.vazio" />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article v-for="n in lista.itens.value" :key="n.id" class="superficie space-y-3 p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="truncate text-base font-bold text-texto">{{ n.titulo }}</h3>
            <p class="truncate text-sm text-texto-secundario">{{ n.assunto }}</p>
          </div>
          <EtiquetaStatus
            :texto="badgeStatus(n.status).texto"
            :tom="badgeStatus(n.status).tom"
            :icone="badgeStatus(n.status).icone"
          />
        </div>

        <div class="grid grid-cols-4 gap-2 rounded-xl bg-canvas p-3 text-center">
          <div>
            <p class="text-xs text-texto-apagado">{{ tn.metricas.enviados }}</p>
            <p class="text-base font-bold tabular-nums text-texto">{{ n.metricas.enviados }}</p>
          </div>
          <div>
            <p class="text-xs text-texto-apagado">{{ tn.metricas.aberturas }}</p>
            <p class="text-base font-bold tabular-nums text-primaria">{{ n.metricas.aberturas }}</p>
          </div>
          <div>
            <p class="text-xs text-texto-apagado">{{ tn.metricas.cliques }}</p>
            <p class="text-base font-bold tabular-nums text-sucesso">{{ n.metricas.cliques }}</p>
          </div>
          <div>
            <p class="text-xs text-texto-apagado">{{ tn.metricas.falhas }}</p>
            <p class="text-base font-bold tabular-nums text-perigo">{{ n.metricas.falhas }}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-texto-apagado">
          <span v-if="n.agendada_em" class="tabular-nums">{{ formatarDataHora(n.agendada_em) }}</span>
          <span v-else-if="n.enviada_em" class="tabular-nums">{{ formatarDataHora(n.enviada_em) }}</span>
          <span v-else />
          <BotaoBase
            v-if="podeGerenciar && (n.status === StatusNewsletter.RASCUNHO || n.status === StatusNewsletter.AGENDADA)"
            variante="secundario"
            tamanho="sm"
            :icone="Send"
            @click="dispararAgora(n)"
          >
            {{ tn.enviarAgora }}
          </BotaoBase>
        </div>
      </article>
    </div>

    <ModalBase :aberto="modalAberto" :titulo="tn.nova" largura="lg" @fechar="modalAberto = false">
      <form class="space-y-4" @submit.prevent="salvar">
        <CampoTexto v-model="titulo" :rotulo="tn.titulo" obrigatorio />
        <CampoTexto v-model="assunto" :rotulo="tn.assunto" obrigatorio />
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            {{ tn.corpo }} <span class="text-perigo">*</span>
          </label>
          <textarea
            v-model="corpoHtml"
            rows="6"
            required
            class="w-full rounded-lg border border-borda bg-superficie p-3 text-sm text-texto focus:border-primaria focus:outline-none"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">{{ tn.agendadaEm }}</label>
          <input
            v-model="agendadaEm"
            type="datetime-local"
            class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto focus:border-primaria focus:outline-none"
          />
        </div>
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
