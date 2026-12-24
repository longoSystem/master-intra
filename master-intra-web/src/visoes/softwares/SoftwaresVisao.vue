<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { ChevronDown, LayoutGrid, Star, TrendingUp } from 'lucide-vue-next';
import type { CategoriaSoftwareDto, SoftwareDto } from '@master-intra/contratos';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarCategoriasSoftware, listarMaisAcessados, listarTodosSoftwares, registrarAcesso } from '@/servicos/softwares';
import { useAuthStore } from '@/stores/auth';
import { useSoftwaresFavoritosStore } from '@/stores/softwaresFavoritos';
import { useToastStore } from '@/stores/toast';
import CartaoSoftware from '@/visoes/softwares/CartaoSoftware.vue';

/** RF-SOF-01..05: blocos de categoria expansíveis com contagem, busca, favoritos e mais acessados. */
type Visao = { tipo: 'todos' } | { tipo: 'favoritos' } | { tipo: 'categoria'; id: number };

const t = useMensagens();
const ts = t.softwares;
const auth = useAuthStore();
const toast = useToastStore();
const favoritos = useSoftwaresFavoritosStore();

const categorias = shallowRef<CategoriaSoftwareDto[]>([]);
const itens = shallowRef<SoftwareDto[]>([]);
const maisAcessados = shallowRef<SoftwareDto[]>([]);
const visao = ref<Visao>({ tipo: 'todos' });
const busca = ref('');
const carregando = ref(true);
const erro = ref<string | null>(null);
const recolhidas = ref<Set<number | 'sem'>>(new Set());

interface Bloco {
  chave: number | 'sem';
  nome: string;
  itens: SoftwareDto[];
}

const listaAtual = computed<SoftwareDto[]>(() => {
  if (visao.value.tipo !== 'favoritos') return itens.value;
  const termo = busca.value.trim().toLowerCase();
  return favoritos.itens.filter((s) => !termo || s.nome.toLowerCase().includes(termo));
});

const blocos = computed<Bloco[]>(() => {
  const mapa = new Map<number | 'sem', Bloco>();
  for (const c of categorias.value) mapa.set(c.id, { chave: c.id, nome: c.nome, itens: [] });
  for (const s of listaAtual.value) {
    const chave = s.categoria?.id ?? 'sem';
    const bloco = mapa.get(chave) ?? { chave, nome: s.categoria?.nome ?? ts.semCategoria, itens: [] };
    bloco.itens.push(s);
    mapa.set(chave, bloco);
  }
  return [...mapa.values()].filter((b) => b.itens.length > 0);
});

const exibirMaisAcessados = computed(() => visao.value.tipo === 'todos' && !busca.value.trim() && maisAcessados.value.length > 0);

let sequencia = 0;
async function carregarItens(): Promise<void> {
  if (visao.value.tipo === 'favoritos') {
    carregando.value = false;
    return;
  }
  const atual = ++sequencia;
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarTodosSoftwares({
      busca: busca.value,
      categoriaId: visao.value.tipo === 'categoria' ? visao.value.id : null,
    });
    if (atual === sequencia) itens.value = r;
  } catch (e) {
    if (atual === sequencia) erro.value = extrairErro(e).mensagem;
  } finally {
    if (atual === sequencia) carregando.value = false;
  }
}

async function carregarTudo(): Promise<void> {
  erro.value = null;
  try {
    const [c, m] = await Promise.all([listarCategoriasSoftware(), listarMaisAcessados(6).catch(() => []), favoritos.carregado ? null : favoritos.carregar()]);
    categorias.value = [...c].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
    maisAcessados.value = m;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  }
  await carregarItens();
}

function alternarBloco(chave: number | 'sem'): void {
  const novo = new Set(recolhidas.value);
  if (novo.has(chave)) novo.delete(chave);
  else novo.add(chave);
  recolhidas.value = novo;
}

function abrir(s: SoftwareDto): void {
  void registrarAcesso(s.id).catch(() => undefined);
}

async function favoritar(s: SoftwareDto): Promise<void> {
  try {
    await favoritos.alternar(s);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void carregarItens(), 350);
});
watch(visao, () => void carregarItens());
onMounted(carregarTudo);

const ativo = (v: Visao): boolean =>
  v.tipo === visao.value.tipo && (v.tipo !== 'categoria' || (visao.value.tipo === 'categoria' && visao.value.id === v.id));
const classeMenu = (v: Visao): string =>
  ativo(v) ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto';
</script>

