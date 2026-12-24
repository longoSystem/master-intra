<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { salvarServidorEmailEntradaSchema } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarServidorEmail, salvarServidorEmail } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

/** RF-ADM-05: servidor SMTP; a senha é somente escrita. */
const t = useMensagens();
const ts = t.admin.comunicacao.servidor;
const toast = useToastStore();

const host = ref('');
const porta = ref<number | null>(587);
const seguro = ref(true);
const usuario = ref('');
const senha = ref('');
const senhaDefinida = ref(false);
const removerSenha = ref(false);
const remetente = ref('');
const configurado = ref(false);
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const s = await buscarServidorEmail();
    configurado.value = s !== null;
    if (s) {
      host.value = s.host;
      porta.value = s.porta;
      seguro.value = s.seguro;
      usuario.value = s.usuario ?? '';
      remetente.value = s.remetente;
      senhaDefinida.value = s.senha_definida;
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  const r = salvarServidorEmailEntradaSchema.safeParse({
    host: host.value,
    porta: porta.value,
    seguro: seguro.value,
    usuario: usuario.value.trim() || null,
    remetente: remetente.value,
    ...(removerSenha.value ? { senha: null } : senha.value ? { senha: senha.value } : {}),
  });
  if (!r.success) {
    erros.value = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), t.comum.campoObrigatorio]));
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    const s = await salvarServidorEmail(r.data);
    senha.value = '';
    removerSenha.value = false;
    senhaDefinida.value = s?.senha_definida ?? false;
    configurado.value = s !== null;
    toast.sucesso(ts.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="4" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <form v-else class="superficie grid max-w-3xl gap-4 p-5 sm:grid-cols-2" novalidate @submit.prevent="salvar">
    <p v-if="!configurado" class="text-sm text-texto-secundario sm:col-span-2">{{ ts.naoConfigurado }}</p>
    <CampoTexto v-model="host" :rotulo="ts.host" obrigatorio :maxlength="255" autocomplete="off" :erro="erros['host']" />
    <CampoNumero v-model="porta" :rotulo="ts.porta" obrigatorio :minimo="1" :maximo="65535" :erro="erros['porta']" />
    <CampoTexto v-model="usuario" :rotulo="ts.usuario" :maxlength="255" autocomplete="off" />
    <CampoTexto
      v-model="senha"
      tipo="password"
      :rotulo="ts.senha"
      :maxlength="255"
      autocomplete="new-password"
      :ajuda="senhaDefinida ? ts.senhaDefinida : undefined"
      :desabilitado="removerSenha"
      :erro="erros['senha']"
    />
    <CampoTexto v-model="remetente" tipo="email" :rotulo="ts.remetente" obrigatorio :maxlength="255" :erro="erros['remetente']" />
    <div class="grid content-end gap-2">
      <CaixaSelecao v-model="seguro" :rotulo="ts.seguro" />
      <CaixaSelecao v-if="senhaDefinida" v-model="removerSenha" :rotulo="ts.removerSenha" />
    </div>
    <div class="flex justify-end sm:col-span-2"><BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase></div>
  </form>
</template>
