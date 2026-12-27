<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { AutomacaoDto, CampanhaCalendarioDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { atualizarCampanhaCalendario, criarCampanhaCalendario } from '@/servicos/campanhas';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  automacoes: readonly AutomacaoDto[];
  campanha?: CampanhaCalendarioDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [item: CampanhaCalendarioDto];
}>();

const t = useMensagens();
const tc = t.campanhas;
const toast = useToastStore();

const nome = ref('');
const descricao = ref('');
const cor = ref('#4338CA');
const diaInicio = ref<number | null>(1);
const mesInicio = ref<number | null>(1);
const diaFim = ref<number | null>(1);
const mesFim = ref<number | null>(1);
const automacaoId = ref('');
const modeloTitulo = ref('');
const modeloHtml = ref('');
const ativa = ref(false);
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const opcoesAutomacao = computed(() => [
  { valor: '', rotulo: t.comum.nenhum },
  ...props.automacoes.filter((a) => a.tipo === 'CALENDARIO').map((a) => ({ valor: String(a.id), rotulo: a.nome })),
]);

watch(
  () => props.aberto,
  (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    if (props.campanha) {
      nome.value = props.campanha.nome;
      descricao.value = props.campanha.descricao ?? '';
      cor.value = props.campanha.cor;
      diaInicio.value = props.campanha.dia_inicio;
      mesInicio.value = props.campanha.mes_inicio;
      diaFim.value = props.campanha.dia_fim;
      mesFim.value = props.campanha.mes_fim;
      automacaoId.value = props.campanha.automacao_id ? String(props.campanha.automacao_id) : '';
      modeloTitulo.value = props.campanha.modelo_titulo ?? '';
      modeloHtml.value = props.campanha.modelo_html ?? '';
      ativa.value = props.campanha.ativa;
    } else {
      nome.value = '';
      descricao.value = '';
      cor.value = '#4338CA';
      diaInicio.value = 1;
      mesInicio.value = 1;
      diaFim.value = 1;
      mesFim.value = 1;
      automacaoId.value = '';
      modeloTitulo.value = '';
      modeloHtml.value = '';
      ativa.value = false;
    }
  },
);

async function salvar(): Promise<void> {
  erroForm.value = null;
  salvando.value = true;
  try {
    const payload = {
      nome: nome.value.trim(),
      descricao: descricao.value.trim() || null,
      cor: cor.value,
      dia_inicio: diaInicio.value ?? 1,
      mes_inicio: mesInicio.value ?? 1,
      dia_fim: diaFim.value ?? 1,
      mes_fim: mesFim.value ?? 1,
      automacao_id: automacaoId.value ? Number(automacaoId.value) : null,
      modelo_titulo: modeloTitulo.value.trim() || null,
      modelo_html: modeloHtml.value.trim() || null,
      ativa: ativa.value,
    };
    const item = props.campanha
      ? await atualizarCampanhaCalendario(props.campanha.id, payload)
      : await criarCampanhaCalendario(payload);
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
  <ModalBase :aberto="aberto" :titulo="campanha ? t.comum.editar : tc.novaCampanha" largura="lg" @update:aberto="emit('update:aberto', $event)">
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CampoTexto v-model="nome" rotulo="Nome da campanha" obrigatorio :maximo="150" class="sm:col-span-2" />
        <div>
          <label for="cor-campanha" class="mb-1.5 block text-sm font-medium text-texto">Cor</label>
          <input id="cor-campanha" v-model="cor" type="color" class="h-11 w-full cursor-pointer rounded-lg border border-borda bg-superficie p-1" />
        </div>
      </div>

      <CampoAreaTexto v-model="descricao" rotulo="Descrição" :linhas="2" :maximo="1000" />

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <CampoNumero v-model="diaInicio" rotulo="Dia início" :minimo="1" :maximo="31" />
        <CampoNumero v-model="mesInicio" rotulo="Mês início" :minimo="1" :maximo="12" />
        <CampoNumero v-model="diaFim" rotulo="Dia fim" :minimo="1" :maximo="31" />
        <CampoNumero v-model="mesFim" rotulo="Mês fim" :minimo="1" :maximo="12" />
      </div>

      <CampoSelecao v-model="automacaoId" rotulo="Automação vinculada (CALENDARIO)" :opcoes="opcoesAutomacao" />
      <CaixaSelecao v-model="ativa" rotulo="Campanha ativa" />

      <CampoTexto v-model="modeloTitulo" rotulo="Título personalizado (opcional)" :maximo="200" />
      <div>
        <label class="mb-1.5 block text-sm font-medium text-texto">Conteúdo personalizado (opcional)</label>
        <EditorRico v-model="modeloHtml" />
      </div>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
