<script setup lang="ts">
import { ref, watch } from 'vue';
import type { PaineisInicioDto, PainelInicioDto } from '@master-intra/contratos';
import ModalBase from '@/componentes/base/ModalBase.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import { useMensagens } from '@/composables/useMensagens';

/** RF-INI-08: o administrador define colunas, posição e visibilidade de cada painel. */
const props = defineProps<{ aberto: boolean; configuracao: PaineisInicioDto; salvando: boolean }>();
const emit = defineEmits<{ fechar: []; salvar: [configuracao: PaineisInicioDto] }>();
const t = useMensagens();

const colunas = ref<number | null>(1);
const paineis = ref<PainelInicioDto[]>([]);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    colunas.value = props.configuracao.colunas;
    paineis.value = props.configuracao.paineis.map((p) => ({ ...p }));
  },
  { immediate: true },
);

const opcoesColunas = [1, 2, 3].map((n) => ({ valor: n, rotulo: String(n) }));

function opcoesColunaPainel(): { valor: number; rotulo: string }[] {
  return Array.from({ length: colunas.value ?? 1 }, (_, i) => ({ valor: i + 1, rotulo: `${t.inicio.coluna} ${i + 1}` }));
}

function salvar(): void {
  const total = colunas.value ?? 1;
  emit('salvar', {
    colunas: total,
    paineis: paineis.value.map((p) => ({ ...p, coluna: Math.min(p.coluna, total), ordem: Math.max(0, Math.min(99, Math.trunc(p.ordem))) })),
  });
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="t.inicio.configurarPaineis" :descricao="t.inicio.configurarPaineisSubtitulo" largura="lg" @fechar="emit('fechar')">
    <form id="form-paineis" class="space-y-4" @submit.prevent="salvar">
      <CampoSelecao v-model="colunas" :rotulo="t.inicio.colunas" :opcoes="opcoesColunas" obrigatorio />
      <ul class="divide-y divide-borda rounded-lg border border-borda">
        <li v-for="painel in paineis" :key="painel.tipo" class="grid grid-cols-1 items-end gap-3 p-3 sm:grid-cols-[1fr_9rem_6rem]">
          <CaixaSelecao v-model="painel.ativo" :rotulo="t.inicio.paineis[painel.tipo]" :descricao="t.inicio.ativo" />
          <CampoSelecao
            :model-value="painel.coluna"
            :rotulo="t.inicio.coluna"
            :opcoes="opcoesColunaPainel()"
            @update:model-value="(v: number | null) => (painel.coluna = v ?? 1)"
          />
          <label class="block">
            <span class="rotulo-campo">{{ t.inicio.ordem }}</span>
            <input v-model.number="painel.ordem" type="number" min="0" max="99" class="entrada-base numeros" />
          </label>
        </li>
      </ul>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-paineis" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
