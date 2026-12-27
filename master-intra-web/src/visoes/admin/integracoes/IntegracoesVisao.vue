<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-vue-next';
import {
  EscopoApi,
  EventoWebhook,
  type ChamadaApiDto,
  type CredencialApiDto,
  type EntregaWebhookDto,
  type WebhookDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useSegredoUnico, validarUrlWebhookHttps } from '@/composables/useIntegracoes';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import {
  atualizarWebhook,
  criarCredencialApi,
  criarWebhook,
  excluirWebhook,
  listarChamadasApi,
  listarCredenciaisApi,
  listarEntregasWebhook,
  listarWebhooks,
  reenviarEntregaWebhook,
  renovarCredencialApi,
  revogarCredencialApi,
} from '@/servicos/integracoes';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const toast = useToastStore();
const t = useMensagens();
const ti = t.integracoes;

const { segredoAtual, copiado, exibirSegredo, limparSegredo, copiarSegredo } = useSegredoUnico();

const aba = ref<'credenciais' | 'webhooks' | 'entregas' | 'chamadas'>('credenciais');
const carregando = ref(true);
const erro = ref<string | null>(null);

const credenciais = ref<CredencialApiDto[]>([]);
const webhooks = ref<WebhookDto[]>([]);
const entregas = ref<EntregaWebhookDto[]>([]);
const chamadas = ref<ChamadaApiDto[]>([]);
const somenteErros = ref(false);

const modalCredencial = ref(false);
const credNome = ref('');
const credEscopos = ref<EscopoApi[]>([EscopoApi.USUARIOS_LER]);
const credLimite = ref<number | null>(100);
const salvandoCred = ref(false);

const modalWebhook = ref(false);
const webhookEdicao = ref<WebhookDto | null>(null);
const whNome = ref('');
const whUrl = ref('');
const whEventos = ref<EventoWebhook[]>([EventoWebhook.USUARIO_CRIADO]);
const whAtivo = ref(true);
const salvandoWh = ref(false);

const abas: readonly Aba<'credenciais' | 'webhooks' | 'entregas' | 'chamadas'>[] = [
  { valor: 'credenciais', rotulo: ti.abas.credenciais },
  { valor: 'webhooks', rotulo: ti.abas.webhooks },
  { valor: 'entregas', rotulo: ti.abas.entregas },
  { valor: 'chamadas', rotulo: ti.abas.chamadas },
];

const todosEscopos = Object.values(EscopoApi);
const todosEventos = Object.values(EventoWebhook);

const rotuloAdicionar = computed(() => (aba.value === 'webhooks' ? ti.novoWebhook : ti.novaCredencial));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [c, w, e, ch] = await Promise.all([
      listarCredenciaisApi(1, 50),
      listarWebhooks(1, 50),
      listarEntregasWebhook({ pagina: 1, por_pagina: 30 }),
      listarChamadasApi({ pagina: 1, por_pagina: 40, somente_erros: somenteErros.value }),
    ]);
    credenciais.value = c.itens;
    webhooks.value = w.itens;
    entregas.value = e.itens;
    chamadas.value = ch.itens;
  } catch (err) {
    erro.value = extrairErro(err).mensagem;
  } finally {
    carregando.value = false;
  }
}

function abrirNovaCredencial(): void {
  credNome.value = '';
  credEscopos.value = [EscopoApi.USUARIOS_LER];
  credLimite.value = 100;
  modalCredencial.value = true;
}

async function salvarCredencial(): Promise<void> {
  if (!credNome.value.trim() || credEscopos.value.length === 0) {
    toast.erro('Informe o nome e ao menos um escopo.');
    return;
  }
  salvandoCred.value = true;
  try {
    const criada = await criarCredencialApi({
      nome: credNome.value.trim(),
      escopos: credEscopos.value,
      limite_por_minuto: Math.max(1, credLimite.value ?? 100),
      expira_em: null,
    });
    modalCredencial.value = false;
    exibirSegredo({
      titulo: criada.nome,
      identificador: `client_id: ${criada.client_id}`,
      segredo: criada.client_secret,
    });
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  } finally {
    salvandoCred.value = false;
  }
}

