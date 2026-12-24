<script setup lang="ts">
import { computed } from 'vue';
import type { ComunicadoDetalheDto } from '@master-intra/contratos';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { formatarDataHora } from '@/utils/formatacao';
import { agruparDestinatarios, destacarPendente, etiquetaSituacao, etiquetaStatus } from '@/visoes/comunicados/regrasComunicado';

/** RF-COM-13/14: painel lateral (status, prazos, responsáveis e cópias); pendentes em vermelho para o emissor. */
const props = defineProps<{ comunicado: ComunicadoDetalheDto }>();
const t = useMensagens();
const td = t.comunicados.detalhe;

const podeVerAlcance = computed(() => props.comunicado.alcance !== null);
const grupos = computed(() => agruparDestinatarios(props.comunicado));
const listas = computed(() => [
  { chave: 'responsaveis', titulo: td.responsaveis, itens: grupos.value.responsaveis },
  { chave: 'copias', titulo: td.copias, itens: grupos.value.copias },
  { chave: 'copiasOcultas', titulo: td.copiasOcultas, itens: grupos.value.copiasOcultas },
]);
const temPendenteDestacado = computed(() => grupos.value.responsaveis.some((d) => destacarPendente(d, podeVerAlcance.value)));
</script>

<template>
  <aside class="superficie flex flex-col gap-5 p-5" :aria-label="td.painel">
    <h2 class="text-base font-semibold text-texto">{{ td.painel }}</h2>
    <dl class="grid gap-4 text-sm">
      <div>
        <dt class="text-texto-secundario">{{ td.status }}</dt>
        <dd class="mt-1"><EtiquetaStatus v-bind="etiquetaStatus(comunicado.status_exibicao)" /></dd>
        <dd v-if="comunicado.status_exibicao === 'CONCLUIDO' && comunicado.motivo_conclusao" class="mt-1.5 text-texto-secundario">
          {{ t.comunicados.motivo[comunicado.motivo_conclusao] }}
          <span v-if="comunicado.concluido_em" class="block tabular-nums">{{ td.concluidoEm(formatarDataHora(comunicado.concluido_em)) }}</span>
        </dd>
      </div>
      <div v-if="comunicado.minha_situacao">
        <dt class="text-texto-secundario">{{ t.comunicados.colunas.situacao }}</dt>
        <dd class="mt-1"><EtiquetaStatus v-bind="etiquetaSituacao(comunicado.minha_situacao)" /></dd>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <dt class="text-texto-secundario">{{ td.envio }}</dt>
          <dd class="mt-1 font-medium tabular-nums text-texto">
            {{ formatarDataHora(comunicado.enviado_em ?? comunicado.agendado_para) || t.comunicados.naoEnviado }}
          </dd>
        </div>
        <div>
          <dt class="text-texto-secundario">{{ td.limite }}</dt>
          <dd class="mt-1 font-medium tabular-nums text-texto">{{ comunicado.limite_retorno ? formatarDataHora(comunicado.limite_retorno) : t.comunicados.semLimite }}</dd>
        </div>
      </div>
      <div>
        <dt class="text-texto-secundario">{{ td.finalidade }}</dt>
        <dd class="mt-1 text-texto">{{ comunicado.finalidade.nome }}</dd>
      </div>
      <div>
        <dt class="text-texto-secundario">{{ td.emissor }}</dt>
        <dd class="mt-1 text-texto">{{ comunicado.emissor.nome }}</dd>
      </div>
    </dl>

    <template v-for="lista in listas" :key="lista.chave">
      <section v-if="lista.itens.length" class="border-t border-borda pt-4">
        <h3 class="text-sm font-semibold text-texto">
          {{ lista.titulo }} <span class="font-normal tabular-nums text-texto-apagado">({{ lista.itens.length }})</span>
        </h3>
        <ul class="mt-2 flex flex-col gap-1.5 text-sm">
          <li
            v-for="d in lista.itens"
            :key="d.id"
            class="flex items-start justify-between gap-2"
            :data-pendente="destacarPendente(d, podeVerAlcance) ? 'sim' : undefined"
          >
            <span :class="destacarPendente(d, podeVerAlcance) ? 'font-medium text-perigo' : 'text-texto'">
              {{ d.usuario.nome }}
              <span v-if="destacarPendente(d, podeVerAlcance)" class="sr-only">({{ td.pendente }})</span>
            </span>
            <span v-if="podeVerAlcance && d.situacao !== 'PENDENTE'" class="shrink-0 text-xs text-texto-secundario">{{ t.comunicados.situacao[d.situacao] }}</span>
          </li>
        </ul>
      </section>
    </template>
    <p v-if="temPendenteDestacado" class="flex items-center gap-2 text-xs text-texto-secundario">
      <span class="size-2 rounded-full bg-perigo" aria-hidden="true" />{{ td.legendaPendentes }}
    </p>
    <p v-if="comunicado.alcance && comunicado.alcance.dispensados > 0" class="text-xs text-texto-secundario">{{ td.dispensados(comunicado.alcance.dispensados) }}</p>
  </aside>
</template>
