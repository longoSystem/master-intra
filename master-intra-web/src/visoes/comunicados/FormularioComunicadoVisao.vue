<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Plus, X } from 'lucide-vue-next';
import { MAX_RESPOSTAS_RAPIDAS, type AnexoDto, type FinalidadeComunicadoDto, type SegmentoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { atualizarComunicado, buscarComunicado, criarComunicado, listarFinalidades } from '@/servicos/comunicados';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { listarEstrutura } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import {
  formularioDeDetalhe,
  formularioVazio,
  incluirRespostaRapida,
  montarEntrada,
  validarEtapaDados,
  validarEtapaDestinatarios,
  type ErrosFormulario,
  type PessoaSelecionada,
} from '@/visoes/comunicados/regrasComunicado';

/** RF-COM-01..09: criação em duas etapas (dados → destinatários), edição de agendado e correção (?origem=). */
const t = useMensagens();
const tc = t.comunicados;
const tf = tc.formulario;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (typeof rota.params['id'] === 'string' ? Number(rota.params['id']) : null));
const idOrigem = computed(() => (typeof rota.query['origem'] === 'string' ? Number(rota.query['origem']) : null));
const titulo = computed(() => (idEdicao.value ? tf.tituloEditar : idOrigem.value ? tf.tituloCorrecao : tf.tituloNovo));

const form = ref(formularioVazio());
const anexos = ref<AnexoDto[]>([]);
const erros = ref<ErrosFormulario>({});
const etapa = ref<1 | 2>(1);
const novaResposta = ref('');
const erroResposta = ref<string | undefined>(undefined);
const finalidades = shallowRef<readonly FinalidadeComunicadoDto[]>([]);
const segmentos = shallowRef<readonly SegmentoDto[]>([]);
const carregando = ref(true);
const falhou = ref(false);
const salvando = ref(false);

const opcoesFinalidade = computed(() => finalidades.value.map((f) => ({ valor: f.id, rotulo: f.nome })));
const idsSelecionados = computed(() => [...form.value.responsaveis, ...form.value.copias, ...form.value.copiasOcultas].map((p) => p.id));
const rotuloEnviar = computed(() => (idEdicao.value ? tf.salvar : form.value.agendadoPara ? tf.agendar : tf.enviar));

type GrupoPessoas = 'responsaveis' | 'copias' | 'copiasOcultas';
const grupos: readonly { chave: GrupoPessoas; rotulo: string; ajuda: string }[] = [
  { chave: 'responsaveis', rotulo: tf.responsaveis, ajuda: tf.ajudaResponsaveis },
  { chave: 'copias', rotulo: tf.copias, ajuda: '' },
  { chave: 'copiasOcultas', rotulo: tf.copiasOcultas, ajuda: tf.ajudaOcultas },
];
const busca = ref<Record<GrupoPessoas, PessoaEncontrada | null>>({ responsaveis: null, copias: null, copiasOcultas: null });

watch(
  busca,
  (valores) => {
    for (const g of grupos) {
      const p = valores[g.chave];
      if (!p) continue;
      const pessoa: PessoaSelecionada = { id: p.id, nome: p.nome };
      if (!idsSelecionados.value.includes(pessoa.id)) form.value[g.chave].push(pessoa);
      busca.value[g.chave] = null;
      if (g.chave === 'responsaveis') erros.value = { ...erros.value, responsaveis: undefined };
    }
  },
  { deep: true },
);

function remover(grupo: GrupoPessoas, id: number): void {
  form.value[grupo] = form.value[grupo].filter((p) => p.id !== id);
}

function alternarSegmento(id: number, marcado: boolean): void {
  form.value.segmentos = marcado ? [...form.value.segmentos, id] : form.value.segmentos.filter((s) => s !== id);
}

function adicionarResposta(): void {
  erroResposta.value = incluirRespostaRapida(form.value.respostasRapidas, novaResposta.value) ?? undefined;
  if (!erroResposta.value) novaResposta.value = '';
}

function avancar(): void {
  erros.value = validarEtapaDados(form.value);
  if (Object.keys(erros.value).length === 0) {
    etapa.value = 2;
    window.scrollTo({ top: 0 });
  }
}