async function renovar(cred: CredencialApiDto): Promise<void> {
  try {
    const renovada = await renovarCredencialApi(cred.id, { expira_em: cred.expira_em });
    exibirSegredo({
      titulo: renovada.nome,
      identificador: `client_id: ${renovada.client_id}`,
      segredo: renovada.client_secret,
    });
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  }
}

async function revogar(id: number): Promise<void> {
  try {
    await revogarCredencialApi(id);
    toast.sucesso(t.comum.salvo);
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  }
}

function abrirWebhook(wh: WebhookDto | null): void {
  webhookEdicao.value = wh;
  if (wh) {
    whNome.value = wh.nome;
    whUrl.value = wh.url;
    whEventos.value = [...wh.eventos];
    whAtivo.value = wh.ativo;
  } else {
    whNome.value = '';
    whUrl.value = '';
    whEventos.value = [EventoWebhook.USUARIO_CRIADO];
    whAtivo.value = true;
  }
  modalWebhook.value = true;
}

async function salvarWh(): Promise<void> {
  if (!whNome.value.trim() || !validarUrlWebhookHttps(whUrl.value) || whEventos.value.length === 0) {
    toast.erro('Informe nome, URL HTTPS válida e ao menos um evento.');
    return;
  }
  salvandoWh.value = true;
  try {
    const payload = {
      nome: whNome.value.trim(),
      url: whUrl.value.trim(),
      eventos: whEventos.value,
      ativo: whAtivo.value,
    };
    if (webhookEdicao.value) {
      await atualizarWebhook(webhookEdicao.value.id, payload);
      modalWebhook.value = false;
      toast.sucesso(t.comum.salvo);
    } else {
      const criado = await criarWebhook(payload);
      modalWebhook.value = false;
      exibirSegredo({
        titulo: criado.nome,
        identificador: `URL: ${criado.url}`,
        segredo: criado.segredo,
      });
    }
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  } finally {
    salvandoWh.value = false;
  }
}

async function removerWh(id: number): Promise<void> {
  try {
    await excluirWebhook(id);
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  }
}

async function reenviar(id: number): Promise<void> {
  try {
    await reenviarEntregaWebhook(id);
    toast.sucesso('Reenvio solicitado.');
    await carregar();
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  }
}

watch(somenteErros, () => {
  void carregar();
});

onMounted(carregar);
</script>

