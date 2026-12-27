<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { Check, Plus, Trash2, X } from 'lucide-vue-next';
import { TipoMidiaGaleria, type CategoriaGaleriaDto, type PedidoRemocaoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  analisarPedidoRemocao,
  excluirCategoriaGaleria,
  listarCategoriasGaleria,
  listarPedidosRemocao,
  salvarCategoriaGaleria,
} from '@/servicos/galerias';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const t = useMensagens();
const tg = t.galerias;
const toast = useToastStore();

const categorias = shallowRef<readonly CategoriaGaleriaDto[]>([]);
const pedidos = shallowRef<readonly PedidoRemocaoDto[]>([]);
const nomeCategoria = ref('');
const tipoCategoria = ref<TipoMidiaGaleria>(TipoMidiaGaleria.FOTO);
const iconeCategoria = ref('images');
const respostaPedido = ref<Record<number, string>>({});

async function carregar(): Promise<void> {
  const [cats, peds] = await Promise.all([listarCategoriasGaleria(), listarPedidosRemocao({ por_pagina: 30 })]);
  categorias.value = cats;
  pedidos.value = peds.itens;
}

onMounted(() => void carregar());

async function adicionarCategoria(): Promise<void> {
  try {
    await salvarCategoriaGaleria(null, {
      tipo: tipoCategoria.value,
      nome: nomeCategoria.value.trim(),
      icone: iconeCategoria.value.trim() || 'images',
      ordem: categorias.value.length,
    });
    nomeCategoria.value = '';
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function decidir(pedidoId: number, aceitar: boolean): Promise<void> {
  const resp = respostaPedido.value[pedidoId]?.trim() || (aceitar ? 'Remoção aprovada.' : 'Pedido recusado.');
  try {
    await analisarPedidoRemocao(pedidoId, { aceitar, resposta: resp });
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="tg.gestao.titulo"
    :migalhas="[{ rotulo: tg.titulo, para: '/galerias' }, { rotulo: tg.gestao.titulo }]"
  >
    <div class="space-y-6">
      <section class="superficie space-y-4 p-5">
        <h2 class="text-base font-semibold text-texto">{{ tg.gestao.categorias }}</h2>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="adicionarCategoria">
          <div class="w-40">
            <CampoSelecao
              v-model="tipoCategoria"
              :rotulo="tg.secoes.fotos"
              :opcoes="[
                { valor: TipoMidiaGaleria.FOTO, rotulo: tg.secoes.fotos },
                { valor: TipoMidiaGaleria.VIDEO, rotulo: tg.secoes.videos },
              ]"
            />
          </div>
          <div class="min-w-[200px] flex-1">
            <CampoTexto v-model="nomeCategoria" :rotulo="tg.gestao.novaCategoria" obrigatorio />
          </div>
          <BotaoBase tipo="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase>
        </form>
        <ul class="divide-y divide-borda">
          <li v-for="c in categorias" :key="c.id" class="flex items-center justify-between py-2 text-sm">
            <span>{{ c.nome }} <span class="text-xs text-texto-apagado">({{ c.tipo }})</span></span>
            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-perigo"
              :aria-label="t.comum.excluir"
              @click="excluirCategoriaGaleria(c.id).then(() => carregar())"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>

      <section class="superficie space-y-4 p-5">
        <h2 class="text-base font-semibold text-texto">{{ tg.gestao.remocoes }}</h2>
        <p v-if="pedidos.length === 0" class="text-sm text-texto-apagado">{{ tg.gestao.semPedidos }}</p>
        <ul v-else class="space-y-3">
          <li v-for="p in pedidos" :key="p.id" class="rounded-lg border border-borda p-4 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-semibold text-texto">{{ p.conteudo_titulo }} — {{ p.solicitante.nome }}</span>
              <EtiquetaStatus :texto="tg.statusRemocao[p.status]" :tom="p.status === 'ACEITO' ? 'sucesso' : p.status === 'RECUSADO' ? 'perigo' : 'alerta'" />
            </div>
            <p class="mt-1 text-texto-secundario">{{ p.motivo }}</p>
            <div v-if="p.status === 'PENDENTE' || p.status === 'EM_ANALISE'" class="mt-3 flex flex-wrap items-end gap-2">
              <div class="flex-1">
                <CampoTexto
                  :model-value="respostaPedido[p.id] ?? ''"
                  :rotulo="tg.gestao.resposta"
                  @update:model-value="(v) => (respostaPedido[p.id] = v)"
                />
              </div>
              <BotaoBase :icone="Check" @click="decidir(p.id, true)">{{ tg.gestao.aceitar }}</BotaoBase>
              <BotaoBase variante="secundario" :icone="X" @click="decidir(p.id, false)">{{ tg.gestao.recusar }}</BotaoBase>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </LayoutModulo>
</template>
