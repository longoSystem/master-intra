<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { CalendarCheck } from 'lucide-vue-next';
import type { EventoResumoDto, SorteioResumoDto } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { minhasParticipacoesEventos, minhasParticipacoesSorteios } from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { formatarDataHora } from '@/utils/formatacao';

const t = useMensagens();
const te = t.eventos;
const rota = useRoute();

const eventos = shallowRef<readonly EventoResumoDto[]>([]);
const sorteios = shallowRef<readonly SorteioResumoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [e, s] = await Promise.all([minhasParticipacoesEventos(), minhasParticipacoesSorteios()]);
    eventos.value = e.itens;
    sorteios.value = s.itens;
  } catch (err) {
    erro.value = extrairErro(err).mensagem;
  } finally {
    carregando.value = false;
  }
}

onMounted(() => void carregar());
</script>

<template>
  <LayoutModulo
    :titulo="te.secoes.participacoes"
    :migalhas="[{ rotulo: te.titulo, para: '/eventos' }, { rotulo: te.secoes.participacoes }]"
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

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="eventos.length === 0 && sorteios.length === 0" :titulo="te.vazioParticipacoes" :icone="CalendarCheck" />

    <div v-else class="space-y-6">
      <section v-if="eventos.length > 0" class="space-y-3">
        <h2 class="text-base font-semibold text-texto">{{ te.secoes.eventos }}</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <RouterLink
            v-for="ev in eventos"
            :key="ev.id"
            :to="{ name: 'evento-detalhe', params: { id: ev.id } }"
            class="superficie flex items-center justify-between gap-3 p-4 hover:border-primaria/40"
          >
            <div class="min-w-0">
              <p class="truncate font-semibold text-texto">{{ ev.titulo }}</p>
              <p class="numeros text-xs text-texto-apagado">{{ formatarDataHora(ev.inicio_em) }}</p>
            </div>
            <EtiquetaStatus
              v-if="ev.minha_situacao"
              :texto="te.situacaoParticipacao[ev.minha_situacao]"
              :tom="ev.minha_situacao === 'CONFIRMADO' ? 'sucesso' : ev.minha_situacao === 'LISTA_ESPERA' ? 'alerta' : 'neutro'"
            />
          </RouterLink>
        </div>
      </section>

      <section v-if="sorteios.length > 0" class="space-y-3">
        <h2 class="text-base font-semibold text-texto">{{ te.secoes.sorteios }}</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <RouterLink
            v-for="s in sorteios"
            :key="s.id"
            :to="{ name: 'sorteio-detalhe', params: { id: s.id } }"
            class="superficie flex items-center justify-between gap-3 p-4 hover:border-primaria/40"
          >
            <div class="min-w-0">
              <p class="truncate font-semibold text-texto">{{ s.titulo }}</p>
              <p class="numeros text-xs text-texto-apagado">{{ formatarDataHora(s.sorteio_em) }}</p>
              <p v-if="s.premio_ganho" class="text-xs font-semibold text-sucesso">{{ te.voceGanhou(s.premio_ganho) }}</p>
            </div>
            <EtiquetaStatus :texto="te.statusSorteio[s.status]" :tom="s.status === 'REALIZADO' ? 'info' : 'neutro'" />
          </RouterLink>
        </div>
      </section>
    </div>
  </LayoutModulo>
</template>
