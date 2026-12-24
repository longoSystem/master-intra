<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CircleCheck, CircleSlash, Plus } from 'lucide-vue-next';
import {
  BaseLegalLgpd,
  salvarOperacaoTratamentoEntradaSchema,
  type ModuloCodigo,
  type OperacaoTratamentoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarOperacoes, salvarOperacao } from '@/servicos/lgpd';
import { useToastStore } from '@/stores/toast';
import { ROTULO_MODULO } from '@/utils/modulos';

type BaseLegal = (typeof BaseLegalLgpd)[keyof typeof BaseLegalLgpd];

/** RF-LGP-05: registro das operações de tratamento (ROPA). */
const props = defineProps<{ podeGerenciar: boolean }>();
const t = useMensagens();
const toast = useToastStore();
const to = t.lgpd.operacoes;

const itens = ref<OperacaoTratamentoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const editando = ref<OperacaoTratamentoDto | null>(null);
const aberto = ref(false);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

const modulo = ref<ModuloCodigo | 'GERAL' | null>('GERAL');
const tratamento = ref('');
const finalidade = ref('');
const baseLegal = ref<BaseLegal | null>(null);
const dadosTratados = ref('');
const retencao = ref('');
const ativo = ref(true);

const opcoesModulo = computed(() => [
  { valor: 'GERAL' as const, rotulo: to.geral },
  ...(Object.entries(ROTULO_MODULO) as [ModuloCodigo, string][]).map(([valor, rotulo]) => ({ valor, rotulo })),
]);
const opcoesBase = Object.values(BaseLegalLgpd).map((v) => ({ valor: v, rotulo: t.lgpd.basesLegais[v] }));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'tratamento', rotulo: to.campos.tratamento },
  { chave: 'modulo', rotulo: to.campos.modulo },
  { chave: 'base_legal', rotulo: to.campos.base_legal },
  { chave: 'retencao', rotulo: to.campos.retencao },
  { chave: 'ativo', rotulo: t.lgpd.colunas.status },
  ...(props.podeGerenciar ? [{ chave: 'acoes', rotulo: t.lgpd.colunas.acoes, classe: 'text-right' }] : []),
]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    itens.value = await listarOperacoes();
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function abrir(op: OperacaoTratamentoDto | null): void {
  editando.value = op;
  modulo.value = op?.modulo ?? 'GERAL';
  tratamento.value = op?.tratamento ?? '';
  finalidade.value = op?.finalidade ?? '';
  baseLegal.value = op?.base_legal ?? null;
  dadosTratados.value = op?.dados_tratados ?? '';
  retencao.value = op?.retencao ?? '';
  ativo.value = op?.ativo ?? true;
  erros.value = {};
  aberto.value = true;
}

async function salvar(): Promise<void> {
  const r = salvarOperacaoTratamentoEntradaSchema.safeParse({
    modulo: modulo.value === 'GERAL' ? null : modulo.value,
    tratamento: tratamento.value,
    finalidade: finalidade.value,
    base_legal: baseLegal.value,
    dados_tratados: dadosTratados.value,
    retencao: retencao.value,
    ativo: ativo.value,
  });
  if (!r.success) {
    erros.value = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), t.comum.campoObrigatorio]));
    return;
  }
  salvando.value = true;
  try {
    await salvarOperacao(editando.value?.id ?? null, r.data);
    toast.sucesso(to.salva);
    aberto.value = false;
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <TabelaDados :itens="itens" :colunas="colunas" :legenda="t.lgpd.abas.operacoes" :paginacao="null" :carregando="carregando" :erro="erro" :texto-vazio="to.vazio" @tentar="carregar">
    <template v-if="podeGerenciar" #ferramentas>
      <BotaoBase tamanho="sm" :icone="Plus" @click="abrir(null)">{{ to.nova }}</BotaoBase>
    </template>
    <template #celula-tratamento="{ item }">
      <span class="font-medium text-texto">{{ item.tratamento }}</span>
      <span class="block text-xs text-texto-apagado">{{ item.finalidade }}</span>
    </template>
    <template #celula-modulo="{ item }">{{ item.modulo ? (ROTULO_MODULO[item.modulo] ?? item.modulo) : to.geral }}</template>
    <template #celula-base_legal="{ item }">{{ t.lgpd.basesLegais[item.base_legal] }}</template>
    <template #celula-ativo="{ item }">
      <EtiquetaStatus :texto="item.ativo ? to.ativa : to.inativa" :tom="item.ativo ? 'sucesso' : 'neutro'" :icone="item.ativo ? CircleCheck : CircleSlash" />
    </template>
    <template #celula-acoes="{ item }">
      <BotaoBase variante="secundario" tamanho="sm" @click="abrir(item)">{{ to.editar }}</BotaoBase>
    </template>
  </TabelaDados>

  <ModalBase :aberto="aberto" :titulo="editando ? to.editar : to.nova" largura="lg" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4 sm:grid-cols-2">
      <CampoTexto v-model="tratamento" class="sm:col-span-2" :rotulo="to.campos.tratamento" obrigatorio :maxlength="150" :erro="erros['tratamento']" />
      <CampoSelecao v-model="modulo" :opcoes="opcoesModulo" :rotulo="to.campos.modulo" />
      <CampoSelecao v-model="baseLegal" :opcoes="opcoesBase" :rotulo="to.campos.base_legal" obrigatorio :erro="erros['base_legal']" />
      <CampoAreaTexto v-model="finalidade" class="sm:col-span-2" :rotulo="to.campos.finalidade" obrigatorio :maxlength="500" :linhas="3" :erro="erros['finalidade']" />
      <CampoAreaTexto v-model="dadosTratados" class="sm:col-span-2" :rotulo="to.campos.dados_tratados" obrigatorio :maxlength="500" :linhas="3" :erro="erros['dados_tratados']" />
      <CampoTexto v-model="retencao" :rotulo="to.campos.retencao" obrigatorio :maxlength="150" :erro="erros['retencao']" />
      <div class="flex items-end pb-2"><CaixaSelecao v-model="ativo" :rotulo="to.campos.ativo" /></div>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
