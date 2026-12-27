<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Eye, Film, Images, Play } from 'lucide-vue-next';
import {
  TipoMidiaGaleria,
  type AlbumResumoDto,
  type CategoriaGaleriaDto,
  type VideoResumoDto,
} from '@master-intra/contratos';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarAlbuns, listarCategoriasGaleria, listarVideos } from '@/servicos/galerias';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { formatarData } from '@/utils/formatacao';
import ModalAlbum from '@/visoes/galerias/ModalAlbum.vue';
import ModalVideo from '@/visoes/galerias/ModalVideo.vue';

const t = useMensagens();
const tg = t.galerias;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const aba = computed<TipoMidiaGaleria>(() => (rota.name === 'galerias-videos' ? TipoMidiaGaleria.VIDEO : TipoMidiaGaleria.FOTO));
const escopo = ref<'TODOS' | 'MEUS'>('TODOS');
const categoriaId = ref<number | null>(null);
const busca = ref('');
const categorias = shallowRef<readonly CategoriaGaleriaDto[]>([]);
const albuns = shallowRef<readonly AlbumResumoDto[]>([]);
const videos = shallowRef<readonly VideoResumoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const modalAlbumAberto = ref(false);
const modalVideoAberto = ref(false);

const opcoesEscopo = [
  { valor: 'TODOS' as const, rotulo: tg.filtroEscopo.TODOS },
  { valor: 'MEUS' as const, rotulo: tg.filtroEscopo.MEUS },
];
const opcoesCategoria = computed(() => categorias.value.map((c) => ({ valor: c.id, rotulo: c.nome })));

async function carregarCategorias(): Promise<void> {
  categorias.value = await listarCategoriasGaleria(aba.value).catch(() => []);
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const filtro = {
      meus: escopo.value === 'MEUS',
      categoria_id: categoriaId.value ?? undefined,
      busca: busca.value.trim() || undefined,
      por_pagina: 24,
    };
    if (aba.value === TipoMidiaGaleria.FOTO) {
      albuns.value = (await listarAlbuns(filtro)).itens;
    } else {
      videos.value = (await listarVideos(filtro)).itens;
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(aba, async () => {
  categoriaId.value = null;
  await carregarCategorias();
  await carregar();
}, { immediate: true });

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void carregar(), 300);
});
watch([escopo, categoriaId], () => void carregar());

onMounted(() => void carregarCategorias());

function abrirAdicionar(): void {
  if (aba.value === TipoMidiaGaleria.FOTO) modalAlbumAberto.value = true;
  else modalVideoAberto.value = true;
}
</script>

<template>
  <LayoutModulo
    :titulo="tg.titulo"
    :subtitulo="tg.subtitulo"
    :migalhas="[{ rotulo: tg.titulo }]"
    :pode-adicionar="auth.pode('GAL', 'CRIAR')"
    :rotulo-adicionar="aba === TipoMidiaGaleria.FOTO ? tg.novoAlbum : tg.novoVideo"
    :rota-configuracoes="auth.pode('GAL', 'GERENCIAR') ? '/galerias/configuracoes' : null"
    @adicionar="abrirAdicionar"
  >
    <template #menu>
      <ul class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="tg.menu">
        <li
          v-for="sec in [
            { nome: 'galerias', rotulo: tg.secoes.fotos },
            { nome: 'galerias-videos', rotulo: tg.secoes.videos },
          ]"
          :key="sec.nome"
        >
          <RouterLink
            :to="{ name: sec.nome }"
            :aria-current="rota.name === sec.nome ? 'page' : undefined"
            class="flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors"
            :class="rota.name === sec.nome ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
          >
            {{ sec.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <div class="space-y-4">
      <div class="flex flex-wrap items-end gap-3">
        <ControleSegmentado v-model="escopo" :opcoes="opcoesEscopo" :rotulo="tg.filtroEscopo.TODOS" />
        <div class="w-full sm:w-52">
          <CampoSelecao v-model="categoriaId" :rotulo="tg.campos.categoria" :opcoes="opcoesCategoria" :vazio="tg.todasCategorias" />
        </div>
        <div class="min-w-[200px] flex-1">
          <CampoTexto v-model="busca" :rotulo="t.comum.buscar" :placeholder="t.comum.buscar" />
        </div>
      </div>

      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

      <template v-else-if="aba === TipoMidiaGaleria.FOTO">
        <EstadoVazio v-if="albuns.length === 0" :titulo="tg.vazioFotos" :texto="tg.vazioTexto" :icone="Images" />
        <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article v-for="al in albuns" :key="al.id" class="superficie flex flex-col justify-between p-4 transition-colors hover:border-primaria/40">
            <div>
              <div class="flex h-36 items-center justify-center rounded-lg bg-canvas text-texto-apagado">
                <Images class="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 class="mt-3 text-base font-semibold text-texto">
                <RouterLink :to="{ name: 'galeria-album', params: { id: al.id } }" class="hover:text-primaria">{{ al.titulo }}</RouterLink>
              </h2>
              <p class="mt-1 text-xs text-texto-secundario">{{ al.categoria.nome }} · {{ formatarData(al.publicado_em) }}</p>
            </div>
            <div class="numeros mt-3 flex items-center justify-between border-t border-borda pt-2 text-xs text-texto-apagado">
              <span>{{ tg.fotosContagem(al.quantidade_fotos) }}</span>
              <span class="flex items-center gap-1"><Eye class="h-3.5 w-3.5" aria-hidden="true" />{{ al.visualizacoes }}</span>
            </div>
          </article>
        </div>
      </template>

      <template v-else>
        <EstadoVazio v-if="videos.length === 0" :titulo="tg.vazioVideos" :texto="tg.vazioTexto" :icone="Film" />
        <div v-else class="grid gap-4 sm:grid-cols-2">
          <article v-for="v in videos" :key="v.id" class="superficie flex flex-col justify-between p-4">
            <div>
              <div class="flex h-40 items-center justify-center rounded-lg bg-canvas text-texto-apagado">
                <Play class="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 class="mt-3 text-base font-semibold text-texto">{{ v.titulo }}</h2>
              <p class="mt-1 text-xs text-texto-secundario">{{ v.categoria.nome }} · {{ formatarData(v.publicado_em) }}</p>
              <p v-if="v.descricao" class="mt-2 text-sm text-texto-secundario">{{ v.descricao }}</p>
              <a v-if="v.url" :href="v.url" target="_blank" rel="noopener noreferrer" class="mt-2 inline-block text-sm font-semibold text-primaria hover:underline">
                {{ t.comum.verDetalhes }}
              </a>
            </div>
            <div class="numeros mt-3 flex items-center justify-between border-t border-borda pt-2 text-xs text-texto-apagado">
              <span>{{ tg.origensVideo[v.origem] }}</span>
              <span class="flex items-center gap-1"><Eye class="h-3.5 w-3.5" aria-hidden="true" />{{ v.visualizacoes }}</span>
            </div>
          </article>
        </div>
      </template>
    </div>

    <ModalAlbum
      :aberto="modalAlbumAberto"
      :categorias="categorias"
      @fechar="modalAlbumAberto = false"
      @salvo="(id) => { modalAlbumAberto = false; void roteador.push({ name: 'galeria-album', params: { id } }); }"
    />
    <ModalVideo :aberto="modalVideoAberto" :categorias="categorias" @fechar="modalVideoAberto = false" @salvo="modalVideoAberto = false; void carregar()" />
  </LayoutModulo>
</template>
