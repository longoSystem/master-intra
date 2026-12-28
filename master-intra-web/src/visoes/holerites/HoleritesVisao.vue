<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  FormatoImportacaoHolerite,
  ModuloCodigo,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
  type ResponderDivergenciaEntrada,
} from '@master-intra/contratos';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Receipt, Upload } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useHolerites } from '@/composables/useHolerites';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';

type AbaHolerite = 'meus' | 'importacoes' | 'divergencias' | 'tipos';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();
const {
  tipos,
  holerites,
  importacoes,
  importacaoAtual,
  divergencias,
  carregando,
  erro,
  carregarTipos,
  criarTipo,
  carregarHolerites,
  carregarImportacoes,
  enviarLote,
  publicarLote,
  exportarConferencia,
  carregarDivergenciasRh,
  responderDivergenciaRh,
  limparDadosSensiveis,
} = useHolerites();

const podeGerenciar = computed(() => auth.pode(ModuloCodigo.HOL, 'GERENCIAR'));
const aba = ref<AbaHolerite>('meus');

const abas = computed<readonly Aba<AbaHolerite>[]>(() => {
  const base: Aba<AbaHolerite>[] = [{ valor: 'meus', rotulo: t.holerites.abas.meus }];
  if (podeGerenciar.value) {
    base.push(
      { valor: 'importacoes', rotulo: t.holerites.abas.importacoes },
      { valor: 'divergencias', rotulo: t.holerites.abas.divergencias },
      { valor: 'tipos', rotulo: t.holerites.abas.tipos },
    );
  }
  return base;
});

const filtroCompetencia = ref('');
const filtroTipoId = ref('');

const modalImportarAberto = ref(false);
const impCompetencia = ref('');
const impTipoId = ref('');
const impFormato = ref<FormatoImportacaoHolerite>(FormatoImportacaoHolerite.CSV);
const impConteudo = ref('');
const enviando = ref(false);

const modalTipoAberto = ref(false);
const tipoCodigo = ref('');
const tipoNome = ref('');
const tipoOrdem = ref(0);

const modalDivergenciaAberto = ref(false);
const divergenciaIdSelecionada = ref<number | null>(null);
const respStatus = ref<ResponderDivergenciaEntrada['status']>(StatusDivergenciaHolerite.RESOLVIDA);
const respTexto = ref('');

function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}

function tomImportacao(status: StatusImportacaoHolerite): TomStatus {
  if (status === StatusImportacaoHolerite.PUBLICADA) return 'sucesso';
  if (status === StatusImportacaoHolerite.CONFERENCIA) return 'alerta';
  if (status === StatusImportacaoHolerite.ERRO) return 'perigo';
  return 'neutro';
}

function tomDivergencia(status: StatusDivergenciaHolerite): TomStatus {
  if (status === StatusDivergenciaHolerite.RESOLVIDA) return 'sucesso';
  if (status === StatusDivergenciaHolerite.EM_ANALISE) return 'alerta';
  if (status === StatusDivergenciaHolerite.IMPROCEDENTE) return 'neutro';
  return 'perigo';
}

async function aplicarFiltros(): Promise<void> {
  await carregarHolerites({
    competencia: filtroCompetencia.value.trim() || undefined,
    tipo_holerite_id: filtroTipoId.value ? Number(filtroTipoId.value) : undefined,
  });
}

async function carregarTudo(): Promise<void> {
  await Promise.all([carregarTipos(), aplicarFiltros()]);
  if (podeGerenciar.value) {
    await Promise.all([carregarImportacoes(), carregarDivergenciasRh()]);
  }
}

function aoSelecionarArquivo(evento: Event): void {
  const input = evento.target as HTMLInputElement;
  const arquivo = input.files?.[0];
  if (!arquivo) return;
  if (arquivo.name.toLowerCase().endsWith('.xml')) {
    impFormato.value = FormatoImportacaoHolerite.XML;
  } else {
    impFormato.value = FormatoImportacaoHolerite.CSV;
  }
  const leitor = new FileReader();
  leitor.onload = () => {
    impConteudo.value = typeof leitor.result === 'string' ? leitor.result : '';
  };
  leitor.readAsText(arquivo, 'utf-8');
}

