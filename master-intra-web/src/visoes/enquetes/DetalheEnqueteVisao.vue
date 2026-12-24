<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CalendarClock, CheckCircle2, CircleDot, Download, EyeOff, Lock, Pencil, StopCircle, Trash2, Trophy } from 'lucide-vue-next';
import type { EnqueteDetalheDto, FormatoExportacao, RankingQuizDto, ResultadoEnqueteDto, VotoRegistradoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  buscarEnquete,
  buscarRankingQuiz,
  buscarResultadoEnquete,
  encerrarEnquete,
  excluirEnquete,
  exportarResultadoEnquete,
} from '@/servicos/enquetes';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';
import { TOM_SITUACAO } from '@/visoes/enquetes/regrasEnquete';
import ResultadoEnquete from '@/visoes/enquetes/ResultadoEnquete.vue';
import VotacaoEnquete from '@/visoes/enquetes/VotacaoEnquete.vue';

const t = useMensagens();
const te = t.enquetes;
const td = te.detalhe;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const id = computed(() => Number(rota.params['id']));
const enquete = ref<EnqueteDetalheDto | null>(null);
const resultado = ref<ResultadoEnqueteDto | null>(null);
const ranking = ref<RankingQuizDto | null>(null);
const pontuacao = ref<VotoRegistradoDto['pontuacao']>(null);
const carregando = ref(true);
const falhou = ref(false);
const confirmarExclusao = ref(false);
const confirmarEncerramento = ref(false);
const processando = ref(false);

const ICONE_SITUACAO = { AGENDADA: CalendarClock, ABERTA: CircleDot, FECHADA: Lock } as const;

/** Regra espelhada da API: gestor sempre; demais só se o resultado é visível e já participaram ou encerrou. */
const podeVerResultado = computed(() => {
  const e = enquete.value;
  if (!e) return false;
  return e.pode_gerenciar || (e.resultado_visivel && (e.ja_participou || e.situacao === 'FECHADA'));
});

const acoes = computed<AcaoMenu[]>(() => {
  const e = enquete.value;
  if (!e?.pode_gerenciar) return [];
  const lista: AcaoMenu[] = [{ rotulo: td.editar, icone: Pencil, executar: () => void roteador.push({ name: 'enquete-editar', params: { id: e.id } }) }];
  if (e.situacao !== 'FECHADA') lista.push({ rotulo: td.encerrar, icone: StopCircle, executar: () => (confirmarEncerramento.value = true) });
  lista.push({ rotulo: t.comum.excluir, icone: Trash2, perigo: true, executar: () => (confirmarExclusao.value = true) });
  return lista;
});

function avisarFalha(e: unknown): null {
  toast.erro(extrairErro(e).mensagem);
  return null;
}

