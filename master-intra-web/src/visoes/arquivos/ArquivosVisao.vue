<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  History,
  Link2,
  RotateCcw,
  Shield,
  Trash2,
  UploadCloud,
} from 'lucide-vue-next';
import {
  CategoriaArquivo,
  type ArquivoDto,
  type ConteudoPastaDto,
  type EnvioArquivoDto,
  type ItemLixeiraDto,
  type PastaDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { validarNomeItemArquivo } from '@/composables/useArquivos';
import {
  baixarArquivoBlob,
  buscarArquivos,
  criarPasta,
  enviarArquivosPasta,
  excluirArquivo,
  excluirPasta,
  listarLixeiraArquivos,
  obterConteudoPasta,
  restaurarItemLixeira,
} from '@/servicos/arquivos';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora, formatarTamanhoArquivo } from '@/utils/formatacao';
import ModalLinkArquivo from '@/visoes/arquivos/ModalLinkArquivo.vue';
import ModalPermissoesArquivo from '@/visoes/arquivos/ModalPermissoesArquivo.vue';
import ModalPreVisualizacaoArquivo from '@/visoes/arquivos/ModalPreVisualizacaoArquivo.vue';
import ModalVersoesArquivo from '@/visoes/arquivos/ModalVersoesArquivo.vue';

const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const ta = t.arquivos;

const modo = ref<'pastas' | 'busca' | 'lixeira'>('pastas');
const pastaAtualId = ref<number | undefined>(undefined);
const conteudo = ref<ConteudoPastaDto | null>(null);
const resultadosBusca = ref<ArquivoDto[]>([]);
const lixeira = ref<ItemLixeiraDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const buscaTermo = ref('');
const buscaTipo = ref('');
const arrastando = ref(false);
const enviando = ref(false);
const resultadosEnvio = ref<EnvioArquivoDto[]>([]);

const modalNovaPasta = ref(false);
const nomeNovaPasta = ref('');
const criandoPasta = ref(false);

const arquivoSelecionado = ref<ArquivoDto | null>(null);
const modalPreVis = ref(false);
const modalVersoes = ref(false);
const modalLink = ref(false);
const modalPermissoes = ref<{ aberto: boolean; tipo: 'PASTA' | 'ARQUIVO'; id: number | null; nome: string }>({
  aberto: false,
  tipo: 'ARQUIVO',
  id: null,
  nome: '',
});
const itemExcluir = ref<{ tipo: 'PASTA' | 'ARQUIVO'; id: number } | null>(null);
const excluindo = ref(false);

const podeCriar = computed(() => auth.pode('ARQ', 'CRIAR') || auth.pode('ARQ', 'GERENCIAR'));
const opcoesCategoria = computed(() => [
  { valor: '', rotulo: t.comum.todos },
  ...Object.values(CategoriaArquivo).map((c) => ({ valor: c, rotulo: ta.categorias[c] })),
]);

