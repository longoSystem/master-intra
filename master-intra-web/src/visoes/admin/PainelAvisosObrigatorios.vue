<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { ModuloCodigo } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarAvisosObrigatorios, salvarAvisosObrigatorios } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { ROTULO_MODULO } from '@/utils/modulos';

/** RN-NOT-02: módulos cujas notificações o colaborador não pode desligar. */
const t = useMensagens();
const ta = t.admin.comunicacao.avisos;
const toast = useToastStore();
const MODULOS = Object.entries(ROTULO_MODULO) as [ModuloCodigo, string][];

const marcados = ref<Set<ModuloCodigo>>(new Set());
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    marcados.value = new Set((await buscarAvisosObrigatorios()).modulos);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function alternar(m: ModuloCodigo, v: boolean): void {
  const novo = new Set(marcados.value);
  if (v) novo.add(m);
  else novo.delete(m);
  marcados.value = novo;
}

async function salvar(): Promise<void> {
  salvando.value = true;
  try {
    marcados.value = new Set((await salvarAvisosObrigatorios({ modulos: [...marcados.value] })).modulos);
    toast.sucesso(ta.salvos);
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
  <section v-else class="superficie p-5">
    <p class="text-sm text-texto-secundario">{{ ta.descricao }}</p>
    <div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <CaixaSelecao v-for="[m, rotulo] in MODULOS" :key="m" :model-value="marcados.has(m)" :rotulo="rotulo" @update:model-value="(v: boolean) => alternar(m, v)" />
    </div>
    <div class="mt-4 flex justify-end"><BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase></div>
  </section>
</template>
