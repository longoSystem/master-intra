<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { StatusAreaTarefa, TipoAreaTarefa, type AreaTarefaDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarUsuarios } from '@/servicos/usuarios';
import { salvarAreaTarefa } from '@/servicos/tarefas';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  area?: AreaTarefaDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [area: AreaTarefaDto];
}>();

const t = useMensagens();
const toast = useToastStore();

const tipo = ref<TipoAreaTarefa>(TipoAreaTarefa.AREA);
const nome = ref('');
const descricao = ref('');
const responsavel = ref<PessoaEncontrada | null>(null);
const status = ref<StatusAreaTarefa>(StatusAreaTarefa.ATIVA);
const inicioEm = ref('');
const terminoEm = ref('');
const horasEstimadas = ref<number | null>(null);
const participantes = ref<PessoaEncontrada[]>([]);
const participanteSelecionado = ref<PessoaEncontrada | null>(null);
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const opcoesTipo = [
  { valor: TipoAreaTarefa.AREA, rotulo: 'Área' },
  { valor: TipoAreaTarefa.PROJETO, rotulo: 'Projeto' },
];
const opcoesStatus = [
  { valor: StatusAreaTarefa.ATIVA, rotulo: 'Ativa' },
  { valor: StatusAreaTarefa.PAUSADA, rotulo: 'Pausada' },
  { valor: StatusAreaTarefa.CONCLUIDA, rotulo: 'Concluída' },
  { valor: StatusAreaTarefa.ARQUIVADA, rotulo: 'Arquivada' },
];

const idsIgnorados = computed(() => participantes.value.map((p) => p.id));

watch(participanteSelecionado, (novo) => {
  if (!novo) return;
  if (!participantes.value.some((p) => p.id === novo.id)) {
    participantes.value = [...participantes.value, novo];
  }
  participanteSelecionado.value = null;
});

watch(
  () => props.aberto,
  (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    if (props.area) {
      tipo.value = props.area.tipo;
      nome.value = props.area.nome;
      descricao.value = props.area.descricao ?? '';
      responsavel.value = { id: props.area.responsavel.id, nome: props.area.responsavel.nome };
      status.value = props.area.status;
      inicioEm.value = props.area.inicio_em ?? '';
      terminoEm.value = props.area.termino_em ?? '';
      horasEstimadas.value = props.area.horas_estimadas ?? null;
      participantes.value = props.area.participantes.map((p) => ({ id: p.id, nome: p.nome }));
    } else {
      tipo.value = TipoAreaTarefa.AREA;
      nome.value = '';
      descricao.value = '';
      responsavel.value = null;
      status.value = StatusAreaTarefa.ATIVA;
      inicioEm.value = '';
      terminoEm.value = '';
      horasEstimadas.value = null;
      participantes.value = [];
    }
  },
);

async function buscarColaboradores(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ pagina: 1, busca: termo });
  return res.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.email }));
}

function removerParticipante(id: number): void {
  participantes.value = participantes.value.filter((p) => p.id !== id);
}

async function salvar(): Promise<void> {
  erroForm.value = null;
  if (!nome.value.trim() || !responsavel.value) {
    erroForm.value = t.comum.campoObrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const salvo = await salvarAreaTarefa(props.area?.id ?? null, {
      tipo: tipo.value,
      nome: nome.value.trim(),
      descricao: descricao.value.trim() || null,
      responsavel_id: responsavel.value.id,
      status: status.value,
      inicio_em: inicioEm.value.trim() || null,
      termino_em: terminoEm.value.trim() || null,
      horas_estimadas: horasEstimadas.value,
      participantes_ids: participantes.value.map((p) => p.id),
    });
    toast.sucesso(t.comum.salvo);
    emit('salvo', salvo);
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
    :titulo="area ? t.tarefas.editarArea : t.tarefas.novaArea"
    largura="md"
    @update:aberto="emit('update:aberto', $event)"
  >
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="tipo" rotulo="Tipo" :opcoes="opcoesTipo" />
        <CampoSelecao v-model="status" rotulo="Status" :opcoes="opcoesStatus" />
      </div>

      <CampoTexto v-model="nome" rotulo="Nome" obrigatorio :maximo="150" />
      <CampoAreaTexto v-model="descricao" rotulo="Descrição" :linhas="3" :maximo="2000" />
      <BuscaPessoa v-model="responsavel" rotulo="Responsável" obrigatorio :buscar="buscarColaboradores" />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CampoDataCivil v-model="inicioEm" rotulo="Data de início" />
        <CampoDataCivil v-model="terminoEm" rotulo="Data de término" />
        <CampoNumero v-model="horasEstimadas" rotulo="Horas estimadas" :minimo="0" />
      </div>

      <div>
        <BuscaPessoa
          v-model="participanteSelecionado"
          rotulo="Adicionar participante"
          :buscar="buscarColaboradores"
          :ignorar="idsIgnorados"
        />
        <ul v-if="participantes.length > 0" class="mt-2 flex flex-wrap gap-2">
          <li
            v-for="p in participantes"
            :key="p.id"
            class="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-canvas px-2.5 py-1 text-xs font-medium text-texto"
          >
            {{ p.nome }}
            <button type="button" class="text-texto-apagado hover:text-perigo" :aria-label="`Remover ${p.nome}`" @click="removerParticipante(p.id)">
              ×
            </button>
          </li>
        </ul>
      </div>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
