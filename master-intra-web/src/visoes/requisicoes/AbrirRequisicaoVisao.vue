<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, Info, Send } from 'lucide-vue-next';
import type { AnexoDto, CatalogoFluxosDto, FluxoAberturaDto, RespostasFormulario } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { limparRespostasParaEnvio, validarRespostasDinamicas } from '@/composables/useFormularioRequisicao';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { abrirRequisicao, buscarFluxoAbertura, listarCatalogoFluxos } from '@/servicos/requisicoes';
import { useToastStore } from '@/stores/toast';
import CamposDinamicosRequisicao from './CamposDinamicosRequisicao.vue';

const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const catalogo = ref<CatalogoFluxosDto>([]);
const carregando = ref(true);
const erroCatalogo = ref<string | null>(null);

const areaId = ref<number | null>(null);
const fluxo = ref<FluxoAberturaDto | null>(null);
const carregandoFluxo = ref(false);

const titulo = ref('');
const observacoesHtml = ref('');
const respostas = ref<RespostasFormulario>({});
const anexos = ref<AnexoDto[]>([]);
const errosCampos = ref<Record<string, string>>({});
const enviando = ref(false);
const modalSaberMais = ref(false);

const areaAtual = computed(() => catalogo.value.find((a) => a.id === areaId.value) ?? null);

