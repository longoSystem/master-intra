<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { FileSpreadsheet, FileText } from 'lucide-vue-next';
import type { LogAuditoriaDto, PaginacaoMeta } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela, type Ordenacao } from '@/componentes/base/TabelaDados.vue';
import { useMensagens } from '@/composables/useMensagens';
import { exportarAuditoria, listarAuditoria, type FiltroAuditoria } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-ADM-09: trilha de auditoria filtrável e exportável. */
const t = useMensagens();
const ta = t.admin.auditoria;
const toast = useToastStore();

const acao = ref('');
const entidade = ref('');
const atorId = ref<number | null>(null);
const de = ref<string | null>(null);
const ate = ref<string | null>(null);
const ordenacao = ref<Ordenacao>({ coluna: 'ocorrido_em', direcao: 'desc' });
const pagina = ref(1);
const itens = shallowRef<LogAuditoriaDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref<string | null>(null);
const detalhe = shallowRef<LogAuditoriaDto | null>(null);
/** JSON serializado no script: o tipo recursivo do valor estoura a inferência do template. */
const textoAntesDepois = computed(() => {
  const valor = detalhe.value?.antes_depois;
  return valor === undefined || valor === null ? null : JSON.stringify(valor, null, 2);
});
const exportando = ref<'csv' | 'xlsx' | null>(null);

const colunas: ColunaTabela[] = [
  { chave: 'ocorrido_em', rotulo: ta.colunas.ocorrido_em, ordenavel: true },
  { chave: 'ator', rotulo: ta.colunas.ator },
  { chave: 'acao', rotulo: ta.colunas.acao },
  { chave: 'entidade', rotulo: ta.colunas.entidade },
  { chave: 'detalhes', rotulo: ta.colunas.detalhes, classe: 'text-right' },
];

const filtro = computed<Omit<FiltroAuditoria, 'pagina'>>(() => ({
  ...(atorId.value ? { ator_id: atorId.value } : {}),
  ...(acao.value.trim() ? { acao: acao.value.trim() } : {}),
  ...(entidade.value.trim() ? { entidade: entidade.value.trim() } : {}),
  ...(de.value ? { de: de.value } : {}),
  ...(ate.value ? { ate: ate.value } : {}),
  direcao: ordenacao.value.direcao,
}));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarAuditoria({ ...filtro.value, pagina: pagina.value });
    itens.value = r.itens;
    paginacao.value = r.paginacao;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function irPara(p: number): void {
  pagina.value = p;
  void carregar();
}

function limpar(): void {
  acao.value = '';
  entidade.value = '';
  atorId.value = null;
  de.value = null;
  ate.value = null;
  irPara(1);
}

function aoOrdenar(o: Ordenacao | null): void {
  ordenacao.value = o ?? { coluna: 'ocorrido_em', direcao: 'desc' };
  irPara(1);
}

async function exportar(formato: 'csv' | 'xlsx'): Promise<void> {
  exportando.value = formato;
  try {
    baixarArquivo(await exportarAuditoria(filtro.value, formato), `auditoria.${formato}`);
    toast.sucesso(ta.exportado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    exportando.value = null;
  }
}

onMounted(carregar);
</script>

<template>
  <div class="grid gap-4">
    <form class="superficie grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" @submit.prevent="irPara(1)">
      <CampoTexto v-model="acao" :rotulo="ta.acao" :maxlength="100" />
      <CampoTexto v-model="entidade" :rotulo="ta.entidade" :maxlength="100" />
      <CampoNumero v-model="atorId" :rotulo="ta.ator" :minimo="1" />
      <CampoData v-model="de" :rotulo="ta.de" />
      <CampoData v-model="ate" :rotulo="ta.ate" />
      <div class="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
        <BotaoBase tipo="submit" tamanho="sm">{{ ta.filtrar }}</BotaoBase>
        <BotaoBase variante="fantasma" tamanho="sm" @click="limpar">{{ ta.limpar }}</BotaoBase>
        <span class="flex-1" />
        <BotaoBase variante="secundario" tamanho="sm" :icone="FileText" :carregando="exportando === 'csv'" @click="exportar('csv')">{{ ta.exportarCsv }}</BotaoBase>
        <BotaoBase variante="secundario" tamanho="sm" :icone="FileSpreadsheet" :carregando="exportando === 'xlsx'" @click="exportar('xlsx')">{{ ta.exportarXlsx }}</BotaoBase>
      </div>
    </form>

    <TabelaDados
      :itens="itens"
      :colunas="colunas"
      :legenda="t.admin.secoes.auditoria"
      :paginacao="paginacao"
      :carregando="carregando"
      :erro="erro"
      :texto-vazio="ta.vazio"
      :ordenacao="ordenacao"
      @update:ordenacao="aoOrdenar"
      @pagina="irPara"
      @tentar="carregar"
    >
      <template #celula-ocorrido_em="{ item }"><span class="numeros whitespace-nowrap">{{ formatarDataHora(item.ocorrido_em) }}</span></template>
      <template #celula-ator="{ item }">{{ item.ator_id ? ta.atorN(item.ator_id) : ta.sistema }}</template>
      <template #celula-acao="{ item }"><code class="text-xs">{{ item.acao }}</code></template>
      <template #celula-entidade="{ item }">{{ item.entidade }}<span v-if="item.entidade_id" class="numeros text-texto-apagado"> #{{ item.entidade_id }}</span></template>
      <template #celula-detalhes="{ item }"><BotaoBase variante="fantasma" tamanho="sm" @click="detalhe = item">{{ ta.detalhes }}</BotaoBase></template>
    </TabelaDados>
  </div>

  <ModalBase :aberto="detalhe !== null" :titulo="ta.detalheTitulo" largura="lg" @fechar="detalhe = null">
    <dl v-if="detalhe" class="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt class="text-xs text-texto-apagado">{{ ta.colunas.ocorrido_em }}</dt><dd class="numeros">{{ formatarDataHora(detalhe.ocorrido_em) }}</dd></div>
      <div><dt class="text-xs text-texto-apagado">{{ ta.colunas.ator }}</dt><dd>{{ detalhe.ator_id ? ta.atorN(detalhe.ator_id) : ta.sistema }}</dd></div>
      <div><dt class="text-xs text-texto-apagado">{{ ta.registro }}</dt><dd class="numeros break-all">{{ detalhe.id }}</dd></div>
      <div><dt class="text-xs text-texto-apagado">{{ ta.requisicao }}</dt><dd class="numeros break-all">{{ detalhe.id_requisicao ?? '–' }}</dd></div>
      <div class="sm:col-span-2">
        <dt class="text-xs text-texto-apagado">{{ ta.antesDepois }}</dt>
        <dd>
          <pre v-if="textoAntesDepois" class="mt-1 max-h-80 overflow-auto rounded-lg bg-canvas p-3 text-xs">{{ textoAntesDepois }}</pre>
          <span v-else class="text-texto-secundario">{{ ta.semDados }}</span>
        </dd>
      </div>
    </dl>
    <template #rodape><BotaoBase variante="secundario" @click="detalhe = null">{{ t.comum.fechar }}</BotaoBase></template>
  </ModalBase>
</template>
