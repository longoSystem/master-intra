<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ExternalLink, Monitor, Plus, Tv } from 'lucide-vue-next';
import type { TvLocalDto, TvProgramacaoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  adicionarTvItem,
  criarTvLocal,
  criarTvProgramacao,
  emitirTokenDispositivoTv,
  listarTvLocais,
  listarTvProgramacoes,
} from '@/servicos/canais';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

/** RF-CAN-06/07/08: TV corporativa (locais, programação ordenável e token para player offline). */
const t = useMensagens();
const ttv = t.canais.tv;
const auth = useAuthStore();
const toast = useToastStore();

const podeGerenciar = computed(() => auth.pode('CAN', 'GERENCIAR'));
const locais = ref<TvLocalDto[]>([]);
const localAtivoId = ref<number | null>(null);
const programacoes = ref<TvProgramacaoDto[]>([]);
const carregando = ref(true);

const modalLocal = ref(false);
const nomeLocal = ref('');
const descLocal = ref('');

const modalProg = ref(false);
const tituloProg = ref('');

const modalItem = ref(false);
const progAlvoId = ref<number | null>(null);
const tituloItem = ref('');
const ordemItem = ref('0');
const duracaoItem = ref('15');
const linkPlayerGerado = ref<string | null>(null);

async function carregarLocais(): Promise<void> {
  carregando.value = true;
  try {
    const res = await listarTvLocais(1);
    locais.value = res.itens;
    if (!localAtivoId.value && res.itens[0]) {
      localAtivoId.value = res.itens[0].id;
    }
    if (localAtivoId.value) await carregarProgramacoes(localAtivoId.value);
  } finally {
    carregando.value = false;
  }
}

async function carregarProgramacoes(localId: number): Promise<void> {
  localAtivoId.value = localId;
  const res = await listarTvProgramacoes(localId, 1);
  programacoes.value = res.itens;
}

