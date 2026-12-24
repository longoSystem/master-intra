<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { FileText } from 'lucide-vue-next';
import type { TermoPendente } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useAuthStore } from '@/stores/auth';
import { useMensagens } from '@/composables/useMensagens';
import { aceitarTermos, listarTermosPendentes } from '@/servicos/auth';
import { extrairErro } from '@/servicos/erros';

/** Aceite obrigatório de termos/política em nova versão (RF-AUT-05). */
const auth = useAuthStore();
const router = useRouter();
const t = useMensagens();
const termos = ref<TermoPendente[]>([]);
const aceitos = ref<Record<number, boolean>>({});
const carregando = ref(true);
const erroCarga = ref(false);
const erro = ref<string | null>(null);
const enviando = ref(false);

const todosAceitos = computed(() => termos.value.length > 0 && termos.value.every((termo) => aceitos.value[termo.id] === true));

async function carregar(): Promise<void> {
  carregando.value = true;
  erroCarga.value = false;
  try {
    termos.value = await listarTermosPendentes();
    if (termos.value.length === 0) {
      auth.marcarTermosAceitos();
      await router.replace('/');
    }
  } catch {
    erroCarga.value = true;
  } finally {
    carregando.value = false;
  }
}

async function aceitar(): Promise<void> {
  if (!todosAceitos.value) {
    erro.value = t.auth.termosPendentesErro;
    return;
  }
  erro.value = null;
  enviando.value = true;
  try {
    await aceitarTermos({ termo_versao_ids: termos.value.map((termo) => termo.id) });
    auth.marcarTermosAceitos();
    await router.replace('/');
  } catch (falha) {
    erro.value = extrairErro(falha).mensagem;
  } finally {
    enviando.value = false;
  }
}

async function sair(): Promise<void> {
  await auth.sair();
  await router.replace('/login');
}

onMounted(carregar);
</script>

<template>
  <div>
    <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-primaria-suave text-primaria"><FileText class="h-5 w-5" aria-hidden="true" /></span>
    <h1 class="mt-4 text-2xl font-bold tracking-tight">{{ t.auth.termosTitulo }}</h1>
    <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.termosSubtitulo }}</p>
    <EstadoCarregando v-if="carregando" class="mt-6" />
    <EstadoErro v-else-if="erroCarga" compacto @tentar="carregar" />
    <form v-else class="mt-6 space-y-4" novalidate @submit.prevent="aceitar">
      <article v-for="termo in termos" :key="termo.id" class="rounded-xl border border-borda">
        <header class="flex items-center justify-between gap-2 border-b border-borda px-4 py-2">
          <h2 class="text-sm font-semibold">{{ termo.titulo }}</h2>
          <span class="text-xs text-texto-apagado">{{ t.auth.termosVersao(termo.versao) }}</span>
        </header>
        <!-- Conteúdo já sanitizado pela API (LAC-09). -->
        <div class="conteudo-rico max-h-48 overflow-y-auto px-4 py-3 text-sm text-texto-secundario" tabindex="0" v-html="termo.conteudo_html" />
        <div class="border-t border-borda px-4 py-1">
          <CaixaSelecao :model-value="aceitos[termo.id] === true" :rotulo="t.auth.termosAceito(termo.titulo)" @update:model-value="aceitos = { ...aceitos, [termo.id]: $event }" />
        </div>
      </article>
      <p v-if="erro" role="alert" class="text-sm text-perigo">{{ erro }}</p>
      <BotaoBase tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="!todosAceitos">{{ t.auth.aceitarContinuar }}</BotaoBase>
      <BotaoBase variante="fantasma" bloco-inteiro @click="sair">{{ t.auth.sair }}</BotaoBase>
    </form>
  </div>
</template>