async function carregarPasta(id?: number): Promise<void> {
  modo.value = 'pastas';
  pastaAtualId.value = id;
  carregando.value = true;
  erro.value = null;
  try {
    conteudo.value = await obterConteudoPasta(id);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function executarBusca(): Promise<void> {
  if (!buscaTermo.value.trim() && !buscaTipo.value) {
    await carregarPasta(pastaAtualId.value);
    return;
  }
  modo.value = 'busca';
  carregando.value = true;
  erro.value = null;
  try {
    const res = await buscarArquivos({
      pagina: 1,
      por_pagina: 40,
      busca: buscaTermo.value.trim() || undefined,
      tipo: (buscaTipo.value as CategoriaArquivo) || undefined,
    });
    resultadosBusca.value = res.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function abrirLixeira(): Promise<void> {
  modo.value = 'lixeira';
  carregando.value = true;
  erro.value = null;
  try {
    const res = await listarLixeiraArquivos(1);
    lixeira.value = res.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function aoCriarPasta(): Promise<void> {
  if (!validarNomeItemArquivo(nomeNovaPasta.value)) {
    toast.erro('Informe um nome válido sem caracteres especiais.');
    return;
  }
  criandoPasta.value = true;
  try {
    await criarPasta({ nome: nomeNovaPasta.value.trim(), pasta_pai_id: pastaAtualId.value ?? null });
    nomeNovaPasta.value = '';
    modalNovaPasta.value = false;
    await carregarPasta(pastaAtualId.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    criandoPasta.value = false;
  }
}

async function enviarArquivos(arquivos: File[]): Promise<void> {
  if (arquivos.length === 0) return;
  const alvoId = pastaAtualId.value;
  if (!alvoId) {
    toast.erro('Abra uma pasta para enviar arquivos.');
    return;
  }
  enviando.value = true;
  try {
    resultadosEnvio.value = await enviarArquivosPasta(alvoId, arquivos);
    await carregarPasta(alvoId);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

function aoSoltar(evento: DragEvent): void {
  arrastando.value = false;
  const arquivos = Array.from(evento.dataTransfer?.files ?? []);
  void enviarArquivos(arquivos);
}

function aoSelecionarArquivos(evento: Event): void {
  const input = evento.target as HTMLInputElement;
  void enviarArquivos(Array.from(input.files ?? []));
  input.value = '';
}

async function baixar(arquivo: ArquivoDto): Promise<void> {
  try {
    const blob = await baixarArquivoBlob(arquivo.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = arquivo.nome;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function abrirPermissoesPasta(pasta: PastaDto): void {
  modalPermissoes.value = { aberto: true, tipo: 'PASTA', id: pasta.id, nome: pasta.nome };
}

function abrirPermissoesArquivo(arquivo: ArquivoDto): void {
  modalPermissoes.value = { aberto: true, tipo: 'ARQUIVO', id: arquivo.id, nome: arquivo.nome };
}

async function confirmarExclusao(): Promise<void> {
  if (!itemExcluir.value) return;
  excluindo.value = true;
  try {
    if (itemExcluir.value.tipo === 'PASTA') await excluirPasta(itemExcluir.value.id);
    else await excluirArquivo(itemExcluir.value.id);
    itemExcluir.value = null;
    await carregarPasta(pastaAtualId.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

async function restaurar(id: number): Promise<void> {
  try {
    await restaurarItemLixeira(id);
    toast.sucesso(t.comum.salvo);
    await abrirLixeira();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => carregarPasta(undefined));
</script>

<template>
  <LayoutModulo
    :titulo="ta.titulo"
    :subtitulo="ta.subtitulo"
    :migalhas="[{ rotulo: ta.titulo }]"
    :pode-adicionar="podeCriar"
    :rotulo-adicionar="ta.novaPasta"
    @adicionar="modalNovaPasta = true"
  >
    <template #menu>
      <ul class="flex flex-col gap-1" aria-label="Navegação de arquivos">
        <li>
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            :class="modo !== 'lixeira' ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas'"
            @click="carregarPasta(undefined)"
          >
            <Folder class="h-4 w-4" aria-hidden="true" />
            {{ ta.raiz }}
          </button>
        </li>
        <li>
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            :class="modo === 'lixeira' ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas'"
            @click="abrirLixeira"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
            {{ ta.lixeira }}
          </button>
        </li>
      </ul>
    </template>

    <div class="flex flex-col gap-4">
      <!-- Busca -->
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="executarBusca">
        <CampoTexto v-model="buscaTermo" rotulo="Buscar arquivos" ocultar-rotulo :placeholder="ta.buscarPlaceholder" class="min-w-[220px] flex-1" />
        <CampoSelecao v-model="buscaTipo" rotulo="Tipo" :opcoes="opcoesCategoria" />
        <BotaoBase tipo="submit" variacao="secundario">{{ t.comum.buscar }}</BotaoBase>
      </form>

      <!-- Breadcrumb de pastas -->
      <nav v-if="modo === 'pastas' && conteudo" aria-label="Caminho da pasta" class="flex flex-wrap items-center gap-1.5 text-sm">
        <button type="button" class="font-medium text-primaria hover:underline" @click="carregarPasta(undefined)">
          {{ ta.raiz }}
        </button>
        <template v-for="c in conteudo.caminho" :key="c.id">
          <span class="text-texto-apagado">/</span>
          <button type="button" class="font-medium text-primaria hover:underline" @click="carregarPasta(c.id)">
            {{ c.nome }}
          </button>
        </template>
      </nav>

      <!-- Área de upload por arrastar e soltar -->
      <div
        v-if="modo === 'pastas' && pastaAtualId && podeCriar"
        class="rounded-xl border-2 border-dashed p-5 text-center transition-colors duration-150"
        :class="arrastando ? 'border-primaria bg-primaria-suave/50' : 'border-borda bg-superficie'"
        @dragover.prevent="arrastando = true"
        @dragleave="arrastando = false"
        @drop.prevent="aoSoltar"
      >
        <UploadCloud class="mx-auto h-7 w-7 text-primaria" aria-hidden="true" />
        <p class="mt-2 text-sm font-medium text-texto">{{ arrastando ? ta.solteParaEnviar : ta.arrasteOuClique }}</p>
        <label class="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primaria px-3 py-1.5 text-xs font-semibold text-white hover:bg-primaria-hover">
          <span>{{ enviando ? t.anexos.enviando : ta.enviarArquivos }}</span>
          <input type="file" multiple class="sr-only" @change="aoSelecionarArquivos" />
        </label>
        <ul v-if="resultadosEnvio.length > 0" class="mt-3 space-y-1 text-left text-xs">
          <li v-for="res in resultadosEnvio" :key="res.nome" :class="res.erro ? 'text-perigo' : 'text-sucesso'">
            {{ res.nome }} — {{ res.erro ?? 'Enviado' }}
          </li>
        </ul>
      </div>

      <EstadoCarregando v-if="carregando" />
      <EstadoErro v-else-if="erro" @tentar="carregarPasta(pastaAtualId)" />

      <!-- Lixeira -->
      <template v-else-if="modo === 'lixeira'">
        <EstadoVazio v-if="lixeira.length === 0" :icone="Trash2" :titulo="ta.vazioLixeira" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="item in lixeira" :key="`${item.tipo}-${item.id}`" class="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-medium text-texto">{{ item.nome }}</p>
              <p class="text-xs text-texto-apagado">
                {{ item.tipo }} · Excluído por {{ item.excluido_por.nome }} em {{ formatarDataHora(item.excluido_em) }}
              </p>
            </div>
            <BotaoBase variacao="secundario" :icone="RotateCcw" @click="restaurar(item.id)">{{ ta.restaurar }}</BotaoBase>
          </li>
        </ul>
      </template>

      <!-- Lista de pastas e arquivos -->
      <template v-else>
        <EstadoVazio
          v-if="(modo === 'pastas' && conteudo && conteudo.pastas.length === 0 && conteudo.arquivos.length === 0) || (modo === 'busca' && resultadosBusca.length === 0)"
          :icone="Folder"
          :titulo="modo === 'busca' ? ta.vazioBusca : ta.vazioPasta"
        />
        <div v-else class="superficie overflow-hidden">
          <ul class="divide-y divide-borda">
            <li
              v-for="pasta in modo === 'pastas' && conteudo ? conteudo.pastas : []"
              :key="`p-${pasta.id}`"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-canvas"
            >
              <button type="button" class="flex items-center gap-3 text-left" @click="carregarPasta(pasta.id)">
                <Folder class="h-5 w-5 text-primaria" aria-hidden="true" />
                <span class="text-sm font-semibold text-texto">{{ pasta.nome }}</span>
              </button>
              <div class="flex items-center gap-1">
                <BotaoBase v-if="pasta.nivel === 'GERENCIAR'" variacao="fantasma" :icone="Shield" @click="abrirPermissoesPasta(pasta)">
                  {{ ta.permissoes }}
                </BotaoBase>
                <BotaoBase
                  v-if="pasta.nivel === 'GERENCIAR'"
                  variacao="fantasma"
                  :icone="Trash2"
                  @click="itemExcluir = { tipo: 'PASTA', id: pasta.id }"
                >
                  {{ t.comum.excluir }}
                </BotaoBase>
              </div>
            </li>

            <li
              v-for="arq in modo === 'pastas' && conteudo ? conteudo.arquivos : resultadosBusca"
              :key="`a-${arq.id}`"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-canvas"
            >
              <div class="flex min-w-0 flex-1 items-center gap-3">
                <FileText class="h-5 w-5 shrink-0 text-texto-secundario" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-texto">{{ arq.nome }}</p>
                  <p class="numeros text-xs text-texto-apagado">
                    v{{ arq.versao_atual }} · {{ formatarTamanhoArquivo(arq.tamanho_bytes) }} · {{ formatarDataHora(arq.atualizado_em) }}
                  </p>
                </div>
                <EtiquetaStatus :texto="ta.niveis[arq.nivel]" tom="neutro" />
              </div>

              <div class="flex flex-wrap items-center gap-1">
                <BotaoBase variacao="fantasma" :icone="Eye" @click="arquivoSelecionado = arq; modalPreVis = true">
                  {{ ta.preVisualizar }}
                </BotaoBase>
                <BotaoBase v-if="arq.nivel !== 'VER'" variacao="fantasma" :icone="Download" @click="baixar(arq)">
                  {{ ta.baixar }}
                </BotaoBase>
                <BotaoBase variacao="fantasma" :icone="History" @click="arquivoSelecionado = arq; modalVersoes = true">
                  {{ ta.versoes }}
                </BotaoBase>
                <BotaoBase v-if="arq.nivel !== 'VER'" variacao="fantasma" :icone="Link2" @click="arquivoSelecionado = arq; modalLink = true">
                  Link
                </BotaoBase>
                <BotaoBase v-if="arq.nivel === 'GERENCIAR'" variacao="fantasma" :icone="Shield" @click="abrirPermissoesArquivo(arq)">
                  {{ ta.permissoes }}
                </BotaoBase>
                <BotaoBase
                  v-if="arq.nivel === 'GERENCIAR'"
                  variacao="fantasma"
                  :icone="Trash2"
                  @click="itemExcluir = { tipo: 'ARQUIVO', id: arq.id }"
                >
                  {{ t.comum.excluir }}
                </BotaoBase>
              </div>
            </li>
          </ul>
        </div>
      </template>
    </div>

    <!-- Modal nova pasta -->
    <ModalBase v-model:aberto="modalNovaPasta" :titulo="ta.novaPasta" largura="sm">
      <form class="flex flex-col gap-4" @submit.prevent="aoCriarPasta">
        <CampoTexto v-model="nomeNovaPasta" rotulo="Nome da pasta" obrigatorio :maximo="150" />
        <div class="flex justify-end gap-2">
          <BotaoBase variacao="fantasma" @click="modalNovaPasta = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :icone="FolderPlus" :carregando="criandoPasta">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalPreVisualizacaoArquivo v-model:aberto="modalPreVis" :arquivo="arquivoSelecionado" />
    <ModalVersoesArquivo v-model:aberto="modalVersoes" :arquivo="arquivoSelecionado" @restaurado="carregarPasta(pastaAtualId)" />
    <ModalLinkArquivo v-model:aberto="modalLink" :arquivo="arquivoSelecionado" />
    <ModalPermissoesArquivo
      v-model:aberto="modalPermissoes.aberto"
      :tipo="modalPermissoes.tipo"
      :item-id="modalPermissoes.id"
      :nome-item="modalPermissoes.nome"
      @salvo="carregarPasta(pastaAtualId)"
    />
    <ConfirmacaoExclusao
      :aberto="itemExcluir !== null"
      :carregando="excluindo"
      @update:aberto="!$event && (itemExcluir = null)"
      @confirmar="confirmarExclusao"
    />
  </LayoutModulo>
</template>
