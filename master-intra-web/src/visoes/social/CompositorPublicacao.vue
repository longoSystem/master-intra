<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { AtSign, BarChart3, CalendarClock, Eye, ImagePlus, Plus, Smile, Trash2, X } from 'lucide-vue-next';
import type { AnexoDto, PublicacaoDto, RegraVisibilidade } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { publicar } from '@/servicos/social';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const LIMITE_TEXTO = 5000;
const EMOJIS = ['😀', '😂', '😍', '👏', '🎉', '👍', '🙏', '💪', '🚀', '❤️', '🔥', '✅'] as const;
type Painel = 'midia' | 'mencoes' | 'agendar' | 'visibilidade' | 'enquete' | 'emoji';

/** RF-SOC-01..03 / RF-ENQ-08: texto, mídia, marcações, emoji, agendamento, visibilidade e enquete. */
const props = withDefaults(defineProps<{ alvo?: { id: number; nome: string } | null }>(), { alvo: null });
const emit = defineEmits<{ publicada: [pub: PublicacaoDto] }>();
const t = useMensagens();
const tc = t.social.compositor;
const auth = useAuthStore();
const toast = useToastStore();
const idTexto = useId();
const idContador = useId();

const texto = ref('');
const campoTexto = ref<HTMLTextAreaElement | null>(null);
const painel = ref<Painel | null>(null);
const midias = ref<AnexoDto[]>([]);
const mencoes = ref<PessoaEncontrada[]>([]);
const pessoaBusca = ref<PessoaEncontrada | null>(null);
const agendarPara = ref<string | null>(null);
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const pergunta = ref('');
const opcoes = ref<string[]>(['', '']);
const erroAgendamento = ref<string | undefined>();
const erroEnquete = ref<string | undefined>();
const publicando = ref(false);

const textoValido = computed(() => texto.value.trim().length > 0 && texto.value.length <= LIMITE_TEXTO);
const enqueteAtiva = computed(() => painel.value === 'enquete' || pergunta.value.trim().length > 0);

const ferramentas = computed(() => [
  { chave: 'midia' as const, rotulo: tc.adicionarMidia, icone: ImagePlus, ativo: midias.value.length > 0 },
  { chave: 'mencoes' as const, rotulo: tc.mencionar, icone: AtSign, ativo: mencoes.value.length > 0 },
  { chave: 'emoji' as const, rotulo: tc.emoji, icone: Smile, ativo: false },
  { chave: 'agendar' as const, rotulo: tc.agendar, icone: CalendarClock, ativo: agendarPara.value !== null },
  { chave: 'visibilidade' as const, rotulo: tc.visibilidade, icone: Eye, ativo: regra.value.visibilidade !== 'PUBLICO' },
  { chave: 'enquete' as const, rotulo: tc.enquete, icone: BarChart3, ativo: pergunta.value.trim().length > 0 },
]);

function alternar(p: Painel): void {
  painel.value = painel.value === p ? null : p;
}

function inserirEmoji(emoji: string): void {
  const el = campoTexto.value;
  const inicio = el?.selectionStart ?? texto.value.length;
  const fim = el?.selectionEnd ?? texto.value.length;
  texto.value = `${texto.value.slice(0, inicio)}${emoji}${texto.value.slice(fim)}`;
  el?.focus();
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  if (termo.trim().length < 2) return [];
  const r = await buscarPessoasOrganograma(termo.trim(), 10);
  return r.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.cargo }));
}

function adicionarMencao(p: PessoaEncontrada | null): void {
  if (p && !mencoes.value.some((m) => m.id === p.id) && mencoes.value.length < 20) mencoes.value = [...mencoes.value, p];
  pessoaBusca.value = null;
}

function alterarOpcao(indice: number, valor: string): void {
  opcoes.value = opcoes.value.map((o, i) => (i === indice ? valor : o));
}

function limpar(): void {
  texto.value = '';
  midias.value = [];
  mencoes.value = [];
  agendarPara.value = null;
  regra.value = { visibilidade: 'PUBLICO', criterios: [] };
  pergunta.value = '';
  opcoes.value = ['', ''];
  painel.value = null;
}

function validar(): boolean {
  erroAgendamento.value = agendarPara.value && new Date(agendarPara.value).getTime() <= Date.now() ? tc.erroAgendamento : undefined;
  const preenchidas = opcoes.value.filter((o) => o.trim().length > 0);
  erroEnquete.value = enqueteAtiva.value && (pergunta.value.trim().length < 3 || preenchidas.length < 2) ? tc.erroEnquete : undefined;
  if (erroAgendamento.value) painel.value = 'agendar';
  else if (erroEnquete.value) painel.value = 'enquete';
  return !erroAgendamento.value && !erroEnquete.value;
}

async function enviar(): Promise<void> {
  if (!textoValido.value || publicando.value || !validar()) return;
  publicando.value = true;
  try {
    const enquete = enqueteAtiva.value
      ? { pergunta: pergunta.value.trim(), opcoes: opcoes.value.map((o) => o.trim()).filter((o) => o.length > 0) }
      : null;
    const nova = await publicar({
      texto: texto.value.trim(),
      midia_anexo_ids: midias.value.map((m) => m.id),
      mencoes: mencoes.value.map((m) => m.id),
      regra: regra.value,
      publicado_em: agendarPara.value,
      alvo_usuario_id: props.alvo?.id ?? null,
      enquete,
    });
    toast.sucesso(nova.agendada ? tc.agendado : tc.publicado);
    limpar();
    emit('publicada', nova);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    publicando.value = false;
  }
}
</script>

