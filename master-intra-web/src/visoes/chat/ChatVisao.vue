<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Check,
  CheckCheck,
  Paperclip,
  Reply,
  Search,
  Send,
  Settings2,
  Trash2,
  Users,
  Video,
  Wifi,
  WifiOff,
  X,
} from 'lucide-vue-next';
import {
  StatusPresencaChat,
  TipoConversa,
  type ConversaResumoDto,
  type MensagemChatDto,
  type ReuniaoOnlineDto,
} from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useChatTempoReal } from '@/composables/useChatTempoReal';
import { useMensagens } from '@/composables/useMensagens';
import { enviarAnexo } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import { useToastStore } from '@/stores/toast';
import { formatarContador, formatarDataHora } from '@/utils/formatacao';
import ModalGerenciarGrupo from '@/visoes/chat/ModalGerenciarGrupo.vue';
import ModalNovaConversa from '@/visoes/chat/ModalNovaConversa.vue';
import ModalReuniaoOnline from '@/visoes/chat/ModalReuniaoOnline.vue';

/** RF-CHT-01..08: Chat em tempo real (WS + fallback polling), grupos, anexos, recibos e reuniões online. */
const t = useMensagens();
const tc = t.chat;
const auth = useAuthStore();
const store = useChatStore();
const toast = useToastStore();

const textoMensagem = ref('');
const enviando = ref(false);
const respondendoA = ref<MensagemChatDto | null>(null);
const anexoId = ref<number | null>(null);
const anexoNome = ref<string | null>(null);
const inputArquivo = ref<HTMLInputElement | null>(null);

const termoBusca = ref('');
const resultadosBusca = ref<MensagemChatDto[] | null>(null);
const buscando = ref(false);

const modalNovaAberto = ref(false);
const modalGrupoAberto = ref(false);
const modalReuniaoAberto = ref(false);

const tempoReal = useChatTempoReal({
  aoEvento: (ev) => store.aplicarEventoWs(ev),
  aoSincronizarPolling: () => store.sincronizarPolling(),
});

const podeCriar = computed(() => auth.pode('CHT', 'CRIAR'));

function tituloConversa(c: ConversaResumoDto): string {
  if (c.tipo === TipoConversa.GRUPO) return c.titulo ?? tc.modalConversa.grupo;
  const outro = c.participantes.find((p) => p.usuario.id !== auth.usuario?.id);
  return outro?.usuario.nome ?? c.titulo ?? tc.titulo;
}

function presencaConversa(c: ConversaResumoDto): StatusPresencaChat | undefined {
  if (c.tipo === TipoConversa.GRUPO) return undefined;
  return c.participantes.find((p) => p.usuario.id !== auth.usuario?.id)?.presenca;
}

function corPresenca(status?: StatusPresencaChat): string {
  if (status === StatusPresencaChat.ONLINE) return 'bg-sucesso';
  if (status === StatusPresencaChat.AUSENTE) return 'bg-alerta';
  return 'bg-texto-apagado';
}

function statusRecibo(m: MensagemChatDto): 'lida' | 'entregue' | 'enviada' {
  const outros = m.recibos.filter((r) => r.usuario_id !== auth.usuario?.id);
  if (outros.some((r) => r.lida_em)) return 'lida';
  if (outros.some((r) => r.entregue_em)) return 'entregue';
  return 'enviada';
}

function textoRespondido(respostaId: number | null): string | null {
  if (!respostaId) return null;
  const alvo = store.mensagensAtivas.find((m) => m.id === respostaId);
  if (!alvo) return `#${respostaId}`;
  return alvo.removida ? tc.mensagemRemovida : (alvo.conteudo_texto ?? tc.anexar);
}

