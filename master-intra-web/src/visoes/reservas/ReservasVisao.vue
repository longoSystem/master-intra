<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Calendar, CheckCircle2, Clock, Layers, ShieldCheck } from 'lucide-vue-next';
import type { RecursoDto, TipoRecursoDto, TotaisReservasDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { converterHoraParaMinutos, formatarMinutosHora } from '@/composables/useReservas';
import { extrairErro } from '@/servicos/erros';
import { baixarFotoRecurso, listarRecursos, listarTiposRecurso, obterTotaisReservas } from '@/servicos/reservas';
import { useAuthStore } from '@/stores/auth';
import { formatarContador } from '@/utils/formatacao';

const router = useRouter();
const auth = useAuthStore();
const t = useMensagens();
const tr = t.reservas;

const tipos = ref<TipoRecursoDto[]>([]);
const recursos = ref<RecursoDto[]>([]);
const totais = ref<TotaisReservasDto | null>(null);
const fotosUrl = ref<Record<number, string>>({});

const busca = ref('');
const tipoId = ref('');
const dataFiltro = ref<string | null>(null);
const horaInicio = ref('');
const horaFim = ref('');

const carregando = ref(true);
const erro = ref<string | null>(null);

const grupos = computed(() => {
  const mapa = new Map<number, { tipo: TipoRecursoDto; itens: RecursoDto[] }>();
  for (const r of recursos.value) {
    const atual = mapa.get(r.tipo.id);
    if (atual) atual.itens.push(r);
    else mapa.set(r.tipo.id, { tipo: r.tipo, itens: [r] });
  }
  return Array.from(mapa.values());
});

function revogarFotos(): void {
  for (const url of Object.values(fotosUrl.value)) URL.revokeObjectURL(url);
  fotosUrl.value = {};
}

async function carregarFotos(lista: readonly RecursoDto[]): Promise<void> {
  revogarFotos();
  const comFoto = lista.filter((r) => r.tem_foto);
  const pares = await Promise.all(
    comFoto.map(async (r) => {
      try {
        const blob = await baixarFotoRecurso(r.id);
        return [r.id, URL.createObjectURL(blob)] as const;
      } catch {
        return null;
      }
    }),
  );
  const mapa: Record<number, string> = {};
  for (const par of pares) {
    if (par) mapa[par[0]] = par[1];
  }
  fotosUrl.value = mapa;
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const inicioMin = horaInicio.value ? converterHoraParaMinutos(horaInicio.value) ?? undefined : undefined;
    const fimMin = horaFim.value ? converterHoraParaMinutos(horaFim.value) ?? undefined : undefined;
    const [tps, recs, tots] = await Promise.all([
      listarTiposRecurso(),
      listarRecursos({
        pagina: 1,
        por_pagina: 100,
        busca: busca.value.trim() || undefined,
        tipo_id: tipoId.value ? Number(tipoId.value) : undefined,
        data: dataFiltro.value ?? undefined,
        inicio_minutos: dataFiltro.value && inicioMin !== undefined && fimMin !== undefined ? inicioMin : undefined,
        fim_minutos: dataFiltro.value && inicioMin !== undefined && fimMin !== undefined ? fimMin : undefined,
      }),
      obterTotaisReservas(),
    ]);
    tipos.value = tps;
    recursos.value = recs.itens;
    totais.value = tots;
    void carregarFotos(recs.itens);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function limparFiltros(): void {
  busca.value = '';
  tipoId.value = '';
  dataFiltro.value = null;
  horaInicio.value = '';
  horaFim.value = '';
  void carregar();
}

watch(tipoId, () => {
  void carregar();
});

onMounted(() => {
  void carregar();
});

onBeforeUnmount(revogarFotos);
</script>

<template>
  <LayoutModulo
    :titulo="tr.titulo"
    :subtitulo="tr.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: tr.titulo }]"
    :rota-configuracoes="auth.pode('RES', 'GERENCIAR') ? '/reservas/configuracoes' : null"
  >
    <template #menu>
      <ul class="space-y-1">
        <li>
          <RouterLink
            to="/reservas"
            class="flex min-h-[44px] items-center gap-2.5 rounded-lg bg-primaria-suave px-3 text-sm font-medium text-primaria"
          >
            <Layers class="h-4 w-4" aria-hidden="true" />
            {{ tr.recursos }}
          </RouterLink>
        </li>
        <li>
          <RouterLink
            to="/reservas/minhas"
            class="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
          >
            <span class="flex items-center gap-2.5">
              <Calendar class="h-4 w-4" aria-hidden="true" />
              {{ tr.minhas }}
            </span>
            <span v-if="totais && totais.vigentes > 0" class="numeros rounded-full bg-primaria px-2 py-0.5 text-xs font-semibold text-white">
              {{ formatarContador(totais.vigentes) }}
            </span>
          </RouterLink>
        </li>
        <li>
          <RouterLink
            to="/reservas/painel"
            class="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
          >
            <Clock class="h-4 w-4" aria-hidden="true" />
            {{ tr.painel }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <div class="space-y-6">
      <form class="grid gap-3 rounded-xl border border-borda bg-superficie p-4 sm:grid-cols-2 lg:grid-cols-5" @submit.prevent="carregar">
        <CampoTexto v-model="busca" :rotulo="tr.filtros.busca" />
        <CampoSelecao
          v-model="tipoId"
          :rotulo="tr.filtros.tipo"
          :placeholder="tr.filtros.todosTipos"
          :opcoes="tipos.map((tp) => ({ valor: String(tp.id), rotulo: tp.nome }))"
        />
        <CampoDataCivil v-model="dataFiltro" :rotulo="tr.filtros.data" />
        <CampoTexto v-model="horaInicio" :rotulo="tr.filtros.inicio" placeholder="09:00" />
        <div class="flex items-end gap-2">
          <div class="flex-1">
            <CampoTexto v-model="horaFim" :rotulo="tr.filtros.fim" placeholder="10:00" />
          </div>
          <BotaoBase tipo="submit">Filtrar</BotaoBase>
        </div>
      </form>

      <EstadoCarregando v-if="carregando" :linhas="6" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="grupos.length === 0" :titulo="tr.vazioRecursos">
        <BotaoBase variante="secundario" @click="limparFiltros">{{ tr.filtros.limpar }}</BotaoBase>
      </EstadoVazio>

      <div v-else class="space-y-8">
        <section v-for="grupo in grupos" :key="grupo.tipo.id" class="space-y-3">
          <div class="flex items-center justify-between border-b border-borda pb-2">
            <h2 class="text-lg font-semibold text-texto">{{ grupo.tipo.nome }}</h2>
            <span class="numeros text-xs text-texto-secundario">{{ grupo.itens.length }} disponíveis</span>
          </div>

          <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <article
              v-for="recurso in grupo.itens"
              :key="recurso.id"
              class="flex flex-col overflow-hidden rounded-xl border border-borda bg-superficie"
            >
              <div class="h-40 w-full bg-canvas">
                <img
                  v-if="fotosUrl[recurso.id]"
                  :src="fotosUrl[recurso.id]"
                  :alt="recurso.nome"
                  class="h-full w-full object-cover"
                />
                <div v-else class="flex h-full items-center justify-center text-texto-apagado">
                  <Layers class="h-10 w-10" aria-hidden="true" />
                </div>
              </div>

              <div class="flex flex-1 flex-col justify-between p-4 space-y-3">
                <div class="space-y-1">
                  <h3 class="text-base font-semibold text-texto">{{ recurso.nome }}</h3>
                  <p v-if="recurso.unidade" class="text-xs text-texto-secundario">{{ recurso.unidade.nome }}</p>
                  <p v-if="recurso.descricao" class="line-clamp-2 text-sm text-texto-secundario">{{ recurso.descricao }}</p>
                </div>

                <div class="space-y-2 border-t border-borda pt-3 text-xs text-texto-secundario">
                  <p class="numeros">
                    Horário: {{ formatarMinutosHora(recurso.abertura_minutos) }} às {{ formatarMinutosHora(recurso.fechamento_minutos) }}
                  </p>
                  <p class="flex items-center gap-1.5">
                    <ShieldCheck v-if="recurso.exige_aprovacao" class="h-3.5 w-3.5 text-alerta" aria-hidden="true" />
                    <CheckCircle2 v-else class="h-3.5 w-3.5 text-sucesso" aria-hidden="true" />
                    <span>
                      {{
                        recurso.exige_aprovacao
                          ? `Autorização: ${recurso.responsaveis.map((r) => r.nome).join(', ')}`
                          : 'Aprovação automática'
                      }}
                    </span>
                  </p>
                  <div class="pt-1">
                    <BotaoBase class="w-full" @click="router.push(`/reservas/recursos/${recurso.id}`)">
                      Visualizar e reservar
                    </BotaoBase>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>
    </div>
  </LayoutModulo>
</template>
