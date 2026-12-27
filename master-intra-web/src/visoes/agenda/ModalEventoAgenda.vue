<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { FrequenciaRecorrencia, type CompromissoDetalheDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { salvarCompromisso } from '@/servicos/agenda';
import { extrairErro } from '@/servicos/erros';
import { listarColaboradores } from '@/servicos/contatos';

const props = withDefaults(
  defineProps<{ aberto: boolean; eventoEdicao?: CompromissoDetalheDto | null; dataInicial?: Date | null }>(),
  { eventoEdicao: null, dataInicial: null },
);
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const ta = t.agenda;

const titulo = ref('');
const local = ref('');
const descricaoHtml = ref('');
const diaInteiro = ref(false);
const inicioEm = ref<string | null>(new Date().toISOString());
const terminoEm = ref<string | null>(new Date(Date.now() + 3_600_000).toISOString());
const frequencia = ref<FrequenciaRecorrencia | null>(null);
const ocorrencias = ref<number | null>(5);
const lembreteMinutos = ref<number | null>(15);
const pessoaSelecionada = ref<PessoaEncontrada | null>(null);
const convidados = ref<PessoaEncontrada[]>([]);
const salvando = ref(false);
const erro = ref<string | null>(null);

const opcoesFrequencia = computed(() =>
  Object.values(FrequenciaRecorrencia).map((f) => ({ valor: f, rotulo: ta.frequencias[f] })),
);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    erro.value = null;
    pessoaSelecionada.value = null;
    if (props.eventoEdicao) {
      const ev = props.eventoEdicao;
      titulo.value = ev.titulo;
      local.value = ev.local ?? '';
      descricaoHtml.value = ev.descricao_html ?? '';
      diaInteiro.value = ev.dia_inteiro;
      inicioEm.value = ev.inicio_em;
      terminoEm.value = ev.termino_em;
      frequencia.value = ev.recorrencia?.frequencia ?? null;
      ocorrencias.value = ev.recorrencia?.ocorrencias ?? 5;
      lembreteMinutos.value = ev.lembrete_minutos;
      convidados.value = ev.convidados.map((c) => ({ id: c.usuario.id, nome: c.usuario.nome }));
    } else {
      const base = props.dataInicial ? new Date(props.dataInicial.getFullYear(), props.dataInicial.getMonth(), props.dataInicial.getDate(), 9, 0) : new Date();
      titulo.value = '';
      local.value = '';
      descricaoHtml.value = '';
      diaInteiro.value = false;
      inicioEm.value = base.toISOString();
      terminoEm.value = new Date(base.getTime() + 3_600_000).toISOString();
      frequencia.value = null;
      ocorrencias.value = 5;
      lembreteMinutos.value = 15;
      convidados.value = [];
    }
  },
);

watch(pessoaSelecionada, (p) => {
  if (!p) return;
  if (!convidados.value.some((c) => c.id === p.id)) {
    convidados.value = [...convidados.value, p];
  }
  pessoaSelecionada.value = null;
});

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const r = await listarColaboradores({ pagina: 1, escopo: 'TODOS', nome: termo });
  return r.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.cargo?.nome ?? null }));
}

function removerConvidado(id: number): void {
  convidados.value = convidados.value.filter((c) => c.id !== id);
}

async function enviar(): Promise<void> {
  erro.value = null;
  if (!inicioEm.value) {
    erro.value = t.validacao.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    await salvarCompromisso(props.eventoEdicao?.id ?? null, {
      titulo: titulo.value.trim(),
      local: local.value.trim() || null,
      descricao_html: descricaoHtml.value.trim() || null,
      inicio_em: inicioEm.value,
      termino_em: terminoEm.value ?? undefined,
      dia_inteiro: diaInteiro.value,
      recorrencia: frequencia.value
        ? { frequencia: frequencia.value, intervalo: 1, ocorrencias: ocorrencias.value ?? 5 }
        : null,
      lembrete_minutos: lembreteMinutos.value,
      convidados_ids: convidados.value.map((c) => c.id),
    });
    emit('salvo');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="eventoEdicao ? ta.editarEvento : ta.novoEvento" largura="lg" @fechar="emit('fechar')">
    <form id="form-evento-agenda" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="ta.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoData v-model="inicioEm" :rotulo="ta.campos.inicio" :com-hora="!diaInteiro" obrigatorio />
        <CampoData v-model="terminoEm" :rotulo="ta.campos.termino" :com-hora="!diaInteiro" />
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoTexto v-model="local" :rotulo="ta.campos.local" />
        <div class="flex items-end pb-2">
          <CaixaSelecao v-model="diaInteiro" :rotulo="ta.campos.diaInteiro" />
        </div>
      </div>
      <div class="grid gap-4 sm:grid-cols-3">
        <CampoSelecao v-model="frequencia" :rotulo="ta.campos.recorrencia" :opcoes="opcoesFrequencia" :vazio="ta.campos.semRecorrencia" />
        <CampoNumero v-if="frequencia" v-model="ocorrencias" :rotulo="ta.campos.ocorrencias" :minimo="1" :maximo="366" />
        <CampoNumero v-model="lembreteMinutos" :rotulo="ta.campos.lembrete" :minimo="0" :maximo="40320" />
      </div>
      <div>
        <BuscaPessoa v-model="pessoaSelecionada" :rotulo="ta.campos.convidados" :buscar="buscarColegas" :ignorar="convidados.map((c) => c.id)" />
        <ul v-if="convidados.length > 0" class="mt-2 flex flex-wrap gap-1.5">
          <li v-for="c in convidados" :key="c.id" class="inline-flex items-center gap-1 rounded-full border border-borda bg-canvas px-2.5 py-1 text-xs">
            <span>{{ c.nome }}</span>
            <button type="button" class="text-texto-apagado hover:text-perigo" :aria-label="t.comum.excluir" @click="removerConvidado(c.id)">×</button>
          </li>
        </ul>
      </div>
      <EditorRico v-model="descricaoHtml" :rotulo="ta.campos.descricao" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-evento-agenda" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
