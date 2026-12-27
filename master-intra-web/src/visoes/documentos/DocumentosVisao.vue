<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertTriangle,
  Archive,
  BarChart2,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  SearchCheck,
  Send,
} from 'lucide-vue-next';
import {
  SituacaoAssinatura,
  StatusPublicacao,
  type AssinaturaDto,
  type DocumentoDetalheDto,
  type DocumentoDto,
  type MeuDocumentoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { normalizarCodigoVerificacao, validarCodigoVerificacao } from '@/composables/useDocumentos';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import {
  arquivarDocumento,
  baixarComprovantePdf,
  listarDocumentosGestao,
  listarMeusDocumentos,
  obterDocumentoGestao,
  publicarDocumento,
  verificarComprovante,
} from '@/servicos/documentos';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalDocumento from '@/visoes/documentos/ModalDocumento.vue';

const router = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const td = t.documentos;

const secao = ref<'meus' | 'gestao' | 'verificar'>('meus');
const filtroSituacao = ref<'TODAS' | SituacaoAssinatura>('TODAS');
const busca = ref('');

const codigoInput = ref('');
const verificando = ref(false);
const comprovanteEncontrado = ref<AssinaturaDto | null>(null);
const erroVerificacao = ref<string | null>(null);

const modalDoc = ref(false);
const docEdicao = ref<DocumentoDetalheDto | null>(null);
const modoNovaVersao = ref(false);

const podeGerir = computed(() => auth.pode('DOC', 'GERENCIAR'));
const podeAcompanhar = computed(() => auth.pode('DOC', 'VISUALIZAR') || podeGerir.value);

const listaMeus = useListaPaginada<MeuDocumentoDto>((pagina) =>
  listarMeusDocumentos({
    pagina,
    por_pagina: 15,
    situacao: filtroSituacao.value === 'TODAS' ? undefined : filtroSituacao.value,
    busca: busca.value.trim() || undefined,
  }),
);

const listaGestao = useListaPaginada<DocumentoDto>((pagina) =>
  listarDocumentosGestao({
    pagina,
    por_pagina: 15,
    busca: busca.value.trim() || undefined,
  }),
);

const opcoesSituacao = computed(() => [
  { valor: 'TODAS' as const, rotulo: t.comum.todos },
  { valor: SituacaoAssinatura.NAO_ASSINADO, rotulo: td.situacoes.NAO_ASSINADO },
  { valor: SituacaoAssinatura.ASSINADO, rotulo: td.situacoes.ASSINADO },
  { valor: SituacaoAssinatura.DESATUALIZADO, rotulo: td.situacoes.DESATUALIZADO },
]);

const colunasMeus: ColunaTabela[] = [
  { chave: 'titulo', rotulo: 'Documento' },
  { chave: 'versao', rotulo: 'Versão' },
  { chave: 'situacao', rotulo: 'Situação' },
  { chave: 'prazo', rotulo: 'Prazo' },
  { chave: 'acoes', rotulo: 'Ações' },
];

const colunasGestao: ColunaTabela[] = [
  { chave: 'titulo', rotulo: 'Documento' },
  { chave: 'versao', rotulo: 'Versão' },
  { chave: 'status', rotulo: 'Status' },
  { chave: 'acoes', rotulo: 'Ações' },
];

function tomSituacao(s: SituacaoAssinatura): TomStatus {
  if (s === SituacaoAssinatura.ASSINADO) return 'sucesso';
  if (s === SituacaoAssinatura.DESATUALIZADO) return 'alerta';
  if (s === SituacaoAssinatura.DISPENSADO) return 'neutro';
  return 'perigo';
}

function tomStatusPub(s: StatusPublicacao): TomStatus {
  if (s === StatusPublicacao.PUBLICADO) return 'sucesso';
  if (s === StatusPublicacao.RASCUNHO) return 'alerta';
  return 'neutro';
}

async function abrirEdicao(id: number, novaVersao = false): Promise<void> {
  try {
    docEdicao.value = await obterDocumentoGestao(id);
    modoNovaVersao.value = novaVersao;
    modalDoc.value = true;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function publicar(id: number): Promise<void> {
  try {
    await publicarDocumento(id);
    toast.sucesso(t.comum.salvo);
    await listaGestao.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function arquivar(id: number): Promise<void> {
  try {
    await arquivarDocumento(id);
    toast.sucesso(t.comum.salvo);
    await listaGestao.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function consultarComprovante(): Promise<void> {
  erroVerificacao.value = null;
  comprovanteEncontrado.value = null;
  const codigo = normalizarCodigoVerificacao(codigoInput.value);
  if (!validarCodigoVerificacao(codigo)) {
    erroVerificacao.value = 'Informe um código de verificação hexadecimal de 32 caracteres.';
    return;
  }
  verificando.value = true;
  try {
    comprovanteEncontrado.value = await verificarComprovante(codigo);
  } catch (e) {
    erroVerificacao.value = extrairErro(e).mensagem;
  } finally {
    verificando.value = false;
  }
}

async function baixarComprovante(codigo: string): Promise<void> {
  try {
    const blob = await baixarComprovantePdf(codigo);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comprovante-${codigo}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(filtroSituacao, () => {
  void listaMeus.irPara(1);
});

watch(secao, (nova) => {
  if (nova === 'meus') void listaMeus.carregar();
  else if (nova === 'gestao') void listaGestao.carregar();
});

onMounted(() => listaMeus.carregar());
</script>

<template>
  <LayoutModulo
    :titulo="td.titulo"
    :subtitulo="td.subtitulo"
    :migalhas="[{ rotulo: td.titulo }]"
    :pode-adicionar="podeGerir"
    :rotulo-adicionar="td.novoDocumento"
    @adicionar="docEdicao = null; modoNovaVersao = false; modalDoc = true"
  >
    <template #menu>
      <ul class="flex flex-col gap-1" aria-label="Seções de documentos">
        <li>
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            :class="secao === 'meus' ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas'"
            @click="secao = 'meus'"
          >
            <FileCheck2 class="h-4 w-4" aria-hidden="true" />
            {{ td.meusDocumentos }}
          </button>
        </li>
        <li v-if="podeGerir">
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            :class="secao === 'gestao' ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas'"
            @click="secao = 'gestao'"
          >
            <FileText class="h-4 w-4" aria-hidden="true" />
            {{ td.gestaoDocumentos }}
          </button>
        </li>
        <li>
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            :class="secao === 'verificar' ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas'"
            @click="secao = 'verificar'"
          >
            <SearchCheck class="h-4 w-4" aria-hidden="true" />
            {{ td.verificarComprovante }}
          </button>
        </li>
      </ul>
    </template>

    <!-- Meus documentos -->
    <div v-if="secao === 'meus'" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <ControleSegmentado v-model="filtroSituacao" :opcoes="opcoesSituacao" rotulo="Filtrar por situação" />
        <form class="flex items-center gap-2" @submit.prevent="listaMeus.irPara(1)">
          <CampoTexto v-model="busca" rotulo="Buscar" ocultar-rotulo placeholder="Buscar documento…" />
          <BotaoBase tipo="submit" variacao="secundario">{{ t.comum.buscar }}</BotaoBase>
        </form>
      </div>

      <EstadoCarregando v-if="listaMeus.carregando.value" />
      <EstadoErro v-else-if="listaMeus.erro.value" @tentar="listaMeus.carregar()" />
      <EstadoVazio v-else-if="listaMeus.itens.value.length === 0" :icone="FileText" :titulo="td.vazioMeus" />
      <TabelaDados
        v-else
        :colunas="colunasMeus"
        :itens="listaMeus.itens.value"
        :paginacao="listaMeus.paginacao.value"
        legenda="Meus documentos"
        @pagina="listaMeus.irPara($event)"
      >
        <template #celula-titulo="{ item }">
          <button type="button" class="text-left font-medium text-primaria hover:underline" @click="router.push(`/documentos/${item.id}`)">
            {{ item.titulo }}
          </button>
        </template>
        <template #celula-versao="{ item }">
          <span class="numeros text-sm text-texto-secundario">v{{ item.versao.numero }}</span>
        </template>
        <template #celula-situacao="{ item }">
          <EtiquetaStatus
            :texto="td.situacoes[item.situacao]"
            :tom="tomSituacao(item.situacao)"
            :icone="item.situacao === 'ASSINADO' ? CheckCircle2 : item.situacao === 'DESATUALIZADO' ? AlertTriangle : Clock"
          />
        </template>
        <template #celula-prazo="{ item }">
          <span class="numeros text-sm text-texto-secundario">{{ item.prazo ? formatarDataHora(item.prazo) : '—' }}</span>
        </template>
        <template #celula-acoes="{ item }">
          <div class="flex items-center gap-2">
            <BotaoBase variacao="secundario" @click="router.push(`/documentos/${item.id}`)">
              {{ item.situacao === 'ASSINADO' ? t.comum.verDetalhes : 'Ler e assinar' }}
            </BotaoBase>
            <BotaoBase
              v-if="item.codigo_verificacao"
              variacao="fantasma"
              @click="baixarComprovante(item.codigo_verificacao)"
            >
              Comprovante
            </BotaoBase>
          </div>
        </template>
      </TabelaDados>
    </div>

    <!-- Gestão de documentos -->
    <div v-else-if="secao === 'gestao'" class="flex flex-col gap-4">
      <EstadoCarregando v-if="listaGestao.carregando.value" />
      <EstadoErro v-else-if="listaGestao.erro.value" @tentar="listaGestao.carregar()" />
      <EstadoVazio v-else-if="listaGestao.itens.value.length === 0" :icone="FileText" :titulo="td.vazioGestao" />
      <TabelaDados
        v-else
        :colunas="colunasGestao"
        :itens="listaGestao.itens.value"
        :paginacao="listaGestao.paginacao.value"
        legenda="Gestão de documentos"
        @pagina="listaGestao.irPara($event)"
      >
        <template #celula-titulo="{ item }">
          <span class="font-medium text-texto">{{ item.titulo }}</span>
        </template>
        <template #celula-versao="{ item }">
          <span class="numeros text-sm text-texto-secundario">v{{ item.versao.numero }} ({{ item.versao.formato }})</span>
        </template>
        <template #celula-status="{ item }">
          <EtiquetaStatus :texto="td.statusPublicacao[item.status]" :tom="tomStatusPub(item.status)" />
        </template>
        <template #celula-acoes="{ item }">
          <div class="flex flex-wrap items-center gap-1">
            <BotaoBase variacao="fantasma" @click="abrirEdicao(item.id, false)">{{ t.comum.editar }}</BotaoBase>
            <BotaoBase v-if="item.status === 'RASCUNHO'" variacao="secundario" :icone="Send" @click="publicar(item.id)">
              {{ td.publicar }}
            </BotaoBase>
            <BotaoBase variacao="fantasma" :icone="FilePlus2" @click="abrirEdicao(item.id, true)">
              {{ td.novaVersao }}
            </BotaoBase>
            <BotaoBase v-if="podeAcompanhar" variacao="fantasma" :icone="BarChart2" @click="router.push(`/documentos/${item.id}/assinaturas`)">
              {{ td.relatorioAssinaturas }}
            </BotaoBase>
            <BotaoBase v-if="item.status !== 'ARQUIVADO'" variacao="fantasma" :icone="Archive" @click="arquivar(item.id)">
              {{ td.arquivar }}
            </BotaoBase>
          </div>
        </template>
      </TabelaDados>
    </div>

    <!-- Verificar comprovante -->
    <section v-else class="superficie max-w-xl p-5">
      <h2 class="mb-2 text-base font-semibold text-texto">{{ td.verificarComprovante }}</h2>
      <form class="flex flex-col gap-3" @submit.prevent="consultarComprovante">
        <CampoTexto v-model="codigoInput" :rotulo="td.codigoVerificacao" placeholder="Ex.: A1B2C3..." :maximo="32" />
        <div>
          <BotaoBase tipo="submit" :carregando="verificando">{{ t.comum.buscar }}</BotaoBase>
        </div>
      </form>
      <p v-if="erroVerificacao" role="alert" class="mt-3 text-sm text-perigo">{{ erroVerificacao }}</p>
      <div v-if="comprovanteEncontrado" class="mt-4 rounded-xl border border-sucesso/30 bg-sucesso-suave p-4 text-sm">
        <p class="font-semibold text-sucesso">{{ comprovanteEncontrado.documento.nome }} (v{{ comprovanteEncontrado.versao }})</p>
        <p class="mt-1 text-texto">Signatário: {{ comprovanteEncontrado.signatario.nome }}</p>
        <p class="numeros text-texto-secundario">Assinado em: {{ formatarDataHora(comprovanteEncontrado.assinada_em) }}</p>
        <p class="mt-1 break-all font-mono text-xs text-texto-apagado">SHA-256: {{ comprovanteEncontrado.hash_documento }}</p>
        <BotaoBase class="mt-3" variacao="secundario" @click="baixarComprovante(comprovanteEncontrado.codigo_verificacao)">
          {{ td.baixarComprovante }}
        </BotaoBase>
      </div>
    </section>

    <ModalDocumento
      v-model:aberto="modalDoc"
      :documento="docEdicao"
      :modo-nova-versao="modoNovaVersao"
      @salvo="listaGestao.carregar(); listaMeus.carregar()"
    />
  </LayoutModulo>
</template>
