<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Users, Workflow } from 'lucide-vue-next';
import type { SegmentoDto } from '@master-intra/contratos';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { useCadastroEstrutura } from '@/composables/useCadastroEstrutura';
import { useMensagens } from '@/composables/useMensagens';
import BarraFiltrosEstrutura from '@/visoes/estrutura/BarraFiltrosEstrutura.vue';
import ModalSegmento from '@/visoes/estrutura/ModalSegmento.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';

/** RF-EST-06/07: segmentos de público (manual ou por regra). */
const t = useMensagens();
const tc = t.estrutura.comum;
const ts = t.estrutura.segmentos;
const c = useCadastroEstrutura('segmentos');

const aberto = ref(false);
const editando = ref<SegmentoDto | null>(null);

const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'nome', rotulo: ts.campos.nome },
  { chave: 'tipo', rotulo: ts.campos.tipo },
  { chave: 'ativo', rotulo: tc.situacao },
  ...(c.podeGerenciar.value ? [{ chave: 'acoes', rotulo: tc.acoes, classe: 'text-right' }] : []),
]);

function abrir(s: SegmentoDto | null): void {
  editando.value = s;
  aberto.value = true;
}

async function aoSalvar(): Promise<void> {
  aberto.value = false;
  await c.carregar();
}

onMounted(c.carregar);
</script>

<template>
  <TabelaDados
    :itens="c.itens.value"
    :colunas="colunas"
    :legenda="t.estrutura.abas.segmentos"
    :paginacao="c.paginacao.value"
    :carregando="c.carregando.value"
    :erro="c.erro.value"
    :texto-vazio="tc.vazio"
    @pagina="c.irPara"
    @tentar="c.carregar"
  >
    <template #ferramentas>
      <BarraFiltrosEstrutura v-model:busca="c.busca.value" v-model:incluir-inativos="c.incluirInativos.value" :rotulo-novo="ts.novo" :pode-gerenciar="c.podeGerenciar.value" @novo="abrir(null)" />
    </template>
    <template #celula-nome="{ item }">
      <span class="font-medium text-texto">{{ item.nome }}</span>
      <span v-if="item.descricao" class="line-clamp-1 block text-xs text-texto-apagado">{{ item.descricao }}</span>
    </template>
    <template #celula-tipo="{ item }">
      <span class="inline-flex items-center gap-1.5 text-texto-secundario">
        <component :is="item.tipo === 'MANUAL' ? Users : Workflow" class="size-4" aria-hidden="true" />
        {{ ts.tipos[item.tipo] }}
      </span>
    </template>
    <template #celula-ativo="{ item }"><SituacaoEstrutura :ativo="item.ativo" /></template>
    <template #celula-acoes="{ item }">
      <div class="flex justify-end"><MenuAcoes :rotulo="tc.acoesDe(item.nome)" :acoes="c.acoes(item, () => abrir(item))" /></div>
    </template>
  </TabelaDados>

  <ModalSegmento :aberto="aberto" :segmento="editando" @fechar="aberto = false" @salvo="aoSalvar" />

  <ConfirmacaoExclusao
    :aberto="c.excluindo.value !== null"
    :titulo="c.excluindo.value ? tc.excluirTitulo(c.excluindo.value.nome) : ''"
    :texto="tc.excluirTexto"
    :carregando="c.processando.value"
    @fechar="c.excluindo.value = null"
    @confirmar="c.confirmarExclusao"
  />
</template>
