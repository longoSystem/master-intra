<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Ban, CircleCheck, Clock, Pencil, ShieldCheck, UserPlus } from 'lucide-vue-next';
import type { ConcessaoFichaDto, FichaMedicaDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import ModalConcessaoFicha from '@/visoes/perfil/ModalConcessaoFicha.vue';
import ModalFichaMedica, { type ModoFicha } from '@/visoes/perfil/ModalFichaMedica.vue';
import ResumoFichaMedica from '@/visoes/perfil/ResumoFichaMedica.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarMinhaFicha, listarConcessoesFicha, revogarConcessaoFicha } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

/** RN-PER-02 / decisão 13.7: ficha do titular + gestão de quem pode ver (sem atalho de emergência). */
const props = defineProps<{ titularId: number }>();
const t = useMensagens();
const toast = useToastStore();
const tf = t.perfil.ficha;

const ficha = ref<FichaMedicaDto | null>(null);
const concessoes = ref<ConcessaoFichaDto[]>([]);
const carregando = ref(false);
const erro = ref(false);
const modoEdicao = ref<ModoFicha | null>(null);
const concedendo = ref(false);
const revogando = ref<ConcessaoFichaDto | null>(null);
const processando = ref(false);

const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'colega', rotulo: tf.colunas.colega },
  { chave: 'escopo', rotulo: tf.colunas.escopo },
  { chave: 'concedido', rotulo: tf.colunas.concedido },
  { chave: 'expira', rotulo: tf.colunas.expira },
  { chave: 'situacao', rotulo: tf.colunas.situacao },
  { chave: 'acoes', rotulo: tf.colunas.acoes, classe: 'text-right' },
]);
const acoesEditar = computed<AcaoMenu[]>(() => [
  { rotulo: tf.editarFicha, executar: () => (modoEdicao.value = 'dados') },
  { rotulo: tf.editarContatos, executar: () => (modoEdicao.value = 'contatos') },
]);

function situacao(c: ConcessaoFichaDto): { texto: string; tom: 'sucesso' | 'neutro' | 'alerta'; icone: typeof CircleCheck } {
  if (c.vigente) return { texto: tf.vigente, tom: 'sucesso', icone: CircleCheck };
  if (c.revogado_em) return { texto: tf.revogada, tom: 'neutro', icone: Ban };
  return { texto: tf.expirada, tom: 'alerta', icone: Clock };
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    [ficha.value, concessoes.value] = await Promise.all([buscarMinhaFicha(), listarConcessoesFicha()]);
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function confirmarRevogacao(): Promise<void> {
  if (!revogando.value) return;
  processando.value = true;
  try {
    await revogarConcessaoFicha(revogando.value.id);
    toast.sucesso(tf.revogadaOk);
    revogando.value = null;
    concessoes.value = await listarConcessoesFicha();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

function aoSalvar(): void {
  modoEdicao.value = null;
  concedendo.value = false;
  void carregar();
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="5" />
  <EstadoErro v-else-if="erro" @tentar="carregar" />
  <div v-else-if="ficha" class="grid gap-5">
    <div class="flex flex-col gap-3 rounded-xl bg-primaria-suave p-3 text-sm text-texto sm:flex-row sm:items-center">
      <ShieldCheck class="h-5 w-5 shrink-0 text-primaria" aria-hidden="true" />
      <p class="flex-1">{{ tf.descricao }}</p>
      <MenuAcoes :rotulo="tf.editar" texto-visivel :icone="Pencil" :acoes="acoesEditar" />
    </div>

    <ResumoFichaMedica :ficha="ficha" />

    <section class="superficie p-4 sm:p-5" aria-labelledby="ficha-concessoes">
      <header class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="ficha-concessoes" class="text-base font-semibold text-texto">{{ tf.concessoes }}</h2>
          <p class="text-sm text-texto-secundario">{{ tf.concessoesDescricao }}</p>
        </div>
        <BotaoBase variante="secundario" :icone="UserPlus" @click="concedendo = true">{{ tf.conceder }}</BotaoBase>
      </header>
      <EstadoVazio v-if="concessoes.length === 0" compacto :icone="ShieldCheck" :titulo="tf.semConcessoes" />
      <TabelaDados v-else :itens="concessoes" :colunas="colunas" :legenda="tf.concessoes" :erro="null">
        <template #celula-colega="{ item }">{{ item.autorizado.nome }}</template>
        <template #celula-escopo="{ item }">{{ tf.escopos[item.escopo] }}</template>
        <template #celula-concedido="{ item }"><span class="numeros">{{ formatarDataHora(item.concedido_em) }}</span></template>
        <template #celula-expira="{ item }"><span class="numeros">{{ item.expira_em ? formatarDataHora(item.expira_em) : tf.semExpiracao }}</span></template>
        <template #celula-situacao="{ item }"><EtiquetaStatus v-bind="situacao(item)" /></template>
        <template #celula-acoes="{ item }">
          <BotaoBase v-if="item.vigente" variante="fantasma" tamanho="sm" @click="revogando = item">{{ tf.revogar }}</BotaoBase>
        </template>
      </TabelaDados>
    </section>

    <ModalFichaMedica :aberto="modoEdicao !== null" :modo="modoEdicao ?? 'dados'" :ficha="ficha" @fechar="modoEdicao = null" @salvo="aoSalvar" />
    <ModalConcessaoFicha :aberto="concedendo" :titular-id="props.titularId" @fechar="concedendo = false" @salvo="aoSalvar" />
    <ConfirmacaoExclusao
      :aberto="revogando !== null"
      :titulo="tf.revogarTitulo"
      :texto="revogando ? tf.revogarTexto(revogando.autorizado.nome) : ''"
      :carregando="processando"
      :rotulo-confirmar="tf.revogar"
      @fechar="revogando = null"
      @confirmar="confirmarRevogacao"
    />
  </div>
</template>
