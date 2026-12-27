<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import type { AreaConhecimentoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { excluirAreaCapacitacao, listarAreasCapacitacao, salvarAreaCapacitacao } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const t = useMensagens();
const toast = useToastStore();
const carregando = ref(true);
const areas = ref<AreaConhecimentoDto[]>([]);
const novaArea = ref('');

async function carregar(): Promise<void> {
  carregando.value = true;
  try {
    areas.value = await listarAreasCapacitacao();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregando.value = false;
  }
}

async function adicionar(): Promise<void> {
  if (novaArea.value.trim().length < 2) return;
  try {
    const criada = await salvarAreaCapacitacao(null, {
      nome: novaArea.value.trim(),
      icone: 'graduation-cap',
      ordem: areas.value.length,
    });
    areas.value = [...areas.value, criada];
    novaArea.value = '';
    toast.sucesso('Área salva.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function remover(id: number): Promise<void> {
  try {
    await excluirAreaCapacitacao(id);
    areas.value = areas.value.filter((a) => a.id !== id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.capacitacao.configuracoes.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: t.capacitacao.configuracoes.titulo },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <section v-else class="space-y-4 rounded-xl border border-borda bg-superficie p-5">
      <h2 class="text-base font-semibold text-texto">{{ t.capacitacao.configuracoes.areas }}</h2>
      <form class="flex items-end gap-2" @submit.prevent="adicionar">
        <div class="flex-1"><CampoTexto v-model="novaArea" rotulo="Nova área de conhecimento" obrigatorio /></div>
        <BotaoBase type="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase>
      </form>
      <ul class="divide-y divide-borda">
        <li v-for="a in areas" :key="a.id" class="flex items-center justify-between py-2.5 text-sm">
          <span class="font-medium text-texto">{{ a.nome }}</span>
          <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" aria-label="Excluir área" @click="remover(a.id)" />
        </li>
      </ul>
    </section>
  </LayoutModulo>
</template>