async function salvar(): Promise<void> {
  const errosDados = validarEtapaDados(form.value);
  if (Object.keys(errosDados).length > 0) {
    erros.value = errosDados;
    etapa.value = 1;
    return;
  }
  erros.value = validarEtapaDestinatarios(form.value);
  if (Object.keys(erros.value).length > 0) return;
  salvando.value = true;
  try {
    form.value.anexoIds = anexos.value.map((a) => a.id);
    const entrada = montarEntrada(form.value);
    const salvo = idEdicao.value ? await atualizarComunicado(idEdicao.value, entrada) : await criarComunicado(entrada);
    toast.sucesso(idEdicao.value ? tf.salvo : salvo.agendado_para ? tf.agendado : tf.enviado);
    await roteador.push({ name: 'comunicado-detalhe', params: { id: salvo.id } });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    const [fins, segs] = await Promise.all([listarFinalidades(), listarEstrutura('segmentos', { pagina: 1, porPagina: 100 })]);
    finalidades.value = fins;
    segmentos.value = segs.itens;
    const base = idEdicao.value ?? idOrigem.value;
    if (base) {
      const detalhe = await buscarComunicado(base);
      form.value = formularioDeDetalhe(detalhe, idEdicao.value === null);
      anexos.value = idEdicao.value ? [...detalhe.anexos] : [];
    }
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

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="titulo" :migalhas="[{ rotulo: tc.titulo, para: '/comunicados' }, { rotulo: titulo }]">
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <form v-else class="superficie mx-auto max-w-3xl p-5 sm:p-6" novalidate @submit.prevent="etapa === 1 ? avancar() : salvar()">
      <nav :aria-label="tf.etapas" class="mb-6">
        <ol class="flex items-center gap-3 text-sm">
          <li v-for="(nome, i) in [tf.etapa1, tf.etapa2]" :key="nome" class="flex items-center gap-2" :aria-current="etapa === i + 1 ? 'step' : undefined">
            <span
              class="grid size-7 place-items-center rounded-full text-xs font-semibold tabular-nums"
              :class="etapa === i + 1 ? 'bg-primaria text-white' : etapa > i + 1 ? 'bg-sucesso-suave text-sucesso' : 'bg-canvas text-texto-secundario'"
              aria-hidden="true"
            >{{ i + 1 }}</span>
            <span :class="etapa === i + 1 ? 'font-semibold text-texto' : 'text-texto-secundario'">{{ nome }}</span>
            <span v-if="i === 0" class="h-px w-8 bg-borda" aria-hidden="true" />
          </li>
        </ol>
        <p class="sr-only" aria-live="polite">{{ tf.etapaAtual(etapa, 2) }}</p>
      </nav>

      <div v-if="etapa === 1" class="flex flex-col gap-5">
        <CampoTexto v-model="form.assunto" :rotulo="tf.assunto" obrigatorio :maxlength="500" :erro="erros.assunto" />
        <CampoSelecao v-model="form.finalidadeId" :rotulo="tf.finalidade" :opcoes="opcoesFinalidade" obrigatorio :erro="erros.finalidade" :placeholder="t.comum.selecione" />
        <EditorRico v-model="form.corpoHtml" :rotulo="`${tf.corpo} (${t.comum.obrigatorio})`" :erro="erros.corpo" />
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoData v-model="form.agendadoPara" :rotulo="tf.agendadoPara" com-hora :ajuda="tf.ajudaAgendamento" />
          <CampoData v-model="form.limiteRetorno" :rotulo="tf.limite" com-hora :ajuda="tf.ajudaLimite" :erro="erros.limite" />
        </div>
        <UploadAnexos v-model="anexos" :rotulo="tf.anexos" :maximo="10" />

        <fieldset class="flex flex-col gap-3 border-t border-borda pt-5">
          <legend class="mb-2 text-base font-semibold text-texto">{{ tf.opcoes }}</legend>
          <CaixaSelecao v-model="form.exigePosicionamento" :rotulo="tf.exigePosicionamento" />
          <CaixaSelecao v-model="form.bloquearComentarios" :rotulo="tf.bloquearComentarios" />
          <CaixaSelecao v-model="form.concluirSoComComentario" :rotulo="tf.concluirComComentario" :desabilitado="form.bloquearComentarios" />
          <p v-if="erros.comentario" class="text-sm text-perigo" role="alert">{{ erros.comentario }}</p>
          <CaixaSelecao v-model="form.avisarEmail" :rotulo="tf.avisarEmail" />
        </fieldset>

        <fieldset class="border-t border-borda pt-5">
          <legend class="text-base font-semibold text-texto">{{ tf.respostasRapidas }}</legend>
          <p class="mt-1 text-sm text-texto-secundario">{{ tf.ajudaRespostas(MAX_RESPOSTAS_RAPIDAS) }}</p>
          <ul v-if="form.respostasRapidas.length" class="mt-3 flex flex-wrap gap-2">
            <li v-for="r in form.respostasRapidas" :key="r" class="inline-flex items-center gap-1 rounded-full border border-borda bg-canvas py-1 pl-3 pr-1 text-sm">
              {{ r }}
              <button
                type="button"
                class="grid size-7 place-items-center rounded-full text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo focus-visible:outline-2 focus-visible:outline-primaria"
                :aria-label="tf.removerResposta(r)"
                @click="form.respostasRapidas = form.respostasRapidas.filter((x) => x !== r)"
              >
                <X class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <div v-if="form.respostasRapidas.length < MAX_RESPOSTAS_RAPIDAS" class="mt-3 flex items-end gap-2">
            <div class="flex-1">
              <CampoTexto v-model="novaResposta" :rotulo="tf.novaResposta" :maxlength="40" :erro="erroResposta" @keydown.enter.prevent="adicionarResposta" />
            </div>
            <BotaoBase variante="secundario" :icone="Plus" @click="adicionarResposta">{{ tf.adicionarResposta }}</BotaoBase>
          </div>
        </fieldset>
      </div>

      <div v-else class="flex flex-col gap-6">
        <section v-for="g in grupos" :key="g.chave" class="flex flex-col gap-2">
          <BuscaPessoa
            v-model="busca[g.chave]"
            :rotulo="g.rotulo"
            :buscar="buscarUsuariosAtivos"
            :ignorar="idsSelecionados"
            :obrigatorio="g.chave === 'responsaveis'"
            :erro="g.chave === 'responsaveis' ? erros.responsaveis : undefined"
            :ajuda="g.ajuda || undefined"
          />
          <ul v-if="form[g.chave].length" class="flex flex-wrap gap-2" :aria-label="g.rotulo">
            <li v-for="p in form[g.chave]" :key="p.id" class="inline-flex items-center gap-1 rounded-full bg-primaria-suave py-1 pl-3 pr-1 text-sm text-primaria-forte">
              {{ p.nome }}
              <button
                type="button"
                class="grid size-7 place-items-center rounded-full transition-colors duration-150 hover:bg-superficie focus-visible:outline-2 focus-visible:outline-primaria"
                :aria-label="tf.removerPessoa(p.nome)"
                @click="remover(g.chave, p.id)"
              >
                <X class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <p v-else class="text-sm text-texto-apagado">{{ tf.semPessoas }}</p>
        </section>

        <fieldset v-if="segmentos.length" class="border-t border-borda pt-5">
          <legend class="text-base font-semibold text-texto">{{ tf.segmentos }}</legend>
          <p class="mt-1 text-sm text-texto-secundario">{{ tf.ajudaSegmentos }}</p>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            <CaixaSelecao
              v-for="s in segmentos"
              :key="s.id"
              :model-value="form.segmentos.includes(s.id)"
              :rotulo="s.nome"
              @update:model-value="(v: boolean) => alternarSegmento(s.id, v)"
            />
          </div>
        </fieldset>
      </div>

      <div class="mt-8 flex flex-wrap justify-between gap-3 border-t border-borda pt-5">
        <BotaoBase v-if="etapa === 2" variante="secundario" @click="etapa = 1">{{ tf.voltar }}</BotaoBase>
        <BotaoBase v-else variante="fantasma" @click="roteador.back()">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ etapa === 1 ? tf.avancar : rotuloEnviar }}</BotaoBase>
      </div>
    </form>
  </LayoutModulo>
</template>
