<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { TipoUnidade, criarUnidadeEntradaSchema, type UnidadeDto } from '@master-intra/contratos';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoMascara from '@/componentes/base/CampoMascara.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { mapaErros, textoOuNulo, useCadastroEstrutura } from '@/composables/useCadastroEstrutura';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarEstrutura, criarEstrutura, listarEstrutura } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';
import BarraFiltrosEstrutura from '@/visoes/estrutura/BarraFiltrosEstrutura.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';

type Tipo = (typeof TipoUnidade)[keyof typeof TipoUnidade];

/** RF-EST-01: unidades (matriz e filiais) com endereço e fuso. */
const t = useMensagens();
const tc = t.estrutura.comum;
const tu = t.estrutura.unidades;
const toast = useToastStore();
const c = useCadastroEstrutura('unidades');

const aberto = ref(false);
const editando = ref<UnidadeDto | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});
const matrizes = ref<{ valor: number; rotulo: string }[]>([]);
const f = ref({ tipo: null as Tipo | null, matriz_id: null as number | null, nome: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', fuso_horario: 'America/Sao_Paulo' });

const opcoesTipo = Object.values(TipoUnidade).map((v) => ({ valor: v, rotulo: tu.tipos[v] }));
const opcoesMatriz = computed(() => matrizes.value.filter((m) => m.valor !== editando.value?.id));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'nome', rotulo: tu.colunas.nome },
  { chave: 'tipo', rotulo: tu.colunas.tipo },
  { chave: 'cidade', rotulo: tu.colunas.cidade },
  { chave: 'ativo', rotulo: tu.colunas.situacao },
  ...(c.podeGerenciar.value ? [{ chave: 'acoes', rotulo: tu.colunas.acoes, classe: 'text-right' }] : []),
]);

async function abrir(u: UnidadeDto | null): Promise<void> {
  editando.value = u;
  f.value = {
    tipo: u?.tipo ?? null,
    matriz_id: u?.matriz_id ?? null,
    nome: u?.nome ?? '',
    cep: u?.cep ?? '',
    logradouro: u?.logradouro ?? '',
    numero: u?.numero ?? '',
    complemento: u?.complemento ?? '',
    bairro: u?.bairro ?? '',
    cidade: u?.cidade ?? '',
    uf: u?.uf ?? '',
    fuso_horario: u?.fuso_horario ?? 'America/Sao_Paulo',
  };
  erros.value = {};
  aberto.value = true;
  try {
    const r = await listarEstrutura('unidades', { pagina: 1, porPagina: 100 });
    matrizes.value = r.itens.filter((i) => i.tipo === 'MATRIZ').map((i) => ({ valor: i.id, rotulo: i.nome }));
  } catch {
    matrizes.value = [];
  }
}

async function salvar(): Promise<void> {
  const v = f.value;
  const r = criarUnidadeEntradaSchema.safeParse({
    tipo: v.tipo,
    matriz_id: v.tipo === 'FILIAL' ? v.matriz_id : null,
    nome: v.nome,
    logradouro: textoOuNulo(v.logradouro),
    numero: textoOuNulo(v.numero),
    complemento: textoOuNulo(v.complemento),
    bairro: textoOuNulo(v.bairro),
    cidade: textoOuNulo(v.cidade),
    uf: textoOuNulo(v.uf),
    cep: textoOuNulo(v.cep),
    fuso_horario: v.fuso_horario.trim(),
  });
  if (!r.success) {
    erros.value = mapaErros(r.error.issues, t.comum.campoObrigatorio);
    return;
  }
  salvando.value = true;
  try {
    if (editando.value) await atualizarEstrutura('unidades', editando.value.id, r.data);
    else await criarEstrutura('unidades', r.data);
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
    :legenda="t.estrutura.abas.unidades"
    :paginacao="c.paginacao.value"
    :carregando="c.carregando.value"
    :erro="c.erro.value"
    :texto-vazio="tc.vazio"
    @pagina="c.irPara"
    @tentar="c.carregar"
  >
    <template #ferramentas>
      <BarraFiltrosEstrutura v-model:busca="c.busca.value" v-model:incluir-inativos="c.incluirInativos.value" :rotulo-novo="tu.nova" :pode-gerenciar="c.podeGerenciar.value" @novo="abrir(null)" />
    </template>
    <template #celula-tipo="{ item }">{{ tu.tipos[item.tipo] }}</template>
    <template #celula-cidade="{ item }">{{ [item.cidade, item.uf].filter(Boolean).join(' / ') || '–' }}</template>
    <template #celula-ativo="{ item }"><SituacaoEstrutura :ativo="item.ativo" /></template>
    <template #celula-acoes="{ item }">
      <div class="flex justify-end"><MenuAcoes :rotulo="tc.acoesDe(item.nome)" :acoes="c.acoes(item, () => abrir(item))" /></div>
    </template>
  </TabelaDados>

  <ModalBase :aberto="aberto" :titulo="editando ? tu.editar : tu.nova" largura="lg" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4 sm:grid-cols-6">
      <CampoSelecao v-model="f.tipo" class="sm:col-span-2" :opcoes="opcoesTipo" :rotulo="tu.campos.tipo" obrigatorio :erro="erros['tipo']" />
      <CampoSelecao v-if="f.tipo === 'FILIAL'" v-model="f.matriz_id" class="sm:col-span-4" :opcoes="opcoesMatriz" :rotulo="tu.campos.matriz" :erro="erros['matriz_id']" />
      <CampoTexto v-model="f.nome" class="sm:col-span-6" :rotulo="tu.campos.nome" obrigatorio :maxlength="150" :erro="erros['nome']" />
      <CampoMascara v-model="f.cep" class="sm:col-span-2" mascara="CEP" :rotulo="tu.campos.cep" :erro="erros['cep']" autocomplete="postal-code" />
      <CampoTexto v-model="f.logradouro" class="sm:col-span-4" :rotulo="tu.campos.logradouro" :maxlength="200" :erro="erros['logradouro']" />
      <CampoTexto v-model="f.numero" class="sm:col-span-2" :rotulo="tu.campos.numero" :maxlength="20" :erro="erros['numero']" />
      <CampoTexto v-model="f.complemento" class="sm:col-span-4" :rotulo="tu.campos.complemento" :maxlength="100" :erro="erros['complemento']" />
      <CampoTexto v-model="f.bairro" class="sm:col-span-2" :rotulo="tu.campos.bairro" :maxlength="100" :erro="erros['bairro']" />
      <CampoTexto v-model="f.cidade" class="sm:col-span-3" :rotulo="tu.campos.cidade" :maxlength="100" :erro="erros['cidade']" />
      <CampoTexto v-model="f.uf" class="sm:col-span-1" :rotulo="tu.campos.uf" :maxlength="2" :erro="erros['uf']" />
      <CampoTexto v-model="f.fuso_horario" class="sm:col-span-6" :rotulo="tu.campos.fuso_horario" :ajuda="tu.fusoAjuda" :maxlength="64" :erro="erros['fuso_horario']" />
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
