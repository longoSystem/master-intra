<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Award, Play, ShieldCheck, Ticket, X } from 'lucide-vue-next';
import type { AuditoriaSorteioDto, SorteioDetalheDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  auditoriaSorteio,
  cancelarInscricaoSorteio,
  cancelarSorteio,
  executarSorteio,
  inscreverSorteio,
  buscarSorteio,
} from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const t = useMensagens();
const te = t.eventos;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idSorteio = computed(() => Number(rota.params['id']));
const sorteio = ref<SorteioDetalheDto | null>(null);
const auditoria = ref<AuditoriaSorteioDto | null>(null);
const carregando = ref(true);
const acaoCarregando = ref(false);
const erro = ref<string | null>(null);

async function carregar(): Promise<void> {
  if (!Number.isInteger(idSorteio.value) || idSorteio.value <= 0) {
    await roteador.replace({ name: 'nao-encontrado' });
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    sorteio.value = await buscarSorteio(idSorteio.value);
    if (sorteio.value.pode_gerenciar && sorteio.value.status === 'REALIZADO') {
      auditoria.value = await auditoriaSorteio(idSorteio.value).catch(() => null);
    }
  } catch (e) {
    const det = extrairErro(e);
    if (det.status === 404) {
      await roteador.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = det.mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(idSorteio, () => void carregar(), { immediate: true });

async function executarAcao(fn: (id: number) => Promise<SorteioDetalheDto>): Promise<void> {
  if (!sorteio.value) return;
  acaoCarregando.value = true;
  try {
    sorteio.value = await fn(sorteio.value.id);
    if (sorteio.value.pode_gerenciar && sorteio.value.status === 'REALIZADO') {
      auditoria.value = await auditoriaSorteio(sorteio.value.id).catch(() => null);
    }
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    acaoCarregando.value = false;
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="sorteio?.titulo ?? te.secoes.sorteios"
    :migalhas="[{ rotulo: te.titulo, para: '/eventos' }, { rotulo: te.secoes.sorteios, para: '/eventos/sorteios' }, { rotulo: sorteio?.titulo ?? t.comum.detalhes }]"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <div v-else-if="sorteio" class="space-y-6">
      <div class="superficie space-y-4 p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EtiquetaStatus :texto="te.statusSorteio[sorteio.status]" :tom="sorteio.status === 'ABERTO' ? 'sucesso' : sorteio.status === 'CANCELADO' ? 'perigo' : 'info'" />
            <p class="numeros mt-2 text-sm text-texto-secundario">{{ te.campos.inscricoesAte }}: {{ formatarDataHora(sorteio.inscricoes_ate) }}</p>
            <p class="numeros text-sm text-texto-secundario">{{ te.campos.sorteioEm }}: {{ formatarDataHora(sorteio.sorteio_em) }}</p>
            <p class="numeros mt-1 text-sm text-texto-apagado">{{ te.inscritos(sorteio.total_inscritos) }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <BotaoBase v-if="sorteio.pode_inscrever && !sorteio.inscrito" :icone="Ticket" :carregando="acaoCarregando" @click="executarAcao(inscreverSorteio)">
              {{ te.inscrever }}
            </BotaoBase>
            <BotaoBase v-else-if="sorteio.inscrito && sorteio.status === 'ABERTO'" variante="secundario" :icone="X" :carregando="acaoCarregando" @click="executarAcao(cancelarInscricaoSorteio)">
              {{ te.cancelarInscricao }}
            </BotaoBase>
            <BotaoBase v-if="sorteio.pode_gerenciar && (sorteio.status === 'ABERTO' || sorteio.status === 'ENCERRADO')" :icone="Play" :carregando="acaoCarregando" @click="executarAcao(executarSorteio)">
              {{ te.executarSorteio }}
            </BotaoBase>
            <BotaoBase v-if="sorteio.pode_gerenciar && (sorteio.status === 'ABERTO' || sorteio.status === 'ENCERRADO')" variante="perigo" :carregando="acaoCarregando" @click="executarAcao(cancelarSorteio)">
              {{ te.cancelarSorteio }}
            </BotaoBase>
          </div>
        </div>

        <p v-if="sorteio.premio_ganho" class="rounded-lg bg-sucesso-suave px-3 py-2 text-sm font-semibold text-sucesso">
          {{ te.voceGanhou(sorteio.premio_ganho) }}
        </p>

        <div v-if="sorteio.descricao_html" class="conteudo-rico border-t border-borda pt-4" v-html="sorteio.descricao_html" />

        <div class="border-t border-borda pt-4">
          <h2 class="text-base font-semibold text-texto">{{ te.campos.premios }}</h2>
          <ul class="mt-2 space-y-2">
            <li v-for="p in sorteio.premios" :key="p.id" class="flex items-center justify-between rounded-lg bg-canvas px-3 py-2 text-sm">
              <span class="font-medium text-texto">{{ p.nome }}</span>
              <span class="numeros text-xs text-texto-apagado">× {{ p.quantidade }}</span>
            </li>
          </ul>
        </div>
      </div>

      <section v-if="sorteio.resultado" class="superficie space-y-3 p-6">
        <div class="flex items-center gap-2">
          <Award class="h-5 w-5 text-primaria" aria-hidden="true" />
          <h2 class="text-base font-semibold text-texto">{{ te.ganhadores }}</h2>
        </div>
        <p class="numeros text-xs text-texto-apagado">
          {{ formatarDataHora(sorteio.resultado.executado_em) }} · {{ sorteio.resultado.executado_por.nome }} · {{ sorteio.resultado.algoritmo }}
        </p>
        <ul class="space-y-2">
          <li
            v-for="(g, i) in sorteio.resultado.ganhadores"
            :key="`${g.premio_id}-${g.unidade_premio}-${i}`"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2 text-sm"
          >
            <span class="font-medium text-texto">{{ g.premio_nome }} (#{{ g.unidade_premio }})</span>
            <span :class="g.usuario ? 'font-semibold text-sucesso' : 'text-texto-apagado'">
              {{ g.usuario ? g.usuario.nome : te.premioNaoEntregue }}
            </span>
          </li>
        </ul>
      </section>

      <section v-if="auditoria" class="superficie space-y-2 p-6">
        <div class="flex items-center gap-2 text-sm font-semibold text-texto">
          <ShieldCheck class="h-4 w-4 text-primaria" aria-hidden="true" />
          {{ te.auditoria }}
        </div>
        <p class="numeros break-all text-xs text-texto-apagado">Hash: {{ auditoria.inscritos_hash }}</p>
      </section>
    </div>
  </LayoutModulo>
</template>
