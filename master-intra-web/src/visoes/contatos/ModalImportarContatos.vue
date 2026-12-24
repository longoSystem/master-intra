<script setup lang="ts">
import { ref, watch } from 'vue';
import type { ResultadoImportacaoContatosDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { importarContatos } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

/** RF-CTT-08 / RN-CTT-02: importação CSV; duplicidades são alertadas (e ignoradas, por padrão). */
const props = defineProps<{ aberto: boolean }>();
const emit = defineEmits<{ fechar: []; importado: [] }>();
const t = useMensagens();
const ti = t.contatos.importacao;
const toast = useToastStore();
const arquivo = ref<File | null>(null);
const importarDuplicados = ref(false);
const enviando = ref(false);
const resultado = ref<ResultadoImportacaoContatosDto | null>(null);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    arquivo.value = null;
    importarDuplicados.value = false;
    resultado.value = null;
  },
);

function escolher(evento: Event): void {
  arquivo.value = (evento.target as HTMLInputElement).files?.[0] ?? null;
}

async function importar(): Promise<void> {
  if (!arquivo.value) return;
  enviando.value = true;
  try {
    resultado.value = await importarContatos(await arquivo.value.text(), importarDuplicados.value);
    toast.sucesso(ti.resultado(resultado.value.importados));
    emit('importado');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="ti.titulo" :descricao="ti.descricao" largura="lg" @fechar="emit('fechar')">
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-1.5">
        <span class="rotulo-campo">{{ ti.arquivo }}</span>
        <input type="file" accept=".csv,text/csv" class="entrada-base py-2" @change="escolher" />
      </label>
      <CaixaSelecao v-model="importarDuplicados" :rotulo="ti.importarDuplicados" />

      <div v-if="resultado" class="flex flex-col gap-3 text-sm" role="status">
        <p class="font-medium text-texto">{{ ti.resultado(resultado.importados) }}</p>
        <div v-if="resultado.duplicados.length" class="rounded-lg border border-alerta/40 bg-alerta/10 p-3">
          <p class="font-medium text-texto">{{ ti.duplicados }}</p>
          <ul class="mt-1 flex flex-col gap-1 text-texto-secundario">
            <li v-for="d in resultado.duplicados" :key="`${d.linha}-${d.contato_id}`">
              <span class="numeros">{{ ti.linha(d.linha) }}</span>: {{ d.nome }} ({{ t.contatos.formulario.duplicadoMotivo[d.motivo] }}) ·
              {{ d.importado ? ti.importado : ti.ignorado }}
            </li>
          </ul>
        </div>
        <div v-if="resultado.invalidos.length" class="rounded-lg border border-perigo/40 bg-perigo/10 p-3">
          <p class="font-medium text-texto">{{ ti.invalidos }}</p>
          <ul class="mt-1 flex flex-col gap-1 text-texto-secundario">
            <li v-for="i in resultado.invalidos" :key="i.linha"><span class="numeros">{{ ti.linha(i.linha) }}</span>: {{ i.erros.join('; ') }}</li>
          </ul>
        </div>
      </div>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
      <BotaoBase :desabilitado="!arquivo" :carregando="enviando" @click="importar">{{ ti.importar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
