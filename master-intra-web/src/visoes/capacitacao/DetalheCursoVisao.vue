<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit,
  ExternalLink,
  Play,
} from 'lucide-vue-next';
import {
  FormatoCurso,
  SituacaoMatricula,
  TipoAulaCurso,
  TipoQuestao,
  type AulaDetalheDto,
  type AvaliacaoParaResponderDto,
  type CursoDetalheDto,
  type ResultadoAvaliacaoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { certificadoDisponivel, formatarCargaHoraria } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import {
  baixarArquivoAula,
  baixarCapaCurso,
  baixarCertificadoPdf,
  buscarAula,
  buscarAvaliacaoParaResponder,
  concluirCurso,
  detalharCurso,
  iniciarCurso,
  inscreverCurso,
  registrarProgressoAula,
  responderAvaliacao,
} from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';

const t = useMensagens();
const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const id = computed(() => Number(route.params['id']));
const carregando = ref(true);
const erro = ref<string | null>(null);
const curso = ref<CursoDetalheDto | null>(null);
const capaUrl = ref<string | null>(null);

const aulaAtual = ref<AulaDetalheDto | null>(null);
const modalAvaliacaoAberto = ref(false);
const avaliacao = ref<AvaliacaoParaResponderDto | null>(null);
const respostas = ref<Record<number, number[]>>({});
const resultadoAvaliacao = ref<ResultadoAvaliacaoDto | null>(null);

const podeBaixarCertificado = computed(() => (curso.value ? certificadoDisponivel(curso.value) : false));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const detalhe = await detalharCurso(id.value);
    curso.value = detalhe;
    if (detalhe.possui_capa) {
      const blob = await baixarCapaCurso(detalhe.id);
      if (capaUrl.value) URL.revokeObjectURL(capaUrl.value);
      capaUrl.value = URL.createObjectURL(blob);
    }
    if (detalhe.proxima_aula_id) {
      aulaAtual.value = await buscarAula(detalhe.id, detalhe.proxima_aula_id);
    }
  } catch (e) {
    const info = extrairErro(e);
    if (info.status === 404) {
      void router.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = info.mensagem;
  } finally {
    carregando.value = false;
  }
}