async function carregarCatalogo(): Promise<void> {
  carregando.value = true;
  erroCatalogo.value = null;
  try {
    catalogo.value = await listarCatalogoFluxos();
    if (catalogo.value.length > 0 && areaId.value === null) {
      areaId.value = catalogo.value[0]?.id ?? null;
    }
  } catch (e) {
    erroCatalogo.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function selecionarFluxo(fluxoId: number): Promise<void> {
  carregandoFluxo.value = true;
  errosCampos.value = {};
  try {
    const carregado = await buscarFluxoAbertura(fluxoId);
    fluxo.value = carregado;
    titulo.value = carregado.titulo_sugerido;
    observacoesHtml.value = '';
    respostas.value = {};
    anexos.value = [];
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    carregandoFluxo.value = false;
  }
}

async function enviarRequisicao(enviarAgora: boolean): Promise<void> {
  if (!fluxo.value) return;
  if (enviarAgora) {
    const erros = validarRespostasDinamicas(fluxo.value.campos, respostas.value, t.comum.obrigatorio);
    if (titulo.value.trim().length > 0 && titulo.value.trim().length < 3) {
      erros['titulo'] = 'Informe pelo menos 3 caracteres no título.';
    }
    errosCampos.value = erros;
    if (Object.keys(erros).length > 0) return;
  }

  enviando.value = true;
  try {
    const criada = await abrirRequisicao({
      fluxo_id: fluxo.value.id,
      titulo: titulo.value.trim() || undefined,
      observacoes_html: observacoesHtml.value.trim() || null,
      respostas: limparRespostasParaEnvio(fluxo.value.campos, respostas.value),
      anexo_ids: anexos.value.map((a) => a.id),
      enviar: enviarAgora,
    });
    toast.mostrar(enviarAgora ? 'Requisição enviada com sucesso.' : 'Rascunho salvo.', 'sucesso');
    await router.push(`/requisicoes/${criada.id}`);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    enviando.value = false;
  }
}

onMounted(() => {
  void carregarCatalogo();
});
</script>

<template>
  <LayoutModulo
    :titulo="tr.abertura.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: tr.abertura.titulo },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erroCatalogo" :mensagem="erroCatalogo" @tentar="carregarCatalogo" />
    <EstadoVazio v-else-if="catalogo.length === 0" :titulo="tr.abertura.semFluxos" />

    <div v-else class="grid gap-6 lg:grid-cols-12">
      <aside class="space-y-5 lg:col-span-4">
        <section class="rounded-xl border border-borda bg-superficie p-4">
          <h2 class="text-sm font-semibold text-texto">{{ tr.abertura.passoArea }}</h2>
          <ul class="mt-3 space-y-1">
            <li v-for="area in catalogo" :key="area.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium transition-colors"
                :class="areaId === area.id ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
                @click="areaId = area.id; fluxo = null"
              >
                <span>{{ area.nome }}</span>
                <span class="numeros text-xs">{{ area.fluxos.length }}</span>
              </button>
            </li>
          </ul>
        </section>

        <section v-if="areaAtual" class="rounded-xl border border-borda bg-superficie p-4">
          <h2 class="text-sm font-semibold text-texto">{{ tr.abertura.passoFluxo }}</h2>
          <p v-if="areaAtual.fluxos.length === 0" class="mt-2 text-sm text-texto-secundario">{{ tr.abertura.semFluxos }}</p>
          <ul v-else class="mt-3 space-y-1.5">
            <li v-for="f in areaAtual.fluxos" :key="f.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors"
                :class="fluxo?.id === f.id ? 'border-primaria bg-primaria-suave text-primaria' : 'border-borda hover:bg-canvas'"
                @click="selecionarFluxo(f.id)"
              >
                <div>
                  <p class="font-medium">{{ f.nome }}</p>
                  <p v-if="f.descricao" class="line-clamp-2 text-xs text-texto-secundario">{{ f.descricao }}</p>
                </div>
                <ArrowRight class="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
      </aside>

      <section class="lg:col-span-8">
        <EstadoCarregando v-if="carregandoFluxo" :linhas="6" />
        <div v-else-if="!fluxo" class="rounded-xl border border-borda bg-superficie p-8">
          <EstadoVazio :titulo="tr.abertura.passoFluxo" :texto="tr.abertura.passoFormulario" />
        </div>

        <form v-else class="space-y-5 rounded-xl border border-borda bg-superficie p-6" @submit.prevent="enviarRequisicao(true)">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-borda pb-4">
            <div>
              <h2 class="text-lg font-semibold text-texto">{{ fluxo.nome }}</h2>
              <p v-if="fluxo.descricao" class="mt-1 text-sm text-texto-secundario">{{ fluxo.descricao }}</p>
            </div>
            <BotaoBase variante="secundario" :icone="Info" @click="modalSaberMais = true">
              {{ tr.abertura.saberMais }}
            </BotaoBase>
          </div>

          <CampoTexto v-model="titulo" :rotulo="tr.abertura.tituloCampo" :erro="errosCampos['titulo']" />

          <CamposDinamicosRequisicao v-model="respostas" :campos="fluxo.campos" :erros="errosCampos" />

          <div>
            <span class="rotulo-campo">{{ tr.abertura.observacoes }}</span>
            <EditorRico v-model="observacoesHtml" />
          </div>

          <UploadAnexos v-if="fluxo.permite_anexos" v-model="anexos" :rotulo="tr.abertura.anexos" />

          <div class="flex flex-wrap justify-end gap-2 border-t border-borda pt-4">
            <BotaoBase variante="secundario" :desabilitado="enviando" @click="enviarRequisicao(false)">
              {{ tr.acoes.salvarRascunho }}
            </BotaoBase>
            <BotaoBase tipo="submit" :icone="Send" :carregando="enviando">
              {{ tr.acoes.ENVIAR }}
            </BotaoBase>
          </div>
        </form>
      </section>
    </div>

    <ModalBase v-if="fluxo" :aberto="modalSaberMais" :titulo="tr.abertura.saberMais" largura="lg" @fechar="modalSaberMais = false">
      <div class="space-y-4">
        <div>
          <p class="text-sm font-medium text-texto">{{ fluxo.nome }}</p>
          <p class="text-xs text-texto-secundario">Área: {{ fluxo.area.nome }} · Gestor: {{ fluxo.gestor.nome }}</p>
        </div>
        <ol class="space-y-2">
          <li v-for="etapa in fluxo.etapas" :key="etapa.id" class="rounded-lg border border-borda bg-canvas p-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-texto">{{ etapa.ordem + 1 }}. {{ etapa.nome }}</span>
              <span v-if="etapa.prazo_horas_uteis" class="numeros text-xs text-texto-secundario">
                Prazo: {{ etapa.prazo_horas_uteis }}h úteis
              </span>
            </div>
            <p class="mt-1 text-xs text-texto-secundario">
              Responsável: {{ etapa.responsavel?.nome ?? 'Superior imediato do solicitante' }}
            </p>
            <p v-if="etapa.descricao" class="mt-1 text-xs text-texto-apagado">{{ etapa.descricao }}</p>
          </li>
        </ol>
      </div>
    </ModalBase>
  </LayoutModulo>
</template>
