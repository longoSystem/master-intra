<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import {
  CriterioSignatario,
  CriterioVisibilidade,
  FormatoDocumento,
  type AnexoDto,
  type DocumentoDetalheDto,
  type SignatarioEntrada,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarOpcoesCriterio, type OpcaoCriterio } from '@/servicos/comuns';
import { atualizarDocumento, criarDocumento, criarNovaVersaoDocumento } from '@/servicos/documentos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  documento?: DocumentoDetalheDto | null;
  modoNovaVersao?: boolean;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [doc: DocumentoDetalheDto];
}>();

const t = useMensagens();
const td = t.documentos;
const toast = useToastStore();

const titulo = ref('');
const descricao = ref('');
const avisoObrigatorio = ref(false);
const prazoDias = ref<number | null>(null);
const formato = ref<FormatoDocumento>(FormatoDocumento.TEXTO);
const corpoHtml = ref('');
const anexosPdf = ref<AnexoDto[]>([]);
const signatarios = ref<SignatarioEntrada[]>([{ criterio: CriterioSignatario.TODOS }]);

const novoCriterio = ref<CriterioSignatario>(CriterioSignatario.DEPARTAMENTO);
const opcoesCriterio = ref<OpcaoCriterio[]>([]);
const criterioId = ref('');
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const opcoesFormato = [
  { valor: FormatoDocumento.TEXTO, rotulo: 'Texto rico (HTML)' },
  { valor: FormatoDocumento.PDF, rotulo: 'Arquivo PDF' },
];

const opcoesTipoSignatario = [
  { valor: CriterioSignatario.TODOS, rotulo: 'Todos os colaboradores' },
  { valor: CriterioSignatario.DEPARTAMENTO, rotulo: 'Departamento' },
  { valor: CriterioSignatario.CARGO, rotulo: 'Cargo' },
];

const tituloModal = computed(() => {
  if (props.modoNovaVersao) return td.novaVersao;
  return props.documento ? t.comum.editar : td.novoDocumento;
});

watch(novoCriterio, async (c) => {
  criterioId.value = '';
  opcoesCriterio.value = [];
  if (c === CriterioSignatario.DEPARTAMENTO) {
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.DEPARTAMENTO);
  } else if (c === CriterioSignatario.CARGO) {
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.CARGO);
  }
});

watch(
  () => props.aberto,
  async (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.DEPARTAMENTO);
    if (props.documento) {
      titulo.value = props.documento.titulo;
      descricao.value = props.documento.descricao ?? '';
      avisoObrigatorio.value = props.documento.aviso_obrigatorio;
      prazoDias.value = props.documento.prazo_dias ?? null;
      formato.value = props.documento.versao.formato;
      corpoHtml.value = props.documento.corpo_html ?? '';
      anexosPdf.value = [];
      signatarios.value = props.documento.signatarios.map((s) => {
        if (s.criterio === CriterioSignatario.DEPARTAMENTO && s.departamento_id) {
          return { criterio: CriterioSignatario.DEPARTAMENTO, departamento_id: s.departamento_id };
        }
        if (s.criterio === CriterioSignatario.CARGO && s.cargo_id) {
          return { criterio: CriterioSignatario.CARGO, cargo_id: s.cargo_id };
        }
        return { criterio: CriterioSignatario.TODOS };
      });
    } else {
      titulo.value = '';
      descricao.value = '';
      avisoObrigatorio.value = false;
      prazoDias.value = null;
      formato.value = FormatoDocumento.TEXTO;
      corpoHtml.value = '';
      anexosPdf.value = [];
      signatarios.value = [{ criterio: CriterioSignatario.TODOS }];
    }
  },
);

function adicionarSignatario(): void {
  if (novoCriterio.value === CriterioSignatario.TODOS) {
    if (!signatarios.value.some((s) => s.criterio === CriterioSignatario.TODOS)) {
      signatarios.value = [...signatarios.value, { criterio: CriterioSignatario.TODOS }];
    }
    return;
  }
  const id = Number(criterioId.value);
  if (!id) return;
  if (novoCriterio.value === CriterioSignatario.DEPARTAMENTO) {
    signatarios.value = [...signatarios.value, { criterio: CriterioSignatario.DEPARTAMENTO, departamento_id: id }];
  } else if (novoCriterio.value === CriterioSignatario.CARGO) {
    signatarios.value = [...signatarios.value, { criterio: CriterioSignatario.CARGO, cargo_id: id }];
  }
}

