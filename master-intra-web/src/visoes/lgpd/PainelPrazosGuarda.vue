<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { CategoriaGuarda, prazosGuardaSchema } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarPrazosGuarda, salvarPrazosGuarda } from '@/servicos/lgpd';
import { useToastStore } from '@/stores/toast';

type Categoria = (typeof CategoriaGuarda)[keyof typeof CategoriaGuarda];

/** RF-LGP-07: prazos de guarda com descarte automático. */
defineProps<{ podeGerenciar: boolean }>();
const t = useMensagens();
const toast = useToastStore();
const tp = t.lgpd.prazos;
const categorias = Object.values(CategoriaGuarda);

const dias = ref<Record<Categoria, number | null>>({ NOTIFICACOES: null, RASCUNHOS: null, ANEXOS_EXCLUIDOS: null });
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const invalido = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await buscarPrazosGuarda();
    for (const item of r.itens) dias.value[item.categoria] = item.dias;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  const r = prazosGuardaSchema.safeParse({
    itens: categorias.filter((c) => dias.value[c] !== null).map((c) => ({ categoria: c, dias: dias.value[c] })),
  });
  invalido.value = !r.success;
  if (!r.success) return;
  salvando.value = true;
  try {
    await salvarPrazosGuarda(r.data);
    toast.sucesso(tp.salvos);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="3" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <form v-else class="superficie max-w-2xl p-5" @submit.prevent="salvar">
    <p class="text-sm text-texto-secundario">{{ tp.descricao }}</p>
    <div class="mt-4 grid gap-4 sm:grid-cols-3">
      <CampoNumero
        v-for="c in categorias"
        :key="c"
        v-model="dias[c]"
        :rotulo="tp.dias(tp.categorias[c])"
        :minimo="30"
        :maximo="3650"
        :passo="1"
        :desabilitado="!podeGerenciar"
        :erro="invalido && (dias[c] === null || (dias[c] ?? 0) < 30 || (dias[c] ?? 0) > 3650) ? tp.ajuda : undefined"
        :ajuda="tp.ajuda"
      />
    </div>
    <div v-if="podeGerenciar" class="mt-5 flex justify-end">
      <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </div>
  </form>
</template>
