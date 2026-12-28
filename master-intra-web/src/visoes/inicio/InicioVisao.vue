<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue';
import { ExternalLink, LayoutGrid, ShieldAlert, Sparkles } from 'lucide-vue-next';
import type { PaineisInicioDto, PainelInicioDto, TipoPainelInicio } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import CarrosselBanners from '@/visoes/inicio/CarrosselBanners.vue';
import FeedSocial from '@/visoes/inicio/FeedSocial.vue';
import OrganizarPaineis from '@/visoes/inicio/OrganizarPaineis.vue';
import PainelAplicativos from '@/visoes/inicio/PainelAplicativos.vue';
import PainelAtividades from '@/visoes/inicio/PainelAtividades.vue';
import PainelContadores from '@/visoes/inicio/PainelContadores.vue';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import PainelPendencias from '@/visoes/inicio/PainelPendencias.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarPaineis, salvarPaineis } from '@/servicos/inicio';
import { useAuthStore } from '@/stores/auth';
import { useEmpresaStore } from '@/stores/empresa';
import { useToastStore } from '@/stores/toast';

/** RF-INI-06..12: página inicial com painéis configuráveis em colunas. */
const t = useMensagens();
const auth = useAuthStore();
const empresa = useEmpresaStore();
const toast = useToastStore();

const linkCanalDenuncias = computed(() => (empresa.codigo ? `/denuncias/${empresa.codigo}` : '/denuncias'));

const COMPONENTES: Readonly<Partial<Record<TipoPainelInicio, Component>>> = {
  CONTADORES: PainelContadores,
  BANNERS: CarrosselBanners,
  PENDENCIAS: PainelPendencias,
  ATIVIDADES: PainelAtividades,
  LINHA_DO_TEMPO: FeedSocial,
};

const configuracao = ref<PaineisInicioDto | null>(null);
const carregando = ref(true);
const erro = ref(false);
const organizando = ref(false);
const salvando = ref(false);

const podeOrganizar = computed(() => auth.pode('INI', 'GERENCIAR'));
const primeiroNome = computed(() => (auth.usuario?.nome ?? '').split(' ')[0] ?? '');

const colunas = computed<PainelInicioDto[][]>(() => {
  const cfg = configuracao.value;
  if (!cfg) return [];
  return Array.from({ length: cfg.colunas }, (_, i) =>
    cfg.paineis.filter((p) => p.ativo && Math.min(p.coluna, cfg.colunas) === i + 1).sort((a, b) => a.ordem - b.ordem),
  );
});
const semPaineis = computed(() => colunas.value.every((c) => c.length === 0));
const classeGrade = computed(() => {
  const n = configuracao.value?.colunas ?? 1;
  return n === 3 ? 'lg:grid-cols-3' : n === 2 ? 'lg:grid-cols-2' : '';
});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    configuracao.value = await buscarPaineis();
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function salvar(nova: PaineisInicioDto): Promise<void> {
  salvando.value = true;
  try {
    configuracao.value = await salvarPaineis(nova);
    organizando.value = false;
    toast.sucesso(t.inicio.paineisSalvos);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="font-titulo text-2xl font-bold text-texto sm:text-3xl">{{ t.inicio.saudacao(primeiroNome) }}</h1>
        <p class="mt-1 text-sm text-texto-secundario">{{ t.inicio.resumoDia }}</p>
      </div>
      <BotaoBase v-if="podeOrganizar && configuracao" variante="secundario" tamanho="sm" :icone="LayoutGrid" @click="organizando = true">
        {{ t.inicio.configurarPaineis }}
      </BotaoBase>
    </header>

    <div v-if="carregando" class="grid gap-5 lg:grid-cols-3" role="status">
      <span class="sr-only">{{ t.comum.carregando }}</span>
      <div v-for="n in 3" :key="n" class="superficie h-48 animate-pulse" />
    </div>
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="semPaineis" :titulo="t.inicio.painelEmBreve" :icone="LayoutGrid" />
    <div v-else class="grid grid-cols-1 items-start gap-5" :class="classeGrade">
      <div v-for="(coluna, i) in colunas" :key="i" class="flex min-w-0 flex-col gap-5">
        <template v-for="painel in coluna" :key="painel.tipo">
          <component :is="COMPONENTES[painel.tipo]" v-if="COMPONENTES[painel.tipo]" />
          <PainelInicio v-else :titulo="t.inicio.paineis[painel.tipo]" :icone="Sparkles">
            <EstadoVazio compacto :icone="Sparkles" :titulo="t.inicio.painelEmBreve" />
          </PainelInicio>
        </template>
        <PainelAplicativos v-if="i === colunas.length - 1" />
      </div>
    </div>

    <aside
      aria-label="Canal de Denúncias"
      class="flex flex-col justify-between gap-4 rounded-xl border border-borda bg-superficie p-5 sm:flex-row sm:items-center"
    >
      <div class="flex items-start gap-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primaria-suave text-primaria">
          <ShieldAlert class="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 class="font-titulo text-base font-semibold text-texto">{{ t.canalDenuncias.bannerTitulo }}</h2>
          <p class="text-sm text-texto-secundario">{{ t.canalDenuncias.bannerDescricao }}</p>
        </div>
      </div>
      <a
        :href="linkCanalDenuncias"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-borda bg-canvas px-4 text-sm font-semibold text-texto hover:border-primaria hover:text-primaria"
      >
        {{ t.canalDenuncias.bannerBotao }}
        <ExternalLink class="h-4 w-4" aria-hidden="true" />
      </a>
    </aside>

    <OrganizarPaineis
      v-if="configuracao"
      :aberto="organizando"
      :configuracao="configuracao"
      :salvando="salvando"
      @fechar="organizando = false"
      @salvar="salvar"
    />
  </div>
</template>
