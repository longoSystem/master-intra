<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { BarChart3, Clock, Download, Lock, Plus, ShieldAlert, Trash2, TrendingUp, Users } from 'lucide-vue-next';
import {
  AgrupamentoAcessos,
  CriterioVisibilidade,
  FormatoRelatorio,
  type AcessosRespostaDto,
  type EngajamentoRespostaDto,
  type PainelIndicadoresDto,
  type PerfilIndicadoresDto,
  type PrazosRespostaDto,
  type RelatorioAgendadoDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import {
  calcularIntervaloIndicadores,
  formatarHoraAtualizacao,
  grupoSuprimidoPorPrivacidade,
  type PresetPeriodoIndicadores,
} from '@/composables/useIndicadores';
import { useMensagens } from '@/composables/useMensagens';
import { listarOpcoesCriterio, type OpcaoCriterio } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import {
  excluirRelatorioAgendado,
  exportarIndicadores,
  listarRelatoriosAgendados,
  obterAcessosIndicadores,
  obterEngajamentoIndicadores,
  obterPainelIndicadores,
  obterPerfilIndicadores,
  obterPrazosIndicadores,
} from '@/servicos/indicadores';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalRelatorioAgendado from '@/visoes/indicadores/ModalRelatorioAgendado.vue';

const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const ti = t.indicadores;

const aba = ref<'painel' | 'agendados'>('painel');
const diasPeriodo = ref<'7' | '30' | '90'>('30');
const unidadeId = ref('');
const departamentoId = ref('');
const agruparAcessos = ref<AgrupamentoAcessos>(AgrupamentoAcessos.MODULO);

const unidades = ref<OpcaoCriterio[]>([]);
const departamentos = ref<OpcaoCriterio[]>([]);

const painel = ref<PainelIndicadoresDto | null>(null);
const acessos = ref<AcessosRespostaDto | null>(null);
const engajamento = ref<EngajamentoRespostaDto | null>(null);
const prazos = ref<PrazosRespostaDto | null>(null);
const perfil = ref<PerfilIndicadoresDto | null>(null);
const relatorios = ref<RelatorioAgendadoDto[]>([]);

const carregando = ref(true);
const erro = ref<string | null>(null);
const exportando = ref(false);
const modalRelatorio = ref(false);
const relatorioEdicao = ref<RelatorioAgendadoDto | null>(null);

const podeGerir = computed(() => auth.pode('IND', 'GERENCIAR'));

const abas = computed<readonly Aba<'painel' | 'agendados'>[]>(() => [
  { valor: 'painel', rotulo: 'Painel executivo' },
  ...(podeGerir.value ? [{ valor: 'agendados' as const, rotulo: ti.relatoriosAgendados }] : []),
]);

const opcoesPeriodo = [
  { valor: '7' as const, rotulo: ti.periodos.d7 },
  { valor: '30' as const, rotulo: ti.periodos.d30 },
  { valor: '90' as const, rotulo: ti.periodos.d90 },
];

const opcoesAgrupamento = [
  { valor: AgrupamentoAcessos.MODULO, rotulo: ti.agruparPor.modulo },
  { valor: AgrupamentoAcessos.UNIDADE, rotulo: ti.agruparPor.unidade },
  { valor: AgrupamentoAcessos.DEPARTAMENTO, rotulo: ti.agruparPor.departamento },
];

const horaAtualizacao = computed(() => formatarHoraAtualizacao(painel.value?.atualizado_em));

const maxAcessos = computed(() => {
  const valores = (acessos.value?.grupos ?? [])
    .filter((g) => !grupoSuprimidoPorPrivacidade(g))
    .map((g) => g.acessos ?? 0);
  return Math.max(1, ...valores);
});

async function carregarOpcoes(): Promise<void> {
  try {
    const [u, d] = await Promise.all([
      listarOpcoesCriterio(CriterioVisibilidade.UNIDADE),
      listarOpcoesCriterio(CriterioVisibilidade.DEPARTAMENTO),
    ]);
    unidades.value = u;
    departamentos.value = d;
  } catch {
    // Opcional para o filtro
  }
}

async function carregarDados(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  const intervalo = calcularIntervaloIndicadores(Number(diasPeriodo.value) as PresetPeriodoIndicadores);
  const filtro = {
    de: intervalo.de,
    ate: intervalo.ate,
    unidade_id: unidadeId.value ? Number(unidadeId.value) : undefined,
    departamento_id: departamentoId.value ? Number(departamentoId.value) : undefined,
  };

  try {
    const [p, ac, eng, prz] = await Promise.all([
      obterPainelIndicadores(filtro),
      obterAcessosIndicadores({ ...filtro, agrupar: agruparAcessos.value }),
      obterEngajamentoIndicadores(filtro),
      obterPrazosIndicadores(filtro),
    ]);
    painel.value = p;
    acessos.value = ac;
    engajamento.value = eng;
    prazos.value = prz;

    try {
      perfil.value = await obterPerfilIndicadores();
    } catch {
      perfil.value = null;
    }

    if (podeGerir.value) {
      const rel = await listarRelatoriosAgendados(1, 30);
      relatorios.value = rel.itens;
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function exportar(formato: FormatoRelatorio): Promise<void> {
  exportando.value = true;
  const intervalo = calcularIntervaloIndicadores(Number(diasPeriodo.value) as PresetPeriodoIndicadores);
  try {
    const blob = await exportarIndicadores({
      de: intervalo.de,
      ate: intervalo.ate,
      unidade_id: unidadeId.value ? Number(unidadeId.value) : undefined,
      departamento_id: departamentoId.value ? Number(departamentoId.value) : undefined,
      formato,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `indicadores.${formato === FormatoRelatorio.PDF ? 'pdf' : 'xlsx'}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    exportando.value = false;
  }
}

async function removerRelatorio(id: number): Promise<void> {
  try {
    await excluirRelatorioAgendado(id);
    await carregarDados();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(unidadeId, (u) => {
  if (u) departamentoId.value = '';
});
watch(departamentoId, (d) => {
  if (d) unidadeId.value = '';
});
watch([diasPeriodo, unidadeId, departamentoId, agruparAcessos], () => {
  void carregarDados();
});

onMounted(async () => {
  await carregarOpcoes();
  await carregarDados();
});
</script>

<template>
  <LayoutModulo
    :titulo="ti.titulo"
    :subtitulo="ti.subtitulo"
    :migalhas="[{ rotulo: ti.titulo }]"
    :pode-adicionar="podeGerir && aba === 'agendados'"
    :rotulo-adicionar="ti.novoRelatorio"
    @adicionar="relatorioEdicao = null; modalRelatorio = true"
  >
    <template #acoes>
      <div class="flex flex-wrap items-center gap-2">
        <span class="numeros inline-flex items-center gap-1.5 rounded-lg border border-borda bg-superficie px-3 py-2 text-xs font-medium text-texto-secundario">
          <Clock class="h-3.5 w-3.5 text-primaria" aria-hidden="true" />
          {{ horaAtualizacao ? ti.atualizadoAs(horaAtualizacao) : ti.semAtualizacao }}
        </span>
        <BotaoBase variacao="secundario" :icone="Download" :carregando="exportando" @click="exportar(FormatoRelatorio.XLSX)">
          {{ ti.exportarXlsx }}
        </BotaoBase>
        <BotaoBase variacao="fantasma" :carregando="exportando" @click="exportar(FormatoRelatorio.PDF)">
          {{ ti.exportarPdf }}
        </BotaoBase>
      </div>
    </template>

    <div class="flex flex-col gap-5">
      <AbasSublinhadas v-if="podeGerir" v-model="aba" :abas="abas" rotulo="Seções de indicadores" />

      <template v-if="aba === 'painel'">
        <!-- Filtros -->
        <section class="superficie flex flex-wrap items-end justify-between gap-3 p-4">
          <ControleSegmentado v-model="diasPeriodo" :opcoes="opcoesPeriodo" rotulo="Período" />
          <div class="flex flex-wrap items-end gap-3">
            <CampoSelecao
              v-model="unidadeId"
              rotulo="Unidade"
              :opcoes="[{ valor: '', rotulo: t.comum.todos }, ...unidades.map((u) => ({ valor: String(u.id), rotulo: u.nome }))]"
            />
            <CampoSelecao
              v-model="departamentoId"
              rotulo="Departamento"
              :opcoes="[{ valor: '', rotulo: t.comum.todos }, ...departamentos.map((d) => ({ valor: String(d.id), rotulo: d.nome }))]"
            />
          </div>
        </section>

        <EstadoCarregando v-if="carregando" />
        <EstadoErro v-else-if="erro" @tentar="carregarDados" />
        <template v-else-if="painel">
          <div class="flex items-center justify-between text-xs text-texto-secundario">
            <span>{{ painel.escopo === 'EQUIPE' ? ti.escopoEquipe : ti.escopoConsolidado }}</span>
            <span class="numeros">{{ painel.de }} – {{ painel.ate }}</span>
          </div>

          <!-- Cards KPI -->
          <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article v-for="ind in painel.indicadores" :key="ind.tipo" class="superficie flex flex-col justify-between gap-3 p-5">
              <div class="flex items-start justify-between gap-2">
                <h2 class="text-sm font-medium text-texto-secundario">{{ ti.tipos[ind.tipo] }}</h2>
                <TrendingUp class="h-4 w-4 text-primaria" aria-hidden="true" />
              </div>

              <div v-if="grupoSuprimidoPorPrivacidade(ind)" class="flex items-start gap-2 rounded-lg border border-borda bg-canvas p-3 text-xs text-texto-secundario">
                <Lock class="mt-0.5 h-4 w-4 shrink-0 text-texto-apagado" aria-hidden="true" />
                <div>
                  <p class="font-semibold text-texto">{{ ti.grupoSuprimidoTitulo }}</p>
                  <p>{{ ti.grupoSuprimidoTexto }}</p>
                </div>
              </div>
              <div v-else>
                <p class="numeros font-titulo text-3xl font-bold text-texto">
                  {{ ind.valor ?? 0 }}<span v-if="ind.tipo !== 'ACESSOS' && ind.tipo !== 'USUARIOS_ATIVOS_DIA' && ind.tipo !== 'USUARIOS_ATIVOS_MES'" class="text-lg font-medium text-texto-secundario">%</span>
                </p>
                <svg v-if="ind.serie.length > 1" viewBox="0 0 120 28" class="mt-3 h-7 w-full" aria-hidden="true">
                  <polyline
                    fill="none"
                    stroke="var(--cor-primaria, #4338CA)"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    :points="
                      ind.serie
                        .map((pt, i) => {
                          const x = Math.round((i / Math.max(1, ind.serie.length - 1)) * 116) + 2;
                          const max = Math.max(1, ...ind.serie.map((s) => s.valor));
                          const y = 26 - Math.round((pt.valor / max) * 22);
                          return `${x},${y}`;
                        })
                        .join(' ')
                    "
                  />
                </svg>
              </div>
            </article>
          </section>

          <!-- Acessos por módulo/unidade/departamento -->
          <section v-if="acessos" class="superficie p-5">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 class="flex items-center gap-2 text-base font-semibold text-texto">
                <BarChart3 class="h-4 w-4 text-primaria" aria-hidden="true" />
                Acessos
              </h2>
              <ControleSegmentado v-model="agruparAcessos" :opcoes="opcoesAgrupamento" rotulo="Agrupamento de acessos" />
            </div>
            <ul class="flex flex-col gap-3">
              <li v-for="(g, i) in acessos.grupos" :key="i" class="text-sm">
                <div v-if="grupoSuprimidoPorPrivacidade(g)" class="flex items-center gap-2 rounded-lg border border-borda bg-canvas px-3 py-2 text-xs text-texto-secundario">
                  <Lock class="h-3.5 w-3.5 shrink-0 text-texto-apagado" aria-hidden="true" />
                  <span>{{ g.nome ?? 'Grupo' }}: {{ ti.grupoSuprimidoTexto }}</span>
                </div>
                <div v-else>
                  <div class="mb-1 flex items-center justify-between">
                    <span class="font-medium text-texto">{{ g.nome ?? g.modulo ?? '—' }}</span>
                    <span class="numeros font-semibold text-texto">{{ g.acessos ?? 0 }}</span>
                  </div>
                  <div class="h-2.5 w-full overflow-hidden rounded-full bg-canvas">
                    <div
                      class="h-full rounded-full bg-primaria"
                      :style="{ width: `${Math.round(((g.acessos ?? 0) / maxAcessos) * 100)}%` }"
                    />
                  </div>
                </div>
              </li>
            </ul>
          </section>

          <!-- Engajamento por área e Prazos -->
          <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section v-if="engajamento" class="superficie p-5">
              <h2 class="mb-3 text-base font-semibold text-texto">Engajamento por departamento (meta {{ engajamento.meta_percentual }}%)</h2>
              <ul class="divide-y divide-borda">
                <li v-for="area in engajamento.areas" :key="area.departamento.id" class="py-3 text-sm">
                  <div class="flex items-center justify-between">
                    <span class="font-medium text-texto">{{ area.departamento.nome }}</span>
                    <span v-if="grupoSuprimidoPorPrivacidade(area)" class="inline-flex items-center gap-1 text-xs text-texto-apagado">
                      <Lock class="h-3.5 w-3.5" aria-hidden="true" /> &lt; 5 pessoas
                    </span>
                    <span v-else class="numeros font-semibold text-texto">
                      Adesão {{ area.adesao ?? 0 }}% · Engajamento {{ area.engajamento ?? 0 }}%
                    </span>
                  </div>
                  <p v-if="!grupoSuprimidoPorPrivacidade(area) && area.pontos_melhoria.length > 0" class="mt-1 text-xs text-alerta">
                    Pontos de melhoria: {{ area.pontos_melhoria.map((pm) => ti.tipos[pm]).join(', ') }}
                  </p>
                </li>
              </ul>
            </section>

            <section v-if="prazos" class="superficie p-5">
              <h2 class="mb-3 text-base font-semibold text-texto">Cumprimento de prazos</h2>
              <div v-if="grupoSuprimidoPorPrivacidade(prazos)" class="flex items-start gap-2 rounded-lg border border-borda bg-canvas p-4 text-xs text-texto-secundario">
                <ShieldAlert class="h-4 w-4 shrink-0 text-texto-apagado" aria-hidden="true" />
                <span>{{ ti.grupoSuprimidoTexto }}</span>
              </div>
              <div v-else class="grid grid-cols-2 gap-3 text-sm">
                <div v-if="prazos.requisicoes" class="rounded-lg border border-borda bg-canvas p-3">
                  <p class="font-semibold text-texto">Requisições</p>
                  <p class="numeros mt-1 text-xs text-texto-secundario">Abertas: {{ prazos.requisicoes.abertas }}</p>
                  <p class="numeros text-xs text-sucesso">No prazo: {{ prazos.requisicoes.no_prazo }}</p>
                  <p class="numeros text-xs text-perigo">Vencidas: {{ prazos.requisicoes.vencidas }}</p>
                </div>
                <div v-if="prazos.tarefas" class="rounded-lg border border-borda bg-canvas p-3">
                  <p class="font-semibold text-texto">Tarefas</p>
                  <p class="numeros mt-1 text-xs text-texto-secundario">Abertas: {{ prazos.tarefas.abertas }}</p>
                  <p class="numeros text-xs text-sucesso">No prazo: {{ prazos.tarefas.no_prazo }}</p>
                  <p class="numeros text-xs text-perigo">Vencidas: {{ prazos.tarefas.vencidas }}</p>
                </div>
              </div>
            </section>
          </div>

          <!-- Preenchimento de perfil (RH) -->
          <section v-if="perfil" class="superficie p-5">
            <h2 class="mb-3 flex items-center gap-2 text-base font-semibold text-texto">
              <Users class="h-4 w-4 text-primaria" aria-hidden="true" />
              Preenchimento de perfil
            </h2>
            <div v-if="grupoSuprimidoPorPrivacidade(perfil)" class="text-xs text-texto-secundario">
              {{ ti.grupoSuprimidoTexto }}
            </div>
            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div v-for="c in perfil.campos" :key="c.campo" class="rounded-lg border border-borda bg-canvas p-3">
                <p class="text-xs text-texto-secundario">{{ c.campo }}</p>
                <p class="numeros mt-1 text-xl font-bold text-texto">{{ c.percentual }}%</p>
              </div>
            </div>
          </section>
        </template>
      </template>

      <!-- Relatórios agendados -->
      <template v-else>
        <div class="flex justify-end">
          <BotaoBase :icone="Plus" @click="relatorioEdicao = null; modalRelatorio = true">{{ ti.novoRelatorio }}</BotaoBase>
        </div>
        <EstadoVazio v-if="relatorios.length === 0" :icone="Clock" :titulo="ti.vazioRelatorios" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="r in relatorios" :key="r.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-semibold text-texto">{{ r.nome }}</p>
              <p class="numeros text-xs text-texto-secundario">
                {{ ti.tipos[r.tipo] }} · {{ r.formato }} · {{ r.frequencia }} · Próximo: {{ formatarDataHora(r.proximo_envio_em) }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <EtiquetaStatus :texto="r.ativo ? 'Ativo' : 'Pausado'" :tom="r.ativo ? 'sucesso' : 'neutro'" />
              <BotaoBase variacao="fantasma" @click="relatorioEdicao = r; modalRelatorio = true">{{ t.comum.editar }}</BotaoBase>
              <BotaoBase variacao="fantasma" :icone="Trash2" @click="removerRelatorio(r.id)">{{ t.comum.excluir }}</BotaoBase>
            </div>
          </li>
        </ul>
      </template>
    </div>

    <ModalRelatorioAgendado v-model:aberto="modalRelatorio" :relatorio="relatorioEdicao" @salvo="carregarDados()" />
  </LayoutModulo>
</template>
