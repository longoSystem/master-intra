<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { AppWindow, FolderTree, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-vue-next';
import type { CategoriaSoftwareDto, SoftwareDto } from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { excluirCategoriaSoftware, excluirSoftware, listarCategoriasSoftware, listarTodosSoftwares } from '@/servicos/softwares';
import { useSoftwaresFavoritosStore } from '@/stores/softwaresFavoritos';
import { useToastStore } from '@/stores/toast';
import ModalCategoriaSoftware from '@/visoes/softwares/ModalCategoriaSoftware.vue';
import ModalSoftware from '@/visoes/softwares/ModalSoftware.vue';

/** RF-SOF-06/07: gestão de categorias e itens (SOF GERENCIAR). */
type Aba = 'itens' | 'categorias';
type Exclusao = { tipo: 'software'; item: SoftwareDto } | { tipo: 'categoria'; item: CategoriaSoftwareDto };

const t = useMensagens();
const ts = t.softwares;
const tg = ts.gestao;
const toast = useToastStore();
const favoritos = useSoftwaresFavoritosStore();

const aba = ref<Aba>('itens');
const abas = [
  { valor: 'itens' as const, rotulo: tg.itens },
  { valor: 'categorias' as const, rotulo: tg.categorias },
];
const categorias = shallowRef<CategoriaSoftwareDto[]>([]);
const softwares = shallowRef<SoftwareDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const modalSoftware = ref(false);
const editandoSoftware = ref<SoftwareDto | null>(null);
const modalCategoria = ref(false);
const editandoCategoria = ref<CategoriaSoftwareDto | null>(null);
const exclusao = ref<Exclusao | null>(null);
const excluindo = ref(false);

const proximaOrdem = computed(() => categorias.value.reduce((m, c) => Math.max(m, c.ordem + 1), 0));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [c, s] = await Promise.all([listarCategoriasSoftware(), listarTodosSoftwares()]);
    categorias.value = [...c].sort((a, b) => a.ordem - b.ordem);
    softwares.value = s;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function novo(): void {
  if (aba.value === 'itens') {
    editandoSoftware.value = null;
    modalSoftware.value = true;
  } else {
    editandoCategoria.value = null;
    modalCategoria.value = true;
  }
}

function aoSalvar(): void {
  modalSoftware.value = false;
  modalCategoria.value = false;
  void carregar();
  void favoritos.carregar();
}

async function excluir(): Promise<void> {
  const alvo = exclusao.value;
  if (!alvo) return;
  excluindo.value = true;
  try {
    if (alvo.tipo === 'software') await excluirSoftware(alvo.item.id);
    else await excluirCategoriaSoftware(alvo.item.id);
    toast.sucesso(tg.excluido);
    exclusao.value = null;
    aoSalvar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="tg.titulo" :migalhas="[{ rotulo: ts.titulo, para: '/softwares' }, { rotulo: tg.titulo }]">
    <template #acoes>
      <BotaoBase :icone="Plus" @click="novo">{{ aba === 'itens' ? tg.novoSoftware : tg.novaCategoria }}</BotaoBase>
    </template>

    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="tg.titulo" />

    <div class="mt-4">
      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <template v-else-if="aba === 'itens'">
        <EstadoVazio v-if="!softwares.length" :icone="AppWindow" :titulo="ts.vazio" />
        <div v-else class="superficie overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="text-xs text-texto-secundario">
              <tr class="border-b border-borda">
                <th scope="col" class="px-4 py-3 font-medium">{{ tg.colunas.nome }}</th>
                <th scope="col" class="px-4 py-3 font-medium">{{ tg.colunas.categoria }}</th>
                <th scope="col" class="px-4 py-3 font-medium">{{ tg.colunas.tipo }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ tg.colunas.acessos }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ tg.colunas.acoes }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in softwares" :key="s.id" class="border-b border-borda/60 last:border-b-0">
                <th scope="row" class="px-4 py-2 font-medium text-texto">
                  <span class="flex items-center gap-2">
                    {{ s.nome }}
                    <span v-if="s.link_ok === false" class="inline-flex items-center gap-1 text-xs font-medium text-alerta">
                      <TriangleAlert class="size-3.5" aria-hidden="true" />{{ ts.linkQuebrado }}
                    </span>
                  </span>
                </th>
                <td class="px-4 py-2 text-texto-secundario">{{ s.categoria?.nome ?? ts.semCategoria }}</td>
                <td class="px-4 py-2 text-texto-secundario">{{ tg.tipos[s.tipo] }}</td>
                <td class="numeros px-4 py-2 text-right text-texto-secundario">{{ s.acessos }}</td>
                <td class="px-4 py-2">
                  <div class="flex justify-end gap-1">
                    <BotaoBase variante="fantasma" tamanho="sm" :icone="Pencil" :aria-label="tg.editar(s.nome)" @click="(editandoSoftware = s), (modalSoftware = true)" />
                    <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" :aria-label="tg.excluir(s.nome)" @click="exclusao = { tipo: 'software', item: s }" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <template v-else>
        <EstadoVazio v-if="!categorias.length" :icone="FolderTree" :titulo="ts.vazio" />
        <ul v-else class="superficie divide-y divide-borda">
          <li v-for="c in categorias" :key="c.id" class="flex items-center gap-3 px-4 py-2">
            <span class="numeros w-10 text-sm text-texto-apagado">{{ c.ordem }}</span>
            <span class="flex-1 font-medium text-texto">{{ c.nome }}</span>
            <span class="numeros text-sm text-texto-secundario">{{ ts.quantidade(c.total) }}</span>
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Pencil" :aria-label="tg.editar(c.nome)" @click="(editandoCategoria = c), (modalCategoria = true)" />
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" :aria-label="tg.excluir(c.nome)" @click="exclusao = { tipo: 'categoria', item: c }" />
          </li>
        </ul>
      </template>
    </div>

    <ModalSoftware :aberto="modalSoftware" :software="editandoSoftware" :categorias="categorias" @fechar="modalSoftware = false" @salvo="aoSalvar" />
    <ModalCategoriaSoftware :aberto="modalCategoria" :categoria="editandoCategoria" :proxima-ordem="proximaOrdem" @fechar="modalCategoria = false" @salva="aoSalvar" />
    <ConfirmacaoExclusao :aberto="exclusao !== null" :carregando="excluindo" @fechar="exclusao = null" @confirmar="excluir" />
  </LayoutModulo>
</template>
