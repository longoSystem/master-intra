<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Building2, KeyRound } from 'lucide-vue-next';
import { slugEmpresaSchema } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import CodigoMfa from '@/visoes/auth/CodigoMfa.vue';
import { useAuthStore } from '@/stores/auth';
import { useEmpresaStore } from '@/stores/empresa';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { configuracao } from '@/utils/configuracao';

/**
 * Login multiempresa (LAC-03): empresa pelo subdomínio ou pelo código lembrado
 * no dispositivo (sem dado pessoal). Mensagem de erro genérica (RN-AUT-01).
 */
const auth = useAuthStore();
const empresa = useEmpresaStore();
const route = useRoute();
const router = useRouter();
const t = useMensagens();

const codigoDigitado = ref(empresa.codigo ?? '');
const email = ref('');
const senha = ref('');
const codigoMfa = ref('');
const erro = ref<string | null>(null);
const enviando = ref(false);

const etapa = computed<'empresa' | 'credenciais' | 'mfa'>(() => {
  if (auth.desafioMfa) return 'mfa';
  return empresa.configuracaoLogin ? 'credenciais' : 'empresa';
});
const aviso = computed(() => (route.query['expirada'] === '1' ? t.erros.sessaoExpirada : null));

async function confirmarEmpresa(): Promise<void> {
  erro.value = null;
  const codigo = codigoDigitado.value.trim().toLowerCase();
  if (!slugEmpresaSchema.safeParse(codigo).success) {
    erro.value = t.auth.empresaNaoEncontrada;
    return;
  }
  try {
    await empresa.carregar(codigo);
  } catch (falha) {
    const detalhe = extrairErro(falha);
    erro.value = detalhe.status === 404 ? t.auth.empresaNaoEncontrada : detalhe.mensagem;
  }
}

function destino(): string {
  const redirecionar = route.query['redirecionar'];
  return typeof redirecionar === 'string' && redirecionar.startsWith('/') && !redirecionar.startsWith('//') ? redirecionar : '/';
}

async function entrar(): Promise<void> {
  if (!empresa.codigo) return;
  erro.value = null;
  enviando.value = true;
  try {
    const resultado = await auth.entrar({ empresa: empresa.codigo, email: email.value.trim(), senha: senha.value });
    senha.value = '';
    if (resultado === 'AUTENTICADO') await router.replace(destino());
  } catch (falha) {
    const detalhe = extrairErro(falha);
    erro.value = detalhe.status === 429 ? t.auth.erroBloqueio : detalhe.status === null ? detalhe.mensagem : t.auth.erroLogin;
  } finally {
    enviando.value = false;
  }
}

async function confirmarMfa(): Promise<void> {
  if (codigoMfa.value.length !== 6 || enviando.value) return;
  erro.value = null;
  enviando.value = true;
  try {
    await auth.confirmarMfa(codigoMfa.value);
    await router.replace(destino());
  } catch (falha) {
    const detalhe = extrairErro(falha);
    erro.value = detalhe.status === 429 ? t.auth.erroBloqueio : t.auth.mfaErro;
    codigoMfa.value = '';
  } finally {
    enviando.value = false;
  }
}

function voltarDoMfa(): void {
  auth.cancelarMfa();
  codigoMfa.value = '';
  erro.value = null;
}

function trocarEmpresa(): void {
  empresa.trocarEmpresa();
  codigoDigitado.value = '';
  erro.value = null;
}

const urlSso = computed(() => (empresa.codigo ? `${configuracao.apiBaseUrl}/auth/oidc/iniciar?empresa=${encodeURIComponent(empresa.codigo)}` : '#'));

onMounted(async () => {
  if (empresa.codigo && !empresa.configuracaoLogin) {
    try {
      await empresa.carregar(empresa.codigo);
    } catch {
      if (!empresa.porSubdominio) empresa.trocarEmpresa();
    }
  }
});
</script>

