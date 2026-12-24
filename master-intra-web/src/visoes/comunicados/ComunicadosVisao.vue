<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { FiltroCaixaEntrada, type ComunicadoResumoDto } from '@master-intra/contratos';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela, type Ordenacao } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { listarComunicados, type CaixaComunicados } from '@/servicos/comunicados';
import { useAuthStore } from '@/stores/auth';
import { formatarDataHora } from '@/utils/formatacao';
import MenuComunicados from '@/visoes/comunicados/MenuComunicados.vue';
import { etiquetaSituacao, etiquetaStatus } from '@/visoes/comunicados/regrasComunicado';

/** RF-COM-10..12: caixa de entrada (com filtro de resposta), saída, arquivo e visão de gestão. */
const t = useMensagens();
const tc = t.comunicados;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const CAIXAS: readonly CaixaComunicados[] = ['entrada', 'saida', 'arquivo', 'gestao'];
const caixa = computed<CaixaComunicados>(() => {
  const p = rota.params['caixa'];
  const valor = typeof p === 'string' && (CAIXAS as readonly string[]).includes(p) ? (p as CaixaComunicados) : 'entrada';
  if ((valor === 'saida' || valor === 'arquivo') && !auth.pode('COM', 'CRIAR')) return 'entrada';
  if (valor === 'gestao' && !auth.pode('COM', 'GERENCIAR')) return 'entrada';
  return valor;
});

const filtro = ref<FiltroCaixaEntrada>(FiltroCaixaEntrada.NAO_RESPONDIDOS);
const busca = ref('');
const ordenacao = ref<Ordenacao | null>(null);
const ORDENAVEIS: Readonly<Record<string, string>> = { numero: 'numero', assunto: 'assunto', inicio: 'enviado_em', limite: 'limite_retorno' };

const lista = useListaPaginada<ComunicadoResumoDto>((pagina) =>
  listarComunicados(caixa.value, {
    pagina,
    busca: busca.value,
    filtro: filtro.value,
    ordenarPor: ordenacao.value ? ORDENAVEIS[ordenacao.value.coluna] : undefined,
    direcao: ordenacao.value?.direcao,
  }),
);

const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'numero', rotulo: tc.colunas.numero, ordenavel: true, classe: 'w-20 tabular-nums' },
  { chave: 'assunto', rotulo: tc.colunas.assunto, ordenavel: true },
  { chave: 'status', rotulo: tc.colunas.status },
  ...(caixa.value === 'entrada' ? [{ chave: 'situacao', rotulo: tc.colunas.situacao }] : []),
  { chave: 'inicio', rotulo: tc.colunas.inicio, ordenavel: true },
  { chave: 'limite', rotulo: tc.colunas.limite, ordenavel: true },
]);

const filtros = Object.values(FiltroCaixaEntrada).map((valor) => ({ valor, rotulo: tc.filtros[valor] }));

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void lista.reiniciar(), 350);
});
watch([caixa, filtro, ordenacao], () => void lista.reiniciar(), { immediate: true });
</script>

<template>
  <LayoutModulo
    :titulo="tc.titulo"
    :subtitulo="tc.subtitulo"
    :migalhas="[{ rotulo: tc.titulo, para: '/comunicados' }, { rotulo: tc.caixas[caixa] }]"
    :pode-adicionar="auth.pode('COM', 'CRIAR')"
    :rotulo-adicionar="tc.adicionar"
    :rota-configuracoes="auth.pode('COM', 'GERENCIAR') ? '/comunicados/configuracoes' : null"
    @adicionar="roteador.push({ name: 'comunicado-novo' })"
  >
    <template #menu><MenuComunicados :ativa="caixa" /></template>

    <TabelaDados
      v-model:ordenacao="ordenacao"
      :itens="lista.itens.value"
      :colunas="colunas"
      :legenda="tc.legenda(tc.caixas[caixa])"
      :paginacao="lista.paginacao.value"
      :carregando="lista.carregando.value"
      :erro="lista.erro.value"
      :texto-vazio="tc.vazio[caixa]"
      @pagina="lista.irPara"
      @tentar="lista.carregar"
    >
      <template #ferramentas>
        <div v-if="caixa === 'entrada'" role="radiogroup" :aria-label="tc.rotuloFiltros" class="inline-flex rounded-lg border border-borda bg-canvas p-0.5">
          <button
            v-for="f in filtros"
            :key="f.valor"
            type="button"
            role="radio"
            :aria-checked="filtro === f.valor"
            class="min-h-10 rounded-md px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primaria"
            :class="filtro === f.valor ? 'bg-superficie text-texto shadow-sm' : 'text-texto-secundario hover:text-texto'"
            @click="filtro = f.valor"
          >
            {{ f.rotulo }}
          </button>
        </div>
        <div class="w-full sm:w-72"><CampoTexto v-model="busca" :rotulo="tc.buscar" tipo="search" :placeholder="tc.buscar" rotulo-oculto /></div>
      </template>
      <template #celula-numero="{ item }"><span class="tabular-nums text-texto-secundario">{{ item.numero }}</span></template>
      <template #celula-assunto="{ item }">
        <RouterLink
          :to="{ name: 'comunicado-detalhe', params: { id: item.id }, query: caixa === 'arquivo' ? { arquivado: '1' } : {} }"
          class="font-medium text-texto hover:text-primaria focus-visible:outline-2 focus-visible:outline-primaria"
        >
          {{ item.assunto }}
        </RouterLink>
        <span class="block text-xs text-texto-apagado">{{ item.finalidade.nome }} · {{ item.emissor.nome }}</span>
      </template>
      <template #celula-status="{ item }"><EtiquetaStatus v-bind="etiquetaStatus(item.status_exibicao)" /></template>
      <template #celula-situacao="{ item }">
        <EtiquetaStatus v-if="item.minha_situacao" v-bind="etiquetaSituacao(item.minha_situacao)" />
        <span v-else class="text-texto-apagado">—</span>
      </template>
      <template #celula-inicio="{ item }">
        <span class="tabular-nums">{{ item.enviado_em ? formatarDataHora(item.enviado_em) : item.agendado_para ? formatarDataHora(item.agendado_para) : tc.naoEnviado }}</span>
      </template>
      <template #celula-limite="{ item }">
        <span class="tabular-nums">{{ item.limite_retorno ? formatarDataHora(item.limite_retorno) : tc.semLimite }}</span>
      </template>
    </TabelaDados>
  </LayoutModulo>
</template>
