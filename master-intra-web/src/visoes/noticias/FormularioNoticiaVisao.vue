<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { AnexoDto, CategoriaDto, RegraVisibilidade, SalvarNoticiaEntrada } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { buscarNoticia, listarCategorias, salvarNoticia } from '@/servicos/noticias';
import { useToastStore } from '@/stores/toast';
import CapaNoticia from '@/visoes/noticias/CapaNoticia.vue';

/** RF-NTC-01/02/08 e RN-NTC-01: criação/edição com agendamento, destaque, visibilidade e fluxo de aprovação. */
const t = useMensagens();
const tn = t.noticias;
const tf = tn.formulario;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const IDIOMAS = [
  { valor: 'pt-BR', rotulo: 'Português (pt-BR)' },
  { valor: 'en-US', rotulo: 'English (en-US)' },
  { valor: 'es-ES', rotulo: 'Español (es-ES)' },
] as const;

interface ErrosNoticia {
  titulo?: string;
  corpo?: string;
  categoria?: string;
  alt?: string;
  expira?: string;
}

const idEdicao = computed(() => (typeof rota.params['id'] === 'string' ? Number(rota.params['id']) : null));
const tituloTela = computed(() => (idEdicao.value ? tf.tituloEditar : tf.tituloNova));

const titulo = ref('');
const resumo = ref('');
const corpo = ref('');
const categoriaId = ref<number | null>(null);
const idioma = ref<string | null>('pt-BR');
const destaque = ref(false);
const capa = ref<AnexoDto[]>([]);
const possuiCapaAtual = ref(false);
const imagemAlt = ref('');
const publicadoEm = ref<string | null>(null);
const expiraEm = ref<string | null>(null);
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const categorias = shallowRef<readonly CategoriaDto[]>([]);
const erros = ref<ErrosNoticia>({});
const carregando = ref(true);
const falhou = ref(false);
const salvando = ref<'rascunho' | 'publicar' | null>(null);

const opcoesCategoria = computed(() => categorias.value.map((c) => ({ valor: c.id, rotulo: c.nome })));
const exigeAlt = computed(() => capa.value.length > 0 || possuiCapaAtual.value);

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    categorias.value = await listarCategorias('NTC');
    if (idEdicao.value) {
      const n = await buscarNoticia(idEdicao.value);
      titulo.value = n.titulo;
      resumo.value = n.resumo ?? '';
      corpo.value = n.corpo_html;
      categoriaId.value = n.categoria?.id ?? null;
      idioma.value = n.idioma;
      destaque.value = n.destaque;
      possuiCapaAtual.value = n.possui_imagem;
      imagemAlt.value = n.imagem_alt ?? '';
      publicadoEm.value = n.publicado_em;
      expiraEm.value = n.expira_em;
      regra.value = n.regra;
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

function validar(): ErrosNoticia {
  const r: ErrosNoticia = {};
  if (titulo.value.trim().length < 3) r.titulo = tf.erros.titulo;
  if (!corpo.value.replace(/<[^>]*>/g, '').trim()) r.corpo = tf.erros.corpo;
  if (!categoriaId.value) r.categoria = tf.erros.categoria;
  if (exigeAlt.value && imagemAlt.value.trim().length < 3) r.alt = tf.erros.alt;
  if (publicadoEm.value && expiraEm.value && new Date(expiraEm.value) <= new Date(publicadoEm.value)) r.expira = tf.erros.expira;
  return r;
}

async function salvar(publicar: boolean): Promise<void> {
  erros.value = validar();
  if (Object.keys(erros.value).length || !categoriaId.value) return;
  const anexo = capa.value[0];
  const entrada: SalvarNoticiaEntrada = {
    titulo: titulo.value.trim(),
    resumo: resumo.value.trim() || null,
    corpo_html: corpo.value,
    categoria_id: categoriaId.value,
    idioma: idioma.value ?? 'pt-BR',
    destaque: destaque.value,
    imagem_anexo_id: anexo ? anexo.id : undefined,
    imagem_alt: exigeAlt.value ? imagemAlt.value.trim() : null,
    publicado_em: publicadoEm.value,
    expira_em: expiraEm.value,
    regra: regra.value,
    publicar,
  };
  salvando.value = publicar ? 'publicar' : 'rascunho';
  try {
    const n = await salvarNoticia(idEdicao.value, entrada);
    toast.sucesso(n.aprovacao_pendente ? tf.enviadaAprovacao : tf.salva);
    await roteador.push({ name: 'noticia-detalhe', params: { id: n.id } });
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = null;
  }
}

onMounted(() => void carregar());
</script>

<template>
  <LayoutModulo :titulo="tituloTela" :migalhas="[{ rotulo: tn.titulo, para: '/noticias' }, { rotulo: tituloTela }]">
    <EstadoCarregando v-if="carregando" :linhas="8" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <form v-else class="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" novalidate @submit.prevent="salvar(true)">
      <section class="superficie flex flex-col gap-5 p-5 sm:p-6">
        <CampoTexto v-model="titulo" :rotulo="tf.titulo" obrigatorio :maxlength="150" :erro="erros.titulo" />
        <CampoAreaTexto v-model="resumo" :rotulo="tf.resumo" :ajuda="tf.ajudaResumo" :maxlength="500" :linhas="3" />
        <EditorRico v-model="corpo" :rotulo="`${tf.corpo} (${t.comum.obrigatorio})`" :erro="erros.corpo" />
      </section>

      <aside class="flex flex-col gap-5">
        <section class="superficie flex flex-col gap-4 p-5">
          <CampoSelecao v-model="categoriaId" :rotulo="tf.categoria" :opcoes="opcoesCategoria" obrigatorio :erro="erros.categoria" :placeholder="t.comum.selecione" />
          <CampoSelecao v-model="idioma" :rotulo="tf.idioma" :opcoes="[...IDIOMAS]" />
          <CaixaSelecao v-model="destaque" :rotulo="tf.destaque" />
          <CampoData v-model="publicadoEm" :rotulo="tf.publicadoEm" com-hora :ajuda="tf.ajudaPublicacao" />
          <CampoData v-model="expiraEm" :rotulo="tf.expiraEm" com-hora :erro="erros.expira" />
        </section>
        <section class="superficie flex flex-col gap-4 p-5">
          <CapaNoticia v-if="possuiCapaAtual && !capa.length && idEdicao" :noticia-id="idEdicao" :possui-imagem="true" :alt="imagemAlt" classe="aspect-video rounded-lg" />
          <UploadAnexos v-model="capa" :rotulo="tf.capa" :maximo="1" aceitar="image/*" />
          <CampoTexto v-if="exigeAlt" v-model="imagemAlt" :rotulo="tf.imagemAlt" obrigatorio :maxlength="200" :erro="erros.alt" :placeholder="tf.ajudaAlt" />
        </section>
        <section class="superficie flex flex-col gap-3 p-5">
          <h2 class="text-sm font-semibold text-texto">{{ tf.visibilidade }}</h2>
          <SeletorVisibilidade v-model="regra" />
        </section>
        <div class="flex flex-wrap justify-end gap-2">
          <BotaoBase variante="secundario" :carregando="salvando === 'rascunho'" :desabilitado="salvando !== null" @click="salvar(false)">{{ tf.rascunho }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando === 'publicar'" :desabilitado="salvando !== null">{{ tf.publicar }}</BotaoBase>
        </div>
      </aside>
    </form>
  </LayoutModulo>
</template>
