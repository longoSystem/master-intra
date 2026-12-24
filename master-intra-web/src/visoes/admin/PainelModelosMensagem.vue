<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { modelosMensagemSchema, type ModelosMensagemDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarModelosMensagem, salvarModelosMensagem } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

type Modelo = ModelosMensagemDto['modelos'][number];

/** RF-ADM-06: modelos de mensagem (assunto e corpo). */
const t = useMensagens();
const tm = t.admin.comunicacao.modelos;
const toast = useToastStore();

const modelos = ref<Modelo[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    modelos.value = (await buscarModelosMensagem()).modelos;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function adicionar(): void {
  modelos.value = [...modelos.value, { codigo: '', assunto: '', corpo_html: '' }];
}

function remover(i: number): void {
  modelos.value = modelos.value.filter((_, j) => j !== i);
}

async function salvar(): Promise<void> {
  const r = modelosMensagemSchema.safeParse({ modelos: modelos.value.map((m) => ({ ...m, codigo: m.codigo.trim().toUpperCase() })) });
  if (!r.success) {
    erros.value = Object.fromEntries(r.error.issues.map((i) => [`${String(i.path[1])}.${String(i.path[2])}`, i.path[2] === 'codigo' ? tm.codigoAjuda : t.comum.campoObrigatorio]));
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    modelos.value = (await salvarModelosMensagem(r.data)).modelos;
    toast.sucesso(tm.salvos);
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
  <div v-else class="grid gap-4">
    <EstadoVazio v-if="modelos.length === 0" :titulo="tm.vazio" />
    <fieldset v-for="(m, i) in modelos" :key="i" class="superficie grid gap-3 p-4 sm:grid-cols-[14rem_1fr_auto] sm:items-start">
      <legend class="sr-only">{{ m.codigo ? tm.editar(m.codigo) : tm.novo }}</legend>
      <CampoTexto v-model="m.codigo" :rotulo="tm.codigo" obrigatorio :maxlength="60" :ajuda="tm.codigoAjuda" autocomplete="off" :erro="erros[`${i}.codigo`]" />
      <CampoTexto v-model="m.assunto" :rotulo="tm.assunto" obrigatorio :maxlength="200" :erro="erros[`${i}.assunto`]" />
      <button
        type="button"
        class="flex h-11 w-11 items-center justify-center self-end rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo"
        :aria-label="tm.remover(m.codigo)"
        @click="remover(i)"
      >
        <Trash2 class="h-4 w-4" aria-hidden="true" />
      </button>
      <CampoAreaTexto v-model="m.corpo_html" class="sm:col-span-3" :rotulo="tm.corpo" :maxlength="50000" :linhas="5" :erro="erros[`${i}.corpo_html`]" />
    </fieldset>
    <div class="flex flex-wrap justify-between gap-2">
      <BotaoBase variante="secundario" :icone="Plus" :desabilitado="modelos.length >= 100" @click="adicionar">{{ tm.novo }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </div>
  </div>
</template>
