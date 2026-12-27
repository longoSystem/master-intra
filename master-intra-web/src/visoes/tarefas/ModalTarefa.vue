<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  FrequenciaRecorrencia,
  PrioridadeTarefa,
  type AnexoDto,
  type AreaTarefaDto,
  type CriarTarefaEntrada,
  type TarefaDetalheDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { validarPrazoRecorrencia } from '@/composables/useTarefas';
import { extrairErro } from '@/servicos/erros';
import { listarUsuarios } from '@/servicos/usuarios';
import { criarTarefa, editarTarefa } from '@/servicos/tarefas';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  areas: readonly AreaTarefaDto[];
  areaPadraoId?: number | null;
  tarefa?: TarefaDetalheDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [tarefa: TarefaDetalheDto];
}>();

const t = useMensagens();
const toast = useToastStore();

const titulo = ref('');
const areaId = ref<string>('');
const responsavel = ref<PessoaEncontrada | null>(null);
const prioridade = ref<PrioridadeTarefa>(PrioridadeTarefa.MEDIA);
const estimativaHoras = ref<number | null>(null);
const entregaEm = ref('');
const etiquetasTexto = ref('');
const bloquearAnexos = ref(false);
const recorrente = ref(false);
const frequencia = ref<FrequenciaRecorrencia>(FrequenciaRecorrencia.SEMANAL);
const intervalo = ref<number | null>(1);
const descricaoHtml = ref('');
const anexos = ref<AnexoDto[]>([]);
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const opcoesArea = computed(() => [
  { valor: '', rotulo: t.comum.nenhum },
  ...props.areas.map((a) => ({ valor: String(a.id), rotulo: a.nome })),
]);

const opcoesPrioridade = computed(() =>
  Object.values(PrioridadeTarefa).map((p) => ({ valor: p, rotulo: t.tarefas.prioridades[p] })),
);

const opcoesFrequencia = [
  { valor: FrequenciaRecorrencia.DIARIA, rotulo: 'Diária' },
  { valor: FrequenciaRecorrencia.SEMANAL, rotulo: 'Semanal' },
  { valor: FrequenciaRecorrencia.MENSAL, rotulo: 'Mensal' },
  { valor: FrequenciaRecorrencia.ANUAL, rotulo: 'Anual' },
];

watch(
  () => props.aberto,
  (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    if (props.tarefa) {
      titulo.value = props.tarefa.titulo;
      areaId.value = props.tarefa.area ? String(props.tarefa.area.id) : '';
      responsavel.value = props.tarefa.responsavel
        ? { id: props.tarefa.responsavel.id, nome: props.tarefa.responsavel.nome }
        : null;
      prioridade.value = props.tarefa.prioridade;
      estimativaHoras.value =
        props.tarefa.estimativa_minutos !== null ? Math.round(props.tarefa.estimativa_minutos / 60) : null;
      entregaEm.value = props.tarefa.entrega_em ?? '';
      etiquetasTexto.value = props.tarefa.etiquetas.join(', ');
      bloquearAnexos.value = props.tarefa.bloquear_anexos;
      recorrente.value = props.tarefa.recorrencia !== null;
      frequencia.value = props.tarefa.recorrencia?.frequencia ?? FrequenciaRecorrencia.SEMANAL;
      intervalo.value = props.tarefa.recorrencia?.intervalo ?? 1;
      descricaoHtml.value = props.tarefa.descricao_html ?? '';
      anexos.value = [];
    } else {
      titulo.value = '';
      areaId.value = props.areaPadraoId ? String(props.areaPadraoId) : '';
      responsavel.value = null;
      prioridade.value = PrioridadeTarefa.MEDIA;
      estimativaHoras.value = null;
      entregaEm.value = '';
      etiquetasTexto.value = '';
      bloquearAnexos.value = false;
      recorrente.value = false;
      frequencia.value = FrequenciaRecorrencia.SEMANAL;
      intervalo.value = 1;
      descricaoHtml.value = '';
      anexos.value = [];
    }
  },
);

