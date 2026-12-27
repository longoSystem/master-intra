<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import type { PainelReservasDto } from '@master-intra/contratos';
import { Download } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { hojeCivilIso } from '@/composables/useReservas';
import { extrairErro } from '@/servicos/erros';
import { exportarReservas, obterPainelReservas } from '@/servicos/reservas';
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();
const t = useMensagens();
const tr = t.reservas;

const hoje = hojeCivilIso();
const trintaDiasAtras = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
const de = ref<string | null>(trintaDiasAtras);
const ate = ref<string | null>(hoje);

const painel = ref<PainelReservasDto | null>(null);
const carregando = ref(true);
const erro = ref<string | null>(null);

const colunas: ColunaTabela[] = [
  { chave: 'recurso', rotulo: 'Recurso' },
  { chave: 'tipo', rotulo: 'Tipo' },
  { chave: 'reservas', rotulo: 'Reservas' },
  { chave: 'horas', rotulo: 'Horas reservadas' },
  { chave: 'canceladas', rotulo: 'Canceladas' },
  { chave: 'rejeitadas', rotulo: 'Rejeitadas' },
];

async function carregar(): Promise<void> {
  if (!de.value || !ate.value) return;
  carregando.value = true;
  erro.value = null;
  try {
    painel.value = await obterPainelReservas({ de: de.value, ate: ate.value });
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function exportar(formato: 'csv' | 'xlsx'): Promise<void> {
  if (!de.value || !ate.value) return;
  try {
    const blob = await exportarReservas({ de: de.value, ate: ate.value, formato });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reservas.${formato}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

watch([de, ate], () => {
  void carregar();
});

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="tr.painel"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/reservas' },
      { rotulo: tr.painel },
    ]"
  >
    <template #acoes>
      <BotaoBase variante="secundario" :icone="Download" @click="exportar('csv')">Exportar CSV</BotaoBase>
      <BotaoBase :icone="Download" @click="exportar('xlsx')">Exportar Excel</BotaoBase>
    </template>

    <div class="space-y-5">
      <div class="flex flex-wrap gap-3 rounded-xl border border-borda bg-superficie p-4">
        <CampoDataCivil v-model="de" rotulo="De" />
        <CampoDataCivil v-model="ate" rotulo="Até" />
      </div>

      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

      <div v-else-if="painel" class="space-y-5">
        <div class="grid gap-4 sm:grid-cols-4">
          <div class="rounded-xl border border-borda bg-superficie p-4">
            <p class="text-sm text-texto-secundario">Aguardando</p>
            <p class="numeros mt-1 text-2xl font-bold text-alerta">{{ painel.aguardando }}</p>
          </div>
          <div class="rounded-xl border border-borda bg-superficie p-4">
            <p class="text-sm text-texto-secundario">Aprovadas</p>
            <p class="numeros mt-1 text-2xl font-bold text-sucesso">{{ painel.aprovadas }}</p>
          </div>
          <div class="rounded-xl border border-borda bg-superficie p-4">
            <p class="text-sm text-texto-secundario">Utilizadas</p>
            <p class="numeros mt-1 text-2xl font-bold text-primaria">{{ painel.utilizadas }}</p>
          </div>
          <div class="rounded-xl border border-borda bg-superficie p-4">
            <p class="text-sm text-texto-secundario">Horas reservadas</p>
            <p class="numeros mt-1 text-2xl font-bold text-texto">{{ (painel.minutos_reservados / 60).toFixed(1) }}h</p>
          </div>
        </div>

        <TabelaDados
          :itens="painel.recursos.map((r) => ({ ...r, id: r.recurso.id }))"
          :colunas="colunas"
          :legenda="tr.painel"
          @tentar="carregar"
        >
          <template #celula-recurso="{ item }">{{ item.recurso.nome }}</template>
          <template #celula-horas="{ item }">
            <span class="numeros">{{ (item.minutos_reservados / 60).toFixed(1) }}h</span>
          </template>
        </TabelaDados>
      </div>
    </div>
  </LayoutModulo>
</template>