async function aoAnexarArquivo(ev: Event): Promise<void> {
  const alvo = ev.target as HTMLInputElement;
  const arquivo = alvo.files?.[0];
  alvo.value = '';
  if (!arquivo) return;
  try {
    const enviado = await enviarAnexo(arquivo);
    anexoId.value = enviado.id;
    anexoNome.value = enviado.nome_original;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function enviar(): Promise<void> {
  if (!store.conversaAtivaId) return;
  const texto = textoMensagem.value.trim();
  if (!texto && !anexoId.value) return;
  enviando.value = true;
  try {
    await store.enviar({
      conteudo_texto: texto || null,
      resposta_a_id: respondendoA.value?.id ?? null,
      anexo_id: anexoId.value,
    });
    textoMensagem.value = '';
    respondendoA.value = null;
    anexoId.value = null;
    anexoNome.value = null;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

async function apagar(m: MensagemChatDto): Promise<void> {
  try {
    await store.removerMensagem(m.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function executarBusca(): Promise<void> {
  const q = termoBusca.value.trim();
  if (q.length < 2) {
    resultadosBusca.value = null;
    return;
  }
  buscando.value = true;
  try {
    resultadosBusca.value = await store.buscarNoHistorico(q);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    buscando.value = false;
  }
}

function aoCriarConversa(c: ConversaResumoDto): void {
  modalNovaAberto.value = false;
  const idx = store.conversas.findIndex((x) => x.id === c.id);
  if (idx < 0) store.conversas.unshift(c);
  void store.selecionarConversa(c.id);
}

function aoAtualizarGrupo(c: ConversaResumoDto): void {
  const idx = store.conversas.findIndex((x) => x.id === c.id);
  if (idx >= 0) store.conversas[idx] = c;
}

function aoSairGrupo(id: number): void {
  store.conversas = store.conversas.filter((c) => c.id !== id);
  if (store.conversaAtivaId === id) store.conversaAtivaId = null;
}

async function aoCriarReuniao(r: ReuniaoOnlineDto): Promise<void> {
  if (store.conversaAtivaId) {
    await store.enviar({ conteudo_texto: `${r.titulo}: ${r.url_externa}` });
  }
}

watch(termoBusca, (v) => {
  if (!v.trim()) resultadosBusca.value = null;
});

onMounted(async () => {
  await store.carregarConversas();
  tempoReal.iniciar();
});

onUnmounted(() => {
  tempoReal.parar();
});
</script>

<template>
  <LayoutModulo
    :titulo="tc.titulo"
    :subtitulo="tc.subtitulo"
    :migalhas="[{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: tc.titulo }]"
    :pode-adicionar="podeCriar"
    :rotulo-adicionar="tc.novaConversa"
    @adicionar="modalNovaAberto = true"
  >
    <template #acoes>
      <span
        class="inline-flex items-center gap-1.5 rounded-full border border-borda bg-superficie px-3 py-1.5 text-xs font-medium text-texto-secundario"
      >
        <component :is="tempoReal.estado.value === 'websocket' ? Wifi : WifiOff" class="h-3.5 w-3.5" aria-hidden="true" />
        {{ tc.conexao[tempoReal.estado.value] }}
      </span>
      <BotaoBase v-if="podeCriar" variante="secundario" :icone="Video" @click="modalReuniaoAberto = true">
        {{ tc.iniciarReuniao }}
      </BotaoBase>
    </template>

    <!-- Anúncio acessível moderado de novas mensagens -->
    <div class="sr-only" aria-live="polite" aria-atomic="true">{{ store.anuncioAcessivel }}</div>

    <div class="grid min-h-[560px] overflow-hidden rounded-2xl border border-borda bg-superficie lg:grid-cols-[320px_1fr]">
      <!-- Coluna esquerda: busca e lista de conversas -->
      <aside class="flex flex-col border-b border-borda lg:border-b-0 lg:border-r">
        <div class="border-b border-borda p-3">
          <form class="flex items-center gap-2" @submit.prevent="executarBusca">
            <div class="relative flex-1">
              <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-apagado" aria-hidden="true" />
              <input
                v-model="termoBusca"
                type="search"
                :placeholder="tc.placeholderBusca"
                :aria-label="tc.buscarHistorico"
                class="min-h-[40px] w-full rounded-lg border border-borda bg-canvas pl-9 pr-3 text-sm text-texto focus:border-primaria focus:outline-none"
              />
            </div>
          </form>
          <div class="mt-2 flex items-center justify-between gap-2 text-xs text-texto-secundario">
            <span>{{ tc.presenca[store.minhaPresenca] }}</span>
            <select
              :value="store.minhaPresenca"
              :aria-label="tc.presenca[store.minhaPresenca]"
              class="rounded-md border border-borda bg-canvas px-2 py-1 text-xs text-texto"
              @change="store.alterarMinhaPresenca(($event.target as HTMLSelectElement).value as StatusPresencaChat)"
            >
              <option :value="StatusPresencaChat.ONLINE">{{ tc.presenca.ONLINE }}</option>
              <option :value="StatusPresencaChat.AUSENTE">{{ tc.presenca.AUSENTE }}</option>
              <option :value="StatusPresencaChat.OFFLINE">{{ tc.presenca.OFFLINE }}</option>
            </select>
          </div>
        </div>

        <!-- Resultados de busca no histórico -->
        <div v-if="resultadosBusca !== null" class="flex-1 overflow-y-auto p-2">
          <div class="mb-2 flex items-center justify-between px-2">
            <span class="text-xs font-semibold text-texto-secundario">{{ tc.buscarHistorico }}</span>
            <button type="button" class="text-xs text-primaria hover:underline" @click="termoBusca = ''; resultadosBusca = null">
              {{ t.comum.fechar }}
            </button>
          </div>
          <EstadoCarregando v-if="buscando" :linhas="4" />
          <EstadoVazio v-else-if="resultadosBusca.length === 0" :titulo="tc.semMensagens" />
          <ul v-else class="space-y-1">
            <li v-for="m in resultadosBusca" :key="m.id">
              <button
                type="button"
                class="w-full rounded-lg px-3 py-2 text-left hover:bg-canvas"
                @click="store.selecionarConversa(m.conversa_id)"
              >
                <p class="text-xs font-semibold text-texto">{{ m.autor.nome }}</p>
                <p class="truncate text-xs text-texto-secundario">{{ m.removida ? tc.mensagemRemovida : m.conteudo_texto }}</p>
              </button>
            </li>
          </ul>
        </div>

        <!-- Lista de conversas -->
        <div v-else class="flex-1 overflow-y-auto p-2">
          <EstadoCarregando v-if="store.carregandoConversas && store.conversas.length === 0" :linhas="5" />
          <EstadoErro v-else-if="store.erroConversas" compacto @tentar="store.carregarConversas" />
          <EstadoVazio v-else-if="store.conversas.length === 0" :titulo="tc.semConversas" />
          <ul v-else class="space-y-1">
            <li v-for="c in store.conversas" :key="c.id">
              <button
                type="button"
                class="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors"
                :class="store.conversaAtivaId === c.id ? 'bg-primaria-suave text-primaria' : 'hover:bg-canvas'"
                @click="store.selecionarConversa(c.id)"
              >
                <div class="relative shrink-0">
                  <Avatar v-if="c.tipo === TipoConversa.INDIVIDUAL" :nome="tituloConversa(c)" tamanho="sm" />
                  <span v-else class="flex h-8 w-8 items-center justify-center rounded-full bg-primaria/15 text-primaria">
                    <Users class="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span
                    v-if="presencaConversa(c)"
                    class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-superficie"
                    :class="corPresenca(presencaConversa(c))"
                    :title="tc.presenca[presencaConversa(c)!]"
                  />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold text-texto">{{ tituloConversa(c) }}</p>
                  <p v-if="c.ultima_mensagem_em" class="text-xs tabular-nums text-texto-apagado">
                    {{ formatarDataHora(c.ultima_mensagem_em) }}
                  </p>
                </div>
                <span
                  v-if="c.nao_lidas > 0"
                  class="rounded-full bg-primaria px-2 py-0.5 text-xs font-bold tabular-nums text-white"
                >
                  {{ formatarContador(c.nao_lidas) }}
                </span>
              </button>
            </li>
          </ul>
        </div>
      </aside>

      <!-- Coluna direita: mensagens e composição -->
      <section class="flex flex-col">
        <EstadoVazio v-if="!store.conversaAtiva" :titulo="tc.selecioneConversa" class="my-auto" />
        <template v-else>
          <header class="flex items-center justify-between gap-3 border-b border-borda px-4 py-3">
            <div class="min-w-0">
              <h2 class="truncate text-base font-bold text-texto">{{ tituloConversa(store.conversaAtiva) }}</h2>
              <p class="text-xs text-texto-secundario">
                {{ store.conversaAtiva.participantes.filter((p) => !p.saiu_em).length }}
                {{ tc.modalConversa.participantes.toLowerCase() }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <BotaoBase
                v-if="store.conversaAtiva.tipo === TipoConversa.GRUPO"
                variante="secundario"
                tamanho="sm"
                :icone="Settings2"
                @click="modalGrupoAberto = true"
              >
                {{ tc.gerenciarGrupo }}
              </BotaoBase>
            </div>
          </header>

          <div class="flex-1 space-y-3 overflow-y-auto bg-canvas/50 p-4">
            <EstadoCarregando v-if="store.carregandoMensagens && store.mensagensAtivas.length === 0" :linhas="5" />
            <EstadoVazio v-else-if="store.mensagensAtivas.length === 0" :titulo="tc.semMensagens" />
            <div
              v-for="m in store.mensagensAtivas"
              v-else
              :key="m.id"
              class="flex flex-col"
              :class="m.autor.id === auth.usuario?.id ? 'items-end' : 'items-start'"
            >
              <div
                class="group max-w-[80%] rounded-2xl border px-3.5 py-2.5 text-sm"
                :class="
                  m.autor.id === auth.usuario?.id
                    ? 'border-primaria/20 bg-primaria-suave text-texto'
                    : 'border-borda bg-superficie text-texto'
                "
              >
                <p v-if="m.autor.id !== auth.usuario?.id" class="mb-0.5 text-xs font-semibold text-primaria">
                  {{ m.autor.nome }}
                </p>
                <p v-if="m.resposta_a_id" class="mb-1.5 rounded-lg border-l-2 border-primaria bg-canvas px-2 py-1 text-xs text-texto-secundario">
                  {{ textoRespondido(m.resposta_a_id) }}
                </p>
                <p v-if="m.removida" class="italic text-texto-apagado">{{ tc.mensagemRemovida }}</p>
                <template v-else>
                  <p v-if="m.conteudo_texto" class="whitespace-pre-wrap break-words">{{ m.conteudo_texto }}</p>
                  <p v-if="m.anexo_id" class="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primaria">
                    <Paperclip class="h-3.5 w-3.5" aria-hidden="true" />
                    #{{ m.anexo_id }}
                  </p>
                </template>
                <div class="mt-1 flex items-center justify-end gap-2 text-[0.6875rem] tabular-nums text-texto-apagado">
                  <span>{{ formatarDataHora(m.criado_em) }}</span>
                  <template v-if="m.autor.id === auth.usuario?.id && !m.removida">
                    <CheckCheck
                      v-if="statusRecibo(m) === 'lida'"
                      class="h-3.5 w-3.5 text-primaria"
                      :aria-label="tc.recibos.lida"
                    />
                    <CheckCheck
                      v-else-if="statusRecibo(m) === 'entregue'"
                      class="h-3.5 w-3.5"
                      :aria-label="tc.recibos.entregue"
                    />
                    <Check v-else class="h-3.5 w-3.5" :aria-label="tc.recibos.enviada" />
                  </template>
                  <button
                    v-if="!m.removida"
                    type="button"
                    class="rounded p-0.5 text-texto-apagado hover:text-primaria"
                    :aria-label="tc.responder"
                    @click="respondendoA = m"
                  >
                    <Reply class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    v-if="m.autor.id === auth.usuario?.id && !m.removida"
                    type="button"
                    class="rounded p-0.5 text-texto-apagado hover:text-perigo"
                    :aria-label="tc.apagarMensagem"
                    @click="apagar(m)"
                  >
                    <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <footer class="border-t border-borda bg-superficie p-3">
            <div v-if="respondendoA" class="mb-2 flex items-center justify-between rounded-lg bg-canvas px-3 py-1.5 text-xs">
              <span class="truncate text-texto-secundario">
                {{ tc.responder }}: {{ respondendoA.conteudo_texto ?? respondendoA.autor.nome }}
              </span>
              <button type="button" :aria-label="tc.cancelarResposta" @click="respondendoA = null">
                <X class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div v-if="anexoNome" class="mb-2 flex items-center justify-between rounded-lg bg-primaria-suave px-3 py-1.5 text-xs text-primaria">
              <span class="truncate">{{ anexoNome }}</span>
              <button type="button" :aria-label="t.comum.excluir" @click="anexoId = null; anexoNome = null">
                <X class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form class="flex items-center gap-2" @submit.prevent="enviar">
              <input ref="inputArquivo" type="file" class="hidden" @change="aoAnexarArquivo" />
              <BotaoBase
                variante="fantasma"
                :icone="Paperclip"
                :aria-label="tc.anexar"
                @click="inputArquivo?.click()"
              />
              <input
                v-model="textoMensagem"
                type="text"
                :placeholder="tc.placeholderMensagem"
                :aria-label="tc.placeholderMensagem"
                class="min-h-[44px] flex-1 rounded-lg border border-borda bg-canvas px-3 text-sm text-texto focus:border-primaria focus:outline-none"
              />
              <BotaoBase tipo="submit" :icone="Send" :carregando="enviando">{{ tc.enviar }}</BotaoBase>
            </form>
          </footer>
        </template>
      </section>
    </div>

    <ModalNovaConversa
      :aberto="modalNovaAberto"
      @fechar="modalNovaAberto = false"
      @criada="aoCriarConversa"
    />
    <ModalGerenciarGrupo
      :aberto="modalGrupoAberto"
      :conversa="store.conversaAtiva"
      @fechar="modalGrupoAberto = false"
      @atualizada="aoAtualizarGrupo"
      @saiu="aoSairGrupo"
    />
    <ModalReuniaoOnline
      :aberto="modalReuniaoAberto"
      :conversa-id="store.conversaAtivaId"
      @fechar="modalReuniaoAberto = false"
      @criada="aoCriarReuniao"
    />
  </LayoutModulo>
</template>
