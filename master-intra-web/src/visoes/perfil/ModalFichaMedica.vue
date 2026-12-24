<script setup lang="ts">
import { ref, watch } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { GrupoSanguineo, salvarFichaMedicaEntradaSchema, type FichaMedicaDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoMascara from '@/componentes/base/CampoMascara.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarMinhaFicha } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';

export type ModoFicha = 'dados' | 'contatos';
type Grupo = (typeof GrupoSanguineo)[keyof typeof GrupoSanguineo];

/** RN-PER-02: edição da ficha pelo titular (dados de saúde ou até 2 contatos de emergência). */
const props = defineProps<{ aberto: boolean; modo: ModoFicha; ficha: FichaMedicaDto }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();
const tf = t.perfil.ficha;

const peso = ref<number | null>(null);
const altura = ref<number | null>(null);
const grupo = ref<Grupo | null>(null);
const contatos = ref<{ nome: string; telefone: string }[]>([]);
const erros = ref<Record<string, string>>({});
const salvando = ref(false);
const opcoesGrupo = Object.values(GrupoSanguineo).map((g) => ({ valor: g, rotulo: g }));

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    peso.value = props.ficha.peso_kg;
    altura.value = props.ficha.altura_cm;
    grupo.value = props.ficha.grupo_sanguineo;
    contatos.value = props.ficha.contatos.map((c) => ({ ...c }));
    erros.value = {};
  },
  { immediate: true },
);

async function salvar(): Promise<void> {
  const resultado = salvarFichaMedicaEntradaSchema.safeParse({
    peso_kg: peso.value,
    altura_cm: altura.value,
    grupo_sanguineo: grupo.value,
    contatos: contatos.value.map((c) => ({ nome: c.nome.trim(), telefone: c.telefone })),
  });
  if (!resultado.success) {
    const novos: Record<string, string> = {};
    for (const issue of resultado.error.issues) novos[issue.path.join('.')] ??= issue.message;
    erros.value = novos;
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    await salvarMinhaFicha(resultado.data);
    toast.sucesso(tf.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="modo === 'dados' ? tf.editarFicha : tf.editarContatos" :descricao="tf.descricao" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <form class="grid gap-4" novalidate @submit.prevent="salvar">
      <div v-if="modo === 'dados'" class="grid gap-4 sm:grid-cols-3">
        <CampoSelecao v-model="grupo" :opcoes="opcoesGrupo" :rotulo="tf.grupo" :placeholder="t.comum.selecione" :erro="erros['grupo_sanguineo']" />
        <CampoNumero v-model="peso" :rotulo="tf.peso" :minimo="1" :maximo="500" :passo="0.1" :erro="erros['peso_kg']" />
        <CampoNumero v-model="altura" :rotulo="tf.altura" :minimo="30" :maximo="260" :erro="erros['altura_cm']" />
      </div>
      <template v-else>
        <fieldset v-for="(contato, i) in contatos" :key="i" class="rounded-xl border border-borda p-3">
          <legend class="px-1 text-sm font-medium text-texto">{{ tf.contatoN(i + 1) }}</legend>
          <div class="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <CampoTexto v-model="contato.nome" :rotulo="tf.contatoNome" obrigatorio :maxlength="150" :erro="erros[`contatos.${i}.nome`]" />
            <CampoMascara v-model="contato.telefone" mascara="TELEFONE" :rotulo="tf.contatoTelefone" obrigatorio :erro="erros[`contatos.${i}.telefone`]" />
            <BotaoBase variante="fantasma" :icone="Trash2" @click="contatos.splice(i, 1)">
              <span class="sr-only">{{ tf.removerContato(i + 1) }}</span>
            </BotaoBase>
          </div>
        </fieldset>
        <p v-if="contatos.length === 0" class="text-sm text-texto-apagado">{{ tf.semContatos }}</p>
        <div class="flex items-center justify-between gap-3">
          <span class="text-xs text-texto-apagado">{{ tf.limiteContatos }}</span>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" :desabilitado="contatos.length >= 2" @click="contatos.push({ nome: '', telefone: '' })">
            {{ tf.adicionarContato }}
          </BotaoBase>
        </div>
      </template>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
