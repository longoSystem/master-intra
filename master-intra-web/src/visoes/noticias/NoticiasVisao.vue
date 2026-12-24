<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { MessageSquare, Newspaper, Star } from 'lucide-vue-next';
import type { CategoriaDto, NoticiaResumoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarCategorias, listarNoticias } from '@/servicos/noticias';
import { useAuthStore } from '@/stores/auth';
import { formatarData } from '@/utils/formatacao';
import CapaNoticia from '@/visoes/noticias/CapaNoticia.vue';

/** RF-NTC-01/02: lista em cartões (imagem, autor, data, título, resumo, categoria, comentários) com filtros. */
const t = useMensagens();
const tn = t.noticias;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const gestao = computed(() => rota.name === 'noticias-gestao');
const podeGerir = computed(() => auth.pode('NTC', 'CRIAR') || auth.pode('NTC', 'GERENCIAR') || auth.pode('NTC', 'APROVAR'));
const assunto = ref('');
const categoriaId = ref<number | null>(null);
const de = ref<string | null>(null);
const ate = ref<string | null>(null);
const categorias = shallowRef<readonly CategoriaDto[]>([]);
const itens = shallowRef<readonly NoticiaResumoDto[]>([]);
const pagina = ref(1);
const total = ref(0);
const carregando = ref(false);
const erro = ref<string | null>(null);
const temFiltro = computed(() => Boolean(assunto.value.trim() || categoriaId.value || de.value || ate.value));
const opcoesCategoria = computed(() => categorias.value.map((c) => ({ valor: c.id, rotulo: c.nome })));

async function carregar(acumular = false): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarNoticias({ pagina: pagina.value, assunto: assunto.value, categoriaId: categoriaId.value, de: de.value, ate: ate.value }, gestao.value);
    itens.value = acumular ? [...itens.value, ...r.itens] : r.itens;
    total.value = r.paginacao.total;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function reiniciar(): void {
  pagina.value = 1;
  void carregar();
}

function carregarMais(): void {
  pagina.value += 1;
  void carregar(true);
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(assunto, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(reiniciar, 350);
});
watch([categoriaId, de, ate, gestao], reiniciar, { immediate: true });
onMounted(async () => {
  categorias.value = await listarCategorias('NTC').catch(() => []);
});
</script>

<template>
  <LayoutModulo
    :titulo="tn.titulo"
    :subtitulo="tn.subtitulo"
    :migalhas="gestao ? [{ rotulo: tn.titulo, para: '/noticias' }, { rotulo: tn.secoes.gestao }] : [{ rotulo: tn.titulo }]"
    :pode-adicionar="auth.pode('NTC', 'CRIAR')"
    :rotulo-adicionar="tn.adicionar"
    :rota-configuracoes="auth.pode('NTC', 'GERENCIAR') ? '/noticias/configuracoes' : null"
    @adicionar="roteador.push({ name: 'noticia-nova' })"
  >
    <template v-if="podeGerir" #menu>
      <ul class="flex gap-1 lg:flex-col" :aria-label="tn.menu">
        <li v-for="s in [{ nome: 'noticias', rotulo: tn.secoes.todas }, { nome: 'noticias-gestao', rotulo: tn.secoes.gestao }]" :key="s.nome">
          <RouterLink
            :to="{ name: s.nome }"
            :aria-current="rota.name === s.nome ? 'page' : undefined"
            class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primaria"
            :class="rota.name === s.nome ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
          >
            {{ s.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </template>

    <section class="superficie grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4" :aria-label="tn.filtros">
      <CampoTexto v-model="assunto" :rotulo="tn.assunto" tipo="search" :maxlength="150" />
      <CampoSelecao v-model="categoriaId" :rotulo="tn.categoria" :opcoes="opcoesCategoria" :placeholder="tn.todasCategorias" />
      <CampoData v-model="de" :rotulo="tn.de" />
      <CampoData v-model="ate" :rotulo="tn.ate" />
    </section>

    <div class="mt-5">
      <EstadoCarregando v-if="carregando && !itens.length" :linhas="4" />
      <EstadoErro v-else-if="erro && !itens.length" :mensagem="erro" @tentar="carregar()" />
      <EstadoVazio v-else-if="!itens.length" :titulo="temFiltro ? tn.vazioFiltro : tn.vazio" :icone="Newspaper" />
      <ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="n in itens" :key="n.id">
          <article class="superficie group relative flex h-full flex-col overflow-hidden transition-colors duration-150 hover:border-primaria/40">
            <CapaNoticia :noticia-id="n.id" :possui-imagem="n.possui_imagem" />
            <div class="flex flex-1 flex-col gap-2 p-4">
              <div class="flex flex-wrap items-center gap-2 text-xs text-texto-secundario">
                <span v-if="n.categoria" class="font-medium text-primaria">{{ n.categoria.nome }}</span>
                <span class="tabular-nums">{{ formatarData(n.publicado_em) }}</span>
                <span v-if="n.destaque" class="inline-flex items-center gap-1 text-destaque"><Star class="size-3.5" aria-hidden="true" />{{ tn.destaque }}</span>
              </div>
              <h2 class="text-lg font-semibold leading-snug text-texto">
                <RouterLink :to="{ name: 'noticia-detalhe', params: { id: n.id } }" class="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-primaria group-hover:text-primaria">
                  {{ n.titulo }}
                </RouterLink>
              </h2>
              <p v-if="n.resumo" class="line-clamp-3 text-sm text-texto-secundario">{{ n.resumo }}</p>
              <div class="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-texto-secundario">
                <span>{{ tn.por(n.autor.nome) }}</span>
                <span class="inline-flex items-center gap-1 tabular-nums"><MessageSquare class="size-3.5" aria-hidden="true" />{{ tn.comentarios(n.total_comentarios) }}</span>
              </div>
              <div v-if="gestao && (n.status !== 'PUBLICADO' || n.aprovacao_pendente)" class="flex flex-wrap gap-2">
                <EtiquetaStatus v-if="n.aprovacao_pendente" :texto="tn.aprovacaoPendente" tom="alerta" />
                <EtiquetaStatus v-else :texto="tn.status[n.status]" :tom="n.status === 'AGENDADO' ? 'info' : 'neutro'" />
              </div>
            </div>
          </article>
        </li>
      </ul>
      <div v-if="itens.length < total" class="mt-5 flex justify-center">
        <BotaoBase variante="secundario" :carregando="carregando" @click="carregarMais">{{ tn.carregarMais }}</BotaoBase>
      </div>
    </div>
  </LayoutModulo>
</template>