<template>
  <LayoutModulo
    :titulo="ts.titulo"
    :subtitulo="ts.subtitulo"
    :migalhas="[{ rotulo: ts.titulo }]"
    :rota-configuracoes="auth.pode('SOF', 'GERENCIAR') ? '/softwares/configuracoes' : undefined"
  >
    <template #menu>
      <nav :aria-label="ts.categorias">
        <ul class="flex gap-1 overflow-x-auto lg:flex-col">
          <li>
            <button type="button" class="item-menu" :class="classeMenu({ tipo: 'todos' })" :aria-current="ativo({ tipo: 'todos' }) ? 'page' : undefined" @click="visao = { tipo: 'todos' }">
              <LayoutGrid class="size-4 shrink-0" aria-hidden="true" /><span class="flex-1 truncate text-left">{{ ts.todos }}</span>
            </button>
          </li>
          <li>
            <button type="button" class="item-menu" :class="classeMenu({ tipo: 'favoritos' })" :aria-current="ativo({ tipo: 'favoritos' }) ? 'page' : undefined" @click="visao = { tipo: 'favoritos' }">
              <Star class="size-4 shrink-0" aria-hidden="true" /><span class="flex-1 truncate text-left">{{ ts.favoritos }}</span>
              <span class="numeros text-xs">{{ favoritos.itens.length }}</span>
            </button>
          </li>
          <li v-for="c in categorias" :key="c.id">
            <button
              type="button"
              class="item-menu"
              :class="classeMenu({ tipo: 'categoria', id: c.id })"
              :aria-current="ativo({ tipo: 'categoria', id: c.id }) ? 'page' : undefined"
              @click="visao = { tipo: 'categoria', id: c.id }"
            >
              <span class="flex-1 truncate text-left">{{ c.nome }}</span><span class="numeros text-xs">{{ c.total }}</span>
            </button>
          </li>
        </ul>
      </nav>
    </template>

    <div class="flex flex-col gap-5">
      <CampoTexto v-model="busca" :rotulo="ts.buscar" rotulo-oculto tipo="search" :placeholder="ts.buscar" :maxlength="100" class="w-full sm:max-w-md" />

      <section v-if="exibirMaisAcessados" class="flex flex-col gap-3" aria-labelledby="sof-mais-acessados">
        <h2 id="sof-mais-acessados" class="flex items-center gap-2 text-base font-semibold text-texto">
          <TrendingUp class="size-4 text-primaria" aria-hidden="true" />{{ ts.maisAcessados }}
        </h2>
        <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <li v-for="s in maisAcessados" :key="s.id">
            <CartaoSoftware :software="s" :favorito="favoritos.ehFavorito(s.id)" @abrir="abrir" @favoritar="favoritar" />
          </li>
        </ul>
      </section>

      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarTudo" />
      <EstadoVazio
        v-else-if="!blocos.length"
        :icone="visao.tipo === 'favoritos' ? Star : LayoutGrid"
        :titulo="ts.vazio"
        :texto="visao.tipo === 'favoritos' ? ts.vazioFavoritos : ts.vazioTexto"
      />
      <div v-else class="flex flex-col gap-4">
        <section v-for="b in blocos" :key="b.chave" class="flex flex-col gap-3">
          <h2>
            <button
              type="button"
              class="flex min-h-[44px] w-full items-center gap-2 rounded-lg text-left text-base font-semibold text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
              :aria-expanded="!recolhidas.has(b.chave)"
              :aria-controls="`sof-bloco-${b.chave}`"
              :aria-label="ts.expandir(b.nome)"
              @click="alternarBloco(b.chave)"
            >
              <ChevronDown class="size-4 transition-transform duration-200" :class="recolhidas.has(b.chave) ? '-rotate-90' : ''" aria-hidden="true" />
              <span class="flex-1">{{ b.nome }}</span>
              <span class="numeros text-sm font-normal text-texto-secundario">{{ ts.quantidade(b.itens.length) }}</span>
            </button>
          </h2>
          <ul v-show="!recolhidas.has(b.chave)" :id="`sof-bloco-${b.chave}`" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <li v-for="s in b.itens" :key="s.id">
              <CartaoSoftware :software="s" :favorito="favoritos.ehFavorito(s.id)" @abrir="abrir" @favoritar="favoritar" />
            </li>
          </ul>
        </section>
      </div>
    </div>
  </LayoutModulo>
</template>

<style scoped>
.item-menu {
  @apply flex min-h-[44px] w-full items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria;
}
</style>
