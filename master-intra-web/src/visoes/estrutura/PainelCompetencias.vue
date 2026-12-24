<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { criarCompetenciaEntradaSchema, type CompetenciaDto } from '@master-intra/contratos';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { mapaErros, textoOuNulo, useCadastroEstrutura } from '@/composables/useCadastroEstrutura';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarEstrutura, criarEstrutura } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';
import BarraFiltrosEstrutura from '@/visoes/estrutura/BarraFiltrosEstrutura.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';

/** RF-EST-04: catálogo de competências. */
const t = useMensagens();
const tc = t.estrutura.comum;
const tco = t.estrutura.competencias;
const toast = useToastStore();
const c = useCadastroEstrutura('competencias');

const aberto = ref(false);
const editando = ref<CompetenciaDto | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});
const nome = ref('');
const descricao = ref('');

const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'nome', rotulo: tc.nome },
  { chave: 'ativo', rotulo: tc.situacao },
  ...(c.podeGerenciar.value ? [{ chave: 'acoes', rotulo: tc.acoes, classe: 'text-right' }] : []),
]);

function abrir(item: CompetenciaDto | null): void {
  editando.value = item;
  nome.value = item?.nome ?? '';
  descricao.value = item?.descricao ?? '';
  erros.value = {};
  aberto.value = true;
}

async function salvar(): Promise<void> {
  const r = criarCompetenciaEntradaSchema.safeParse({ nome: nome.value, descricao: textoOuNulo(descricao.value) });
  if (!r.success) {
    erros.value = mapaErros(r.error.issues, t.comum.campoObrigatorio);
    return;
  }
  salvando.value = true;
  try {
    if (editando.value) await atualizarEstrutura('competencias', editando.value.id, r.data);
    else await criarEstrutura('competencias', r.data);
    toast.sucesso(tc.salvo);
    aberto.value = false;
    await c.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(c.carregar);
</script>

<template>
  <TabelaDados
    :itens="c.itens.value"
    :colunas="colunas"
    :legenda="t.estrutura.abas.competencias"
    :paginacao="c.paginacao.value"
    :carregando="c.carregando.value"
    :erro="c.erro.value"
    :texto-vazio="tc.vazio"
    @pagina="c.irPara"
    @tentar="c.carregar"
  >
    <template #ferramentas>
      <BarraFiltrosEstrutura v-model:busca="c.busca.value" v-model:incluir-inativos="c.incluirInativos.value" :rotulo-novo="tco.nova" :pode-gerenciar="c.podeGerenciar.value" @novo="abrir(null)" />
    </template>
    <template #celula-nome="{ item }">
      <span class="font-medium text-texto">{{ item.nome }}</span>
      <span v-if="item.descricao" class="block text-xs text-texto-apagado">{{ item.descricao }}</span>
    </template>
    <template #celula-ativo="{ item }"><SituacaoEstrutura :ativo="item.ativo" /></template>
    <template #celula-acoes="{ item }">
      <div class="flex justify-end"><MenuAcoes :rotulo="tc.acoesDe(item.nome)" :acoes="c.acoes(item, () => abrir(item))" /></div>
    </template>
  </TabelaDados>

  <ModalBase :aberto="aberto" :titulo="editando ? tco.editar : tco.nova" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4">
      <CampoTexto v-model="nome" :rotulo="tc.nome" obrigatorio :maxlength="150" :erro="erros['nome']" />
      <CampoAreaTexto v-model="descricao" :rotulo="tc.descricao" :maxlength="5000" :linhas="4" :erro="erros['descricao']" />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>

  <ConfirmacaoExclusao
    :aberto="c.excluindo.value !== null"
    :titulo="c.excluindo.value ? tc.excluirTitulo(c.excluindo.value.nome) : ''"
    :texto="tc.excluirTexto"
    :carregando="c.processando.value"
    @fechar="c.excluindo.value = null"
    @confirmar="c.confirmarExclusao"
  />
</template>