async function carregarResultado(): Promise<void> {
  const e = enquete.value;
  resultado.value = null;
  ranking.value = null;
  if (!e || !podeVerResultado.value) return;
  const [r, rk] = await Promise.all([
    buscarResultadoEnquete(e.id).catch(avisarFalha),
    e.pode_gerenciar && e.tipo === 'QUIZ' ? buscarRankingQuiz(e.id).catch(avisarFalha) : Promise.resolve(null),
  ]);
  resultado.value = r;
  ranking.value = rk;
}

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    enquete.value = await buscarEnquete(id.value);
    await carregarResultado();
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function aoVotar(voto: VotoRegistradoDto): Promise<void> {
  pontuacao.value = voto.pontuacao;
  try {
    enquete.value = await buscarEnquete(id.value);
    await carregarResultado();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function encerrar(): Promise<void> {
  processando.value = true;
  try {
    enquete.value = await encerrarEnquete(id.value);
    confirmarEncerramento.value = false;
    toast.sucesso(td.encerrada);
    await carregarResultado();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

async function excluir(): Promise<void> {
  processando.value = true;
  try {
    await excluirEnquete(id.value);
    toast.sucesso(td.excluida);
    await roteador.replace({ name: 'enquetes' });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

async function exportar(formato: FormatoExportacao): Promise<void> {
  try {
    const blob = await exportarResultadoEnquete(id.value, formato);
    baixarArquivo(blob, `enquete-${id.value}.${formato}`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(id, () => void carregar());
onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="te.titulo" :migalhas="[{ rotulo: te.titulo, para: '/enquetes' }, { rotulo: enquete?.titulo ?? te.titulo }]">
    <template v-if="enquete" #acoes>
      <div class="flex flex-wrap gap-2">
        <template v-if="enquete.pode_gerenciar && resultado">
          <BotaoBase variante="secundario" tamanho="sm" :icone="Download" @click="exportar('xlsx')">{{ td.exportarXlsx }}</BotaoBase>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Download" @click="exportar('csv')">{{ td.exportarCsv }}</BotaoBase>
        </template>
        <MenuAcoes v-if="acoes.length" :rotulo="t.social.cartao.acoes" :acoes="acoes" />
      </div>
    </template>

    <EstadoCarregando v-if="carregando && !enquete" :linhas="6" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <div v-else-if="enquete" class="mx-auto flex max-w-3xl flex-col gap-5">
      <article class="superficie flex flex-col gap-5 p-5 sm:p-8">
        <header class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <EtiquetaStatus :texto="te.situacao[enquete.situacao]" :tom="TOM_SITUACAO[enquete.situacao]" :icone="ICONE_SITUACAO[enquete.situacao]" />
            <span class="text-xs font-medium text-texto-secundario">{{ te.tipoSingular[enquete.tipo] }}</span>
          </div>
          <h1 class="font-titulo text-2xl font-bold leading-tight text-texto">{{ enquete.titulo }}</h1>
          <p class="text-sm text-texto-secundario">
            {{ td.autor(enquete.autor.nome) }} ·
            <span class="numeros">{{ te.periodo(formatarDataHora(enquete.inicio_em), enquete.fim_em ? formatarDataHora(enquete.fim_em) : null) }}</span>
            · <span class="numeros">{{ te.participantes(enquete.total_participantes) }}</span>
          </p>
          <p v-if="enquete.descricao" class="whitespace-pre-line text-sm text-texto">{{ enquete.descricao }}</p>
        </header>

        <div v-if="enquete.anonima" class="flex items-start gap-3 rounded-lg border border-primaria/30 bg-primaria-suave p-3 text-sm text-texto" role="note" data-teste="aviso-anonima">
          <EyeOff class="mt-0.5 size-4 shrink-0 text-primaria" aria-hidden="true" />
          <div>
            <p class="font-medium">{{ td.avisoAnonima }}</p>
            <p class="text-texto-secundario">{{ td.avisoAnonimaFixa }}</p>
          </div>
        </div>

        <p v-if="pontuacao" class="flex items-center gap-2 rounded-lg bg-sucesso/10 p-3 text-sm font-medium text-texto" role="status">
          <Trophy class="size-4 text-sucesso" aria-hidden="true" />{{ td.pontuacao(pontuacao.acertos, pontuacao.total, pontuacao.percentual) }}
        </p>

        <VotacaoEnquete v-if="enquete.pode_votar" :enquete="enquete" @votado="aoVotar" />
        <p v-else-if="enquete.ja_participou" class="flex items-center gap-2 text-sm text-sucesso">
          <CheckCircle2 class="size-4" aria-hidden="true" />{{ te.jaParticipou }}
        </p>
        <p v-else-if="enquete.situacao !== 'FECHADA'" class="text-sm text-texto-secundario">{{ td.naoPodeVotar }}</p>
      </article>

      <section class="superficie flex flex-col gap-4 p-5 sm:p-8" :aria-label="td.resultado">
        <h2 class="text-lg font-semibold text-texto">{{ td.resultado }}</h2>
        <ResultadoEnquete
          v-if="resultado"
          :resultado="resultado"
          :anonima="enquete.anonima"
          :minhas-opcoes-ids="enquete.minhas_opcoes_ids"
          :ranking="ranking"
        />
        <p v-else class="flex items-center gap-2 text-sm text-texto-secundario">
          <Lock class="size-4 shrink-0" aria-hidden="true" />{{ td.resultadoOculto }}
        </p>
      </section>
    </div>

    <ConfirmacaoExclusao :aberto="confirmarExclusao" :carregando="processando" @fechar="confirmarExclusao = false" @confirmar="excluir" />
    <ConfirmacaoExclusao
      :aberto="confirmarEncerramento"
      :titulo="td.encerrar"
      :texto="td.confirmarEncerrar"
      :rotulo-confirmar="td.encerrar"
      :carregando="processando"
      @fechar="confirmarEncerramento = false"
      @confirmar="encerrar"
    />
  </LayoutModulo>
</template>
