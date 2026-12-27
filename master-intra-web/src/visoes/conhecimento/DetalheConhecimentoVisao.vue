<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AlertTriangle,
  Archive,
  Award,
  CheckCircle2,
  Download,
  Edit,
  ExternalLink,
  GitCompare,
  History,
  Trash2,
  XCircle,
} from 'lucide-vue-next';
import {
  SituacaoVencimento,
  StatusAprovacaoConhecimento,
  TipoDiferenca,
  TipoItemConhecimento,
  type ComparacaoVersoesDto,
  type ItemConhecimentoDetalheDto,
  type RespostaConhecimentoDto,
  type VersaoConhecimentoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  arquivarConhecimento,
  baixarAnexoConhecimento,
  baixarCapaConhecimento,
  compararVersoesConhecimento,
  decidirConhecimento,
  detalharConhecimento,
  excluirConhecimento,
  excluirRespostaConhecimento,
  listarRespostasConhecimento,
  listarVersoesConhecimento,
  marcarMelhorResposta,
  responderConhecimento,
  revisarConhecimento,
} from '@/servicos/conhecimento';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarData, formatarDataHora, formatarTamanhoArquivo } from '@/utils/formatacao';

const t = useMensagens();
const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const id = computed(() => Number(route.params['id']));
const carregando = ref(true);
const erro = ref<string | null>(null);
const item = ref<ItemConhecimentoDetalheDto | null>(null);
const capaUrl = ref<string | null>(null);

const respostas = ref<RespostaConhecimentoDto[]>([]);
const novaResposta = ref('');
const enviandoResposta = ref(false);

const versoes = ref<VersaoConhecimentoDto[]>([]);
const modalVersoesAberto = ref(false);
const versaoDe = ref<number | null>(null);
const versaoAte = ref<number | null>(null);
const comparacao = ref<ComparacaoVersoesDto | null>(null);

