<script setup lang="ts">
import { ref, watch } from 'vue';
import { Download, RotateCcw } from 'lucide-vue-next';
import type { ArquivoDto, VersaoArquivoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { baixarArquivoBlob, listarVersoesArquivo, restaurarVersaoArquivo } from '@/servicos/arquivos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora, formatarTamanhoArquivo } from '@/utils/formatacao';

const props = defineProps<{
  aberto: boolean;
  arquivo: ArquivoDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  restaurado: [arquivo: ArquivoDto];
}>();

const t = useMensagens();
const ta = t.arquivos;
const toast = useToastStore();

const versoes = ref<VersaoArquivoDto[]>([]);
const carregando = ref(false);
const restaurando = ref<number | null>(null);

async function carregar(): Promise<void> {
  if (!props.arquivo) return;
  carregando.value = true;
  try {
    versoes.value = await listarVersoesArquivo(props.arquivo.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregando.value = false;
  }
}

async function restaurar(numero: number): Promise<void> {
  if (!props.arquivo) return;
  restaurando.value = numero;
  try {
    const atualizado = await restaurarVersaoArquivo(props.arquivo.id, numero);
    toast.sucesso(t.comum.salvo);
    emit('restaurado', atualizado);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    restaurando.value = null;
  }
}

async function baixar(numero: number): Promise<void> {
  if (!props.arquivo) return;
  try {
    const blob = await baixarArquivoBlob(props.arquivo.id, numero);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `v${numero}-${props.arquivo.nome}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) void carregar();
  },
);
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="`${ta.versoes}: ${arquivo?.nome ?? ''}`" largura="lg" @update:aberto="emit('update:aberto', $event)">
    <EstadoCarregando v-if="carregando" />
    <ul v-else class="divide-y divide-borda">
      <li v-for="v in versoes" :key="v.numero" class="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <div>
          <div class="flex items-center gap-2">
            <span class="numeros font-semibold text-texto">v{{ v.numero }}</span>
            <EtiquetaStatus v-if="v.atual" texto="Atual" tom="sucesso" />
            <span v-if="v.restaurada_de_numero" class="text-xs text-texto-apagado">
              (restaurada da v{{ v.restaurada_de_numero }})
            </span>
          </div>
          <p class="mt-0.5 text-xs text-texto-secundario">
            {{ v.enviado_por.nome }} · <span class="numeros">{{ formatarDataHora(v.criado_em) }}</span> ·
            <span class="numeros">{{ formatarTamanhoArquivo(v.tamanho_bytes) }}</span>
          </p>
        </div>
        <div class="flex items-center gap-2">
          <BotaoBase variacao="fantasma" :icone="Download" @click="baixar(v.numero)">{{ ta.baixar }}</BotaoBase>
          <BotaoBase
            v-if="!v.atual && arquivo?.nivel === 'GERENCIAR'"
            variacao="secundario"
            :icone="RotateCcw"
            :carregando="restaurando === v.numero"
            @click="restaurar(v.numero)"
          >
            {{ ta.restaurarVersao }}
          </BotaoBase>
        </div>
      </li>
    </ul>
  </ModalBase>
</template>
