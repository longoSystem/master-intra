<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  Award,
  BookOpen,
  CheckSquare,
  FileText,
  GitBranch,
  HelpCircle,
  Home,
  ListChecks,
  MessageSquare,
  Plus,
  Search,
  Video,
} from 'lucide-vue-next';
import {
  ListaConhecimento,
  OrdemConhecimento,
  SituacaoVencimento,
  StatusAprovacaoConhecimento,
  TipoItemConhecimento,
  type AssuntoConhecimentoDto,
  type InicioConhecimentoDto,
  type ItemConhecimentoResumoDto,
  type PaginacaoMeta,
  type PendenciaDto,
  type PontuacaoConhecimentoDto,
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
import { useMensagens } from '@/composables/useMensagens';
import {
  buscarInicioConhecimento,
  listarAssuntosConhecimento,
  listarConhecimento,
  listarPendenciasConhecimento,
  listarPontuacaoConhecimento,
} from '@/servicos/conhecimento';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { formatarContador, formatarData } from '@/utils/formatacao';
import ModalPerguntar from '@/visoes/conhecimento/ModalPerguntar.vue';

type ModoTela =
  | 'HOME'
  | 'TODOS'
  | 'MAIS_ACESSADOS'
  | 'MEUS'
  | 'MINHAS_PERGUNTAS'
  | 'PERGUNTAS_QUE_RESPONDI'
  | 'NAO_RESPONDIDAS'
  | 'EM_APROVACAO'
  | 'PENDENCIAS'
  | 'RANKING';

const t = useMensagens();
const auth = useAuthStore();
const router = useRouter();

const modo = ref<ModoTela>('HOME');
const tipoFiltro = ref<TipoItemConhecimento | undefined>(undefined);
const assuntoFiltro = ref<number | undefined>(undefined);
const busca = ref('');
const ordem = ref<OrdemConhecimento>(OrdemConhecimento.RECENTES);
const pagina = ref(1);

const carregando = ref(true);
const erro = ref<string | null>(null);
const inicio = ref<InicioConhecimentoDto | null>(null);
const assuntos = ref<AssuntoConhecimentoDto[]>([]);
const itens = ref<ItemConhecimentoResumoDto[]>([]);
const paginacao = ref<PaginacaoMeta>({ pagina: 1, por_pagina: 20, total: 0, faixa_inicio: 0, faixa_fim: 0 });
const totalPaginas = computed(() => Math.max(1, Math.ceil(paginacao.value.total / paginacao.value.por_pagina)));
const pendencias = ref<PendenciaDto[]>([]);
const ranking = ref<PontuacaoConhecimentoDto[]>([]);

const modalPerguntarAberto = ref(false);
const perguntaInicialModal = ref('');

const podeCriar = computed(() => auth.pode('BAS', 'CRIAR'));
const podeAprovar = computed(() => auth.pode('BAS', 'APROVAR'));
const rotaConfiguracoes = computed(() => (auth.pode('BAS', 'GERENCIAR') ? '/base-conhecimento/configuracoes' : null));

const acoesAdicionar = computed<AcaoMenu[]>(() => [
  { rotulo: t.conhecimento.tipos.PERGUNTA, icone: HelpCircle, executar: () => abrirPerguntar('') },
  { rotulo: t.conhecimento.tipos.ARTIGO, icone: FileText, executar: () => void router.push('/base-conhecimento/novo/artigo') },
  { rotulo: t.conhecimento.tipos.MANUAL, icone: BookOpen, executar: () => void router.push('/base-conhecimento/novo/manual') },
  { rotulo: t.conhecimento.tipos.VIDEO, icone: Video, executar: () => void router.push('/base-conhecimento/novo/video') },
  { rotulo: t.conhecimento.tipos.FLUXO, icone: GitBranch, executar: () => void router.push('/base-conhecimento/novo/fluxo') },
]);

const opcoesOrdem = [
  { valor: OrdemConhecimento.RECENTES, rotulo: t.conhecimento.ordem.RECENTES },
  { valor: OrdemConhecimento.MAIS_ACESSADOS, rotulo: t.conhecimento.ordem.MAIS_ACESSADOS },
  { valor: OrdemConhecimento.TITULO, rotulo: t.conhecimento.ordem.TITULO },
] as const;

function iconeTipo(tipo: TipoItemConhecimento) {
  const mapa = {
    PERGUNTA: HelpCircle,
    ARTIGO: FileText,
    MANUAL: BookOpen,
    VIDEO: Video,
    FLUXO: GitBranch,
  } as const;
  return mapa[tipo];
}

function tomVencimento(s: SituacaoVencimento): TomStatus {
  if (s === SituacaoVencimento.VENCIDO) return 'perigo';
  if (s === SituacaoVencimento.A_VENCER) return 'alerta';
  return 'sucesso';
}

function tomAprovacao(s: StatusAprovacaoConhecimento): TomStatus {
  if (s === StatusAprovacaoConhecimento.APROVADO || s === StatusAprovacaoConhecimento.NAO_REQUERIDA) return 'sucesso';
  if (s === StatusAprovacaoConhecimento.EM_APROVACAO) return 'alerta';
  if (s === StatusAprovacaoConhecimento.DEVOLVIDO) return 'perigo';
  return 'neutro';
}

function abrirPerguntar(termo: string): void {
  perguntaInicialModal.value = termo;
  modalPerguntarAberto.value = true;
}

async function carregarBase(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [resInicio, resAssuntos, resPendencias] = await Promise.all([
      buscarInicioConhecimento(),
      listarAssuntosConhecimento(),
      listarPendenciasConhecimento(),
    ]);
    inicio.value = resInicio;
    assuntos.value = resAssuntos;
    pendencias.value = resPendencias;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function carregarLista(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    if (modo.value === 'PENDENCIAS') {
      pendencias.value = await listarPendenciasConhecimento();
    } else if (modo.value === 'RANKING') {
      const res = await listarPontuacaoConhecimento(pagina.value);
      ranking.value = res.itens;
      paginacao.value = res.paginacao;
    } else if (modo.value !== 'HOME') {
      const mapaLista: Partial<Record<ModoTela, ListaConhecimento>> = {
        MEUS: ListaConhecimento.MEUS,
        MINHAS_PERGUNTAS: ListaConhecimento.MINHAS_PERGUNTAS,
        PERGUNTAS_QUE_RESPONDI: ListaConhecimento.PERGUNTAS_QUE_RESPONDI,
        NAO_RESPONDIDAS: ListaConhecimento.NAO_RESPONDIDAS,
        EM_APROVACAO: ListaConhecimento.EM_APROVACAO,
      };
      const res = await listarConhecimento({
        pagina: pagina.value,
        por_pagina: 20,
        lista: mapaLista[modo.value],
        tipo: tipoFiltro.value,
        assunto_id: assuntoFiltro.value,
        busca: busca.value.trim().length >= 2 ? busca.value.trim() : undefined,
        ordem: modo.value === 'MAIS_ACESSADOS' ? OrdemConhecimento.MAIS_ACESSADOS : ordem.value,
      });
      itens.value = res.itens;
      paginacao.value = res.paginacao;
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function selecionarModo(novo: ModoTela, opcoes?: { tipo?: TipoItemConhecimento; assuntoId?: number }): void {
  modo.value = novo;
  tipoFiltro.value = opcoes?.tipo;
  assuntoFiltro.value = opcoes?.assuntoId;
  pagina.value = 1;
  if (novo === 'HOME') {
    void carregarBase();
  } else {
    void carregarLista();
  }
}

function buscarNaHome(): void {
  if (busca.value.trim().length >= 2) {
    selecionarModo('TODOS');
  }
}

watch([ordem, pagina], () => {
  if (modo.value !== 'HOME') void carregarLista();
});

onMounted(() => {
  void carregarBase();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.conhecimento.titulo"
    :subtitulo="t.conhecimento.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.conhecimento.titulo }]"
    :rota-configuracoes="rotaConfiguracoes"
  >
    <template #acoes>
      <MenuAcoes
        v-if="podeCriar"
        :rotulo="t.comum.adicionar"
        :icone="Plus"
        texto-visivel
        :acoes="acoesAdicionar"
      />
    </template>

    <template #menu>
      <div class="space-y-4">
        <ul class="space-y-1">
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'HOME' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('HOME')"
            >
              <Home class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.home }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'MEUS' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('MEUS')"
            >
              <FileText class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.meus }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'PENDENCIAS' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('PENDENCIAS')"
            >
              <span class="flex items-center gap-2.5">
                <CheckSquare class="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{{ t.conhecimento.secoes.pendencias }}</span>
              </span>
              <span v-if="pendencias.length > 0" class="rounded-full bg-perigo-suave px-2 py-0.5 text-xs font-semibold tabular-nums text-perigo">
                {{ formatarContador(pendencias.length) }}
              </span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'TODOS' && !tipoFiltro && !assuntoFiltro ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('TODOS')"
            >
              <ListChecks class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.todos }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'MAIS_ACESSADOS' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('MAIS_ACESSADOS')"
            >
              <BookOpen class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.maisAcessados }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'NAO_RESPONDIDAS' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('NAO_RESPONDIDAS')"
            >
              <HelpCircle class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.naoRespondidas }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'MINHAS_PERGUNTAS' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('MINHAS_PERGUNTAS')"
            >
              <MessageSquare class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.minhasPerguntas }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'PERGUNTAS_QUE_RESPONDI' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('PERGUNTAS_QUE_RESPONDI')"
            >
              <MessageSquare class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.queRespondi }}</span>
            </button>
          </li>
          <li v-if="podeAprovar">
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'EM_APROVACAO' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('EM_APROVACAO')"
            >
              <CheckSquare class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.emAprovacao }}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors"
              :class="modo === 'RANKING' ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
              @click="selecionarModo('RANKING')"
            >
              <Award class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ t.conhecimento.secoes.ranking }}</span>
            </button>
          </li>
        </ul>

        <div v-if="assuntos.length > 0" class="border-t border-borda pt-3">
          <h2 class="px-3 text-xs font-semibold text-texto-apagado">{{ t.conhecimento.assuntosTitulo }}</h2>
          <ul class="mt-1 space-y-0.5">
            <li v-for="assunto in assuntos" :key="assunto.id">
              <button
                type="button"
                class="flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 text-left text-sm transition-colors"
                :class="assuntoFiltro === assunto.id ? 'bg-primaria-suave font-medium text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
                @click="selecionarModo('TODOS', { assuntoId: assunto.id })"
              >
                <span class="truncate">{{ assunto.nome }}</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="modo === 'HOME' ? carregarBase() : carregarLista()" />

    <!-- Home (RF-BAS-01, Tela 12) -->
    <div v-else-if="modo === 'HOME' && inicio" class="space-y-6">
      <section class="rounded-2xl border border-borda bg-superficie p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-bold text-texto">{{ t.conhecimento.buscaTitulo }}</h2>
          <span class="text-sm font-semibold tabular-nums text-primaria">
            {{ t.conhecimento.meusPontos }}: {{ t.conhecimento.pontos(inicio.meus_pontos) }}
          </span>
        </div>
        <form class="mt-4 flex flex-col gap-2 sm:flex-row" @submit.prevent="buscarNaHome">
          <div class="flex-1">
            <CampoTexto
              v-model="busca"
              :rotulo="t.conhecimento.buscaPlaceholder"
              rotulo-oculto
              tipo="search"
              :placeholder="t.conhecimento.buscaPlaceholder"
            />
          </div>
          <BotaoBase tipo="submit" :icone="Search">{{ t.comum.buscar }}</BotaoBase>
          <BotaoBase v-if="podeCriar" variante="secundario" :icone="HelpCircle" @click="abrirPerguntar(busca)">
            {{ t.conhecimento.perguntar.titulo }}
          </BotaoBase>
        </form>
        <div v-if="inicio.assuntos_populares.length > 0" class="mt-3 flex flex-wrap items-center gap-2 text-xs text-texto-secundario">
          <span>{{ t.conhecimento.populares }}</span>
          <button
            v-for="assunto in inicio.assuntos_populares"
            :key="assunto.id"
            type="button"
            class="underline-offset-2 hover:text-primaria hover:underline"
            @click="selecionarModo('TODOS', { assuntoId: assunto.id })"
          >
            {{ assunto.nome }} ({{ assunto.total }})
          </button>
        </div>
      </section>

      <section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          v-for="bloco in inicio.totais_por_tipo"
          :key="bloco.tipo"
          type="button"
          class="flex flex-col items-start rounded-xl border border-borda bg-superficie p-4 text-left transition-colors hover:border-primaria"
          @click="selecionarModo('TODOS', { tipo: bloco.tipo })"
        >
          <component :is="iconeTipo(bloco.tipo)" class="h-5 w-5 text-primaria" aria-hidden="true" />
          <span class="mt-3 text-2xl font-bold tabular-nums text-texto">{{ bloco.total }}</span>
          <span class="text-sm text-texto-secundario">{{ t.conhecimento.tiposPlural[bloco.tipo] }}</span>
        </button>
      </section>

      <div class="grid gap-6 lg:grid-cols-2">
        <section class="rounded-xl border border-borda bg-superficie p-5">
          <h2 class="text-base font-semibold text-texto">{{ t.conhecimento.recentes }}</h2>
          <EstadoVazio v-if="inicio.recentes.length === 0" :titulo="t.conhecimento.semResultados" />
          <ul v-else class="mt-3 divide-y divide-borda">
            <li v-for="item in inicio.recentes" :key="item.id" class="py-3 first:pt-0 last:pb-0">
              <RouterLink :to="{ name: 'conhecimento-detalhe', params: { id: item.id } }" class="block group">
                <p class="text-sm font-semibold text-texto group-hover:text-primaria">{{ item.titulo }}</p>
                <p class="mt-1 text-xs text-texto-secundario">
                  {{ t.conhecimento.tipos[item.tipo] }} · {{ item.autor.nome }} · {{ formatarData(item.criado_em) }}
                </p>
              </RouterLink>
            </li>
          </ul>
        </section>

        <section class="rounded-xl border border-borda bg-superficie p-5">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-texto">{{ t.conhecimento.maisAcessados }}</h2>
            <button type="button" class="text-xs font-semibold text-primaria hover:underline" @click="selecionarModo('MAIS_ACESSADOS')">
              Ver todos
            </button>
          </div>
          <EstadoVazio v-if="inicio.mais_acessados.length === 0" :titulo="t.conhecimento.semResultados" />
          <ul v-else class="mt-3 divide-y divide-borda">
            <li v-for="item in inicio.mais_acessados" :key="item.id" class="py-3 first:pt-0 last:pb-0">
              <RouterLink :to="{ name: 'conhecimento-detalhe', params: { id: item.id } }" class="block group">
                <p class="text-sm font-semibold text-texto group-hover:text-primaria">{{ item.titulo }}</p>
                <p class="mt-1 text-xs tabular-nums text-texto-secundario">
                  {{ t.conhecimento.tipos[item.tipo] }} · {{ item.total_visualizacoes }} visualizações
                </p>
              </RouterLink>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <!-- Pendências -->
    <div v-else-if="modo === 'PENDENCIAS'" class="space-y-4">
      <EstadoVazio v-if="pendencias.length === 0" :titulo="t.conhecimento.semPendencias" />
      <ul v-else class="space-y-2">
        <li v-for="p in pendencias" :key="`${p.tipo}-${p.id}`" class="rounded-xl border border-borda bg-superficie p-4">
          <RouterLink :to="p.link" class="flex items-center justify-between gap-4">
            <div>
              <p class="text-sm font-semibold text-texto">{{ p.titulo }}</p>
              <p v-if="p.prazo" class="mt-0.5 text-xs text-texto-secundario">Prazo: {{ formatarData(p.prazo) }}</p>
            </div>
            <span class="text-xs font-semibold text-primaria">Abrir</span>
          </RouterLink>
        </li>
      </ul>
    </div>

    <!-- Ranking de pontuação (RF-BAS-15) -->
    <div v-else-if="modo === 'RANKING'" class="rounded-xl border border-borda bg-superficie p-5">
      <h2 class="text-base font-semibold text-texto">{{ t.conhecimento.secoes.ranking }}</h2>
      <EstadoVazio v-if="ranking.length === 0" :titulo="t.conhecimento.semResultados" />
      <ol v-else class="mt-3 divide-y divide-borda">
        <li v-for="(linha, i) in ranking" :key="linha.usuario.id" class="flex items-center justify-between py-3">
          <span class="text-sm font-medium text-texto">{{ (pagina - 1) * 20 + i + 1 }}. {{ linha.usuario.nome }}</span>
          <span class="text-sm font-bold tabular-nums text-primaria">{{ t.conhecimento.pontos(linha.pontos) }}</span>
        </li>
      </ol>
    </div>

    <!-- Listagem geral / filtrada (RF-BAS-05, RF-BAS-13) -->
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-1 flex-wrap items-center gap-2">
          <div class="w-full sm:max-w-xs">
            <CampoTexto
              v-model="busca"
              :rotulo="t.conhecimento.buscaPlaceholder"
              rotulo-oculto
              tipo="search"
              :placeholder="t.conhecimento.buscaPlaceholder"
              @keydown.enter.prevent="carregarLista()"
            />
          </div>
          <BotaoBase variante="secundario" :icone="Search" @click="carregarLista">{{ t.comum.buscar }}</BotaoBase>
        </div>
        <ControleSegmentado v-model="ordem" :opcoes="opcoesOrdem" rotulo="Ordenar conteúdos" />
      </div>

      <EstadoVazio v-if="itens.length === 0" :titulo="t.conhecimento.semResultados" />
      <ul v-else class="space-y-3">
        <li v-for="item in itens" :key="item.id" class="rounded-xl border border-borda bg-superficie p-4 transition-colors hover:border-primaria">
          <RouterLink :to="{ name: 'conhecimento-detalhe', params: { id: item.id } }" class="block space-y-2">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <component :is="iconeTipo(item.tipo)" class="h-4 w-4 text-primaria" aria-hidden="true" />
                <h3 class="text-base font-semibold text-texto">{{ item.titulo }}</h3>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <EtiquetaStatus
                  v-if="item.situacao_vencimento === SituacaoVencimento.VENCIDO || item.situacao_vencimento === SituacaoVencimento.A_VENCER"
                  :texto="t.conhecimento.situacaoVencimento[item.situacao_vencimento]"
                  :tom="tomVencimento(item.situacao_vencimento)"
                />
                <EtiquetaStatus
                  v-if="item.status_aprovacao !== StatusAprovacaoConhecimento.NAO_REQUERIDA && item.status_aprovacao !== StatusAprovacaoConhecimento.APROVADO"
                  :texto="t.conhecimento.statusAprovacao[item.status_aprovacao]"
                  :tom="tomAprovacao(item.status_aprovacao)"
                />
              </div>
            </div>
            <p class="text-xs tabular-nums text-texto-secundario">
              {{ t.conhecimento.tipos[item.tipo] }}
              <template v-if="item.assunto"> · {{ item.assunto.nome }}</template>
              · {{ item.autor.nome }} · {{ formatarData(item.criado_em) }} · {{ item.total_visualizacoes }} visualizações
              <template v-if="item.tipo === TipoItemConhecimento.PERGUNTA"> · {{ item.total_respostas }} respostas</template>
            </p>
          </RouterLink>
        </li>
      </ul>

      <div v-if="totalPaginas > 1" class="flex items-center justify-end gap-2">
        <BotaoBase variante="secundario" :desabilitado="pagina <= 1" @click="pagina--">{{ t.comum.anterior }}</BotaoBase>
        <span class="text-sm tabular-nums text-texto-secundario">{{ pagina }} / {{ totalPaginas }}</span>
        <BotaoBase variante="secundario" :desabilitado="pagina >= totalPaginas" @click="pagina++">{{ t.comum.proxima }}</BotaoBase>
      </div>
    </div>

    <ModalPerguntar
      :aberto="modalPerguntarAberto"
      :assuntos="assuntos"
      :pergunta-inicial="perguntaInicialModal"
      @fechar="modalPerguntarAberto = false"
      @criado="(id) => router.push({ name: 'conhecimento-detalhe', params: { id } })"
    />
  </LayoutModulo>
</template>