async function inscrever(): Promise<void> {
  if (!curso.value) return;
  try {
    curso.value.matricula = await inscreverCurso(curso.value.id);
    toast.sucesso('Inscrição confirmada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function iniciarOuRetomar(): Promise<void> {
  if (!curso.value) return;
  try {
    curso.value.matricula = await iniciarCurso(curso.value.id);
    const aulaId = curso.value.proxima_aula_id ?? curso.value.modulos[0]?.aulas[0]?.id;
    if (aulaId) {
      aulaAtual.value = await buscarAula(curso.value.id, aulaId);
    }
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function selecionarAula(aulaId: number): Promise<void> {
  if (!curso.value) return;
  try {
    aulaAtual.value = await buscarAula(curso.value.id, aulaId);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function concluirAulaAtual(): Promise<void> {
  if (!curso.value || !aulaAtual.value) return;
  try {
    const matricula = await registrarProgressoAula(curso.value.id, aulaAtual.value.id, {
      tempo_segundos: aulaAtual.value.tempo_segundos,
      concluida: true,
    });
    curso.value.matricula = matricula;
    await carregar();
    toast.sucesso('Aula marcada como concluída.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarMaterialAula(): Promise<void> {
  if (!curso.value || !aulaAtual.value?.arquivo) return;
  const blob = await baixarArquivoAula(curso.value.id, aulaAtual.value.id);
  baixarArquivo(blob, aulaAtual.value.arquivo.nome);
}

async function concluirCursoRapido(): Promise<void> {
  if (!curso.value) return;
  try {
    await concluirCurso(curso.value.id);
    await carregar();
    toast.sucesso('Curso concluído.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function abrirAvaliacao(): Promise<void> {
  if (!curso.value) return;
  try {
    avaliacao.value = await buscarAvaliacaoParaResponder(curso.value.id);
    respostas.value = {};
    resultadoAvaliacao.value = null;
    modalAvaliacaoAberto.value = true;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function selecionarOpcao(questaoId: number, opcaoId: number, tipo: TipoQuestao): void {
  if (tipo === TipoQuestao.MULTIPLA_ESCOLHA) {
    const atuais = respostas.value[questaoId] ?? [];
    respostas.value[questaoId] = atuais.includes(opcaoId) ? atuais.filter((x) => x !== opcaoId) : [...atuais, opcaoId];
  } else {
    respostas.value[questaoId] = [opcaoId];
  }
}

async function enviarAvaliacao(): Promise<void> {
  if (!curso.value || !avaliacao.value) return;
  try {
    const lista = avaliacao.value.questoes.map((q) => ({
      questao_id: q.id,
      opcoes: respostas.value[q.id] ?? [],
    }));
    resultadoAvaliacao.value = await responderAvaliacao(curso.value.id, lista);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarCertificado(): Promise<void> {
  if (!curso.value?.certificado_id) return;
  const blob = await baixarCertificadoPdf(curso.value.certificado_id);
  baixarArquivo(blob, `certificado-${curso.value.id}.pdf`);
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="curso?.nome ?? t.capacitacao.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: curso?.nome ?? '...' },
    ]"
  >
    <template #acoes>
      <template v-if="curso">
        <BotaoBase
          v-if="curso.pode_gerenciar && curso.formato === FormatoCurso.COMPLETO"
          variante="secundario"
          :icone="Edit"
          @click="router.push(`/capacitacao/cursos/${curso.id}/editar`)"
        >
          {{ t.comum.editar }}
        </BotaoBase>
        <BotaoBase v-if="podeBaixarCertificado" :icone="Award" @click="baixarCertificado">
          {{ t.capacitacao.acoes.baixarCertificado }}
        </BotaoBase>
      </template>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else-if="curso" class="space-y-6">
      <section class="rounded-xl border border-borda bg-superficie p-6 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-1">
            <p class="text-xs font-medium text-texto-secundario">
              {{ curso.area.nome }} · {{ t.capacitacao.formato[curso.formato] }} · {{ t.capacitacao.local[curso.local] }}
            </p>
            <p class="text-xs tabular-nums text-texto-apagado">
              Início: {{ formatarDataHora(curso.inicio_em) }} · Carga horária: {{ formatarCargaHoraria(curso.carga_horaria_segundos) }}
            </p>
          </div>
          <EtiquetaStatus
            v-if="curso.matricula"
            :texto="t.capacitacao.situacaoMatricula[curso.matricula.situacao]"
            :tom="curso.matricula.situacao === SituacaoMatricula.CONCLUIDO ? 'sucesso' : curso.matricula.situacao === SituacaoMatricula.REPROVADO ? 'perigo' : 'alerta'"
          />
        </div>

        <img v-if="capaUrl" :src="capaUrl" :alt="curso.nome" class="max-h-72 w-full rounded-xl object-cover" />

        <div v-if="curso.descricao_html" class="prose max-w-none text-sm text-texto" v-html="curso.descricao_html" />

        <div v-if="curso.link" class="rounded-lg border border-borda bg-canvas p-3">
          <a :href="curso.link" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-sm font-semibold text-primaria hover:underline">
            <ExternalLink class="h-4 w-4" aria-hidden="true" />
            <span>Acessar ambiente do curso</span>
          </a>
        </div>

        <div v-if="curso.matricula" class="space-y-1">
          <div class="flex justify-between text-xs font-medium tabular-nums text-texto-secundario">
            <span>Progresso do curso</span>
            <span>{{ Math.round(curso.matricula.progresso) }}%</span>
          </div>
          <div class="h-2.5 overflow-hidden rounded-full bg-canvas">
            <div class="h-full bg-primaria transition-[width] duration-200" :style="{ width: `${curso.matricula.progresso}%` }" />
          </div>
        </div>

        <div class="flex flex-wrap gap-2 pt-2">
          <BotaoBase v-if="!curso.matricula" :icone="Play" @click="inscrever">{{ t.capacitacao.acoes.inscrever }}</BotaoBase>
          <BotaoBase
            v-else-if="curso.matricula.situacao === SituacaoMatricula.INSCRITO || curso.matricula.situacao === SituacaoMatricula.EM_ANDAMENTO"
            :icone="Play"
            @click="iniciarOuRetomar"
          >
            {{ curso.matricula.situacao === SituacaoMatricula.INSCRITO ? t.capacitacao.acoes.iniciar : t.capacitacao.acoes.retomar }}
          </BotaoBase>
          <BotaoBase
            v-if="curso.formato === FormatoCurso.RAPIDO && curso.matricula && curso.matricula.situacao !== SituacaoMatricula.CONCLUIDO"
            variante="secundario"
            :icone="CheckCircle2"
            @click="concluirCursoRapido"
          >
            {{ t.capacitacao.acoes.concluir }}
          </BotaoBase>
          <BotaoBase
            v-if="curso.avaliacao && curso.matricula && curso.matricula.progresso >= 100 && !curso.avaliacao.aprovado"
            :icone="ClipboardCheck"
            @click="abrirAvaliacao"
          >
            {{ t.capacitacao.acoes.fazerAvaliacao }}
          </BotaoBase>
        </div>
      </section>

      <!-- Player de aulas para curso completo (RF-CAP-06/09) -->
      <div v-if="curso.modulos.length > 0" class="grid gap-6 lg:grid-cols-3">
        <aside class="rounded-xl border border-borda bg-superficie p-4 space-y-4">
          <h2 class="text-sm font-semibold text-texto">Conteúdo programático</h2>
          <div v-for="mod in curso.modulos" :key="mod.id" class="space-y-1.5">
            <h3 class="text-xs font-semibold text-texto-secundario">{{ mod.titulo }}</h3>
            <ul class="space-y-1">
              <li v-for="aula in mod.aulas" :key="aula.id">
                <button
                  type="button"
                  class="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors"
                  :class="aulaAtual?.id === aula.id ? 'bg-primaria-suave font-semibold text-primaria' : 'text-texto hover:bg-canvas'"
                  @click="selecionarAula(aula.id)"
                >
                  <span class="truncate">{{ aula.titulo }}</span>
                  <CheckCircle2 v-if="aula.concluida" class="h-4 w-4 shrink-0 text-sucesso" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </div>
        </aside>

        <section class="lg:col-span-2 rounded-xl border border-borda bg-superficie p-6 space-y-4">
          <template v-if="aulaAtual">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-lg font-semibold text-texto">{{ aulaAtual.titulo }}</h2>
              <BotaoBase
                v-if="!aulaAtual.concluida && curso.matricula"
                variante="secundario"
                size="sm"
                :icone="CheckCircle2"
                @click="concluirAulaAtual"
              >
                {{ t.capacitacao.acoes.marcarConcluida }}
              </BotaoBase>
            </div>
            <div v-if="aulaAtual.tipo === TipoAulaCurso.TEXTO && aulaAtual.corpo_html" class="prose max-w-none text-sm text-texto" v-html="aulaAtual.corpo_html" />
            <div v-else-if="aulaAtual.url" class="rounded-lg border border-borda bg-canvas p-4">
              <a :href="aulaAtual.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-sm font-semibold text-primaria hover:underline">
                <ExternalLink class="h-4 w-4" aria-hidden="true" />
                <span>Abrir conteúdo da aula</span>
              </a>
            </div>
            <div v-else-if="aulaAtual.arquivo" class="flex items-center justify-between rounded-lg border border-borda bg-canvas p-4 text-sm">
              <span>{{ aulaAtual.arquivo.nome }}</span>
              <BotaoBase variante="secundario" :icone="Download" @click="baixarMaterialAula">Baixar material</BotaoBase>
            </div>
          </template>
          <p v-else class="text-sm text-texto-secundario">Selecione uma aula para iniciar.</p>
        </section>
      </div>
    </div>

    <!-- Modal de Avaliação (RF-CAP-11) -->
    <ModalBase :aberto="modalAvaliacaoAberto" :titulo="avaliacao?.titulo ?? 'Avaliação'" largura="lg" @fechar="modalAvaliacaoAberto = false">
      <div v-if="resultadoAvaliacao" class="space-y-3 rounded-xl border border-borda bg-canvas p-4">
        <p class="text-base font-bold tabular-nums text-texto">Nota obtida: {{ resultadoAvaliacao.nota.toFixed(1) }}</p>
        <EtiquetaStatus :texto="resultadoAvaliacao.aprovado ? 'Aprovado' : 'Não atingiu a nota mínima'" :tom="resultadoAvaliacao.aprovado ? 'sucesso' : 'perigo'" />
        <p v-if="resultadoAvaliacao.tentativas_restantes !== null" class="text-xs text-texto-secundario">
          Tentativas restantes: {{ resultadoAvaliacao.tentativas_restantes }}
        </p>
      </div>

      <div v-else-if="avaliacao" class="space-y-5">
        <div v-for="(q, idx) in avaliacao.questoes" :key="q.id" class="space-y-2 rounded-xl border border-borda bg-canvas p-4">
          <p class="text-sm font-semibold text-texto">{{ idx + 1 }}. {{ q.enunciado }}</p>
          <div class="space-y-1.5">
            <label v-for="op in q.opcoes" :key="op.id" class="flex min-h-[36px] items-center gap-2 text-sm text-texto">
              <input
                :type="q.tipo === TipoQuestao.MULTIPLA_ESCOLHA ? 'checkbox' : 'radio'"
                :name="`questao-${q.id}`"
                :checked="(respostas[q.id] ?? []).includes(op.id)"
                class="h-4 w-4 accent-[rgb(var(--cor-primaria))]"
                @change="selecionarOpcao(q.id, op.id, q.tipo)"
              />
              <span>{{ op.texto }}</span>
            </label>
          </div>
        </div>
      </div>

      <template #rodape>
        <BotaoBase variante="fantasma" @click="modalAvaliacaoAberto = false">{{ t.comum.fechar }}</BotaoBase>
        <BotaoBase v-if="!resultadoAvaliacao" @click="enviarAvaliacao">{{ t.capacitacao.acoes.enviarAvaliacao }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
