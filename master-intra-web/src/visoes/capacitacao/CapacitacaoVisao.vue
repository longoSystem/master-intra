<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  LayoutGrid,
  List,
  Plus,
  Route,
  Search,
  Users,
  Zap,
} from 'lucide-vue-next';
import {
  FormatoCurso,
  GrupoCurso,
  SituacaoMatricula,
  type AreaConhecimentoDto,
  type CursoResumoDto,
  type PainelCapacitacaoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import { formatarCargaHoraria } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import { buscarPainelCapacitacao, listarAreasCapacitacao, listarCursos } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { formatarContador, formatarData } from '@/utils/formatacao';
import ModalCursoRapido from '@/visoes/capacitacao/ModalCursoRapido.vue';

type FiltroSituacao = 'TODOS' | 'EM_ANDAMENTO' | 'CONCLUIDOS';
type ModoVisualizacao = 'grade' | 'lista';

const t = useMensagens();
const auth = useAuthStore();
const router = useRouter();

const grupoAtivo = ref<GrupoCurso | undefined>(GrupoCurso.RAPIDOS);
const areaAtiva = ref<number | undefined>(undefined);
const filtroSituacao = ref<FiltroSituacao>('TODOS');
const visualizacao = ref<ModoVisualizacao>('grade');
const busca = ref('');

const carregando = ref(true);
const erro = ref<string | null>(null);
const painel = ref<PainelCapacitacaoDto | null>(null);
const areas = ref<AreaConhecimentoDto[]>([]);
const cursos = ref<CursoResumoDto[]>([]);
const modalRapidoAberto = ref(false);

const podeGerenciar = computed(() => auth.pode('CAP', 'GERENCIAR'));
const rotaConfiguracoes = computed(() => (podeGerenciar.value ? '/capacitacao/configuracoes' : null));

const acoesAdicionar = computed<AcaoMenu[]>(() => [
  { rotulo: t.capacitacao.novoRapido, icone: Zap, executar: () => (modalRapidoAberto.value = true) },
  { rotulo: t.capacitacao.novoCompleto, icone: BookOpen, executar: () => void router.push('/capacitacao/cursos/novo') },
]);

const opcoesFiltro = [
  { valor: 'CONCLUIDOS', rotulo: t.capacitacao.filtros.CONCLUIDOS },
  { valor: 'EM_ANDAMENTO', rotulo: t.capacitacao.filtros.EM_ANDAMENTO },
  { valor: 'TODOS', rotulo: t.capacitacao.filtros.TODOS },
] as const;

const cursosFiltrados = computed(() => {
  return cursos.value.filter((c) => {
    if (filtroSituacao.value === 'CONCLUIDOS') return c.matricula?.situacao === SituacaoMatricula.CONCLUIDO;
    if (filtroSituacao.value === 'EM_ANDAMENTO') return c.matricula?.situacao === SituacaoMatricula.EM_ANDAMENTO;
    return true;
  });
});

function totalGrupo(grupo: GrupoCurso): number {
  return painel.value?.grupos.find((g) => g.grupo === grupo)?.total ?? 0;
}

function iconeGrupo(grupo: GrupoCurso) {
  const mapa = {
    PENDENTES: Clock,
    INICIADOS: BookOpen,
    OBRIGATORIOS: GraduationCap,
    CONCLUIDOS: CheckCircle2,
    RAPIDOS: Zap,
  } as const;
  return mapa[grupo];
}

function tomMatricula(situacao: SituacaoMatricula, vencida: boolean): TomStatus {
  if (vencida || situacao === SituacaoMatricula.REPROVADO) return 'perigo';
  if (situacao === SituacaoMatricula.CONCLUIDO) return 'sucesso';
  if (situacao === SituacaoMatricula.EM_ANDAMENTO) return 'alerta';
  return 'neutro';
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [resPainel, resAreas, resCursos] = await Promise.all([
      buscarPainelCapacitacao(),
      listarAreasCapacitacao(),
      listarCursos({
        grupo: grupoAtivo.value,
        area_id: areaAtiva.value,
        busca: busca.value.trim() || undefined,
        por_pagina: 50,
      }),
    ]);
    painel.value = resPainel;
    areas.value = resAreas;
    cursos.value = resCursos.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function selecionarGrupo(grupo: GrupoCurso | undefined): void {
  grupoAtivo.value = grupo;
  areaAtiva.value = undefined;
  void carregar();
}

function selecionarArea(id: number): void {
  areaAtiva.value = id;
  grupoAtivo.value = undefined;
  void carregar();
}

watch(grupoAtivo, () => {
  // Atualiza quando selecionado pelo menu.
});

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.capacitacao.titulo"
    :subtitulo="t.capacitacao.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.capacitacao.titulo }]"
    :rota-configuracoes="rotaConfiguracoes"
  >
    <template #acoes>
      <MenuAcoes
        v-if="podeGerenciar"
        :rotulo="t.comum.adicionar"
        :icone="Plus"
        texto-visivel
        :acoes="acoesAdicionar"
      />
    </template>

    <template #menu>
      <div class="space-y-4">
        <ul class="space-y-1">
          <li v-for="grupo in Object.values(GrupoCurso)" :key="grupo">
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="grupoAtivo === grupo && !areaAtiva ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarGrupo(grupo)"
            >
              <span class="flex items-center gap-2.5">
                <component :is="iconeGrupo(grupo)" class="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{{ t.capacitacao.grupos[grupo] }}</span>
              </span>
              <span class="text-xs font-semibold tabular-nums text-texto-apagado">{{ formatarContador(totalGrupo(grupo)) }}</span>
            </button>
          </li>
        </ul>

        <div class="border-t border-borda pt-3 space-y-1">
          <RouterLink
            to="/capacitacao/trilhas"
            class="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
          >
            <Route class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ t.capacitacao.trilhas }}</span>
          </RouterLink>
          <RouterLink
            to="/capacitacao/certificados"
            class="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
          >
            <Award class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ t.capacitacao.certificados }}</span>
          </RouterLink>
          <RouterLink
            v-if="podeGerenciar"
            to="/capacitacao/equipe"
            class="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
          >
            <Users class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ t.capacitacao.equipe }}</span>
          </RouterLink>
        </div>

        <div v-if="areas.length > 0" class="border-t border-borda pt-3">
          <h2 class="px-3 text-xs font-semibold text-texto-apagado">{{ t.capacitacao.areasTitulo }}</h2>
          <ul class="mt-1 space-y-0.5">
            <li v-for="area in areas" :key="area.id">
              <button
                type="button"
                class="flex min-h-[40px] w-full items-center rounded-lg px-3 text-left text-sm transition-colors"
                :class="areaAtiva === area.id ? 'bg-primaria-suave font-medium text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
                @click="selecionarArea(area.id)"
              >
                <span class="truncate">{{ area.nome }}</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1 rounded-lg border border-borda bg-superficie p-1">
          <button
            type="button"
            class="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md"
            :class="visualizacao === 'grade' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario'"
            :aria-label="t.capacitacao.visualizacao.grade"
            @click="visualizacao = 'grade'"
          >
            <LayoutGrid class="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md"
            :class="visualizacao === 'lista' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario'"
            :aria-label="t.capacitacao.visualizacao.lista"
            @click="visualizacao = 'lista'"
          >
            <List class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <form class="flex items-center gap-2" @submit.prevent="carregar">
            <CampoTexto
              v-model="busca"
              rotulo="Buscar cursos"
              rotulo-oculto
              tipo="search"
              placeholder="Filtrar resultados"
            />
            <BotaoBase tipo="submit" variante="secundario" :icone="Search" aria-label="Buscar" />
          </form>
          <ControleSegmentado v-model="filtroSituacao" :opcoes="opcoesFiltro" rotulo="Situação do curso" />
        </div>
      </div>

      <EstadoCarregando v-if="carregando" :linhas="6" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="cursosFiltrados.length === 0" :titulo="t.capacitacao.vazioCursos" />

      <div
        v-else
        :class="visualizacao === 'grade' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-3'"
      >
        <RouterLink
          v-for="curso in cursosFiltrados"
          :key="curso.id"
          :to="{ name: 'capacitacao-curso', params: { id: curso.id } }"
          class="flex flex-col justify-between rounded-xl border border-borda bg-superficie p-5 transition-colors hover:border-primaria"
        >
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <h3 class="text-base font-semibold text-texto">{{ curso.nome }}</h3>
              <EtiquetaStatus
                v-if="curso.matricula"
                :texto="curso.matricula.vencida ? 'Vencido' : t.capacitacao.situacaoMatricula[curso.matricula.situacao]"
                :tom="tomMatricula(curso.matricula.situacao, curso.matricula.vencida)"
              />
            </div>
            <p class="text-xs text-texto-secundario">
              {{ curso.area.nome }} · {{ curso.formato === FormatoCurso.RAPIDO ? t.capacitacao.formato.RAPIDO : t.capacitacao.formato.COMPLETO }}
            </p>
            <p class="text-xs tabular-nums text-texto-apagado">
              Início: {{ formatarData(curso.inicio_em) }} · {{ formatarCargaHoraria(curso.carga_horaria_segundos) }}
            </p>
          </div>

          <div v-if="curso.matricula" class="mt-4">
            <div class="flex items-center justify-between text-xs tabular-nums text-texto-secundario">
              <span>Progresso</span>
              <span>{{ Math.round(curso.matricula.progresso) }}%</span>
            </div>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-canvas">
              <div class="h-full bg-primaria transition-[width] duration-200" :style="{ width: `${curso.matricula.progresso}%` }" />
            </div>
          </div>
        </RouterLink>
      </div>
    </div>

    <ModalCursoRapido
      :aberto="modalRapidoAberto"
      :areas="areas"
      @fechar="modalRapidoAberto = false"
      @criado="(id) => router.push({ name: 'capacitacao-curso', params: { id } })"
    />
  </LayoutModulo>
</template>