async function salvarLocal(): Promise<void> {
  if (!nomeLocal.value.trim()) return;
  try {
    const criado = await criarTvLocal({
      nome: nomeLocal.value.trim(),
      descricao: descLocal.value.trim() || null,
      ativo: true,
    });
    modalLocal.value = false;
    nomeLocal.value = '';
    descLocal.value = '';
    locais.value.unshift(criado);
    await carregarProgramacoes(criado.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarProgramacao(): Promise<void> {
  if (!localAtivoId.value || !tituloProg.value.trim()) return;
  try {
    await criarTvProgramacao({
      tv_local_id: localAtivoId.value,
      titulo: tituloProg.value.trim(),
      ativa: true,
    });
    modalProg.value = false;
    tituloProg.value = '';
    await carregarProgramacoes(localAtivoId.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarItem(): Promise<void> {
  if (!progAlvoId.value || !tituloItem.value.trim()) return;
  try {
    await adicionarTvItem({
      programacao_id: progAlvoId.value,
      titulo: tituloItem.value.trim(),
      ordem: Number(ordemItem.value) || 0,
      duracao_segundos: Math.max(3, Number(duracaoItem.value) || 15),
      ativo: true,
    });
    modalItem.value = false;
    tituloItem.value = '';
    if (localAtivoId.value) await carregarProgramacoes(localAtivoId.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function gerarLinkPlayer(localId: number): Promise<void> {
  try {
    const token = await emitirTokenDispositivoTv(localId);
    const url = `${window.location.origin}/tv/player/${encodeURIComponent(token)}`;
    linkPlayerGerado.value = url;
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    toast.sucesso(ttv.linkCopiado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  if (podeGerenciar.value) void carregarLocais();
});
</script>

<template>
  <section class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ ttv.locais }}</h2>
      <div class="flex flex-wrap gap-2">
        <BotaoBase v-if="podeGerenciar" variante="secundario" :icone="Plus" @click="modalLocal = true">
          {{ ttv.novoLocal }}
        </BotaoBase>
        <BotaoBase v-if="podeGerenciar && localAtivoId" :icone="Plus" @click="modalProg = true">
          {{ ttv.novaProgramacao }}
        </BotaoBase>
      </div>
    </div>

    <div v-if="linkPlayerGerado" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primaria/30 bg-primaria-suave p-3 text-sm">
      <span class="truncate font-mono text-xs text-primaria">{{ linkPlayerGerado }}</span>
      <a
        :href="linkPlayerGerado"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1.5 font-semibold text-primaria hover:underline"
      >
        <ExternalLink class="h-4 w-4" aria-hidden="true" />
        {{ ttv.abrirPlayer }}
      </a>
    </div>

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoVazio v-else-if="locais.length === 0" :titulo="ttv.vazioLocais" />

    <div v-else class="grid gap-5 lg:grid-cols-[280px_1fr]">
      <ul class="space-y-2">
        <li v-for="l in locais" :key="l.id">
          <div
            class="superficie flex items-center justify-between gap-2 p-3 transition-colors"
            :class="localAtivoId === l.id ? 'border-primaria bg-primaria-suave/50' : ''"
          >
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2.5 text-left" @click="carregarProgramacoes(l.id)">
              <Monitor class="h-4 w-4 shrink-0 text-primaria" aria-hidden="true" />
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-texto">{{ l.nome }}</p>
                <p v-if="l.descricao" class="truncate text-xs text-texto-secundario">{{ l.descricao }}</p>
              </div>
            </button>
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Tv" :title="ttv.gerarToken" @click="gerarLinkPlayer(l.id)" />
          </div>
        </li>
      </ul>

      <div class="space-y-4">
        <EstadoVazio v-if="programacoes.length === 0" :titulo="ttv.vazioProgramacoes" />
        <article v-for="p in programacoes" :key="p.id" class="superficie space-y-3 p-5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-base font-bold text-texto">{{ p.titulo }}</h3>
            <BotaoBase
              variante="secundario"
              tamanho="sm"
              :icone="Plus"
              @click="progAlvoId = p.id; ordemItem = String(p.itens.length); modalItem = true"
            >
              {{ ttv.novoItem }}
            </BotaoBase>
          </div>
          <ul v-if="p.itens.length" class="divide-y divide-borda rounded-xl border border-borda">
            <li
              v-for="item in [...p.itens].sort((a, b) => a.ordem - b.ordem)"
              :key="item.id"
              class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div class="flex items-center gap-3">
                <span class="rounded-md bg-canvas px-2 py-0.5 text-xs font-bold tabular-nums text-texto-secundario">
                  #{{ item.ordem }}
                </span>
                <span class="font-medium text-texto">{{ item.titulo }}</span>
              </div>
              <span class="text-xs tabular-nums text-texto-apagado">{{ item.duracao_segundos }}s</span>
            </li>
          </ul>
        </article>
      </div>
    </div>

    <ModalBase :aberto="modalLocal" :titulo="ttv.novoLocal" @fechar="modalLocal = false">
      <form class="space-y-4" @submit.prevent="salvarLocal">
        <CampoTexto v-model="nomeLocal" rotulo="Nome" obrigatorio />
        <CampoTexto v-model="descLocal" :rotulo="t.canais.blogs.descricao" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalLocal = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalProg" :titulo="ttv.novaProgramacao" @fechar="modalProg = false">
      <form class="space-y-4" @submit.prevent="salvarProgramacao">
        <CampoTexto v-model="tituloProg" :rotulo="t.canais.hotsites.titulo" obrigatorio />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalProg = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalItem" :titulo="ttv.novoItem" @fechar="modalItem = false">
      <form class="space-y-4" @submit.prevent="salvarItem">
        <CampoTexto v-model="tituloItem" :rotulo="t.canais.hotsites.titulo" obrigatorio />
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-texto">{{ ttv.ordem }}</label>
            <input v-model="ordemItem" type="number" min="0" class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto" />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-texto">{{ ttv.duracaoSegundos }}</label>
            <input v-model="duracaoItem" type="number" min="3" class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalItem = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
