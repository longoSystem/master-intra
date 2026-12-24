<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { configuracaoSegurancaSchema } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarSeguranca, salvarSeguranca } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

type CampoNumerico = 'sessao_inatividade_minutos' | 'senha_tamanho_minimo' | 'senha_expira_dias' | 'tentativas_bloqueio';

/** RF-ADM-04: sessão, senha, bloqueio e verificação em duas etapas. */
const t = useMensagens();
const ts = t.admin.seguranca;
const toast = useToastStore();
const LIMITES: Readonly<Record<CampoNumerico, [number, number]>> = {
  sessao_inatividade_minutos: [5, 720],
  senha_tamanho_minimo: [8, 128],
  senha_expira_dias: [30, 730],
  tentativas_bloqueio: [3, 20],
};
const CAMPOS = Object.keys(LIMITES) as CampoNumerico[];

const valores = ref<Record<CampoNumerico, number | null>>({ sessao_inatividade_minutos: null, senha_tamanho_minimo: null, senha_expira_dias: null, tentativas_bloqueio: null });
const nuncaExpira = ref(false);
const mfa = ref(false);
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const c = await buscarSeguranca();
    valores.value = { ...c };
    nuncaExpira.value = c.senha_expira_dias === null;
    mfa.value = c.mfa_obrigatorio_administradores;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  const r = configuracaoSegurancaSchema.safeParse({
    ...valores.value,
    senha_expira_dias: nuncaExpira.value ? null : valores.value.senha_expira_dias,
    mfa_obrigatorio_administradores: mfa.value,
  });
  if (!r.success) {
    erros.value = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), ts.foraDoIntervalo]));
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    await salvarSeguranca(r.data);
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
  <EstadoCarregando v-if="carregando" :linhas="5" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <form v-else class="superficie grid max-w-3xl gap-4 p-5" novalidate @submit.prevent="salvar">
    <p class="text-sm text-texto-secundario">{{ ts.descricao }}</p>
    <div class="grid gap-4 sm:grid-cols-2">
      <template v-for="campo in CAMPOS" :key="campo">
        <div v-if="campo === 'senha_expira_dias'" class="grid gap-2">
          <CampoNumero
            v-model="valores[campo]"
            :rotulo="ts.campos[campo]"
            :minimo="LIMITES[campo][0]"
            :maximo="LIMITES[campo][1]"
            :ajuda="ts.ajudas[campo]"
            :erro="erros[campo]"
            :desabilitado="nuncaExpira"
            :obrigatorio="!nuncaExpira"
          />
          <CaixaSelecao v-model="nuncaExpira" :rotulo="ts.senhaNuncaExpira" />
        </div>
        <CampoNumero
          v-else
          v-model="valores[campo]"
          :rotulo="ts.campos[campo]"
          :minimo="LIMITES[campo][0]"
          :maximo="LIMITES[campo][1]"
          :ajuda="ts.ajudas[campo]"
          :erro="erros[campo]"
          obrigatorio
        />
      </template>
    </div>
    <CaixaSelecao
      v-model="mfa"
      :rotulo="ts.campos.mfa_obrigatorio_administradores"
      :descricao="ts.ajudas.mfa_obrigatorio_administradores"
      desabilitado
    />
    <div class="flex justify-end"><BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase></div>
  </form>
</template>
