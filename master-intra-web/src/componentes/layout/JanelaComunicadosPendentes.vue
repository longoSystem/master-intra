<script setup lang="ts">
import type { ComunicadoResumoDto, SituacaoDestinatario } from '@master-intra/contratos';
import ModalBase from '@/componentes/base/ModalBase.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-INI-10 / RN-INI-01: comunicados internos sem resposta exibidos ao entrar. */
defineProps<{ aberto: boolean; itens: readonly ComunicadoResumoDto[] }>();
const emit = defineEmits<{ fechar: []; detalhar: [id: number] }>();
const t = useMensagens();

const TOM_SITUACAO: Readonly<Record<SituacaoDestinatario, TomStatus>> = {
  PENDENTE: 'alerta',
  RESPONDIDO: 'sucesso',
  RESPONDIDO_FORA_PRAZO: 'perigo',
  DISPENSADO: 'neutro',
};

function inicio(item: ComunicadoResumoDto): string {
  return formatarDataHora(item.enviado_em ?? item.agendado_para);
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="t.inicio.pendentesTitulo" :descricao="t.inicio.pendentesResumo(itens.length)" largura="xl" @fechar="emit('fechar')">
    <!-- Lista em cartões no celular -->
    <ul class="space-y-3 md:hidden">
      <li v-for="item in itens" :key="item.id" class="rounded-xl border border-borda p-3">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-semibold text-texto"><span class="numeros text-texto-apagado">#{{ item.numero }}</span> {{ item.assunto }}</p>
          <EtiquetaStatus v-if="item.minha_situacao" :texto="t.inicio.situacaoDestinatario[item.minha_situacao]" :tom="TOM_SITUACAO[item.minha_situacao]" />
        </div>
        <dl class="mt-2 grid grid-cols-2 gap-1 text-xs text-texto-secundario">
          <dt>{{ t.inicio.pendentesColunas.inicio }}</dt><dd class="numeros">{{ inicio(item) }}</dd>
          <dt>{{ t.inicio.pendentesColunas.limite }}</dt><dd class="numeros">{{ formatarDataHora(item.limite_retorno) }}</dd>
        </dl>
        <BotaoBase class="mt-3" tamanho="sm" variante="secundario" bloco-inteiro @click="emit('detalhar', item.id)">{{ t.comum.detalhar }}</BotaoBase>
      </li>
    </ul>
    <!-- Tabela no desktop -->
    <div class="hidden overflow-x-auto md:block">
      <table class="w-full text-left text-sm">
        <caption class="sr-only">{{ t.inicio.pendentesTitulo }}</caption>
        <thead class="text-xs font-semibold uppercase tracking-wide text-texto-apagado">
          <tr class="border-b border-borda">
            <th scope="col" class="py-2 pr-3">{{ t.inicio.pendentesColunas.numero }}</th>
            <th scope="col" class="py-2 pr-3">{{ t.inicio.pendentesColunas.assunto }}</th>
            <th scope="col" class="py-2 pr-3">{{ t.inicio.pendentesColunas.situacao }}</th>
            <th scope="col" class="py-2 pr-3">{{ t.inicio.pendentesColunas.inicio }}</th>
            <th scope="col" class="py-2 pr-3">{{ t.inicio.pendentesColunas.limite }}</th>
            <th scope="col" class="py-2"><span class="sr-only">{{ t.inicio.pendentesColunas.acoes }}</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-borda">
          <tr v-for="item in itens" :key="item.id">
            <td class="numeros py-3 pr-3 text-texto-apagado">#{{ item.numero }}</td>
            <td class="py-3 pr-3 font-medium text-texto">{{ item.assunto }}</td>
            <td class="py-3 pr-3">
              <EtiquetaStatus v-if="item.minha_situacao" :texto="t.inicio.situacaoDestinatario[item.minha_situacao]" :tom="TOM_SITUACAO[item.minha_situacao]" />
            </td>
            <td class="numeros py-3 pr-3 text-texto-secundario">{{ inicio(item) }}</td>
            <td class="numeros py-3 pr-3 text-texto-secundario">{{ formatarDataHora(item.limite_retorno) }}</td>
            <td class="py-3 text-right">
              <BotaoBase tamanho="sm" variante="secundario" @click="emit('detalhar', item.id)">{{ t.comum.detalhar }}</BotaoBase>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" data-foco-inicial @click="emit('fechar')">{{ t.inicio.responderDepois }}</BotaoBase>
    </template>
  </ModalBase>
</template>
