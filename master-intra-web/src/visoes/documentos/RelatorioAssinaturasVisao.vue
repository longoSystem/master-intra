<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { Download } from 'lucide-vue-next';
import { SituacaoAssinatura, type LinhaAssinaturaDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { exportarRelatorioAssinaturas, listarRelatorioAssinaturas } from '@/servicos/documentos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const route = useRoute();
const toast = useToastStore();
const t = useMensagens();
const td = t.documentos;

const docId = computed(() => Number(route.params['id']));
const situacao = ref<'TODAS' | SituacaoAssinatura>('TODAS');
const exportando = ref(false);

const lista = useListaPaginada<LinhaAssinaturaDto>((pagina) =>
  listarRelatorioAssinaturas(docId.value, {
    pagina,
    por_pagina: 20,
    situacao: situacao.value === 'TODAS' ? undefined : situacao.value,
  }),
);

const colunas: ColunaTabela[] = [
  { chave: 'usuario', rotulo: 'Colaborador' },
  { chave: 'departamento', rotulo: 'Departamento' },
  { chave: 'cargo', rotulo: 'Cargo' },
  { chave: 'situacao', rotulo: 'Situação' },
  { chave: 'assinada_em', rotulo: 'Assinado em' },
];

const opcoesSituacao = computed(() => [
  { valor: 'TODAS' as const, rotulo: t.comum.todos },
  { valor: SituacaoAssinatura.NAO_ASSINADO, rotulo: td.situacoes.NAO_ASSINADO },
  { valor: SituacaoAssinatura.ASSINADO, rotulo: td.situacoes.ASSINADO },
  { valor: SituacaoAssinatura.DESATUALIZADO, rotulo: td.situacoes.DESATUALIZADO },
]);

async function exportar(formato: 'csv' | 'xlsx'): Promise<void> {
  exportando.value = true;
  try {
    const blob = await exportarRelatorioAssinaturas(docId.value, {
      formato,
      situacao: situacao.value === 'TODAS' ? undefined : situacao.value,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assinaturas.${formato}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    exportando.value = false;
  }
}

watch(situacao, () => {
  void lista.irPara(1);
});

onMounted(() => lista.carregar());
</script>

<template>
  <LayoutModulo
    :titulo="td.relatorioAssinaturas"
    :migalhas="[{ rotulo: td.titulo, para: '/documentos' }, { rotulo: td.relatorioAssinaturas }]"
  >
    <template #acoes>
      <BotaoBase variacao="secundario" :icone="Download" :carregando="exportando" @click="exportar('xlsx')">
        {{ td.exportarXlsx }}
      </BotaoBase>
      <BotaoBase variacao="fantasma" :carregando="exportando" @click="exportar('csv')">
        {{ td.exportarCsv }}
      </BotaoBase>
    </template>

    <div class="flex flex-col gap-4">
      <ControleSegmentado v-model="situacao" :opcoes="opcoesSituacao" rotulo="Situação" />
      <EstadoCarregando v-if="lista.carregando.value" />
      <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar()" />
      <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="td.vazioMeus" />
      <TabelaDados
        v-else
        :colunas="colunas"
        :itens="lista.itens.value.map((l) => ({ ...l, id: l.usuario.id }))"
        :paginacao="lista.paginacao.value"
        legenda="Relatório de assinaturas"
        @pagina="lista.irPara($event)"
      >
        <template #celula-usuario="{ item }">{{ item.usuario.nome }}</template>
        <template #celula-departamento="{ item }">{{ item.departamento ?? '—' }}</template>
        <template #celula-cargo="{ item }">{{ item.cargo ?? '—' }}</template>
        <template #celula-situacao="{ item }">
          <EtiquetaStatus
            :texto="td.situacoes[item.situacao]"
            :tom="item.situacao === 'ASSINADO' ? 'sucesso' : item.situacao === 'DESATUALIZADO' ? 'alerta' : 'perigo'"
          />
        </template>
        <template #celula-assinada_em="{ item }">
          <span class="numeros text-sm text-texto-secundario">
            {{ item.assinada_em ? formatarDataHora(item.assinada_em) : '—' }}
          </span>
        </template>
      </TabelaDados>
    </div>
  </LayoutModulo>
</template>
