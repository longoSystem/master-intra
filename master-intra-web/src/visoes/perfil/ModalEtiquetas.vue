<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Plus, X } from 'lucide-vue-next';
import type { SugestaoEtiquetaDto, TipoEtiqueta } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarEtiquetas, sugerirEtiquetas } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';

const LIMITE = 30;

/** RF-PER-04/05: habilidades e interesses com sugestões do que já existe na empresa. */
const props = defineProps<{ aberto: boolean; tipo: TipoEtiqueta; titulo: string; iniciais: readonly string[] }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();

const itens = ref<string[]>([]);
const termo = ref('');
const sugestoes = ref<SugestaoEtiquetaDto[]>([]);
const salvando = ref(false);
let temporizador: ReturnType<typeof setTimeout> | undefined;

const noLimite = computed(() => itens.value.length >= LIMITE);
const sugestoesLivres = computed(() => sugestoes.value.filter((s) => !itens.value.some((i) => i.toLowerCase() === s.nome.toLowerCase())));

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    itens.value = [...props.iniciais];
    termo.value = '';
    void buscarSugestoes('');
  },
  { immediate: true },
);

watch(termo, (valor) => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void buscarSugestoes(valor.trim()), 250);
});

async function buscarSugestoes(valor: string): Promise<void> {
  try {
    sugestoes.value = await sugerirEtiquetas(props.tipo, valor, 12);
  } catch {
    sugestoes.value = [];
  }
}

function incluir(nome: string): void {
  const limpo = nome.trim();
  if (limpo.length < 2 || noLimite.value) return;
  if (!itens.value.some((i) => i.toLowerCase() === limpo.toLowerCase())) itens.value = [...itens.value, limpo];
  termo.value = '';
}

function remover(nome: string): void {
  itens.value = itens.value.filter((i) => i !== nome);
}

async function salvar(): Promise<void> {
  salvando.value = true;
  try {
    await salvarEtiquetas(props.tipo, itens.value);
    toast.sucesso(t.perfil.etiquetas.salvas);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="titulo" :descricao="t.perfil.etiquetas.descricao" largura="md" @fechar="emit('fechar')">
    <form class="flex items-end gap-2" @submit.prevent="incluir(termo)">
      <div class="flex-1">
        <CampoTexto v-model="termo" :rotulo="t.perfil.etiquetas.campo" :maxlength="60" :desabilitado="noLimite" autocomplete="off" />
      </div>
      <BotaoBase tipo="submit" variante="secundario" :icone="Plus" :desabilitado="noLimite || termo.trim().length < 2">{{ t.perfil.etiquetas.incluir }}</BotaoBase>
    </form>
    <p v-if="noLimite" class="mt-2 text-sm text-alerta" role="status">{{ t.perfil.etiquetas.limite }}</p>

    <ul v-if="itens.length" class="mt-4 flex flex-wrap gap-2" :aria-label="titulo">
      <li v-for="item in itens" :key="item" class="flex items-center gap-1 rounded-full bg-primaria-suave py-1 pl-3 pr-1 text-sm text-primaria-forte">
        {{ item }}
        <button
          type="button"
          class="rounded-full p-1 transition-colors duration-150 hover:bg-primaria/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          :aria-label="t.perfil.etiquetas.remover(item)"
          @click="remover(item)"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else class="mt-4 text-sm text-texto-apagado">{{ t.perfil.etiquetas.vazia }}</p>

    <div class="mt-5">
      <p class="rotulo-campo">{{ t.perfil.etiquetas.sugestoes }}</p>
      <ul v-if="sugestoesLivres.length" class="mt-2 flex flex-wrap gap-2">
        <li v-for="s in sugestoesLivres" :key="s.nome">
          <button
            type="button"
            class="rounded-full border border-borda px-3 py-1 text-sm text-texto-secundario transition-colors duration-150 hover:border-primaria hover:text-primaria disabled:opacity-50"
            :disabled="noLimite"
            @click="incluir(s.nome)"
          >
            {{ s.nome }}
          </button>
        </li>
      </ul>
      <p v-else class="mt-2 text-sm text-texto-apagado">{{ t.perfil.etiquetas.semSugestoes }}</p>
    </div>

    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
