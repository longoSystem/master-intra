<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Lock, Plus, Trash2 } from 'lucide-vue-next';
import type { RegraVisibilidade, TipoEnquete } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { buscarEnquete, salvarEnquete } from '@/servicos/enquetes';
import { useToastStore } from '@/stores/toast';
import {
  type ErrosEnquete,
  type FormularioEnquete,
  estruturaBloqueada,
  novaPergunta,
  paraEntrada,
  validarEnquete,
} from '@/visoes/enquetes/regrasEnquete';

const MAX_OPCOES = 10;
const MAX_PERGUNTAS = 50;

const t = useMensagens();
const te = t.enquetes;
const tf = te.formulario;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (rota.params['id'] ? Number(rota.params['id']) : null));
const tituloTela = computed(() => (idEdicao.value ? tf.tituloEditar : tf.tituloNovo));

const form = ref<FormularioEnquete>({
  titulo: '',
  descricao: '',
  tipo: rota.query['tipo'] === 'QUIZ' ? 'QUIZ' : 'ENQUETE',
  anonima: false,
  multiplaEscolha: false,
  inicioEm: null,
  fimEm: null,
  resultadoVisivel: true,
  perguntas: [novaPergunta()],
});
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const bloqueada = ref(false);
const erros = ref<ErrosEnquete>({});
const carregando = ref(false);
const falhou = ref(false);
const salvando = ref(false);

const quiz = computed(() => form.value.tipo === 'QUIZ');
const opcoesTipo = computed(() => [
  { valor: 'ENQUETE' as TipoEnquete, rotulo: te.tipoSingular.ENQUETE },
  { valor: 'QUIZ' as TipoEnquete, rotulo: te.tipoSingular.QUIZ },
]);

function alterarTipo(tipo: TipoEnquete): void {
  form.value.tipo = tipo;
  if (tipo === 'QUIZ') form.value.anonima = false;
  else form.value.perguntas = form.value.perguntas.slice(0, 1);
}