async function submeterImportacao(): Promise<void> {
  if (!impTipoId.value || !impCompetencia.value.trim() || !impConteudo.value.trim()) return;
  enviando.value = true;
  try {
    await enviarLote({
      tipo_holerite_id: Number(impTipoId.value),
      competencia: impCompetencia.value.trim(),
      formato: impFormato.value,
      conteudo: impConteudo.value,
    });
    modalImportarAberto.value = false;
    impConteudo.value = '';
    toast.sucesso('Lote processado para conferência.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

async function confirmarPublicacao(id: number): Promise<void> {
  try {
    await publicarLote(id);
    toast.sucesso('Lote publicado e colaboradores notificados.');
    await aplicarFiltros();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarConferencia(id: number): Promise<void> {
  try {
    const blob = await exportarConferencia(id, 'csv');
    baixarArquivo(blob, `conferencia-holerites-${id}.csv`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarTipo(): Promise<void> {
  if (!tipoCodigo.value.trim() || !tipoNome.value.trim()) return;
  try {
    await criarTipo({
      codigo: tipoCodigo.value.trim().toUpperCase(),
      nome: tipoNome.value.trim(),
      ativo: true,
      ordem: tipoOrdem.value,
    });
    modalTipoAberto.value = false;
    tipoCodigo.value = '';
    tipoNome.value = '';
    toast.sucesso('Tipo de holerite cadastrado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function abrirRespostaDivergencia(id: number): void {
  divergenciaIdSelecionada.value = id;
  respTexto.value = '';
  modalDivergenciaAberto.value = true;
}

async function salvarRespostaDivergencia(): Promise<void> {
  if (!divergenciaIdSelecionada.value || !respTexto.value.trim()) return;
  try {
    await responderDivergenciaRh(divergenciaIdSelecionada.value, {
      status: respStatus.value,
      resposta_rh: respTexto.value.trim(),
    });
    modalDivergenciaAberto.value = false;
    toast.sucesso('Divergência respondida.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregarTudo();
});

onUnmounted(() => {
  limparDadosSensiveis();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.holerites.titulo"
    :subtitulo="t.holerites.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.holerites.titulo }]"
    :pode-adicionar="podeGerenciar"
    :rotulo-adicionar="t.holerites.importacao.nova"
    @adicionar="modalImportarAberto = true"
  >
    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.holerites.titulo" />

    <section v-if="aba === 'meus'" class="mt-5 space-y-4">
      <form class="grid gap-3 rounded-xl border border-borda bg-superficie p-4 sm:grid-cols-3" @submit.prevent="aplicarFiltros">
        <CampoTexto v-model="filtroCompetencia" :rotulo="t.holerites.filtros.competencia" placeholder="2026-12" />
        <CampoSelecao
          v-model="filtroTipoId"
          :rotulo="t.holerites.filtros.tipo"
          :opcoes="[
            { valor: '', rotulo: t.holerites.filtros.todosTipos },
            ...tipos.map((tp) => ({ valor: String(tp.id), rotulo: tp.nome })),
          ]"
        />
        <div class="flex items-end">
          <BotaoBase tipo="submit" variante="secundario">Filtrar</BotaoBase>
        </div>
      </form>

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="aplicarFiltros" />
      <EstadoVazio v-else-if="holerites.length === 0" :icone="Receipt" :titulo="t.holerites.vazio" />

      <ul v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="h in holerites" :key="h.id">
          <RouterLink
            :to="`/holerites/${h.id}`"
            class="flex flex-col gap-2 rounded-xl border border-borda bg-superficie p-4 transition-[border-color,box-shadow] duration-150 hover:border-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-base font-bold tabular-nums text-texto">{{ h.competencia }}</span>
              <EtiquetaStatus
                :texto="h.ciente ? t.holerites.detalhe.cienciaRegistrada : t.holerites.detalhe.versao(h.versao)"
                :tom="h.ciente ? 'sucesso' : 'info'"
                :icone="h.ciente ? CheckCircle2 : Receipt"
              />
            </div>
            <p class="text-sm font-medium text-texto-secundario">{{ h.tipo_nome }}</p>
            <div class="flex items-center justify-between text-xs text-texto-apagado">
              <span class="tabular-nums">{{ formatarDataHora(h.publicado_em) }}</span>
              <EtiquetaStatus
                v-if="h.divergencias_abertas > 0"
                :texto="`${h.divergencias_abertas} divergência(s)`"
                tom="alerta"
                :icone="AlertTriangle"
              />
            </div>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'importacoes'" class="mt-5 space-y-4">
      <div v-if="importacaoAtual" class="rounded-xl border border-borda bg-superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-texto">{{ t.holerites.importacao.conferencia }}</h2>
            <p class="text-sm text-texto-secundario">
              {{ importacaoAtual.tipo_nome }} · {{ importacaoAtual.competencia }} ·
              {{ importacaoAtual.total_validos }}/{{ importacaoAtual.total_registros }} válidos
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <BotaoBase variante="secundario" :icone="FileSpreadsheet" @click="baixarConferencia(importacaoAtual.id)">
              {{ t.holerites.importacao.exportarCsv }}
            </BotaoBase>
            <BotaoBase
              v-if="importacaoAtual.status === StatusImportacaoHolerite.CONFERENCIA"
              @click="confirmarPublicacao(importacaoAtual.id)"
            >
              {{ t.holerites.importacao.publicar }}
            </BotaoBase>
          </div>
        </div>
        <div class="mt-4 grid gap-3 sm:grid-cols-3">
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.totalProventos }}</p>
            <p class="text-lg font-bold tabular-nums text-texto">{{ formatarMoeda(importacaoAtual.totais_conferencia.total_proventos) }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.totalDescontos }}</p>
            <p class="text-lg font-bold tabular-nums text-texto">{{ formatarMoeda(importacaoAtual.totais_conferencia.total_descontos) }}</p>
          </div>
          <div class="rounded-lg bg-canvas p-3">
            <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.valorLiquido }}</p>
            <p class="text-lg font-bold tabular-nums text-sucesso">{{ formatarMoeda(importacaoAtual.totais_conferencia.total_liquido) }}</p>
          </div>
        </div>
        <div v-if="importacaoAtual.inconsistencias.length" class="mt-4 space-y-1">
          <h3 class="text-sm font-semibold text-perigo">{{ t.holerites.importacao.inconsistencias }}</h3>
          <ul class="space-y-1 text-xs text-texto-secundario">
            <li v-for="(inc, idx) in importacaoAtual.inconsistencias" :key="idx">
              Linha {{ inc.linha }} ({{ inc.identificador ?? 'sem identificador' }}): {{ inc.motivo }}
            </li>
          </ul>
        </div>
      </div>

      <EstadoVazio v-if="importacoes.length === 0" :icone="Upload" :titulo="t.holerites.importacao.vazio" />
      <ul v-else class="space-y-2">
        <li
          v-for="imp in importacoes"
          :key="imp.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <p class="text-sm font-semibold text-texto">{{ imp.tipo_nome }} ({{ imp.competencia }})</p>
            <p class="text-xs tabular-nums text-texto-secundario">
              {{ imp.formato }} · {{ imp.total_validos }} válidos · {{ imp.total_inconsistencias }} inconsistências
            </p>
          </div>
          <div class="flex items-center gap-2">
            <EtiquetaStatus :texto="imp.status" :tom="tomImportacao(imp.status)" />
            <BotaoBase
              v-if="imp.status === StatusImportacaoHolerite.CONFERENCIA"
              tamanho="sm"
              @click="confirmarPublicacao(imp.id)"
            >
              {{ t.holerites.importacao.publicar }}
            </BotaoBase>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'divergencias'" class="mt-5 space-y-3">
      <EstadoVazio v-if="divergencias.length === 0" :icone="AlertTriangle" :titulo="t.holerites.divergenciasRh.vazio" />
      <ul v-else class="space-y-2">
        <li
          v-for="div in divergencias"
          :key="div.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div class="space-y-1">
            <p class="text-sm font-medium text-texto">{{ div.descricao }}</p>
            <p v-if="div.resposta_rh" class="text-xs text-texto-secundario">RH: {{ div.resposta_rh }}</p>
          </div>
          <div class="flex items-center gap-2">
            <EtiquetaStatus :texto="div.status" :tom="tomDivergencia(div.status)" />
            <BotaoBase tamanho="sm" variante="secundario" @click="abrirRespostaDivergencia(div.id)">
              {{ t.holerites.divergenciasRh.responder }}
            </BotaoBase>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'tipos'" class="mt-5 space-y-3">
      <div class="flex justify-end">
        <BotaoBase @click="modalTipoAberto = true">{{ t.holerites.tipos.novo }}</BotaoBase>
      </div>
      <ul class="space-y-2">
        <li
          v-for="tp in tipos"
          :key="tp.id"
          class="flex items-center justify-between rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <p class="text-sm font-semibold text-texto">{{ tp.nome }}</p>
            <p class="text-xs text-texto-apagado">{{ tp.codigo }}</p>
          </div>
          <EtiquetaStatus :texto="tp.ativo ? 'Ativo' : 'Inativo'" :tom="tp.ativo ? 'sucesso' : 'neutro'" />
        </li>
      </ul>
    </section>

    <ModalBase :aberto="modalImportarAberto" :titulo="t.holerites.importacao.nova" @fechar="modalImportarAberto = false">
      <form class="space-y-4" @submit.prevent="submeterImportacao">
        <CampoSelecao
          v-model="impTipoId"
          :rotulo="t.holerites.importacao.tipo"
          obrigatorio
          :opcoes="tipos.map((tp) => ({ valor: String(tp.id), rotulo: tp.nome }))"
        />
        <CampoTexto v-model="impCompetencia" :rotulo="t.holerites.importacao.competencia" obrigatorio placeholder="2026-12" />
        <CampoSelecao
          v-model="impFormato"
          :rotulo="t.holerites.importacao.formato"
          obrigatorio
          :opcoes="[
            { valor: FormatoImportacaoHolerite.CSV, rotulo: 'CSV' },
            { valor: FormatoImportacaoHolerite.XML, rotulo: 'XML' },
          ]"
        />
        <div>
          <label class="block text-sm font-medium text-texto">{{ t.holerites.importacao.arquivo }}</label>
          <input type="file" accept=".csv,.xml,text/csv,application/xml,text/xml" class="mt-1 block w-full text-sm" @change="aoSelecionarArquivo" />
        </div>
        <CampoAreaTexto v-model="impConteudo" :rotulo="t.holerites.importacao.conteudo" obrigatorio :linhas="6" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalImportarAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="enviando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalTipoAberto" :titulo="t.holerites.tipos.novo" @fechar="modalTipoAberto = false">
      <form class="space-y-4" @submit.prevent="salvarTipo">
        <CampoTexto v-model="tipoCodigo" :rotulo="t.holerites.tipos.codigo" obrigatorio placeholder="MENSAL" />
        <CampoTexto v-model="tipoNome" :rotulo="t.holerites.tipos.nome" obrigatorio placeholder="Folha Mensal" />
        <CampoNumero v-model="tipoOrdem" :rotulo="t.holerites.tipos.ordem" :min="0" :max="999" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalTipoAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalDivergenciaAberto" :titulo="t.holerites.divergenciasRh.responder" @fechar="modalDivergenciaAberto = false">
      <form class="space-y-4" @submit.prevent="salvarRespostaDivergencia">
        <CampoSelecao
          v-model="respStatus"
          :rotulo="t.holerites.divergenciasRh.status"
          obrigatorio
          :opcoes="[
            { valor: StatusDivergenciaHolerite.EM_ANALISE, rotulo: 'Em análise' },
            { valor: StatusDivergenciaHolerite.RESOLVIDA, rotulo: 'Resolvida' },
            { valor: StatusDivergenciaHolerite.IMPROCEDENTE, rotulo: 'Improcedente' },
          ]"
        />
        <CampoAreaTexto v-model="respTexto" :rotulo="t.holerites.divergenciasRh.resposta" obrigatorio :linhas="4" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalDivergenciaAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
