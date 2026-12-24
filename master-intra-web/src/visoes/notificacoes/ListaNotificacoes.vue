<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { BellOff, CheckCheck } from 'lucide-vue-next';
import type { ModuloCodigo, NotificacaoDto, PaginacaoMeta } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarNotificacoes } from '@/servicos/notificacoes';
import { useLayoutStore } from '@/stores/layout';
import { useNotificacoesStore } from '@/stores/notificacoes';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';
import { iconeModulo, linkInterno } from '@/utils/modulos';

const POR_PAGINA = 20;

/** RF-NOT-02/03/04: lista completa com filtro por módulo/não lidas e marcação de leitura. */
const t = useMensagens();
const layout = useLayoutStore();
const store = useNotificacoesStore();
const toast = useToastStore();

const itens = ref<NotificacaoDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref(false);
const modulo = ref<ModuloCodigo | null>(null);
const somenteNaoLidas = ref(false);
const marcando = ref(false);

const opcoesModulo = computed(() =>
  layout.menu.flatMap((g) => g.modulos).map((m) => ({ valor: m.codigo, rotulo: m.rotulo })),
);

async function carregar(pagina = 1): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    const lista = await listarNotificacoes({ pagina, por_pagina: POR_PAGINA, modulo: modulo.value ?? undefined, nao_lidas: somenteNaoLidas.value });
    itens.value = lista.itens;
    paginacao.value = lista.paginacao;
    store.sincronizarContador(lista.nao_lidas);
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function marcar(item: NotificacaoDto): Promise<void> {
  try {
    await store.marcarLida(item.id);
    itens.value = itens.value.map((n) => (n.id === item.id ? { ...n, lida: true } : n));
    if (somenteNaoLidas.value) itens.value = itens.value.filter((n) => n.id !== item.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function marcarTodas(): Promise<void> {
  marcando.value = true;
  try {
    const total = await store.marcarTodas(modulo.value ?? undefined);
    toast.sucesso(t.notificacoes.todasMarcadas(total));
    await carregar(1);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    marcando.value = false;
  }
}

watch([modulo, somenteNaoLidas], () => void carregar(1));
onMounted(() => void carregar(1));
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end gap-4">
      <div class="w-full sm:w-64">
        <CampoSelecao v-model="modulo" :rotulo="t.notificacoes.filtroModulo" :opcoes="opcoesModulo" :placeholder="t.notificacoes.todosModulos" />
      </div>
      <CaixaSelecao v-model="somenteNaoLidas" :rotulo="t.notificacoes.somenteNaoLidas" />
      <BotaoBase class="sm:ml-auto" variante="secundario" tamanho="sm" :icone="CheckCheck" :carregando="marcando" @click="marcarTodas">
        {{ t.notificacoes.marcarTodas }}
      </BotaoBase>
    </div>

    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" @tentar="carregar(1)" />
    <EstadoVazio v-else-if="itens.length === 0" :icone="BellOff" :titulo="t.notificacoes.vazio" />
    <template v-else>
      <ul class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
        <li v-for="item in itens" :key="item.id" class="flex items-start gap-3 p-4" :class="item.lida ? '' : 'bg-primaria-suave/40'">
          <component :is="iconeModulo(item.modulo)" class="mt-0.5 h-5 w-5 shrink-0 text-primaria" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <component
              :is="item.link ? (linkInterno(item.link) ? 'RouterLink' : 'a') : 'span'"
              v-bind="item.link ? (linkInterno(item.link) ? { to: item.link } : { href: item.link }) : {}"
              class="block font-semibold text-texto"
              :class="item.link ? 'hover:underline' : ''"
              @click="!item.lida && marcar(item)"
            >
              {{ item.titulo }}
            </component>
            <p v-if="item.texto" class="mt-0.5 text-sm text-texto-secundario">{{ item.texto }}</p>
            <p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-texto-apagado">
              <time :datetime="item.atualizado_em">{{ formatarRelativo(item.atualizado_em) }}</time>
              <span v-if="item.quantidade > 1">{{ t.notificacoes.agrupadas(item.quantidade) }}</span>
              <EtiquetaStatus :texto="item.lida ? t.notificacoes.lida : t.notificacoes.naoLida" :tom="item.lida ? 'neutro' : 'info'" />
            </p>
          </div>
          <BotaoBase v-if="!item.lida" variante="fantasma" tamanho="sm" @click="marcar(item)">
            {{ t.notificacoes.marcarLida }}<span class="sr-only">: {{ item.titulo }}</span>
          </BotaoBase>
        </li>
      </ul>
      <nav v-if="paginacao && paginacao.total > paginacao.por_pagina" :aria-label="t.comum.paginacao" class="flex items-center justify-between gap-3 text-sm">
        <span class="numeros text-texto-secundario">{{ t.comum.faixa(paginacao.faixa_inicio, paginacao.faixa_fim, paginacao.total) }}</span>
        <span class="flex gap-2">
          <BotaoBase variante="secundario" tamanho="sm" :desabilitado="paginacao.pagina <= 1" @click="carregar(paginacao.pagina - 1)">{{ t.comum.anterior }}</BotaoBase>
          <BotaoBase variante="secundario" tamanho="sm" :desabilitado="paginacao.faixa_fim >= paginacao.total" @click="carregar(paginacao.pagina + 1)">{{ t.comum.proxima }}</BotaoBase>
        </span>
      </nav>
    </template>
  </div>
</template>
