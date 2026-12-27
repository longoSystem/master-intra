<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { CheckCircle2, Download, FileSignature, ShieldCheck } from 'lucide-vue-next';
import { FormatoDocumento, type AssinaturaDto, type ConteudoDocumentoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { podeAssinarDocumento } from '@/composables/useDocumentos';
import { useMensagens } from '@/composables/useMensagens';
import { abrirDocumento, assinarDocumento, baixarArquivoDocumento, baixarComprovantePdf } from '@/servicos/documentos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const route = useRoute();
const toast = useToastStore();
const t = useMensagens();
const td = t.documentos;

const docId = computed(() => Number(route.params['id']));
const doc = ref<ConteudoDocumentoDto | null>(null);
const pdfUrl = ref<string | null>(null);
const carregando = ref(true);
const erro = ref<string | null>(null);
const aceite = ref(false);
const assinando = ref(false);
const comprovante = ref<AssinaturaDto | null>(null);

const podeAssinar = computed(() => podeAssinarDocumento(doc.value, aceite.value));

function limparPdf(): void {
  if (pdfUrl.value) {
    URL.revokeObjectURL(pdfUrl.value);
    pdfUrl.value = null;
  }
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  limparPdf();
  try {
    const conteudo = await abrirDocumento(docId.value);
    doc.value = conteudo;
    if (conteudo.versao.formato === FormatoDocumento.PDF) {
      const blob = await baixarArquivoDocumento(docId.value, false);
      pdfUrl.value = URL.createObjectURL(blob);
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function assinar(): Promise<void> {
  if (!doc.value || !podeAssinar.value) return;
  assinando.value = true;
  try {
    comprovante.value = await assinarDocumento(doc.value.id, {
      versao_id: doc.value.versao.id,
      aceite: true,
    });
    toast.sucesso('Documento assinado com sucesso.');
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    assinando.value = false;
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

onMounted(carregar);
onBeforeUnmount(limparPdf);
</script>

<template>
  <LayoutModulo
    :titulo="doc?.titulo ?? td.titulo"
    :migalhas="[{ rotulo: td.titulo, para: '/documentos' }, { rotulo: doc?.titulo ?? 'Documento' }]"
  >
    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro || !doc" @tentar="carregar" />
    <div v-else class="flex flex-col gap-5">
      <div class="superficie flex flex-wrap items-center justify-between gap-3 p-4">
        <div class="flex flex-wrap items-center gap-2">
          <EtiquetaStatus
            :texto="td.situacoes[doc.situacao]"
            :tom="doc.situacao === 'ASSINADO' ? 'sucesso' : doc.situacao === 'DESATUALIZADO' ? 'alerta' : 'perigo'"
            :icone="doc.situacao === 'ASSINADO' ? CheckCircle2 : FileSignature"
          />
          <span class="numeros text-xs text-texto-secundario">Versão v{{ doc.versao.numero }}</span>
          <span v-if="doc.aberto" class="text-xs text-sucesso">{{ td.documentoLido }}</span>
        </div>
        <span class="font-mono text-xs text-texto-apagado">SHA-256: {{ doc.versao.hash_sha256.slice(0, 16) }}…</span>
      </div>

      <!-- Conteúdo do documento (leitura obrigatória RN-DOC-02) -->
      <section class="superficie p-6">
        <div v-if="doc.versao.formato === 'TEXTO' && doc.corpo_html" class="prose max-w-none text-texto" v-html="doc.corpo_html" />
        <iframe v-else-if="pdfUrl" :src="pdfUrl" :title="doc.titulo" class="h-[65vh] w-full rounded-lg border border-borda" />
      </section>

      <!-- Área de assinatura (RN-DOC-02) -->
      <section
        v-if="doc.situacao === 'NAO_ASSINADO' || doc.situacao === 'DESATUALIZADO'"
        class="superficie flex flex-col gap-4 p-5"
      >
        <p v-if="!doc.aberto" class="text-sm text-alerta">{{ td.leiaAntesDeAssinar }}</p>
        <CaixaSelecao v-model="aceite" :rotulo="td.aceiteTexto" :desabilitado="!doc.aberto" />
        <div>
          <BotaoBase :icone="FileSignature" :disabled="!podeAssinar" :carregando="assinando" @click="assinar">
            {{ assinando ? td.assinando : td.assinar }}
          </BotaoBase>
        </div>
      </section>

      <!-- Comprovante de assinatura -->
      <section v-if="doc.codigo_verificacao || comprovante" class="superficie border-sucesso/30 bg-sucesso-suave/40 p-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex items-start gap-3">
            <ShieldCheck class="mt-0.5 h-5 w-5 text-sucesso" aria-hidden="true" />
            <div>
              <h2 class="text-base font-semibold text-texto">{{ td.comprovante }}</h2>
              <p class="mt-1 text-sm text-texto-secundario">
                {{ td.codigoVerificacao }}:
                <strong class="font-mono text-texto">{{ comprovante?.codigo_verificacao ?? doc.codigo_verificacao }}</strong>
              </p>
              <p v-if="doc.assinada_em" class="numeros mt-0.5 text-xs text-texto-apagado">
                Assinado em {{ formatarDataHora(doc.assinada_em) }}
              </p>
            </div>
          </div>
          <BotaoBase
            variacao="secundario"
            :icone="Download"
            @click="baixarComprovante(comprovante?.codigo_verificacao ?? doc.codigo_verificacao ?? '')"
          >
            {{ td.baixarComprovante }}
          </BotaoBase>
        </div>
      </section>
    </div>
  </LayoutModulo>
</template>