<template>
  <LayoutModulo
    :titulo="ti.titulo"
    :subtitulo="ti.subtitulo"
    :migalhas="[{ rotulo: t.admin.titulo, para: '/admin' }, { rotulo: ti.titulo }]"
    :pode-adicionar="aba === 'credenciais' || aba === 'webhooks'"
    :rotulo-adicionar="rotuloAdicionar"
    @adicionar="aba === 'webhooks' ? abrirWebhook(null) : abrirNovaCredencial()"
  >
    <template #acoes>
      <a
        href="/api/v1/documentacao"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-borda bg-superficie px-4 text-sm font-semibold text-texto hover:bg-canvas"
      >
        <BookOpen class="h-4 w-4 text-primaria" aria-hidden="true" />
        {{ ti.abrirOpenApi }}
      </a>
    </template>

    <div class="flex flex-col gap-5">
      <AbasSublinhadas v-model="aba" :abas="abas" rotulo="Seções de integrações" />

      <EstadoCarregando v-if="carregando" />
      <EstadoErro v-else-if="erro" @tentar="carregar" />

      <!-- Credenciais -->
      <template v-else-if="aba === 'credenciais'">
        <EstadoVazio
          v-if="credenciais.length === 0"
          :icone="KeyRound"
          :titulo="ti.vazioCredenciais"
          :acao-rotulo="ti.novaCredencial"
          @acao="abrirNovaCredencial"
        />
        <ul v-else class="flex flex-col gap-3">
          <li v-for="cred in credenciais" :key="cred.id" class="superficie flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-base font-semibold text-texto">{{ cred.nome }}</h2>
                <EtiquetaStatus
                  :texto="cred.revogada_em ? ti.revogada : ti.ativa"
                  :tom="cred.revogada_em ? 'perigo' : 'sucesso'"
                  :icone="cred.revogada_em ? XCircle : CheckCircle2"
                />
              </div>
              <p class="mt-1 font-mono text-xs text-texto-secundario">client_id: {{ cred.client_id }}</p>
              <p class="mt-1 text-xs text-texto-apagado">
                Escopos: {{ cred.escopos.map((e) => ti.escopos[e]).join(', ') }} ·
                <span class="numeros">Limite: {{ cred.limite_por_minuto }}/min</span>
              </p>
            </div>
            <div v-if="!cred.revogada_em" class="flex items-center gap-2">
              <BotaoBase variacao="secundario" :icone="RefreshCw" @click="renovar(cred)">{{ ti.renovarSegredo }}</BotaoBase>
              <BotaoBase variacao="perigo" @click="revogar(cred.id)">{{ ti.revogar }}</BotaoBase>
            </div>
          </li>
        </ul>
      </template>

      <!-- Webhooks -->
      <template v-else-if="aba === 'webhooks'">
        <EstadoVazio
          v-if="webhooks.length === 0"
          :icone="Webhook"
          :titulo="ti.vazioWebhooks"
          :acao-rotulo="ti.novoWebhook"
          @acao="abrirWebhook(null)"
        />
        <ul v-else class="flex flex-col gap-3">
          <li v-for="wh in webhooks" :key="wh.id" class="superficie flex flex-wrap items-center justify-between gap-4 p-4">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <h2 class="text-base font-semibold text-texto">{{ wh.nome }}</h2>
                <EtiquetaStatus :texto="wh.ativo ? ti.ativa : 'Inativo'" :tom="wh.ativo ? 'sucesso' : 'neutro'" />
              </div>
              <p class="mt-1 truncate font-mono text-xs text-texto-secundario">{{ wh.url }}</p>
              <p class="mt-1 text-xs text-texto-apagado">Eventos: {{ wh.eventos.map((ev) => ti.eventos[ev]).join(', ') }}</p>
            </div>
            <div class="flex items-center gap-2">
              <BotaoBase variacao="fantasma" @click="abrirWebhook(wh)">{{ t.comum.editar }}</BotaoBase>
              <BotaoBase variacao="fantasma" :icone="Trash2" @click="removerWh(wh.id)">{{ t.comum.excluir }}</BotaoBase>
            </div>
          </li>
        </ul>
      </template>

      <!-- Entregas -->
      <template v-else-if="aba === 'entregas'">
        <EstadoVazio v-if="entregas.length === 0" :icone="Webhook" :titulo="ti.vazioEntregas" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="ent in entregas" :key="ent.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-medium text-texto">{{ ti.eventos[ent.evento] }} · Webhook #{{ ent.webhook_id }}</p>
              <p class="numeros text-xs text-texto-secundario">
                Tentativas: {{ ent.tentativas }}
                <template v-if="ent.ultimo_status_http"> · HTTP {{ ent.ultimo_status_http }}</template>
                · {{ formatarDataHora(ent.criado_em) }}
              </p>
              <p v-if="ent.ultimo_erro" class="text-xs text-perigo">{{ ent.ultimo_erro }}</p>
            </div>
            <div class="flex items-center gap-2">
              <EtiquetaStatus
                :texto="ti.statusEntrega[ent.status]"
                :tom="ent.status === 'ENTREGUE' ? 'sucesso' : ent.status === 'FALHOU' ? 'perigo' : 'alerta'"
              />
              <BotaoBase v-if="ent.status === 'FALHOU'" variacao="secundario" :icone="RotateCcw" @click="reenviar(ent.id)">
                {{ ti.reenviar }}
              </BotaoBase>
            </div>
          </li>
        </ul>
      </template>

      <!-- Chamadas -->
      <template v-else>
        <div class="flex items-center justify-between">
          <CaixaSelecao v-model="somenteErros" :rotulo="ti.somenteErros" />
        </div>
        <EstadoVazio v-if="chamadas.length === 0" :icone="Activity" :titulo="ti.vazioChamadas" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="ch in chamadas" :key="ch.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-mono text-xs font-semibold text-texto">{{ ch.metodo }} {{ ch.rota }}</p>
              <p class="numeros text-xs text-texto-apagado">
                {{ formatarDataHora(ch.criado_em) }} · {{ ch.duracao_ms }} ms
                <template v-if="ch.erro_codigo"> · {{ ch.erro_codigo }}</template>
              </p>
            </div>
            <EtiquetaStatus
              :texto="`HTTP ${ch.status_http}`"
              :tom="ch.status_http >= 400 ? 'perigo' : 'sucesso'"
            />
          </li>
        </ul>
      </template>
    </div>

    <!-- Modal Credencial -->
    <ModalBase v-model:aberto="modalCredencial" :titulo="ti.novaCredencial" largura="md">
      <form class="flex flex-col gap-4" @submit.prevent="salvarCredencial">
        <CampoTexto v-model="credNome" rotulo="Nome da integração" obrigatorio :maximo="150" />
        <CampoNumero v-model="credLimite" rotulo="Limite por minuto" :minimo="1" :maximo="1000" />
        <div>
          <p class="mb-2 text-sm font-medium text-texto">Escopos</p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label v-for="esc in todosEscopos" :key="esc" class="flex items-center gap-2 text-sm text-texto">
              <input v-model="credEscopos" type="checkbox" :value="esc" class="h-4 w-4 rounded border-borda text-primaria" />
              {{ ti.escopos[esc] }}
            </label>
          </div>
        </div>
        <div class="flex justify-end gap-2 border-t border-borda pt-3">
          <BotaoBase variacao="fantasma" @click="modalCredencial = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :icone="Plus" :carregando="salvandoCred">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <!-- Modal Webhook -->
    <ModalBase v-model:aberto="modalWebhook" :titulo="webhookEdicao ? t.comum.editar : ti.novoWebhook" largura="md">
      <form class="flex flex-col gap-4" @submit.prevent="salvarWh">
        <CampoTexto v-model="whNome" rotulo="Nome" obrigatorio :maximo="150" />
        <CampoTexto v-model="whUrl" rotulo="URL de destino (HTTPS)" obrigatorio placeholder="https://..." :maximo="500" />
        <CaixaSelecao v-model="whAtivo" rotulo="Webhook ativo" />
        <div>
          <p class="mb-2 text-sm font-medium text-texto">Eventos</p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label v-for="ev in todosEventos" :key="ev" class="flex items-center gap-2 text-sm text-texto">
              <input v-model="whEventos" type="checkbox" :value="ev" class="h-4 w-4 rounded border-borda text-primaria" />
              {{ ti.eventos[ev] }}
            </label>
          </div>
        </div>
        <div class="flex justify-end gap-2 border-t border-borda pt-3">
          <BotaoBase variacao="fantasma" @click="modalWebhook = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvandoWh">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <!-- Modal de exibição única do segredo (RF-API-07) -->
    <ModalBase
      :aberto="segredoAtual !== null"
      :titulo="ti.segredoUnicoTitulo"
      largura="md"
      @update:aberto="!$event && limparSegredo()"
    >
      <div v-if="segredoAtual" class="flex flex-col gap-4">
        <div class="flex items-start gap-3 rounded-lg border border-alerta/40 bg-alerta-suave p-3 text-xs text-alerta">
          <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{{ ti.segredoUnicoAviso }}</p>
        </div>
        <div>
          <p class="text-sm font-semibold text-texto">{{ segredoAtual.titulo }}</p>
          <p class="font-mono text-xs text-texto-secundario">{{ segredoAtual.identificador }}</p>
        </div>
        <div class="rounded-lg border border-borda bg-canvas p-3 font-mono text-xs break-all text-texto">
          {{ segredoAtual.segredo }}
        </div>
        <div class="flex justify-end gap-2">
          <BotaoBase variacao="secundario" :icone="Copy" @click="copiarSegredo">
            {{ copiado ? 'Copiado!' : 'Copiar segredo' }}
          </BotaoBase>
          <BotaoBase @click="limparSegredo">{{ t.comum.fechar }}</BotaoBase>
        </div>
      </div>
    </ModalBase>
  </LayoutModulo>
</template>
