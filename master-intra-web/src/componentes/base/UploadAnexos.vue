<script setup lang="ts">
import { ref, useId } from 'vue';
import { Loader2, Paperclip, UploadCloud, X } from 'lucide-vue-next';
import type { AnexoDto } from '@master-intra/contratos';
import { enviarAnexo } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import { useMensagens } from '@/composables/useMensagens';
import { formatarTamanhoArquivo } from '@/utils/formatacao';

const props = withDefaults(defineProps<{ maximo?: number; aceitar?: string; rotulo?: string }>(), {
  maximo: 10,
  aceitar: undefined,
  rotulo: undefined,
});
const modelo = defineModel<AnexoDto[]>({ required: true });
const t = useMensagens();
const id = useId();
const enviando = ref<string[]>([]);
const erros = ref<string[]>([]);
const arrastando = ref(false);

async function enviar(arquivos: readonly File[]): Promise<void> {
  erros.value = [];
  const disponiveis = Math.max(props.maximo - modelo.value.length - enviando.value.length, 0);
  for (const arquivo of arquivos.slice(0, disponiveis)) {
    enviando.value = [...enviando.value, arquivo.name];
    try {
      const anexo = await enviarAnexo(arquivo);
      modelo.value = [...modelo.value, anexo];
    } catch (erro) {
      const detalhe = extrairErro(erro);
      erros.value = [...erros.value, `${t.anexos.erroEnvio(arquivo.name)} ${detalhe.mensagem}`];
    } finally {
      enviando.value = enviando.value.filter((nome) => nome !== arquivo.name);
    }
  }
}

function aoSelecionar(evento: Event): void {
  const entrada = evento.target as HTMLInputElement;
  void enviar(Array.from(entrada.files ?? []));
  entrada.value = '';
}

function aoSoltar(evento: DragEvent): void {
  arrastando.value = false;
  void enviar(Array.from(evento.dataTransfer?.files ?? []));
}

function remover(idAnexo: number): void {
  modelo.value = modelo.value.filter((a) => a.id !== idAnexo);
}
</script>

<template>
  <div>
    <span class="rotulo-campo">{{ rotulo ?? t.anexos.rotulo }}</span>
    <div
      class="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm transition-colors"
      :class="arrastando ? 'border-primaria bg-primaria-suave/50' : 'border-borda'"
      @dragover.prevent="arrastando = true"
      @dragleave="arrastando = false"
      @drop.prevent="aoSoltar"
    >
      <UploadCloud class="h-6 w-6 text-texto-apagado" aria-hidden="true" />
      <label :for="id" class="cursor-pointer rounded font-semibold text-primaria hover:underline">{{ t.anexos.selecionar }}</label>
      <input :id="id" type="file" multiple class="sr-only" :accept="aceitar" :disabled="modelo.length >= maximo" @change="aoSelecionar" />
      <span class="text-texto-apagado">{{ t.anexos.arrastar }} · {{ t.anexos.limite(maximo) }}</span>
    </div>
    <ul class="mt-2 space-y-1" aria-live="polite">
      <li v-for="nome in enviando" :key="`env-${nome}`" class="flex items-center gap-2 text-sm text-texto-secundario">
        <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />{{ nome }} — {{ t.anexos.enviando }}
      </li>
      <li v-for="anexo in modelo" :key="anexo.id" class="flex items-center gap-2 rounded-lg bg-canvas px-2 py-1 text-sm">
        <Paperclip class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
        <span class="flex-1 truncate">{{ anexo.nome_original }}</span>
        <span class="numeros text-texto-apagado">{{ formatarTamanhoArquivo(anexo.tamanho_bytes) }}</span>
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-md text-texto-apagado hover:bg-superficie hover:text-perigo"
          :aria-label="t.anexos.remover(anexo.nome_original)"
          @click="remover(anexo.id)"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-for="mensagem in erros" :key="mensagem" class="mt-1 text-sm text-perigo" role="alert">{{ mensagem }}</p>
  </div>
</template>