const modalDevolverAberto = ref(false);
const motivoDevolucao = ref('');
const modalRevisaoAberto = ref(false);
const novaDataVencimento = ref<string | null>(null);
const confirmarExclusaoAberto = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const detalhe = await detalharConhecimento(id.value);
    item.value = detalhe;
    if (detalhe.possui_capa) {
      const blob = await baixarCapaConhecimento(detalhe.id);
      if (capaUrl.value) URL.revokeObjectURL(capaUrl.value);
      capaUrl.value = URL.createObjectURL(blob);
    }
    if (detalhe.tipo === TipoItemConhecimento.PERGUNTA) {
      const res = await listarRespostasConhecimento(detalhe.id);
      respostas.value = res.itens;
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

async function baixarAnexo(anexoId: number, nome: string): Promise<void> {
  const blob = await baixarAnexoConhecimento(id.value, anexoId);
  baixarArquivo(blob, nome);
}

async function enviarResposta(): Promise<void> {
  if (!novaResposta.value.trim()) return;
  enviandoResposta.value = true;
  try {
    const criada = await responderConhecimento(id.value, novaResposta.value);
    respostas.value = [...respostas.value, criada];
    novaResposta.value = '';
    toast.sucesso('Resposta enviada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviandoResposta.value = false;
  }
}

async function definirMelhor(respostaId: number): Promise<void> {
  try {
    const atualizada = await marcarMelhorResposta(id.value, respostaId);
    respostas.value = respostas.value.map((r) => ({ ...r, melhor: r.id === atualizada.id }));
    toast.sucesso('Melhor resposta marcada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerResposta(respostaId: number): Promise<void> {
  try {
    await excluirRespostaConhecimento(id.value, respostaId);
    respostas.value = respostas.value.filter((r) => r.id !== respostaId);
    toast.sucesso('Resposta excluída.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aprovar(): Promise<void> {
  try {
    item.value = await decidirConhecimento(id.value, { aprovar: true });
    toast.sucesso('Conteúdo aprovado e publicado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function devolver(): Promise<void> {
  if (motivoDevolucao.value.trim().length < 3) return;
  try {
    item.value = await decidirConhecimento(id.value, { aprovar: false, motivo: motivoDevolucao.value.trim() });
    modalDevolverAberto.value = false;
    motivoDevolucao.value = '';
    toast.sucesso('Conteúdo devolvido ao autor.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarRevisao(): Promise<void> {
  try {
    item.value = await revisarConhecimento(id.value, novaDataVencimento.value);
    modalRevisaoAberto.value = false;
    toast.sucesso('Revisão registrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function alternarArquivo(): Promise<void> {
  if (!item.value) return;
  try {
    await arquivarConhecimento(id.value, !item.value.arquivado);
    await carregar();
    toast.sucesso(item.value.arquivado ? 'Conteúdo arquivado.' : 'Conteúdo restaurado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarExclusao(): Promise<void> {
  try {
    await excluirConhecimento(id.value);
    toast.sucesso('Conteúdo excluído.');
    void router.push('/base-conhecimento');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function abrirVersoes(): Promise<void> {
  modalVersoesAberto.value = true;
  const res = await listarVersoesConhecimento(id.value);
  versoes.value = res.itens;
  if (res.itens.length >= 2) {
    versaoAte.value = res.itens[0]?.numero ?? null;
    versaoDe.value = res.itens[1]?.numero ?? null;
  }
}

async function comparar(): Promise<void> {
  if (!versaoDe.value || !versaoAte.value) return;
  comparacao.value = await compararVersoesConhecimento(id.value, versaoDe.value, versaoAte.value);
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="item?.titulo ?? t.conhecimento.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.conhecimento.titulo, para: '/base-conhecimento' },
      { rotulo: item?.titulo ?? '...' },
    ]"
  >
    <template #acoes>
      <template v-if="item">
        <BotaoBase v-if="item.versao_atual > 1 || item.pode_editar" variante="secundario" :icone="History" @click="abrirVersoes">
          {{ t.conhecimento.versoes.titulo }}
        </BotaoBase>
        <BotaoBase
          v-if="item.pode_editar && item.tipo !== TipoItemConhecimento.PERGUNTA"
          variante="secundario"
          :icone="Edit"
          @click="router.push(`/base-conhecimento/${item.id}/editar`)"
        >
          {{ t.comum.editar }}
        </BotaoBase>
        <BotaoBase
          v-if="item.pode_editar && (item.situacao_vencimento === SituacaoVencimento.VENCIDO || item.situacao_vencimento === SituacaoVencimento.A_VENCER)"
          variante="secundario"
          :icone="CheckCircle2"
          @click="modalRevisaoAberto = true"
        >
          Revisar
        </BotaoBase>
        <BotaoBase v-if="item.pode_editar" variante="fantasma" :icone="Archive" @click="alternarArquivo">
          {{ item.arquivado ? 'Desarquivar' : 'Arquivar' }}
        </BotaoBase>
        <BotaoBase v-if="item.pode_editar" variante="perigo" :icone="Trash2" @click="confirmarExclusaoAberto = true">
          {{ t.comum.excluir }}
        </BotaoBase>
      </template>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else-if="item" class="space-y-6">
      <!-- Avisos de vencimento / devolução / aprovação -->
      <div
        v-if="item.situacao_vencimento === SituacaoVencimento.VENCIDO"
        role="status"
        class="flex items-center gap-3 rounded-xl border border-perigo/30 bg-perigo-suave p-4 text-sm font-medium text-perigo"
      >
        <AlertTriangle class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{{ t.conhecimento.avisoVencido }}</span>
      </div>
      <div
        v-else-if="item.situacao_vencimento === SituacaoVencimento.A_VENCER"
        role="status"
        class="flex items-center gap-3 rounded-xl border border-alerta/30 bg-alerta-suave p-4 text-sm font-medium text-alerta"
      >
        <AlertTriangle class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{{ t.conhecimento.avisoAVencer }} ({{ formatarData(item.vence_em) }})</span>
      </div>

      <div
        v-if="item.status_aprovacao === StatusAprovacaoConhecimento.DEVOLVIDO && item.motivo_devolucao"
        class="rounded-xl border border-perigo/30 bg-perigo-suave p-4 text-sm text-perigo"
      >
        <p class="font-semibold">{{ t.conhecimento.motivoDevolucao }}</p>
        <p class="mt-1">{{ item.motivo_devolucao }}</p>
      </div>

      <div
        v-if="item.pode_aprovar && item.status_aprovacao === StatusAprovacaoConhecimento.EM_APROVACAO"
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
      >
        <p class="text-sm font-medium text-texto">Este conteúdo aguarda aprovação para publicação.</p>
        <div class="flex gap-2">
          <BotaoBase variante="secundario" :icone="XCircle" @click="modalDevolverAberto = true">
            {{ t.conhecimento.aprovacao.devolver }}
          </BotaoBase>
          <BotaoBase :icone="CheckCircle2" @click="aprovar">
            {{ t.conhecimento.aprovacao.aprovar }}
          </BotaoBase>
        </div>
      </div>

      <article class="space-y-4 rounded-xl border border-borda bg-superficie p-6">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-texto-secundario">
          <span>
            {{ t.conhecimento.tipos[item.tipo] }} · {{ item.autor.nome }} · {{ formatarDataHora(item.criado_em) }}
            <template v-if="item.assunto"> · {{ item.assunto.nome }}</template>
            <template v-if="item.area"> · {{ item.area.nome }}</template>
          </span>
          <EtiquetaStatus
            :texto="t.conhecimento.statusAprovacao[item.status_aprovacao]"
            :tom="item.status_aprovacao === StatusAprovacaoConhecimento.DEVOLVIDO ? 'perigo' : item.status_aprovacao === StatusAprovacaoConhecimento.EM_APROVACAO ? 'alerta' : 'sucesso'"
          />
        </div>

        <img v-if="capaUrl" :src="capaUrl" :alt="item.titulo" class="max-h-96 w-full rounded-xl object-cover" />

        <p v-if="item.pergunta" class="text-base font-medium text-texto">{{ item.pergunta }}</p>

        <div v-if="item.corpo_html" class="prose max-w-none text-sm text-texto" v-html="item.corpo_html" />

        <div v-if="item.url" class="rounded-lg border border-borda bg-canvas p-4">
          <a
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-2 text-sm font-semibold text-primaria hover:underline"
          >
            <ExternalLink class="h-4 w-4" aria-hidden="true" />
            <span>{{ item.url }}</span>
          </a>
        </div>

        <div v-if="item.anexos.length > 0" class="space-y-2 border-t border-borda pt-4">
          <h2 class="text-sm font-semibold text-texto">Anexos</h2>
          <ul class="space-y-2">
            <li v-for="anexo in item.anexos" :key="anexo.id" class="flex items-center justify-between rounded-lg border border-borda px-3 py-2 text-sm">
              <span>{{ anexo.nome }} ({{ formatarTamanhoArquivo(anexo.tamanho_bytes) }})</span>
              <BotaoBase variante="fantasma" tamanho="sm" :icone="Download" @click="baixarAnexo(anexo.id, anexo.nome)">
                Baixar
              </BotaoBase>
            </li>
          </ul>
        </div>

        <div v-if="item.topicos.length > 0" class="space-y-4 border-t border-borda pt-4">
          <h2 class="text-base font-semibold text-texto">{{ t.conhecimento.campos.topicosManual }}</h2>
          <section v-for="tp in item.topicos" :key="tp.id" class="rounded-xl border border-borda bg-canvas p-4">
            <h3 class="text-sm font-semibold text-texto">{{ tp.titulo }}</h3>
            <div v-if="tp.corpo_html" class="prose mt-2 max-w-none text-sm text-texto-secundario" v-html="tp.corpo_html" />
            <ul v-if="tp.arquivos.length > 0" class="mt-3 space-y-1.5">
              <li v-for="arq in tp.arquivos" :key="arq.id" class="flex items-center justify-between rounded-lg bg-superficie px-3 py-2 text-xs">
                <span>{{ arq.nome }}</span>
                <BotaoBase variante="fantasma" tamanho="sm" :icone="Download" @click="baixarAnexo(arq.id, arq.nome)">Baixar</BotaoBase>
              </li>
            </ul>
          </section>
        </div>
      </article>

      <!-- Respostas (RF-BAS-05/06) -->
      <section v-if="item.tipo === TipoItemConhecimento.PERGUNTA" class="space-y-4 rounded-xl border border-borda bg-superficie p-6">
        <h2 class="text-base font-semibold text-texto">{{ t.conhecimento.respostas.titulo }} ({{ respostas.length }})</h2>
        <p v-if="respostas.length === 0" class="text-sm text-texto-secundario">{{ t.conhecimento.respostas.vazio }}</p>
        <ul v-else class="space-y-3">
          <li
            v-for="resp in respostas"
            :key="resp.id"
            class="rounded-xl border p-4"
            :class="resp.melhor ? 'border-sucesso bg-sucesso-suave/40' : 'border-borda bg-canvas'"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs text-texto-secundario">
                <span class="font-semibold text-texto">{{ resp.autor.nome }}</span>
                <span>· {{ formatarDataHora(resp.criado_em) }}</span>
                <EtiquetaStatus v-if="resp.melhor" :texto="t.conhecimento.respostas.melhor" tom="sucesso" :icone="Award" />
              </div>
              <div class="flex items-center gap-2">
                <BotaoBase
                  v-if="item.pode_marcar_melhor && !resp.melhor"
                  variante="secundario"
                  tamanho="sm"
                  :icone="Award"
                  @click="definirMelhor(resp.id)"
                >
                  {{ t.conhecimento.respostas.marcarMelhor }}
                </BotaoBase>
                <BotaoBase
                  v-if="resp.pode_excluir"
                  variante="fantasma"
                  tamanho="sm"
                  :icone="Trash2"
                  aria-label="Excluir resposta"
                  @click="removerResposta(resp.id)"
                />
              </div>
            </div>
            <div class="prose mt-2 max-w-none text-sm text-texto" v-html="resp.corpo_html" />
          </li>
        </ul>

        <form v-if="item.pode_responder" class="space-y-3 border-t border-borda pt-4" @submit.prevent="enviarResposta">
          <EditorRico v-model="novaResposta" :rotulo="t.conhecimento.respostas.enviar" />
          <div class="flex justify-end">
            <BotaoBase tipo="submit" :carregando="enviandoResposta">{{ t.conhecimento.respostas.enviar }}</BotaoBase>
          </div>
        </form>
      </section>
    </div>

    <!-- Modais auxiliares -->
    <ModalBase :aberto="modalDevolverAberto" :titulo="t.conhecimento.aprovacao.devolver" @fechar="modalDevolverAberto = false">
      <CampoAreaTexto v-model="motivoDevolucao" :rotulo="t.conhecimento.motivoDevolucao" obrigatorio :maxlength="1000" />
      <template #rodape>
        <BotaoBase variante="fantasma" @click="modalDevolverAberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase variante="perigo" @click="devolver">{{ t.conhecimento.aprovacao.devolver }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase :aberto="modalRevisaoAberto" :titulo="t.conhecimento.revisao.titulo" @fechar="modalRevisaoAberto = false">
      <CampoDataCivil v-model="novaDataVencimento" :rotulo="t.conhecimento.revisao.novaData" />
      <template #rodape>
        <BotaoBase variante="fantasma" @click="modalRevisaoAberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase @click="confirmarRevisao">{{ t.conhecimento.revisao.confirmar }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase :aberto="modalVersoesAberto" :titulo="t.conhecimento.versoes.titulo" largura="lg" @fechar="modalVersoesAberto = false">
      <div class="space-y-4">
        <div v-if="versoes.length >= 2" class="flex flex-wrap items-end gap-3">
          <div class="flex-1">
            <CampoSelecao
              v-model="versaoDe"
              :rotulo="t.conhecimento.versoes.de"
              :opcoes="versoes.map((v) => ({ valor: v.numero, rotulo: `v${v.numero} - ${v.titulo}` }))"
            />
          </div>
          <div class="flex-1">
            <CampoSelecao
              v-model="versaoAte"
              :rotulo="t.conhecimento.versoes.ate"
              :opcoes="versoes.map((v) => ({ valor: v.numero, rotulo: `v${v.numero} - ${v.titulo}` }))"
            />
          </div>
          <BotaoBase :icone="GitCompare" @click="comparar">{{ t.conhecimento.versoes.comparar }}</BotaoBase>
        </div>

        <div v-if="comparacao" class="space-y-2 rounded-xl border border-borda bg-canvas p-4 text-xs">
          <p v-if="comparacao.titulo_alterado" class="font-semibold text-primaria">{{ t.conhecimento.versoes.tituloAlterado }}</p>
          <p v-if="comparacao.arquivo_alterado" class="font-semibold text-primaria">{{ t.conhecimento.versoes.arquivoAlterado }}</p>
          <div class="max-h-64 overflow-y-auto font-mono">
            <p
              v-for="(linha, i) in comparacao.linhas"
              :key="i"
              :class="
                linha.tipo === TipoDiferenca.ADICIONADO
                  ? 'bg-sucesso-suave text-sucesso'
                  : linha.tipo === TipoDiferenca.REMOVIDO
                    ? 'bg-perigo-suave text-perigo'
                    : 'text-texto-secundario'
              "
            >
              {{ linha.tipo === TipoDiferenca.ADICIONADO ? '+ ' : linha.tipo === TipoDiferenca.REMOVIDO ? '- ' : '  ' }}{{ linha.texto }}
            </p>
          </div>
        </div>

        <ul class="divide-y divide-borda text-sm">
          <li v-for="v in versoes" :key="v.numero" class="py-2">
            <p class="font-semibold text-texto">v{{ v.numero }} — {{ v.titulo }}</p>
            <p class="text-xs text-texto-secundario">{{ v.autor.nome }} · {{ formatarDataHora(v.criado_em) }}</p>
            <p v-if="v.resumo_alteracao" class="mt-0.5 text-xs text-texto">{{ v.resumo_alteracao }}</p>
          </li>
        </ul>
      </div>
    </ModalBase>

    <ConfirmacaoExclusao
      :aberto="confirmarExclusaoAberto"
      titulo="Excluir conteúdo"
      mensagem="Esta ação removerá o conteúdo da base de conhecimento."
      @cancelar="confirmarExclusaoAberto = false"
      @confirmar="confirmarExclusao"
    />
  </LayoutModulo>
</template>
