<script setup lang="ts">
import { ref, watch } from 'vue';
import { EscopoConcessaoFicha } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma, concederFicha } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';

type Escopo = (typeof EscopoConcessaoFicha)[keyof typeof EscopoConcessaoFicha];

/** Decisão 13.7: o titular autoriza um colega ativo, com escopo e validade opcional. */
const props = defineProps<{ aberto: boolean; titularId: number }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();
const tf = t.perfil.ficha;

const colega = ref<PessoaEncontrada | null>(null);
const escopo = ref<Escopo | null>('AMBOS');
const expira = ref<string | null>(null);
const erros = ref<Record<string, string>>({});
const salvando = ref(false);
const opcoesEscopo = Object.values(EscopoConcessaoFicha).map((e) => ({ valor: e, rotulo: tf.escopos[e] }));
const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    colega.value = null;
    escopo.value = 'AMBOS';
    expira.value = null;
    erros.value = {};
  },
);

async function pesquisar(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo }));
}

async function salvar(): Promise<void> {
  const novos: Record<string, string> = {};
  if (!colega.value) novos['colega'] = tf.colegaObrigatorio;
  if (!escopo.value) novos['escopo'] = t.comum.campoObrigatorio;
  erros.value = novos;
  if (!colega.value || !escopo.value) return;
  salvando.value = true;
  try {
    await concederFicha({ autorizado_id: colega.value.id, escopo: escopo.value, expira_em: expira.value });
    toast.sucesso(tf.concedida);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tf.conceder" :descricao="tf.concessoesDescricao" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <form class="grid gap-4" novalidate @submit.prevent="salvar">
      <BuscaPessoa v-model="colega" :rotulo="tf.colega" obrigatorio :buscar="pesquisar" :ignorar="[titularId]" :erro="erros['colega']" :ajuda="t.perfil.organograma.buscarAjuda" />
      <CampoSelecao v-model="escopo" :opcoes="opcoesEscopo" :rotulo="tf.escopo" obrigatorio :erro="erros['escopo']" />
      <CampoData v-model="expira" com-hora :rotulo="tf.expiraEm" :ajuda="tf.expiraAjuda" :minimo="agora" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ tf.conceder }}</BotaoBase>
    </template>
  </ModalBase>
</template>
