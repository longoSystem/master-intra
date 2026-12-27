<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Lightbulb, Search, ThumbsUp } from 'lucide-vue-next';
import {
  SituacaoCampanha,
  type AcompanhamentoIdeiaDto,
  type CampanhaResumoDto,
  type IdeiaResumoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { acompanharIdeia, listarCampanhas, listarIdeias } from '@/servicos/ideias';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { formatarData } from '@/utils/formatacao';
import ModalCampanha from '@/visoes/ideias/ModalCampanha.vue';

const t = useMensagens();
const ti = t.ideias;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const secao = ref<'campanhas' | 'minhas' | 'acompanhar'>('campanhas');
const situacao = ref<'TODAS' | SituacaoCampanha>('TODAS');
const campanhas = shallowRef<readonly CampanhaResumoDto[]>([]);
const minhasIdeias = shallowRef<readonly IdeiaResumoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const modalCampanhaAberto = ref(false);

const codigo = ref('');
const resultadoAcompanhamento = ref<AcompanhamentoIdeiaDto | null>(null);
const erroCodigo = ref<string | null>(null);
const buscandoCodigo = ref(false);

const opcoesSituacao = [
  { valor: 'TODAS' as const, rotulo: t.comum.todos },
  { valor: SituacaoCampanha.ABERTA, rotulo: ti.situacaoCampanha.ABERTA },
  { valor: SituacaoCampanha.AGENDADA, rotulo: ti.situacaoCampanha.AGENDADA },
  { valor: SituacaoCampanha.ENCERRADA, rotulo: ti.situacaoCampanha.ENCERRADA },
];

const tomCampanha: Readonly<Record<SituacaoCampanha, TomStatus>> = {
  ABERTA: 'sucesso',
  AGENDADA: 'alerta',
  ENCERRADA: 'neutro',
};

async function carregar(): Promise<void> {
  if (secao.value === 'acompanhar') return;
  carregando.value = true;
  erro.value = null;
  try {
    if (secao.value === 'campanhas') {
      const r = await listarCampanhas({ situacao: situacao.value === 'TODAS' ? undefined : situacao.value, por_pagina: 20 });
      campanhas.value = r.itens;
    } else {
      const r = await listarIdeias({ minhas: true, por_pagina: 30 });
      minhasIdeias.value = r.itens;
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(
  () => rota.params['secao'],
  (param) => {
    if (param === 'minhas' || param === 'acompanhar') secao.value = param;
    else secao.value = 'campanhas';
    void carregar();
  },
  { immediate: true },
);

watch(situacao, () => {
  if (secao.value === 'campanhas') void carregar();
});

async function consultarCodigo(): Promise<void> {
  erroCodigo.value = null;
  resultadoAcompanhamento.value = null;
  buscandoCodigo.value = true;
  try {
    resultadoAcompanhamento.value = await acompanharIdeia(codigo.value.trim());
  } catch (e) {
    erroCodigo.value = extrairErro(e).mensagem;
  } finally {
    buscandoCodigo.value = false;
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="ti.titulo"
    :subtitulo="ti.subtitulo"
    :migalhas="[{ rotulo: ti.titulo }]"
    :pode-adicionar="auth.pode('IDE', 'GERENCIAR')"
    :rotulo-adicionar="ti.novaCampanha"
    @adicionar="modalCampanhaAberto = true"
  >
    <template #menu>
      <ul class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="ti.menu">
        <li
          v-for="s in [
            { id: 'campanhas', rotulo: ti.secoes.campanhas, to: '/ideias' },
            { id: 'minhas', rotulo: ti.secoes.minhas, to: '/ideias/minhas' },
            { id: 'acompanhar', rotulo: ti.secoes.acompanhar, to: '/ideias/acompanhar' },
          ]"
          :key="s.id"
        >
          <RouterLink
            :to="s.to"
            :aria-current="secao === s.id ? 'page' : undefined"
            class="flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors"
            :class="secao === s.id ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
          >
            {{ s.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <div v-if="secao === 'acompanhar'" class="superficie max-w-xl space-y-4 p-6">
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="consultarCodigo">
        <div class="flex-1"><CampoTexto v-model="codigo" :rotulo="ti.campos.codigo" obrigatorio /></div>
        <BotaoBase tipo="submit" :icone="Search" :carregando="buscandoCodigo">{{ ti.consultarCodigo }}</BotaoBase>
      </form>
      <p v-if="erroCodigo" class="text-sm text-perigo" role="alert">{{ erroCodigo }}</p>
      <div v-if="resultadoAcompanhamento" class="space-y-3 border-t border-borda pt-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="font-semibold text-texto">{{ resultadoAcompanhamento.titulo }}</h2>
          <EtiquetaStatus :texto="ti.situacaoIdeia[resultadoAcompanhamento.situacao]" tom="info" />
        </div>
        <p class="text-xs text-texto-apagado">{{ resultadoAcompanhamento.campanha_titulo }}</p>
        <p v-if="resultadoAcompanhamento.premio" class="rounded bg-sucesso-suave px-3 py-2 text-xs font-semibold text-sucesso">
          {{ resultadoAcompanhamento.premio }}
        </p>
        <ul v-if="resultadoAcompanhamento.retornos.length > 0" class="space-y-2">
          <li v-for="(r, i) in resultadoAcompanhamento.retornos" :key="i" class="rounded-lg bg-canvas p-3 text-sm">
            <span class="font-semibold text-texto">{{ ti.situacaoIdeia[r.situacao] }}</span>
            <p class="mt-1 text-texto-secundario">{{ r.mensagem }}</p>
          </li>
        </ul>
      </div>
    </div>

    <div v-else-if="secao === 'minhas'" class="space-y-4">
      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="minhasIdeias.length === 0" :titulo="ti.vazioIdeias" :icone="Lightbulb" />
      <div v-else class="space-y-3">
        <article v-for="id in minhasIdeias" :key="id.id" class="superficie flex flex-wrap items-center justify-between gap-3 p-4">
          <div class="min-w-0">
            <RouterLink :to="{ name: 'ideia-detalhe', params: { id: id.id } }" class="font-semibold text-texto hover:text-primaria">
              {{ id.titulo }}
            </RouterLink>
            <p class="text-xs text-texto-apagado">{{ id.campanha.titulo }} · {{ formatarData(id.criado_em) }}</p>
          </div>
          <div class="flex items-center gap-3">
            <span class="numeros flex items-center gap-1 text-xs text-texto-secundario"><ThumbsUp class="h-3.5 w-3.5" aria-hidden="true" />{{ id.total_votos }}</span>
            <EtiquetaStatus :texto="ti.situacaoIdeia[id.situacao]" :tom="id.situacao === 'RECUSADA' ? 'perigo' : id.situacao === 'PREMIADA' || id.situacao === 'APROVADA' || id.situacao === 'IMPLANTADA' ? 'sucesso' : 'info'" />
          </div>
        </article>
      </div>
    </div>

    <div v-else class="space-y-4">
      <ControleSegmentado v-model="situacao" :opcoes="opcoesSituacao" :rotulo="ti.secoes.campanhas" />
      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="campanhas.length === 0" :titulo="ti.vazioCampanhas" :icone="Lightbulb" />
      <div v-else class="grid gap-4 md:grid-cols-2">
        <article v-for="c in campanhas" :key="c.id" class="superficie flex flex-col justify-between p-5">
          <div>
            <div class="flex items-start justify-between gap-2">
              <h2 class="text-base font-semibold text-texto">
                <RouterLink :to="{ name: 'ideia-campanha', params: { id: c.id } }" class="hover:text-primaria">
                  {{ c.titulo }}
                </RouterLink>
              </h2>
              <EtiquetaStatus :texto="ti.situacaoCampanha[c.situacao]" :tom="tomCampanha[c.situacao]" />
            </div>
            <p class="numeros mt-2 text-xs text-texto-apagado">
              {{ formatarData(c.inicio_em) }} – {{ formatarData(c.termino_em) }} · {{ c.responsavel.nome }}
            </p>
            <div v-if="c.descricao_html" class="conteudo-rico mt-2 line-clamp-3 text-sm text-texto-secundario" v-html="c.descricao_html" />
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-xs">
            <span class="numeros text-texto-apagado">{{ ti.ideiasContagem(c.total_ideias) }}</span>
            <div class="flex items-center gap-2">
              <BotaoBase
                v-if="auth.pode('IDE', 'CRIAR')"
                size="sm"
                variante="secundario"
                :desabilitado="c.situacao !== SituacaoCampanha.ABERTA"
                :title="c.situacao !== SituacaoCampanha.ABERTA ? ti.envioBloqueado : undefined"
                @click="roteador.push({ name: 'ideia-campanha', params: { id: c.id } })"
              >
                {{ ti.enviarIdeia }}
              </BotaoBase>
              <RouterLink :to="{ name: 'ideia-campanha', params: { id: c.id } }" class="font-semibold text-primaria hover:underline">
                {{ t.comum.verDetalhes }}
              </RouterLink>
            </div>
          </div>
        </article>
      </div>
    </div>

    <ModalCampanha
      :aberto="modalCampanhaAberto"
      @fechar="modalCampanhaAberto = false"
      @salvo="(id) => { modalCampanhaAberto = false; void roteador.push({ name: 'ideia-campanha', params: { id } }); }"
    />
  </LayoutModulo>
</template>
