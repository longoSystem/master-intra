<script setup lang="ts">
import { computed } from 'vue';
import { CheckCircle2, Lock } from 'lucide-vue-next';
import type { RankingQuizDto, ResultadoEnqueteDto } from '@master-intra/contratos';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { formatarDataHora } from '@/utils/formatacao';
import { podeExibirSegmentado } from '@/visoes/enquetes/regrasEnquete';

/**
 * RF-ENQ-04/05/10: resultado com total e percentual; segmentado oculto em enquete anônima
 * com menos de 5 votos (RN-ENQ-03). Nunca lista quem votou.
 */
const props = defineProps<{
  resultado: ResultadoEnqueteDto;
  anonima: boolean;
  minhasOpcoesIds: readonly number[];
  ranking: RankingQuizDto | null;
}>();
const t = useMensagens();
const td = t.enquetes.detalhe;

const exibirSegmentado = computed(() => podeExibirSegmentado(props.anonima, props.resultado));
const segmentoOculto = computed(() => props.resultado.segmentado && !exibirSegmentado.value);
const textoOpcao = computed(() => {
  const mapa = new Map<number, string>();
  for (const p of props.resultado.perguntas) for (const o of p.opcoes) mapa.set(o.id, o.texto);
  return mapa;
});

function percentual(v: number): string {
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <p class="numeros text-sm text-texto-secundario">{{ td.totalParticipantes(resultado.total_participantes) }}</p>

    <section v-for="p in resultado.perguntas" :key="p.id" class="flex flex-col gap-3" :aria-label="p.texto">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="text-base font-semibold text-texto">{{ p.texto }}</h3>
        <span class="numeros text-xs text-texto-apagado">{{ td.totalVotos(p.total_votos) }}</span>
      </div>
      <ul class="flex flex-col gap-3">
        <li v-for="o in p.opcoes" :key="o.id" class="flex flex-col gap-1">
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="flex min-w-0 items-center gap-2 text-texto">
              <span class="truncate">{{ o.texto }}</span>
              <span v-if="o.correta" class="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-sucesso">
                <CheckCircle2 class="size-3.5" aria-hidden="true" />{{ td.correta }}
              </span>
              <span v-if="minhasOpcoesIds.includes(o.id)" class="shrink-0 text-xs font-medium text-primaria">{{ td.suaEscolha }}</span>
            </span>
            <span class="numeros shrink-0 text-texto-secundario">{{ o.votos }} · {{ percentual(o.percentual) }}</span>
          </div>
          <div
            class="h-2 overflow-hidden rounded-full bg-canvas"
            role="progressbar"
            :aria-label="o.texto"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(o.percentual)"
          >
            <div class="h-full rounded-full bg-primaria transition-[width] duration-200" :style="{ width: `${o.percentual}%` }" />
          </div>
        </li>
      </ul>
    </section>

    <section v-if="exibirSegmentado" class="flex flex-col gap-3" :aria-label="td.segmentado">
      <h3 class="text-base font-semibold text-texto">{{ td.segmentado }}</h3>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[480px] text-left text-sm">
          <thead class="text-xs text-texto-secundario">
            <tr class="border-b border-borda">
              <th scope="col" class="py-2 pr-3 font-medium">{{ t.contatos.colunas.departamento }}</th>
              <th scope="col" class="py-2 pr-3 font-medium">{{ td.colunaParticipantes }}</th>
              <th scope="col" class="py-2 font-medium">{{ td.resultado }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(s, i) in resultado.segmentos" :key="s.departamento?.id ?? `sem-${i}`" class="border-b border-borda/60 align-top">
              <th scope="row" class="py-2 pr-3 font-medium text-texto">{{ s.departamento?.nome ?? td.semDepartamento }}</th>
              <td class="numeros py-2 pr-3 text-texto-secundario">{{ s.participantes }}</td>
              <td class="py-2 text-texto-secundario">
                <span v-for="o in s.opcoes" :key="o.opcao_id" class="mr-3 inline-block">
                  {{ textoOpcao.get(o.opcao_id) }}: <span class="numeros">{{ o.votos }}</span>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <p v-else-if="segmentoOculto" class="flex items-start gap-2 rounded-lg bg-canvas p-3 text-sm text-texto-secundario">
      <Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ td.segmentadoOculto }}
    </p>

    <section v-if="ranking" class="flex flex-col gap-3" :aria-label="td.ranking">
      <h3 class="text-base font-semibold text-texto">{{ td.ranking }}</h3>
      <EstadoVazio v-if="!ranking.itens.length" compacto :titulo="td.rankingVazio" />
      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[480px] text-left text-sm">
          <thead class="text-xs text-texto-secundario">
            <tr class="border-b border-borda">
              <th scope="col" class="py-2 pr-3 font-medium">{{ td.rankingColunas.posicao }}</th>
              <th scope="col" class="py-2 pr-3 font-medium">{{ td.rankingColunas.pessoa }}</th>
              <th scope="col" class="py-2 pr-3 font-medium">{{ td.rankingColunas.acertos }}</th>
              <th scope="col" class="py-2 font-medium">{{ td.rankingColunas.respondidoEm }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in ranking.itens" :key="r.usuario.id" class="border-b border-borda/60">
              <td class="numeros py-2 pr-3 text-texto">{{ r.posicao }}º</td>
              <td class="py-2 pr-3 text-texto">{{ r.usuario.nome }}</td>
              <td class="numeros py-2 pr-3 text-texto-secundario">{{ r.acertos }}/{{ ranking.total_perguntas }} · {{ percentual(r.percentual) }}</td>
              <td class="numeros py-2 text-texto-secundario">{{ formatarDataHora(r.respondido_em) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