async function buscarColaboradores(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ pagina: 1, busca: termo });
  return res.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.email }));
}

async function salvar(): Promise<void> {
  erroForm.value = null;
  if (!titulo.value.trim()) {
    erroForm.value = t.comum.campoObrigatorio;
    return;
  }
  if (!validarPrazoRecorrencia(recorrente.value, entregaEm.value)) {
    erroForm.value = t.tarefas.recorrenteExigePrazo;
    return;
  }
  const horasNum = estimativaHoras.value;
  const estimativaMinutos = horasNum !== null && !Number.isNaN(horasNum) ? Math.max(0, Math.round(horasNum * 60)) : null;
  const etiquetas = etiquetasTexto.value
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)
    .slice(0, 20);

  const payloadBase = {
    titulo: titulo.value.trim(),
    descricao_html: descricaoHtml.value.trim() || null,
    area_id: areaId.value ? Number(areaId.value) : null,
    responsavel_id: responsavel.value?.id ?? null,
    prioridade: prioridade.value,
    estimativa_minutos: estimativaMinutos,
    entrega_em: entregaEm.value.trim() || null,
    etiquetas,
    bloquear_anexos: bloquearAnexos.value,
    recorrencia: recorrente.value
      ? {
          frequencia: frequencia.value,
          intervalo: Math.max(1, intervalo.value ?? 1),
          dias_semana: [],
          termino_em: null,
        }
      : null,
  };

  salvando.value = true;
  try {
    let resultado: TarefaDetalheDto;
    if (props.tarefa) {
      resultado = await editarTarefa(props.tarefa.id, payloadBase);
    } else {
      const entrada: CriarTarefaEntrada = {
        ...payloadBase,
        anexos_ids: anexos.value.map((a) => a.id),
      };
      resultado = await criarTarefa(entrada);
    }
    toast.sucesso(t.comum.salvo);
    emit('salvo', resultado);
    emit('update:aberto', false);
  } catch (erro) {
    erroForm.value = extrairErro(erro).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase
    :aberto="aberto"
    :titulo="tarefa ? t.comum.editar : t.tarefas.adicionar"
    largura="lg"
    @update:aberto="emit('update:aberto', $event)"
  >
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <CampoTexto v-model="titulo" rotulo="Título" obrigatorio :maximo="200" />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="areaId" rotulo="Área / Projeto" :opcoes="opcoesArea" />
        <BuscaPessoa v-model="responsavel" rotulo="Responsável" :buscar="buscarColaboradores" />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CampoSelecao v-model="prioridade" rotulo="Prioridade" :opcoes="opcoesPrioridade" />
        <CampoNumero v-model="estimativaHoras" rotulo="Estimativa (horas)" :minimo="0" />
        <CampoDataCivil v-model="entregaEm" rotulo="Data de entrega" />
      </div>

      <CampoTexto v-model="etiquetasTexto" rotulo="Etiquetas (separadas por vírgula)" />

      <div class="rounded-lg border border-borda bg-canvas p-3">
        <CaixaSelecao v-model="recorrente" :rotulo="t.tarefas.recorrencia" />
        <div v-if="recorrente" class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CampoSelecao v-model="frequencia" rotulo="Frequência" :opcoes="opcoesFrequencia" />
          <CampoNumero v-model="intervalo" rotulo="Intervalo" :minimo="1" />
        </div>
      </div>

      <CaixaSelecao v-model="bloquearAnexos" :rotulo="t.tarefas.bloquearAnexos" />

      <UploadAnexos v-if="!tarefa" v-model="anexos" :rotulo="t.tarefas.anexos" :maximo="10" />

      <div>
        <label class="mb-1.5 block text-sm font-medium text-texto">Descrição</label>
        <EditorRico v-model="descricaoHtml" />
      </div>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
