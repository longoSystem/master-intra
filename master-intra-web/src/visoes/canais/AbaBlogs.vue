<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { BookOpen, CheckCircle2, CircleOff, FilePlus2, Plus, X } from 'lucide-vue-next';
import { Visibilidade, type BlogDto, type PostBlogDto, type RegraVisibilidade } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { atualizarBlog, criarBlog, listarBlogs, listarPostsBlog, publicarPostBlog } from '@/servicos/canais';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-CAN-02: Blogs por tema ou público com autores definidos e publicação de posts. */
const t = useMensagens();
const tb = t.canais.blogs;
const auth = useAuthStore();
const toast = useToastStore();

const podeGerenciar = computed(() => auth.pode('CAN', 'GERENCIAR'));
const lista = useListaPaginada<BlogDto>((p) => listarBlogs(p));
const blogAtivo = ref<BlogDto | null>(null);
const posts = ref<PostBlogDto[]>([]);
const carregandoPosts = ref(false);

const modalBlog = ref(false);
const editandoBlogId = ref<number | null>(null);
const nomeBlog = ref('');
const slugBlog = ref('');
const descBlog = ref('');
const ativoBlog = ref(true);
const autores = ref<PessoaEncontrada[]>([]);
const pessoaBusca = ref<PessoaEncontrada | null>(null);

const modalPost = ref(false);
const tituloPost = ref('');
const resumoPost = ref('');
const corpoPost = ref('');
const regraPost = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvando = ref(false);

const souAutorDoBlog = computed(() => {
  if (!blogAtivo.value || !auth.usuario) return false;
  return podeGerenciar.value || blogAtivo.value.autores.some((a) => a.id === auth.usuario?.id);
});

async function buscarAutores(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo ?? n.departamento }));
}

function adicionarAutor(p: PessoaEncontrada | null): void {
  if (p && !autores.value.some((a) => a.id === p.id)) autores.value.push(p);
  pessoaBusca.value = null;
}

function abrirNovoBlog(b: BlogDto | null): void {
  editandoBlogId.value = b?.id ?? null;
  nomeBlog.value = b?.nome ?? '';
  slugBlog.value = b?.slug ?? '';
  descBlog.value = b?.descricao ?? '';
  ativoBlog.value = b?.ativo ?? true;
  autores.value = b ? b.autores.map((a) => ({ id: a.id, nome: a.nome })) : [];
  modalBlog.value = true;
}

async function selecionarBlog(b: BlogDto): Promise<void> {
  blogAtivo.value = b;
  carregandoPosts.value = true;
  try {
    const res = await listarPostsBlog(b.id, 1);
    posts.value = res.itens;
  } finally {
    carregandoPosts.value = false;
  }
}

