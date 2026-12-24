<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ShieldCheck } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import MedidorSenha from '@/visoes/auth/MedidorSenha.vue';
import { avaliarSenha } from '@/composables/usePoliticaSenha';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { trocarSenha } from '@/servicos/auth';
import { extrairErro } from '@/servicos/erros';

/** Troca obrigatória no primeiro acesso / senha expirada. */
const auth = useAuthStore();
const toast = useToastStore();
const router = useRouter();
const t = useMensagens();
const senhaAtual = ref('');
const novaSenha = ref('');
const confirmacao = ref('');
const enviando = ref(false);
const erro = ref<string | null>(null);

const valida = computed(() => avaliarSenha(novaSenha.value).valida);
const diferentes = computed(() => confirmacao.value.length > 0 && confirmacao.value !== novaSenha.value);

async function salvar(): Promise<void> {
  if (!valida.value || diferentes.value || !senhaAtual.value) return;
  erro.value = null;
  enviando.value = true;
  try {
    toast.sucesso(await trocarSenha({ senha_atual: senhaAtual.value, nova_senha: novaSenha.value }));
    auth.marcarSenhaTrocada();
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
</script>

<template>
  <div>
    <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-primaria-suave text-primaria"><ShieldCheck class="h-5 w-5" aria-hidden="true" /></span>
    <h1 class="mt-4 text-2xl font-bold tracking-tight">{{ t.auth.trocarTitulo }}</h1>
    <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.trocarSubtitulo }}</p>
    <form class="mt-6 space-y-4" novalidate @submit.prevent="salvar">
      <p v-if="erro" role="alert" class="rounded-lg bg-perigo-suave px-3 py-2 text-sm text-perigo">{{ erro }}</p>
      <CampoTexto v-model="senhaAtual" :rotulo="t.auth.senhaAtual" tipo="password" obrigatorio autocomplete="current-password" :maxlength="128" />
      <CampoTexto v-model="novaSenha" :rotulo="t.auth.novaSenha" tipo="password" obrigatorio autocomplete="new-password" :maxlength="128" />
      <MedidorSenha :senha="novaSenha" />
      <CampoTexto
        v-model="confirmacao"
        :rotulo="t.auth.confirmarSenha"
        tipo="password"
        obrigatorio
        autocomplete="new-password"
        :maxlength="128"
        :erro="diferentes ? t.auth.senhasDiferentes : undefined"
      />
      <BotaoBase tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="!valida || diferentes || !confirmacao || !senhaAtual">
        {{ t.auth.salvarSenha }}
      </BotaoBase>
      <BotaoBase variante="fantasma" bloco-inteiro @click="sair">{{ t.auth.sair }}</BotaoBase>
    </form>
  </div>
</template>