<template>
  <div>
    <p v-if="aviso" role="status" class="mb-4 rounded-lg bg-alerta-suave px-3 py-2 text-sm text-alerta">{{ aviso }}</p>

    <!-- Etapa 1: código da empresa -->
    <form v-if="etapa === 'empresa'" novalidate @submit.prevent="confirmarEmpresa">
      <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-primaria-suave text-primaria"><Building2 class="h-5 w-5" aria-hidden="true" /></span>
      <h1 class="mt-4 text-2xl font-bold tracking-tight">{{ t.auth.entrarTitulo }}</h1>
      <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.codigoEmpresaAjuda }}</p>
      <div class="mt-6">
        <CampoTexto
          v-model="codigoDigitado"
          :rotulo="t.auth.codigoEmpresa"
          obrigatorio
          autocomplete="organization"
          :maxlength="63"
          :erro="erro ?? undefined"
          :desabilitado="empresa.carregando"
        />
      </div>
      <BotaoBase class="mt-6" tipo="submit" bloco-inteiro :carregando="empresa.carregando">{{ t.comum.continuar }}</BotaoBase>
    </form>

    <!-- Etapa 2: credenciais -->
    <form v-else-if="etapa === 'credenciais'" novalidate @submit.prevent="entrar">
      <h1 class="text-2xl font-bold tracking-tight">{{ t.auth.entrarTitulo }}</h1>
      <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.entrarSubtitulo }}</p>
      <div v-if="!empresa.porSubdominio" class="mt-4 flex items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2 text-sm">
        <span class="truncate"><span class="text-texto-apagado">{{ t.auth.codigoEmpresa }}:</span> <strong>{{ empresa.codigo }}</strong></span>
        <button type="button" class="shrink-0 rounded font-semibold text-primaria hover:underline" @click="trocarEmpresa">{{ t.auth.trocarEmpresa }}</button>
      </div>
      <p v-if="erro" role="alert" class="mt-4 rounded-lg bg-perigo-suave px-3 py-2 text-sm text-perigo">{{ erro }}</p>
      <div class="mt-5 space-y-4">
        <CampoTexto v-model="email" :rotulo="t.auth.email" tipo="email" obrigatorio autocomplete="username" inputmode="email" :maxlength="254" />
        <CampoTexto v-model="senha" :rotulo="t.auth.senha" tipo="password" obrigatorio autocomplete="current-password" :maxlength="128" />
      </div>
      <div class="mt-2 text-right">
        <RouterLink to="/esqueci-senha" class="text-sm font-medium text-primaria hover:underline">{{ t.auth.esqueciSenha }}</RouterLink>
      </div>
      <BotaoBase class="mt-5" tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="!email || !senha">
        {{ enviando ? t.auth.entrando : t.auth.entrar }}
      </BotaoBase>
      <a
        v-if="empresa.configuracaoLogin?.sso_habilitado"
        :href="urlSso"
        class="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-borda text-sm font-semibold text-texto hover:bg-canvas"
      >
        <KeyRound class="h-4 w-4" aria-hidden="true" />{{ t.auth.entrarSso }}
      </a>
    </form>

    <!-- Etapa 3: MFA -->
    <form v-else novalidate @submit.prevent="confirmarMfa">
      <button type="button" class="-ml-2 mb-3 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm text-texto-secundario hover:text-texto" @click="voltarDoMfa">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />{{ t.auth.voltarLogin }}
      </button>
      <h1 class="text-2xl font-bold tracking-tight">{{ t.auth.mfaTitulo }}</h1>
      <p class="mt-1 text-sm text-texto-secundario">{{ t.auth.mfaSubtitulo }}</p>
      <div class="mt-6"><CodigoMfa v-model="codigoMfa" :invalido="erro !== null" :desabilitado="enviando" @completo="confirmarMfa" /></div>
      <p v-if="erro" role="alert" class="mt-3 text-sm text-perigo">{{ erro }}</p>
      <BotaoBase class="mt-6" tipo="submit" bloco-inteiro :carregando="enviando" :desabilitado="codigoMfa.length !== 6">{{ t.auth.verificar }}</BotaoBase>
    </form>
  </div>
</template>