async function salvarBlog(): Promise<void> {
  if (!nomeBlog.value.trim() || !slugBlog.value.trim() || autores.value.length === 0) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    const payload = {
      nome: nomeBlog.value.trim(),
      slug: slugBlog.value.trim().toLowerCase(),
      descricao: descBlog.value.trim() || null,
      ativo: ativoBlog.value,
      autores_ids: autores.value.map((a) => a.id),
    };
    const salvo = editandoBlogId.value
      ? await atualizarBlog(editandoBlogId.value, payload)
      : await criarBlog(payload);
    modalBlog.value = false;
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
    await selecionarBlog(salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function salvarPost(): Promise<void> {
  if (!blogAtivo.value || !tituloPost.value.trim() || !corpoPost.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    await publicarPostBlog(blogAtivo.value.id, {
      titulo: tituloPost.value.trim(),
      resumo: resumoPost.value.trim() || null,
      corpo_html: corpoPost.value.trim(),
      regra: regraPost.value,
    });
    modalPost.value = false;
    tituloPost.value = '';
    resumoPost.value = '';
    corpoPost.value = '';
    toast.sucesso(t.comum.salvo);
    await selecionarBlog(blogAtivo.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(async () => {
  await lista.carregar();
  if (lista.itens.value[0]) await selecionarBlog(lista.itens.value[0]);
});
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ t.canais.abas.blogs }}</h2>
      <div class="flex flex-wrap gap-2">
        <BotaoBase v-if="podeGerenciar" :icone="Plus" @click="abrirNovoBlog(null)">{{ tb.novo }}</BotaoBase>
      </div>
    </div>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tb.vazio" />

    <div v-else class="grid gap-5 lg:grid-cols-[300px_1fr]">
      <ul class="space-y-2">
        <li v-for="b in lista.itens.value" :key="b.id">
          <button
            type="button"
            class="superficie flex w-full items-start justify-between gap-2 p-3.5 text-left transition-colors"
            :class="blogAtivo?.id === b.id ? 'border-primaria bg-primaria-suave/50' : 'hover:bg-canvas'"
            @click="selecionarBlog(b)"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-texto">{{ b.nome }}</p>
              <p class="truncate text-xs text-texto-apagado">/{{ b.slug }}</p>
            </div>
            <EtiquetaStatus
              :texto="b.ativo ? tb.ativo : tb.inativo"
              :tom="b.ativo ? 'sucesso' : 'neutro'"
              :icone="b.ativo ? CheckCircle2 : CircleOff"
            />
          </button>
        </li>
      </ul>

      <div v-if="blogAtivo" class="space-y-4">
        <header class="superficie flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h3 class="text-lg font-bold text-texto">{{ blogAtivo.nome }}</h3>
            <p v-if="blogAtivo.descricao" class="mt-0.5 text-sm text-texto-secundario">{{ blogAtivo.descricao }}</p>
            <p class="mt-1 text-xs text-texto-apagado">
              {{ tb.autores }}: {{ blogAtivo.autores.map((a) => a.nome).join(', ') }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <BotaoBase v-if="podeGerenciar" variante="secundario" tamanho="sm" @click="abrirNovoBlog(blogAtivo)">
              {{ tb.editar }}
            </BotaoBase>
            <BotaoBase v-if="souAutorDoBlog" tamanho="sm" :icone="FilePlus2" @click="modalPost = true">
              {{ tb.novoPost }}
            </BotaoBase>
          </div>
        </header>

        <EstadoCarregando v-if="carregandoPosts" :linhas="3" />
        <EstadoVazio v-else-if="posts.length === 0" :titulo="tb.vazioPosts" />
        <div v-else class="space-y-3">
          <article v-for="p in posts" :key="p.id" class="superficie space-y-2 p-5">
            <div class="flex items-center justify-between gap-2 text-xs text-texto-apagado">
              <span class="inline-flex items-center gap-1.5 font-medium text-primaria">
                <BookOpen class="h-3.5 w-3.5" aria-hidden="true" />
                {{ p.autor.nome }}
              </span>
              <span class="tabular-nums">{{ formatarDataHora(p.publicado_em ?? p.criado_em) }}</span>
            </div>
            <h4 class="text-base font-bold text-texto">{{ p.titulo }}</h4>
            <p v-if="p.resumo" class="text-sm text-texto-secundario">{{ p.resumo }}</p>
          </article>
        </div>
      </div>
    </div>

    <ModalBase :aberto="modalBlog" :titulo="editandoBlogId ? tb.editar : tb.novo" @fechar="modalBlog = false">
      <form class="space-y-4" @submit.prevent="salvarBlog">
        <CampoTexto v-model="nomeBlog" :rotulo="tb.nome" obrigatorio />
        <CampoTexto v-model="slugBlog" :rotulo="tb.slug" obrigatorio placeholder="ex: tecnologia-e-produto" />
        <CampoTexto v-model="descBlog" :rotulo="tb.descricao" />
        <BuscaPessoa
          :model-value="pessoaBusca"
          :rotulo="tb.autores"
          :buscar="buscarAutores"
          :ignorar="autores.map((a) => a.id)"
          obrigatorio
          @update:model-value="adicionarAutor"
        />
        <ul v-if="autores.length" class="flex flex-wrap gap-2">
          <li v-for="a in autores" :key="a.id" class="inline-flex items-center gap-1 rounded-full bg-primaria-suave px-3 py-1 text-xs font-medium text-primaria">
            {{ a.nome }}
            <button type="button" @click="autores = autores.filter((x) => x.id !== a.id)">
              <X class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalBlog = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalPost" :titulo="tb.novoPost" largura="lg" @fechar="modalPost = false">
      <form class="space-y-4" @submit.prevent="salvarPost">
        <CampoTexto v-model="tituloPost" :rotulo="tb.tituloPost" obrigatorio />
        <CampoTexto v-model="resumoPost" :rotulo="tb.resumoPost" />
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            {{ tb.corpoPost }} <span class="text-perigo">*</span>
          </label>
          <textarea
            v-model="corpoPost"
            rows="6"
            required
            class="w-full rounded-lg border border-borda bg-superficie p-3 text-sm text-texto focus:border-primaria focus:outline-none"
          />
        </div>
        <SeletorVisibilidade v-model="regraPost" />
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalPost = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
