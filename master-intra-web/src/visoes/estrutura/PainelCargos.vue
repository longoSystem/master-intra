<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Award } from 'lucide-vue-next';
import { criarCargoEntradaSchema, type CargoDto } from '@master-intra/contratos';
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
import ModalCompetenciasCargo from '@/visoes/estrutura/ModalCompetenciasCargo.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';

/** RF-EST-03: cargos com atribuições, requisitos e competências esperadas. */
const t = useMensagens();
const tc = t.estrutura.comum;
const tg = t.estrutura.cargos;
const toast = useToastStore();
const c = useCadastroEstrutura('cargos');

const aberto = ref(false);
const editando = ref<CargoDto | null>(null);
const competenciasDe = ref<CargoDto | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});
const f = ref({ nome: '', nivel: '', descricao: '', responsabilidades: '', requisitos: '' });

const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'nome', rotulo: tg.campos.nome },
  { chave: 'nivel', rotulo: tg.campos.nivel },
  { chave: 'ativo', rotulo: tc.situacao },
  ...(c.podeGerenciar.value ? [{ chave: 'acoes', rotulo: tc.acoes, classe: 'text-right' }] : []),
]);

function abrir(item: CargoDto | null): void {
  editando.value = item;
  f.value = {
    nome: item?.nome ?? '',
    nivel: item?.nivel ?? '',
    descricao: item?.descricao ?? '',
    responsabilidades: item?.responsabilidades ?? '',
    requisitos: item?.requisitos ?? '',
  };
  erros.value = {};
  aberto.value = true;
}

async function salvar(): Promise<void> {
  const v = f.value;
  const r = criarCargoEntradaSchema.safeParse({
    nome: v.nome,
    nivel: textoOuNulo(v.nivel),
    descricao: textoOuNulo(v.descricao),
    responsabilidades: textoOuNulo(v.responsabilidades),
    requisitos: textoOuNulo(v.requisitos),
  });
  if (!r.success) {
    erros.value = mapaErros(r.error.issues, t.comum.campoObrigatorio);
    return;
  }
  salvando.value = true;
  try {
    if (editando.value) await atualizarEstrutura('cargos', editando.value.id, r.data);
    else await criarEstrutura('cargos', r.data);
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
    :legenda="t.estrutura.abas.cargos"
    :paginacao="c.paginacao.value"
    :carregando="c.carregando.value"
    :erro="c.erro.value"
    :texto-vazio="tc.vazio"
    @pagina="c.irPara"
    @tentar="c.carregar"
  >
    <template #ferramentas>
      <BarraFiltrosEstrutura v-model:busca="c.busca.value" v-model:incluir-inativos="c.incluirInativos.value" :rotulo-novo="tg.novo" :pode-gerenciar="c.podeGerenciar.value" @novo="abrir(null)" />
    </template>
    <template #celula-nome="{ item }">
      <span class="font-medium text-texto">{{ item.nome }}</span>
      <span v-if="item.descricao" class="line-clamp-1 block text-xs text-texto-apagado">{{ item.descricao }}</span>
    </template>
    <template #celula-nivel="{ item }">{{ item.nivel ?? '–' }}</template>
    <template #celula-ativo="{ item }"><SituacaoEstrutura :ativo="item.ativo" /></template>
    <template #celula-acoes="{ item }">
      <div class="flex justify-end">
        <MenuAcoes
          :rotulo="tc.acoesDe(item.nome)"
          :acoes="c.acoes(item, () => abrir(item), [{ rotulo: tg.competencias, icone: Award, executar: () => { competenciasDe = item; } }])"
        />
      </div>
    </template>
  </TabelaDados>

  <ModalBase :aberto="aberto" :titulo="editando ? tg.editar : tg.novo" largura="lg" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4 sm:grid-cols-3">
      <CampoTexto v-model="f.nome" class="sm:col-span-2" :rotulo="tg.campos.nome" obrigatorio :maxlength="150" :erro="erros['nome']" />
      <CampoTexto v-model="f.nivel" :rotulo="tg.campos.nivel" :maxlength="60" :erro="erros['nivel']" />
      <CampoAreaTexto v-model="f.descricao" class="sm:col-span-3" :rotulo="tg.campos.descricao" :maxlength="5000" :linhas="3" :erro="erros['descricao']" />
      <CampoAreaTexto v-model="f.responsabilidades" class="sm:col-span-3" :rotulo="tg.campos.responsabilidades" :maxlength="5000" :linhas="3" :erro="erros['responsabilidades']" />
      <CampoAreaTexto v-model="f.requisitos" class="sm:col-span-3" :rotulo="tg.campos.requisitos" :maxlength="5000" :linhas="3" :erro="erros['requisitos']" />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>

  <ModalCompetenciasCargo :cargo="competenciasDe" @fechar="competenciasDe = null" />

  <ConfirmacaoExclusao
    :aberto="c.excluindo.value !== null"
    :titulo="c.excluindo.value ? tc.excluirTitulo(c.excluindo.value.nome) : ''"
    :texto="tc.excluirTexto"
    :carregando="c.processando.value"
    @fechar="c.excluindo.value = null"
    @confirmar="c.confirmarExclusao"
  />
</template>
