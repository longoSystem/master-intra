<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import MedidorSenha from '@/visoes/auth/MedidorSenha.vue';
import { avaliarSenha } from '@/composables/usePoliticaSenha';
import { useMensagens } from '@/composables/useMensagens';
import { useToastStore } from '@/stores/toast';
import { redefinirSenha } from '@/servicos/auth';
import { extrairErro } from '@/servicos/erros';

/** RN-AUT-02: link de uso único, válido por 30 minutos. */
const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const token = computed(() => (typeof route.query['token'] === 'string' ? route.query['token'] : ''));
const novaSenha = ref('');
const confirmacao = ref('');
const enviando = ref(false);
const erro = ref<string | null>(null);

const valida = computed(() => avaliarSenha(novaSenha.value).valida);
const diferentes = computed(() => confirmacao.value.length > 0 && confirmacao.value !== novaSenha.value);

async function salvar(): Promise<void> {
  if (!valida.value || diferentes.value || !confirmacao.value) return;
  erro.value = null;
  enviando.value = true;
  try {
    toast.sucesso(await redefinirSenha({ token: token.value, nova_senha: novaSenha.value }));
    await router.replace('/login');
  } catch (falha) {
    const detalhe = extrairErro(falha);
    erro.value = detalhe.status === 400 || detalhe.status === 401 || detalhe.status === 404 ? t.auth.linkInvalido : detalhe.mensagem;
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold tracking-tight">{{ t.auth.redefinirTitulo }}</h1>
    <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.redefinirSubtitulo }}</p>
    <div v-if="token.length < 20" role="alert" class="mt-6 rounded-lg bg-perigo-suave px-3 py-2 text-sm text-perigo">
      {{ t.auth.linkInvalido }}
      <RouterLink to="/esqueci-senha" class="ml-1 font-semibold underline">{{ t.auth.esqueciSenha }}</RouterLink>
    </div>
    <form v-else class="mt-6 space-y-4" novalidate @submit.prevent="salvar">
      <p v-if="erro" role="alert" class="rounded-lg bg-perigo-suave px-3 py-2 text-sm text-perigo">{{ erro }}</p>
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
      <BotaoBase tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="!valida || diferentes || !confirmacao">{{ t.auth.salvarSenha }}</BotaoBase>
    </form>
  </div>
</template>