<template>
  <form class="superficie p-3 sm:p-4" novalidate :aria-label="tc.rotulo" @submit.prevent="enviar">
    <div class="flex gap-3">
      <Avatar :nome="auth.usuario?.nome ?? '?'" tamanho="sm" class="hidden sm:flex" />
      <div class="min-w-0 flex-1">
        <label :for="idTexto" class="sr-only">{{ tc.rotulo }}</label>
        <textarea
          :id="idTexto"
          ref="campoTexto"
          v-model="texto"
          rows="3"
          :maxlength="LIMITE_TEXTO"
          :placeholder="alvo ? tc.placeholderColega(alvo.nome) : tc.placeholder"
          :aria-describedby="idContador"
          class="entrada-base min-h-[80px] w-full resize-y py-2.5"
        />
        <ul v-if="mencoes.length" class="mt-2 flex flex-wrap gap-1.5" :aria-label="t.social.cartao.marcados">
          <li v-for="m in mencoes" :key="m.id" class="inline-flex items-center gap-1 rounded-full bg-primaria-suave py-0.5 pl-2.5 pr-1 text-xs font-medium text-primaria">
            @{{ m.nome }}
            <button type="button" class="inline-flex size-6 items-center justify-center rounded-full hover:bg-primaria/10" :aria-label="tc.removerMencao(m.nome)" @click="mencoes = mencoes.filter((x) => x.id !== m.id)">
              <X class="size-3.5" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div v-if="painel" class="mt-3 rounded-lg border border-borda bg-canvas p-3">
      <UploadAnexos v-if="painel === 'midia'" v-model="midias" :rotulo="tc.midia" :maximo="10" aceitar="image/*,video/*" />
      <BuscaPessoa
        v-else-if="painel === 'mencoes'"
        :model-value="pessoaBusca"
        :rotulo="tc.mencionarBuscar"
        :buscar="buscarPessoas"
        :ignorar="mencoes.map((m) => m.id)"
        @update:model-value="adicionarMencao"
      />
      <div v-else-if="painel === 'emoji'" role="group" :aria-label="tc.emojis" class="flex flex-wrap gap-1">
        <button
          v-for="e in EMOJIS"
          :key="e"
          type="button"
          class="inline-flex size-10 items-center justify-center rounded-lg text-xl transition-colors duration-150 hover:bg-superficie focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          @click="inserirEmoji(e)"
        >
          {{ e }}
        </button>
      </div>
      <CampoData v-else-if="painel === 'agendar'" v-model="agendarPara" :rotulo="tc.agendarPara" com-hora :ajuda="tc.ajudaAgendar" :erro="erroAgendamento" />
      <fieldset v-else-if="painel === 'visibilidade'">
        <legend class="rotulo-campo">{{ tc.visibilidade }}</legend>
        <SeletorVisibilidade v-model="regra" />
      </fieldset>
      <fieldset v-else-if="painel === 'enquete'" class="flex flex-col gap-3">
        <legend class="sr-only">{{ tc.enquete }}</legend>
        <CampoTexto v-model="pergunta" :rotulo="tc.enquetePergunta" obrigatorio :maxlength="300" :erro="erroEnquete" />
        <div v-for="(_, i) in opcoes" :key="i" class="flex items-end gap-2">
          <CampoTexto :model-value="opcoes[i] ?? ''" :rotulo="tc.enqueteOpcao(i + 1)" :maxlength="150" class="flex-1" @update:model-value="alterarOpcao(i, $event)" />
          <button
            v-if="opcoes.length > 2"
            type="button"
            class="inline-flex size-11 items-center justify-center rounded-lg text-texto-secundario hover:bg-superficie hover:text-perigo"
            :aria-label="tc.enqueteRemoverOpcao(i + 1)"
            @click="opcoes = opcoes.filter((__, j) => j !== i)"
          >
            <Trash2 class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div>
          <BotaoBase v-if="opcoes.length < 10" variante="fantasma" tamanho="sm" :icone="Plus" @click="opcoes = [...opcoes, '']">{{ tc.enqueteAdicionarOpcao }}</BotaoBase>
        </div>
      </fieldset>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-0.5">
        <button
          v-for="f in ferramentas"
          :key="f.chave"
          type="button"
          class="relative inline-flex size-10 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          :class="painel === f.chave || f.ativo ? 'text-primaria' : 'text-texto-secundario'"
          :aria-label="f.rotulo"
          :aria-pressed="painel === f.chave"
          :title="f.rotulo"
          @click="alternar(f.chave)"
        >
          <component :is="f.icone" class="size-5" aria-hidden="true" />
          <span v-if="f.ativo" class="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-destaque" aria-hidden="true" />
        </button>
      </div>
      <div class="flex items-center gap-3">
        <span :id="idContador" class="numeros text-xs text-texto-apagado" aria-live="polite">{{ tc.contador(texto.length, LIMITE_TEXTO) }}</span>
        <BotaoBase tipo="submit" tamanho="sm" :carregando="publicando" :desabilitado="!textoValido">
          {{ publicando ? tc.publicando : agendarPara ? tc.agendar : tc.publicar }}
        </BotaoBase>
      </div>
    </div>
  </form>
</template>
