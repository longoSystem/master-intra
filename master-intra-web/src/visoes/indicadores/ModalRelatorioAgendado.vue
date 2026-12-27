<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  FormatoRelatorio,
  FrequenciaRecorrencia,
  TipoIndicador,
  type RelatorioAgendadoDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarRelatorioAgendado, criarRelatorioAgendado } from '@/servicos/indicadores';
import { listarUsuarios } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  relatorio?: RelatorioAgendadoDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [item: RelatorioAgendadoDto];
}>();

const t = useMensagens();
const ti = t.indicadores;
const toast = useToastStore();

const nome = ref('');
const tipo = ref<TipoIndicador>(TipoIndicador.ACESSOS);
const formato = ref<FormatoRelatorio>(FormatoRelatorio.PDF);
const frequencia = ref<FrequenciaRecorrencia>(FrequenciaRecorrencia.SEMANAL);
const ativo = ref(true);
const proximoEnvio = ref('');
const destinatarios = ref<PessoaEncontrada[]>([]);
const pessoaSelecionada = ref<PessoaEncontrada | null>(null);
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const opcoesTipo = Object.values(TipoIndicador).map((v) => ({ valor: v, rotulo: ti.tipos[v] }));
const opcoesFormato = [
  { valor: FormatoRelatorio.PDF, rotulo: 'PDF' },
  { valor: FormatoRelatorio.XLSX, rotulo: 'Excel (XLSX)' },
];
const opcoesFrequencia = [
  { valor: FrequenciaRecorrencia.DIARIA, rotulo: 'Diária' },
  { valor: FrequenciaRecorrencia.SEMANAL, rotulo: 'Semanal' },
  { valor: FrequenciaRecorrencia.MENSAL, rotulo: 'Mensal' },
  { valor: FrequenciaRecorrencia.ANUAL, rotulo: 'Anual' },
];

const idsIgnorados = computed(() => destinatarios.value.map((d) => d.id));

watch(pessoaSelecionada, (p) => {
  if (!p) return;
  if (!destinatarios.value.some((d) => d.id === p.id)) {
    destinatarios.value = [...destinatarios.value, p];
  }
  pessoaSelecionada.value = null;
});

watch(
  () => props.aberto,
  (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    if (props.relatorio) {
      nome.value = props.relatorio.nome;
      tipo.value = props.relatorio.tipo;
      formato.value = props.relatorio.formato;
      frequencia.value = props.relatorio.frequencia;
      ativo.value = props.relatorio.ativo;
      proximoEnvio.value = props.relatorio.proximo_envio_em.slice(0, 16);
      destinatarios.value = props.relatorio.destinatarios.map((d) => ({ id: d.id, nome: d.nome }));
    } else {
      nome.value = '';
      tipo.value = TipoIndicador.ACESSOS;
      formato.value = FormatoRelatorio.PDF;
      frequencia.value = FrequenciaRecorrencia.SEMANAL;
      ativo.value = true;
      proximoEnvio.value = new Date(Date.now() + 86_400_000).toISOString().slice(0, 16);
      destinatarios.value = [];
    }
  },
);

async function buscarColaboradores(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ pagina: 1, busca: termo });
  return res.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.email }));
}

async function salvar(): Promise<void> {
  erroForm.value = null;
  if (!nome.value.trim() || destinatarios.value.length === 0 || !proximoEnvio.value) {
    erroForm.value = 'Preencha o nome, a data do próximo envio e ao menos um destinatário.';
    return;
  }
  salvando.value = true;
  try {
    const payload = {
      nome: nome.value.trim(),
      tipo: tipo.value,
      filtros: {},
      formato: formato.value,
      frequencia: frequencia.value,
      ativo: ativo.value,
      proximo_envio_em: new Date(proximoEnvio.value).toISOString(),
      destinatarios_ids: destinatarios.value.map((d) => d.id),
    };
    const item = props.relatorio
      ? await atualizarRelatorioAgendado(props.relatorio.id, payload)
      : await criarRelatorioAgendado(payload);
    toast.sucesso(t.comum.salvo);
    emit('salvo', item);
    emit('update:aberto', false);
  } catch (e) {
    erroForm.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="relatorio ? t.comum.editar : ti.novoRelatorio" largura="md" @update:aberto="emit('update:aberto', $event)">
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <CampoTexto v-model="nome" rotulo="Nome do relatório" obrigatorio :maximo="150" />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CampoSelecao v-model="tipo" rotulo="Indicador" :opcoes="opcoesTipo" />
        <CampoSelecao v-model="formato" rotulo="Formato" :opcoes="opcoesFormato" />
        <CampoSelecao v-model="frequencia" rotulo="Frequência" :opcoes="opcoesFrequencia" />
      </div>

      <div>
        <label for="proximo-envio" class="mb-1.5 block text-sm font-medium text-texto">Próximo envio</label>
        <input id="proximo-envio" v-model="proximoEnvio" type="datetime-local" required class="h-11 w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto" />
      </div>

      <CaixaSelecao v-model="ativo" rotulo="Envio ativo" />

      <div>
        <BuscaPessoa v-model="pessoaSelecionada" rotulo="Destinatários" :buscar="buscarColaboradores" :ignorar="idsIgnorados" />
        <ul v-if="destinatarios.length > 0" class="mt-2 flex flex-wrap gap-1.5">
          <li v-for="d in destinatarios" :key="d.id" class="inline-flex items-center gap-1 rounded-lg border border-borda bg-canvas px-2 py-1 text-xs">
            {{ d.nome }}
            <button type="button" class="text-texto-apagado hover:text-perigo" @click="destinatarios = destinatarios.filter((x) => x.id !== d.id)">×</button>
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
