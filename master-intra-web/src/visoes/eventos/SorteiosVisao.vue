<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { Gift, Ticket } from 'lucide-vue-next';
import { StatusSorteio, type SorteioResumoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarSorteios } from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { formatarDataHora } from '@/utils/formatacao';
import ModalSorteio from '@/visoes/eventos/ModalSorteio.vue';

const t = useMensagens();
const te = t.eventos;
const rota = useRoute();
const auth = useAuthStore();

const status = ref<'TODOS' | StatusSorteio>('TODOS');
const itens = shallowRef<readonly SorteioResumoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const modalAberto = ref(false);

const opcoesStatus = [
  { valor: 'TODOS' as const, rotulo: t.comum.todos },
  { valor: StatusSorteio.ABERTO, rotulo: te.statusSorteio.ABERTO },
  { valor: StatusSorteio.ENCERRADO, rotulo: te.statusSorteio.ENCERRADO },
  { valor: StatusSorteio.REALIZADO, rotulo: te.statusSorteio.REALIZADO },
];

const tomStatus: Readonly<Record<StatusSorteio, TomStatus>> = {
  ABERTO: 'sucesso',
  ENCERRADO: 'alerta',
  REALIZADO: 'info',
  CANCELADO: 'perigo',
};

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarSorteios({ status: status.value === 'TODOS' ? undefined : status.value, por_pagina: 20 });
    itens.value = r.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(status, () => void carregar(), { immediate: true });
</script>

<template>
  <LayoutModulo
    :titulo="te.secoes.sorteios"
    :subtitulo="te.subtitulo"
    :migalhas="[{ rotulo: te.titulo, para: '/eventos' }, { rotulo: te.secoes.sorteios }]"
    :pode-adicionar="auth.pode('EVE', 'CRIAR')"
    :rotulo-adicionar="te.adicionarSorteio"
    @adicionar="modalAberto = true"
  >
    <template #menu>
      <ul class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="te.menu">
        <li
          v-for="sec in [
            { nome: 'eventos', rotulo: te.secoes.eventos },
            { nome: 'eventos-sorteios', rotulo: te.secoes.sorteios },
            { nome: 'eventos-participacoes', rotulo: te.secoes.participacoes },
          ]"
          :key="sec.nome"
        >
          <RouterLink
            :to="{ name: sec.nome }"
            :aria-current="rota.name === sec.nome ? 'page' : undefined"
            class="flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors"
            :class="rota.name === sec.nome ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
          >
            {{ sec.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <div class="space-y-4">
      <ControleSegmentado v-model="status" :opcoes="opcoesStatus" :rotulo="te.secoes.sorteios" />

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="itens.length === 0" :titulo="te.vazioSorteios" :icone="Gift" />

      <div v-else class="grid gap-4 md:grid-cols-2">
        <article v-for="s in itens" :key="s.id" class="superficie flex flex-col justify-between p-5">
          <div>
            <div class="flex items-start justify-between gap-2">
              <h2 class="text-base font-semibold text-texto">
                <RouterLink :to="{ name: 'sorteio-detalhe', params: { id: s.id } }" class="hover:text-primaria">
                  {{ s.titulo }}
                </RouterLink>
              </h2>
              <EtiquetaStatus :texto="te.statusSorteio[s.status]" :tom="tomStatus[s.status]" />
            </div>
            <p class="numeros mt-2 text-sm text-texto-secundario">
              {{ te.campos.inscricoesAte }}: {{ formatarDataHora(s.inscricoes_ate) }}
            </p>
            <p class="numeros mt-1 text-sm text-texto-secundario">
              {{ te.campos.sorteioEm }}: {{ formatarDataHora(s.sorteio_em) }}
            </p>
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-xs text-texto-apagado">
            <span class="numeros flex items-center gap-1.5">
              <Ticket class="h-3.5 w-3.5" aria-hidden="true" />
              {{ te.premiosTotal(s.quantidade_premios) }} · {{ te.inscritos(s.total_inscritos) }}
            </span>
            <RouterLink :to="{ name: 'sorteio-detalhe', params: { id: s.id } }" class="font-semibold text-primaria hover:underline">
              {{ t.comum.verDetalhes }}
            </RouterLink>
          </div>
        </article>
      </div>
    </div>

    <ModalSorteio :aberto="modalAberto" @fechar="modalAberto = false" @salvo="modalAberto = false; void carregar()" />
  </LayoutModulo>
</template>