function removerSignatario(indice: number): void {
  signatarios.value = signatarios.value.filter((_, i) => i !== indice);
}

async function salvar(): Promise<void> {
  erroForm.value = null;
  salvando.value = true;
  try {
    let resultado: DocumentoDetalheDto;
    if (props.modoNovaVersao && props.documento) {
      const versao =
        formato.value === FormatoDocumento.TEXTO
          ? { formato: FormatoDocumento.TEXTO, corpo_html: corpoHtml.value }
          : { formato: FormatoDocumento.PDF, anexo_id: anexosPdf.value[0]?.id ?? 0 };
      resultado = await criarNovaVersaoDocumento(props.documento.id, versao);
    } else if (props.documento) {
      resultado = await atualizarDocumento(props.documento.id, {
        titulo: titulo.value.trim(),
        descricao: descricao.value.trim() || null,
        categoria_id: props.documento.categoria?.id ?? null,
        aviso_obrigatorio: avisoObrigatorio.value,
        prazo_dias: prazoDias.value,
        signatarios: signatarios.value,
      });
    } else {
      const versao =
        formato.value === FormatoDocumento.TEXTO
          ? { formato: FormatoDocumento.TEXTO, corpo_html: corpoHtml.value }
          : { formato: FormatoDocumento.PDF, anexo_id: anexosPdf.value[0]?.id ?? 0 };
      resultado = await criarDocumento({
        titulo: titulo.value.trim(),
        descricao: descricao.value.trim() || null,
        categoria_id: null,
        aviso_obrigatorio: avisoObrigatorio.value,
        prazo_dias: prazoDias.value,
        signatarios: signatarios.value,
        versao,
      });
    }
    toast.sucesso(t.comum.salvo);
    emit('salvo', resultado);
    emit('update:aberto', false);
  } catch (e) {
    erroForm.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tituloModal" largura="lg" @update:aberto="emit('update:aberto', $event)">
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <template v-if="!modoNovaVersao">
        <CampoTexto v-model="titulo" rotulo="Título" obrigatorio :maximo="200" />
        <CampoAreaTexto v-model="descricao" rotulo="Descrição" :linhas="2" :maximo="1000" />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CampoNumero v-model="prazoDias" rotulo="Prazo para assinatura (dias)" :minimo="1" :maximo="365" />
          <div class="flex items-end pb-2">
            <CaixaSelecao v-model="avisoObrigatorio" rotulo="Exibir como aviso obrigatório" />
          </div>
        </div>

        <div class="rounded-xl border border-borda bg-canvas p-3">
          <p class="mb-2 text-sm font-medium text-texto">Signatários</p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <CampoSelecao v-model="novoCriterio" rotulo="Critério" :opcoes="opcoesTipoSignatario" />
            <CampoSelecao
              v-if="novoCriterio !== 'TODOS'"
              v-model="criterioId"
              rotulo="Selecionar"
              :opcoes="opcoesCriterio.map((o) => ({ valor: String(o.id), rotulo: o.nome }))"
            />
            <div class="flex items-end">
              <BotaoBase variacao="secundario" :icone="Plus" class="w-full" @click="adicionarSignatario">
                {{ t.comum.adicionar }}
              </BotaoBase>
            </div>
          </div>
          <ul class="mt-3 flex flex-wrap gap-2">
            <li
              v-for="(s, idx) in signatarios"
              :key="idx"
              class="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-superficie px-2.5 py-1 text-xs text-texto"
            >
              <span>{{ s.criterio }}</span>
              <span v-if="'departamento_id' in s" class="numeros">#{{ s.departamento_id }}</span>
              <span v-if="'cargo_id' in s" class="numeros">#{{ s.cargo_id }}</span>
              <button type="button" class="text-texto-apagado hover:text-perigo" @click="removerSignatario(idx)">
                <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>
      </template>

      <template v-if="!documento || modoNovaVersao">
        <CampoSelecao v-model="formato" rotulo="Formato do documento" :opcoes="opcoesFormato" />
        <div v-if="formato === 'TEXTO'">
          <label class="mb-1.5 block text-sm font-medium text-texto">Conteúdo do documento</label>
          <EditorRico v-model="corpoHtml" />
        </div>
        <UploadAnexos v-else v-model="anexosPdf" rotulo="Arquivo PDF" aceitar="application/pdf" :maximo="1" />
      </template>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
