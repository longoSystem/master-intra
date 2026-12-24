<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ArmazenamentoModuloDto } from '@master-intra/contratos';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarArmazenamento } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { formatarTamanhoArquivo } from '@/utils/formatacao';
import { ROTULO_MODULO } from '@/utils/modulos';

/** RF-ADM-08: espaço ocupado por módulo. */
const t = useMensagens();
const ta = t.admin.armazenamento;

const itens = ref<(ArmazenamentoModuloDto & { id: string })[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const total = computed(() => itens.value.reduce((s, i) => s + i.bytes, 0));
const colunas: ColunaTabela[] = [
  { chave: 'modulo', rotulo: ta.colunas.modulo },
  { chave: 'arquivos', rotulo: ta.colunas.arquivos, classe: 'text-right' },
  { chave: 'tamanho', rotulo: ta.colunas.tamanho, classe: 'text-right' },
  { chave: 'proporcao', rotulo: ta.colunas.proporcao },
];

function percentual(bytes: number): number {
  return total.value === 0 ? 0 : (bytes / total.value) * 100;
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    itens.value = (await buscarArmazenamento()).map((i) => ({ ...i, id: i.modulo })).sort((a, b) => b.bytes - a.bytes);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <TabelaDados :itens="itens" :colunas="colunas" :legenda="ta.descricao" :paginacao="null" :carregando="carregando" :erro="erro" :texto-vazio="ta.vazio" @tentar="carregar">
    <template #ferramentas>
      <p class="numeros text-sm font-medium text-texto">{{ ta.total(formatarTamanhoArquivo(total)) }}</p>
    </template>
    <template #celula-modulo="{ item }">{{ ROTULO_MODULO[item.modulo] ?? item.modulo }}</template>
    <template #celula-arquivos="{ item }"><span class="numeros">{{ item.arquivos.toLocaleString('pt-BR') }}</span></template>
    <template #celula-tamanho="{ item }"><span class="numeros">{{ formatarTamanhoArquivo(item.bytes) }}</span></template>
    <template #celula-proporcao="{ item }">
      <div class="flex items-center gap-2">
        <div class="h-2 w-28 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
          <div class="h-full rounded-full bg-primaria" :style="{ width: `${percentual(item.bytes)}%` }" />
        </div>
        <span class="numeros text-xs text-texto-secundario">{{ ta.percentual(percentual(item.bytes).toFixed(1).replace('.', ',')) }}</span>
      </div>
    </template>
  </TabelaDados>
</template>
