<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Eye } from 'lucide-vue-next';
import {
  TipoAutomacaoPublicacao,
  VARIAVEIS_POR_TIPO,
  Visibilidade,
  type AutomacaoDto,
  type PreviaAutomacaoDto,
  type RegraVisibilidade,
  type VariavelModelo,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import {
  converterHoraParaMinutosDia,
  formatarMinutosParaHora,
  inserirVariavelModelo,
  validarVariaveisModelo,
} from '@/composables/useCampanhas';
import { useMensagens } from '@/composables/useMensagens';
import { atualizarAutomacao, criarAutomacao, preVisualizarAutomacao } from '@/servicos/campanhas';
import { extrairErro } from '@/servicos/erros';
import { listarUsuarios } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  automacao?: AutomacaoDto | null;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [item: AutomacaoDto];
}>();

const t = useMensagens();
const tc = t.campanhas;
const toast = useToastStore();

const tipo = ref<TipoAutomacaoPublicacao>(TipoAutomacaoPublicacao.BOAS_VINDAS);
const nome = ref('');
const horario = ref('09:00');
const marcosTexto = ref('');
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const modeloTitulo = ref('');
const modeloHtml = ref('');
const salvando = ref(false);
const erroForm = ref<string | null>(null);

const pessoaPrevia = ref<PessoaEncontrada | null>(null);
const previa = ref<PreviaAutomacaoDto | null>(null);
const carregandoPrevia = ref(false);

const opcoesTipo = Object.values(TipoAutomacaoPublicacao).map((v) => ({
  valor: v,
  rotulo: tc.tipos[v],
}));

const variaveisPermitidas = computed<readonly VariavelModelo[]>(() => VARIAVEIS_POR_TIPO[tipo.value]);

watch(
  () => props.aberto,
  (abriu) => {
    if (!abriu) return;
    erroForm.value = null;
    previa.value = null;
    if (props.automacao) {
      tipo.value = props.automacao.tipo;
      nome.value = props.automacao.nome;
      horario.value = formatarMinutosParaHora(props.automacao.horario_minutos);
      marcosTexto.value = props.automacao.marcos_anos.join(', ');
      regra.value = props.automacao.regra;
      modeloTitulo.value = props.automacao.modelo_titulo;
      modeloHtml.value = props.automacao.modelo_html;
    } else {
      tipo.value = TipoAutomacaoPublicacao.BOAS_VINDAS;
      nome.value = '';
      horario.value = '09:00';
      marcosTexto.value = '';
      regra.value = { visibilidade: Visibilidade.PUBLICO, criterios: [] };
      modeloTitulo.value = 'Boas-vindas, {{nome}}!';
      modeloHtml.value = '<p>Seja bem-vindo(a) ao time, {{nome}} ({{cargo}}).</p>';
    }
  },
);

function inserirVariavel(v: VariavelModelo): void {
  modeloHtml.value = inserirVariavelModelo(modeloHtml.value, v);
}

async function buscarColaboradores(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ pagina: 1, busca: termo });
  return res.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.email }));
}

async function gerarPrevia(): Promise<void> {
  if (!props.automacao) return;
  carregandoPrevia.value = true;
  try {
    previa.value = await preVisualizarAutomacao(props.automacao.id, {
      usuario_id: pessoaPrevia.value?.id,
    });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregandoPrevia.value = false;
  }
}

async function salvar(): Promise<void> {
  erroForm.value = null;
  const invalidas = validarVariaveisModelo(tipo.value, modeloTitulo.value, modeloHtml.value);
  if (invalidas.length > 0) {
    erroForm.value = `Variáveis inválidas para este tipo: ${invalidas.join(', ')}`;
    return;
  }
  const marcosAnos =
    tipo.value === TipoAutomacaoPublicacao.TEMPO_CASA
      ? marcosTexto.value
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 70)
      : [];

  salvando.value = true;
  try {
    const payload = {
      tipo: tipo.value,
      nome: nome.value.trim(),
      regra: regra.value,
      horario_minutos: converterHoraParaMinutosDia(horario.value),
      marcos_anos: marcosAnos,
      modelo_titulo: modeloTitulo.value.trim(),
      modelo_html: modeloHtml.value.trim(),
    };
    const item = props.automacao
      ? await atualizarAutomacao(props.automacao.id, payload)
      : await criarAutomacao(payload);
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
  <ModalBase :aberto="aberto" :titulo="automacao ? t.comum.editar : tc.novaAutomacao" largura="lg" @update:aberto="emit('update:aberto', $event)">
    <form class="flex flex-col gap-4" @submit.prevent="salvar">
      <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erroForm }}
      </p>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CampoSelecao v-model="tipo" rotulo="Tipo de automação" :opcoes="opcoesTipo" />
        <CampoTexto v-model="nome" rotulo="Nome" obrigatorio :maximo="150" />
        <div>
          <label for="hora-automacao" class="mb-1.5 block text-sm font-medium text-texto">{{ tc.horarioPublicacao }}</label>
          <input id="hora-automacao" v-model="horario" type="time" class="h-11 w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto" />
        </div>
      </div>

      <CampoTexto
        v-if="tipo === 'TEMPO_CASA'"
        v-model="marcosTexto"
        rotulo="Marcos de anos (opcional, ex.: 1, 5, 10)"
      />

      <SeletorVisibilidade v-model="regra" />

      <CampoTexto v-model="modeloTitulo" rotulo="Título do modelo" obrigatorio :maximo="200" />

      <div>
        <p class="mb-1.5 text-xs font-medium text-texto-secundario">{{ tc.variaveisDisponiveis }}</p>
        <div class="mb-2 flex flex-wrap gap-1.5">
          <button
            v-for="v in variaveisPermitidas"
            :key="v"
            type="button"
            class="rounded-md border border-borda bg-canvas px-2 py-1 font-mono text-xs text-primaria hover:border-primaria"
            @click="inserirVariavel(v)"
          >
            {{ `\{\{${v}\}\}` }}
          </button>
        </div>
        <EditorRico v-model="modeloHtml" />
      </div>

      <div v-if="automacao" class="rounded-xl border border-borda bg-canvas p-4">
        <p class="mb-2 text-sm font-semibold text-texto">{{ tc.preVisualizar }}</p>
        <div class="flex flex-wrap items-end gap-2">
          <BuscaPessoa v-model="pessoaPrevia" rotulo="Simular com colaborador" :buscar="buscarColaboradores" class="flex-1" />
          <BotaoBase variacao="secundario" :icone="Eye" :carregando="carregandoPrevia" @click="gerarPrevia">
            {{ tc.preVisualizar }}
          </BotaoBase>
        </div>
        <div v-if="previa" class="mt-3 rounded-lg border border-borda bg-superficie p-3 text-sm">
          <p class="font-semibold text-texto">{{ previa.titulo }}</p>
          <div class="prose prose-sm mt-1 text-texto-secundario" v-html="previa.texto" />
          <p v-if="!previa.publicaria && previa.motivo" class="mt-2 text-xs text-alerta">{{ previa.motivo }}</p>
        </div>
      </div>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
