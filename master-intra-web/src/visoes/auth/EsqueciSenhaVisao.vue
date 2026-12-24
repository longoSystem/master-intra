<script setup lang="ts">
import { ref } from 'vue';
import { ArrowLeft, MailCheck } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import { useEmpresaStore } from '@/stores/empresa';
import { useMensagens } from '@/composables/useMensagens';
import { solicitarRecuperacao } from '@/servicos/auth';
import { extrairErro } from '@/servicos/erros';

/** RN-AUT-02: resposta sempre neutra (não revela se o e-mail existe). */
const empresa = useEmpresaStore();
const t = useMensagens();
const email = ref('');
const enviando = ref(false);
const enviado = ref(false);
const erro = ref<string | null>(null);

async function enviar(): Promise<void> {
  if (!empresa.codigo) return;
  erro.value = null;
  enviando.value = true;
  try {
    await solicitarRecuperacao({ empresa: empresa.codigo, email: email.value.trim() });
    enviado.value = true;
  } catch (falha) {
    const detalhe = extrairErro(falha);
    if (detalhe.status === null || detalhe.status === 429 || detalhe.status >= 500) erro.value = detalhe.mensagem;
    else enviado.value = true;
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div>
    <RouterLink to="/login" class="-ml-2 mb-3 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm text-texto-secundario hover:text-texto">
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />{{ t.auth.voltarLogin }}
    </RouterLink>
    <h1 class="text-2xl font-bold tracking-tight">{{ t.auth.esqueciTitulo }}</h1>
    <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.esqueciSubtitulo }}</p>

    <div v-if="enviado" role="status" class="mt-6 flex gap-3 rounded-xl bg-sucesso-suave p-4 text-sm text-sucesso">
      <MailCheck class="h-5 w-5 shrink-0" aria-hidden="true" />
      <p>{{ t.auth.esqueciEnviado }}</p>
    </div>
    <p v-else-if="!empresa.codigo" class="mt-6 text-sm text-texto-secundario">
      <RouterLink to="/login" class="font-semibold text-primaria hover:underline">{{ t.auth.codigoEmpresa }}</RouterLink>
    </p>
    <form v-else class="mt-6" novalidate @submit.prevent="enviar">
      <CampoTexto v-model="email" :rotulo="t.auth.email" tipo="email" obrigatorio autocomplete="username" :maxlength="254" :erro="erro ?? undefined" />
      <BotaoBase class="mt-6" tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="!email">{{ t.auth.enviarLink }}</BotaoBase>
    </form>
  </div>
</template>
