<script setup lang="ts">
import { ref } from 'vue';
import { CheckCircle2, KeyRound } from 'lucide-vue-next';
import { RouterLink, useRoute } from 'vue-router';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { aceitarConviteExterno } from '@/servicos/extranet';
import { useEmpresaStore } from '@/stores/empresa';

const t = useMensagens();
const rota = useRoute();
const empresa = useEmpresaStore();

const slug = ref(String(rota.params['slug'] ?? empresa.codigo ?? ''));
const token = ref(String(rota.query['token'] ?? ''));
const senha = ref('');
const confirmarSenha = ref('');
const enviando = ref(false);
const erro = ref<string | null>(null);
const concluido = ref(false);

async function enviar(): Promise<void> {
  erro.value = null;
  if (!slug.value.trim() || !token.value.trim() || !senha.value) {
    erro.value = t.comum.campoObrigatorio;
    return;
  }
  if (senha.value !== confirmarSenha.value) {
    erro.value = t.extranet.convite.senhasDiferentes;
    return;
  }
  enviando.value = true;
  try {
    await aceitarConviteExterno(slug.value.trim(), { token: token.value.trim(), senha: senha.value });
    concluido.value = true;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div class="w-full max-w-md rounded-2xl border border-borda bg-superficie p-8">
    <div v-if="concluido" class="space-y-4 text-center">
      <CheckCircle2 class="mx-auto h-10 w-10 text-sucesso" aria-hidden="true" />
      <h1 class="font-titulo text-xl font-bold text-texto">{{ t.extranet.convite.sucessoTitulo }}</h1>
      <p class="text-sm text-texto-secundario">{{ t.extranet.convite.sucessoTexto }}</p>
      <RouterLink
        to="/login"
        class="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-primaria px-4 text-sm font-semibold text-white hover:bg-primaria-hover"
      >
        {{ t.extranet.convite.irLogin }}
      </RouterLink>
    </div>

    <form v-else class="space-y-4" @submit.prevent="enviar">
      <div class="flex items-center gap-3">
        <KeyRound class="h-6 w-6 text-primaria" aria-hidden="true" />
        <div>
          <h1 class="font-titulo text-xl font-bold text-texto">{{ t.extranet.convite.titulo }}</h1>
          <p class="text-sm text-texto-secundario">{{ t.extranet.convite.subtitulo }}</p>
        </div>
      </div>

      <p v-if="erro" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erro }}
      </p>

      <CampoTexto v-model="slug" :rotulo="t.extranet.convite.empresa" obrigatorio />
      <CampoTexto v-model="token" :rotulo="t.extranet.convite.codigoConvite" obrigatorio />
      <CampoTexto v-model="senha" tipo="password" :rotulo="t.extranet.convite.novaSenha" alternar-senha obrigatorio />
      <CampoTexto v-model="confirmarSenha" tipo="password" :rotulo="t.extranet.convite.confirmarSenha" alternar-senha obrigatorio />

      <BotaoBase tipo="submit" class="w-full" :carregando="enviando">
        {{ t.extranet.convite.ativar }}
      </BotaoBase>
    </form>
  </div>
</template>
