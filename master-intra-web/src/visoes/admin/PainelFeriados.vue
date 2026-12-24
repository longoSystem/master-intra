<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { feriadosSchema } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { buscarFeriados, salvarFeriados } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

interface LinhaFeriado {
  data: string | null;
  nome: string;
  unidade_id: number | null;
}

/** RF-ADM-07: calendário de feriados, geral ou por unidade. */
const t = useMensagens();
const tf = t.admin.comunicacao.feriados;
const toast = useToastStore();
const estrutura = useOpcoesEstrutura();

const feriados = ref<LinhaFeriado[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [f] = await Promise.all([buscarFeriados(), estrutura.carregar()]);
    feriados.value = [...f.feriados].sort((a, b) => a.data.localeCompare(b.data));
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  const r = feriadosSchema.safeParse({ feriados: feriados.value });
  if (!r.success) {
    erros.value = Object.fromEntries(r.error.issues.map((i) => [`${String(i.path[1])}.${String(i.path[2])}`, t.comum.campoObrigatorio]));
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    feriados.value = (await salvarFeriados(r.data)).feriados;
    toast.sucesso(tf.salvos);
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
  <div v-else class="grid gap-3">
    <EstadoVazio v-if="feriados.length === 0" :titulo="tf.vazio" />
    <ul v-else class="grid gap-3">
      <li v-for="(f, i) in feriados" :key="i" class="superficie grid gap-3 p-3 sm:grid-cols-[11rem_1fr_14rem_auto] sm:items-end">
        <CampoDataCivil v-model="f.data" :rotulo="tf.data" obrigatorio :erro="erros[`${i}.data`]" />
        <CampoTexto v-model="f.nome" :rotulo="tf.nome" obrigatorio :maxlength="100" :erro="erros[`${i}.nome`]" />
        <CampoSelecao v-model="f.unidade_id" :opcoes="estrutura.unidades.value" :rotulo="tf.unidade" :placeholder="tf.todasUnidades" />
        <button
          type="button"
          class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo"
          :aria-label="tf.remover(f.nome)"
          @click="feriados = feriados.filter((_, j) => j !== i)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <div class="flex flex-wrap justify-between gap-2">
      <BotaoBase variante="secundario" :icone="Plus" @click="feriados = [...feriados, { data: null, nome: '', unidade_id: null }]">{{ tf.novo }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </div>
  </div>
</template>