async function carregar(): Promise<void> {
  if (!idEdicao.value) return;
  carregando.value = true;
  falhou.value = false;
  try {
    const e = await buscarEnquete(idEdicao.value);
    if (!e.pode_gerenciar) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    form.value = {
      titulo: e.titulo,
      descricao: e.descricao ?? '',
      tipo: e.tipo,
      anonima: e.anonima,
      multiplaEscolha: e.multipla_escolha,
      inicioEm: e.inicio_em,
      fimEm: e.fim_em,
      resultadoVisivel: e.resultado_visivel,
      perguntas: e.perguntas.map((p) => ({ texto: p.texto, opcoes: p.opcoes.map((o) => ({ texto: o.texto, correta: o.correta ?? false })) })),
    };
    regra.value = e.regra;
    bloqueada.value = estruturaBloqueada(e);
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  erros.value = validarEnquete(form.value);
  if (Object.keys(erros.value).length > 0) return;
  salvando.value = true;
  try {
    const salva = await salvarEnquete(idEdicao.value, paraEntrada(form.value, regra.value));
    toast.sucesso(tf.salvo);
    await roteador.replace({ name: 'enquete-detalhe', params: { id: salva.id } });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="tituloTela" :migalhas="[{ rotulo: te.titulo, para: '/enquetes' }, { rotulo: tituloTela }]">
    <EstadoCarregando v-if="carregando" :linhas="8" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <form v-else class="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" novalidate @submit.prevent="salvar">
      <div class="flex min-w-0 flex-col gap-5">
        <p v-if="bloqueada" class="flex items-start gap-2 rounded-lg border border-alerta/40 bg-alerta/10 p-3 text-sm text-texto" role="note">
          <Lock class="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden="true" />{{ tf.bloqueada }}
        </p>
        <section class="superficie flex flex-col gap-5 p-5 sm:p-6">
          <div v-if="!bloqueada && !idEdicao" class="flex flex-col gap-1.5">
            <span class="rotulo-campo">{{ tf.tipo }}</span>
            <ControleSegmentado :model-value="form.tipo" :opcoes="opcoesTipo" :rotulo="tf.tipo" @update:model-value="alterarTipo" />
          </div>
          <CampoTexto v-model="form.titulo" :rotulo="tf.titulo" obrigatorio :maxlength="200" :erro="erros.titulo" />
          <CampoAreaTexto v-model="form.descricao" :rotulo="tf.descricao" :maxlength="2000" :linhas="3" />
        </section>

        <section class="superficie flex flex-col gap-5 p-5 sm:p-6" :aria-label="tf.perguntas">
          <h2 class="text-base font-semibold text-texto">{{ tf.perguntas }}</h2>
          <p v-if="erros.perguntas" class="text-sm text-perigo" role="alert">{{ erros.perguntas }}</p>
          <fieldset v-for="(p, i) in form.perguntas" :key="i" class="flex flex-col gap-3 border-t border-borda pt-4 first-of-type:border-t-0 first-of-type:pt-0" :disabled="bloqueada">
            <div class="flex items-end gap-2">
              <div class="min-w-0 flex-1">
                <CampoTexto v-model="p.texto" :rotulo="tf.pergunta(i + 1)" obrigatorio :maxlength="500" :desabilitado="bloqueada" :erro="erros.porPergunta?.[i]" />
              </div>
              <BotaoBase
                v-if="quiz && form.perguntas.length > 1 && !bloqueada"
                variante="fantasma"
                tamanho="sm"
                :icone="Trash2"
                :aria-label="tf.removerPergunta(i + 1)"
                @click="form.perguntas.splice(i, 1)"
              />
            </div>
            <ul class="flex flex-col gap-2 pl-0 sm:pl-4">
              <li v-for="(o, j) in p.opcoes" :key="j" class="flex items-end gap-2">
                <div class="min-w-0 flex-1">
                  <CampoTexto v-model="o.texto" :rotulo="tf.opcao(j + 1)" :obrigatorio="j < 2" :maxlength="300" :desabilitado="bloqueada" />
                </div>
                <div v-if="quiz" class="pb-2.5">
                  <CaixaSelecao v-model="o.correta" :rotulo="tf.correta" :desabilitado="bloqueada" />
                </div>
                <BotaoBase
                  v-if="p.opcoes.length > 2 && !bloqueada"
                  variante="fantasma"
                  tamanho="sm"
                  :icone="Trash2"
                  :aria-label="tf.removerOpcao(j + 1)"
                  @click="p.opcoes.splice(j, 1)"
                />
              </li>
            </ul>
            <div v-if="!bloqueada && p.opcoes.length < MAX_OPCOES">
              <BotaoBase variante="fantasma" tamanho="sm" :icone="Plus" @click="p.opcoes.push({ texto: '', correta: false })">{{ tf.adicionarOpcao }}</BotaoBase>
            </div>
          </fieldset>
          <div v-if="quiz && !bloqueada && form.perguntas.length < MAX_PERGUNTAS">
            <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="form.perguntas.push(novaPergunta())">{{ tf.adicionarPergunta }}</BotaoBase>
          </div>
        </section>
      </div>

      <aside class="flex flex-col gap-5">
        <section class="superficie flex flex-col gap-4 p-5">
          <CampoData v-model="form.inicioEm" :rotulo="tf.inicio" com-hora :ajuda="tf.ajudaInicio" :desabilitado="bloqueada" />
          <CampoData v-model="form.fimEm" :rotulo="tf.fim" com-hora :erro="erros.fim" />
          <div class="flex flex-col gap-1">
            <CaixaSelecao
              v-model="form.anonima"
              :rotulo="tf.anonima"
              :descricao="quiz ? tf.anonimaQuiz : tf.anonimaDescricao"
              :desabilitado="quiz || bloqueada"
            />
          </div>
          <CaixaSelecao v-model="form.multiplaEscolha" :rotulo="tf.multipla" :desabilitado="bloqueada" />
          <CaixaSelecao v-model="form.resultadoVisivel" :rotulo="tf.resultadoVisivel" />
        </section>
        <section class="superficie flex flex-col gap-3 p-5">
          <h2 class="text-sm font-semibold text-texto">{{ tf.publico }}</h2>
          <SeletorVisibilidade v-model="regra" />
        </section>
        <div class="flex flex-wrap justify-end gap-2">
          <BotaoBase variante="secundario" @click="roteador.back()">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </aside>
    </form>
  </LayoutModulo>
</template>
