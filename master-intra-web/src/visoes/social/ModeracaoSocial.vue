<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Check, ShieldCheck, Trash2 } from 'lucide-vue-next';
import type { DecisaoModeracao, PublicacaoDenunciadaDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarModeracao, moderarPublicacao } from '@/servicos/social';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';
import ModalMotivo from '@/visoes/social/ModalMotivo.vue';

/** RF-SOC-11 / RN-SOC-02: fila de publicações denunciadas com decisão motivada. */
const t = useMensagens();
const tm = t.social.moderacao;
const toast = useToastStore();
const lista = useListaPaginada<PublicacaoDenunciadaDto>(listarModeracao);
const decisao = ref<{ id: number; tipo: DecisaoModeracao } | null>(null);
const enviando = ref(false);

onMounted(() => void lista.carregar());

async function decidir(motivo: string): Promise<void> {
  if (!decisao.value) return;
  enviando.value = true;
  try {
    await moderarPublicacao(decisao.value.id, decisao.value.tipo, motivo);
    decisao.value = null;
    toast.sucesso(tm.decidido);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div>
    <EstadoCarregando v-if="lista.carregando.value && !lista.itens.value.length" :linhas="3" />
    <EstadoErro v-else-if="lista.erro.value" :mensagem="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="!lista.itens.value.length" :icone="ShieldCheck" :titulo="tm.vazio" />
    <ul v-else class="flex flex-col gap-3">
      <li v-for="item in lista.itens.value" :key="item.publicacao.id" class="superficie p-4">
        <div class="flex items-start gap-3">
          <Avatar :nome="item.publicacao.autor.nome" tamanho="sm" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-texto">{{ item.publicacao.autor.nome }}</p>
            <p v-if="item.publicacao.publicado_em" class="text-xs text-texto-apagado">{{ formatarRelativo(item.publicacao.publicado_em) }}</p>
          </div>
          <EtiquetaStatus :texto="tm.denuncias(item.denuncias_total)" tom="alerta" />
        </div>
        <p class="mt-2 whitespace-pre-line break-words text-sm text-texto">{{ item.publicacao.texto }}</p>
        <div class="mt-3 rounded-lg bg-canvas p-3">
          <p class="text-xs font-semibold text-texto-secundario">{{ tm.motivos }}</p>
          <ul class="mt-1 list-disc pl-5 text-sm text-texto">
            <li v-for="(m, i) in item.motivos" :key="i">{{ m }}</li>
          </ul>
        </div>
        <div class="mt-3 flex flex-wrap justify-end gap-2">
          <BotaoBase variante="secundario" tamanho="sm" :icone="Check" @click="decisao = { id: item.publicacao.id, tipo: 'MANTER' }">{{ tm.manter }}</BotaoBase>
          <BotaoBase variante="perigo" tamanho="sm" :icone="Trash2" @click="decisao = { id: item.publicacao.id, tipo: 'REMOVER' }">{{ tm.remover }}</BotaoBase>
        </div>
      </li>
    </ul>
    <div v-if="lista.paginacao.value && lista.paginacao.value.total > lista.paginacao.value.por_pagina" class="mt-4 flex justify-center gap-2">
      <BotaoBase variante="secundario" tamanho="sm" :desabilitado="lista.pagina.value <= 1" @click="lista.irPara(lista.pagina.value - 1)">{{ t.comum.anterior }}</BotaoBase>
      <BotaoBase
        variante="secundario"
        tamanho="sm"
        :desabilitado="lista.pagina.value * lista.paginacao.value.por_pagina >= lista.paginacao.value.total"
        @click="lista.irPara(lista.pagina.value + 1)"
      >
        {{ t.comum.proxima }}
      </BotaoBase>
    </div>
    <ModalMotivo
      :aberto="decisao !== null"
      :titulo="t.social.motivo.tituloModeracao"
      :rotulo-confirmar="decisao?.tipo === 'REMOVER' ? tm.remover : tm.manter"
      :perigo="decisao?.tipo === 'REMOVER'"
      :carregando="enviando"
      @fechar="decisao = null"
      @confirmar="decidir"
    />
  </div>
</template>
