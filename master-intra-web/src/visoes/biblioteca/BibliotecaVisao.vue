<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ModuloCodigo, StatusEmprestimo, TipoObraBiblioteca } from '@master-intra/contratos';
import { AlertTriangle, BookOpen, Bookmark, Library, Search } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useBiblioteca } from '@/composables/useBiblioteca';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type AbaBib = 'catalogo' | 'emprestimos' | 'reservas';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  obras,
  emprestimos,
  reservas,
  emprestimosAtrasados,
  carregando,
  erro,
  carregarCatalogo,
  carregarMeusItens,
  cadastrarObra,
  renovar,
  devolver,
} = useBiblioteca();

const podeGerenciar = computed(() => auth.pode(ModuloCodigo.BIB, 'GERENCIAR'));
const aba = ref<AbaBib>('catalogo');

const abas = computed<readonly Aba<AbaBib>[]>(() => [
  { valor: 'catalogo', rotulo: t.biblioteca.abas.catalogo },
  { valor: 'emprestimos', rotulo: t.biblioteca.abas.meusEmprestimos },
  { valor: 'reservas', rotulo: t.biblioteca.abas.reservas },
]);

const busca = ref('');
const filtroTipo = ref<'' | TipoObraBiblioteca>('');
const modalObraAberto = ref(false);
const obraTitulo = ref('');
const obraAutor = ref('');
const obraAssunto = ref('');
const obraIsbn = ref('');
const obraTipo = ref<TipoObraBiblioteca>(TipoObraBiblioteca.FISICA);
const obraDescricao = ref('');

async function filtrarCatalogo(): Promise<void> {
  await carregarCatalogo({
    busca: busca.value.trim() || undefined,
    tipo: filtroTipo.value || undefined,
  });
}

async function salvarNovaObra(): Promise<void> {
  if (!obraTitulo.value.trim() || !obraAutor.value.trim()) return;
  try {
    await cadastrarObra({
      titulo: obraTitulo.value.trim(),
      autor: obraAutor.value.trim(),
      assunto: obraAssunto.value.trim() || null,
      isbn: obraIsbn.value.trim() || null,
      tipo: obraTipo.value,
      descricao: obraDescricao.value.trim() || null,
      ativo: true,
    });
    modalObraAberto.value = false;
    obraTitulo.value = '';
    obraAutor.value = '';
    obraAssunto.value = '';
    obraIsbn.value = '';
    obraDescricao.value = '';
    toast.sucesso('Obra cadastrada no acervo.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function acaoRenovar(id: number): Promise<void> {
  try {
    await renovar(id);
    toast.sucesso('Empréstimo renovado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function acaoDevolver(id: number): Promise<void> {
  try {
    await devolver(id);
    toast.sucesso('Devolução registrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(async () => {
  await Promise.all([carregarCatalogo(), carregarMeusItens()]);
});
</script>

<template>
  <LayoutModulo
    :titulo="t.biblioteca.titulo"
    :subtitulo="t.biblioteca.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.biblioteca.titulo }]"
    :pode-adicionar="podeGerenciar"
    :rotulo-adicionar="t.biblioteca.novaObra"
    @adicionar="modalObraAberto = true"
  >
    <div
      v-if="emprestimosAtrasados.length > 0"
      role="alert"
      class="mb-4 flex items-center gap-2 rounded-xl border border-perigo/30 bg-perigo-suave px-4 py-3 text-sm font-medium text-perigo"
    >
      <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ t.biblioteca.alertaAtraso(emprestimosAtrasados.length) }}</span>
    </div>

    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.biblioteca.titulo" />

    <section v-if="aba === 'catalogo'" class="mt-5 space-y-4">
      <form class="grid gap-3 rounded-xl border border-borda bg-superficie p-4 sm:grid-cols-3" @submit.prevent="filtrarCatalogo">
        <CampoTexto v-model="busca" :rotulo="t.biblioteca.busca" />
        <CampoSelecao
          v-model="filtroTipo"
          :rotulo="t.biblioteca.obra.tipo"
          :opcoes="[
            { valor: '', rotulo: 'Todos' },
            { valor: TipoObraBiblioteca.FISICA, rotulo: 'Física' },
            { valor: TipoObraBiblioteca.DIGITAL, rotulo: 'Digital' },
          ]"
        />
        <div class="flex items-end">
          <BotaoBase tipo="submit" variante="secundario" :icone="Search">{{ t.comum.buscar }}</BotaoBase>
        </div>
      </form>

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="filtrarCatalogo" />
      <EstadoVazio v-else-if="obras.length === 0" :icone="Library" :titulo="t.biblioteca.vazioCatalogo" />

      <ul v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="o in obras" :key="o.id">
          <RouterLink
            :to="`/biblioteca/${o.id}`"
            class="flex h-full flex-col justify-between gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[border-color] duration-150 hover:border-primaria"
          >
            <div>
              <div class="flex items-start justify-between gap-2">
                <h2 class="text-base font-bold text-texto">{{ o.titulo }}</h2>
                <EtiquetaStatus
                  :texto="o.tipo"
                  :tom="o.tipo === TipoObraBiblioteca.DIGITAL ? 'info' : o.exemplares_disponiveis > 0 ? 'sucesso' : 'alerta'"
                />
              </div>
              <p class="mt-1 text-sm text-texto-secundario">{{ o.autor }}</p>
            </div>
            <p class="text-xs tabular-nums text-texto-apagado">
              <span v-if="o.tipo === TipoObraBiblioteca.FISICA">
                {{ t.biblioteca.obra.disponiveis(o.exemplares_disponiveis, o.exemplares_total) }}
              </span>
              <span v-else>Acervo digital</span>
            </p>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'emprestimos'" class="mt-5 space-y-2">
      <EstadoVazio v-if="emprestimos.length === 0" :icone="BookOpen" :titulo="t.biblioteca.emprestimo.vazio" />
      <ul v-else class="space-y-2">
        <li
          v-for="e in emprestimos"
          :key="e.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <p class="text-sm font-bold text-texto">{{ e.obra_titulo }}</p>
            <p class="text-xs tabular-nums text-texto-secundario">
              Patrimônio {{ e.codigo_patrimonio }} · {{ t.biblioteca.emprestimo.prazo }}: {{ formatarData(e.prazo_em) }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <EtiquetaStatus
              :texto="e.status"
              :tom="e.status === StatusEmprestimo.ATRASADO ? 'perigo' : e.status === StatusEmprestimo.DEVOLVIDO ? 'sucesso' : 'info'"
            />
            <BotaoBase
              v-if="e.status === StatusEmprestimo.ATIVO"
              tamanho="sm"
              variante="secundario"
              @click="acaoRenovar(e.id)"
            >
              {{ t.biblioteca.emprestimo.renovar }}
            </BotaoBase>
            <BotaoBase
              v-if="e.status !== StatusEmprestimo.DEVOLVIDO"
              tamanho="sm"
              @click="acaoDevolver(e.id)"
            >
              {{ t.biblioteca.emprestimo.devolver }}
            </BotaoBase>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'reservas'" class="mt-5 space-y-2">
      <EstadoVazio v-if="reservas.length === 0" :icone="Bookmark" :titulo="t.biblioteca.reserva.vazio" />
      <ul v-else class="space-y-2">
        <li
          v-for="r in reservas"
          :key="r.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <p class="text-sm font-bold text-texto">{{ r.obra_titulo }}</p>
            <p class="text-xs text-texto-secundario">{{ t.biblioteca.reserva.posicao(r.posicao_fila) }}</p>
          </div>
          <EtiquetaStatus :texto="r.status" :tom="r.status === 'DISPONIVEL' ? 'sucesso' : 'info'" />
        </li>
      </ul>
    </section>

    <ModalBase :aberto="modalObraAberto" :titulo="t.biblioteca.novaObra" @fechar="modalObraAberto = false">
      <form class="space-y-4" @submit.prevent="salvarNovaObra">
        <CampoTexto v-model="obraTitulo" :rotulo="t.biblioteca.obra.titulo" obrigatorio />
        <CampoTexto v-model="obraAutor" :rotulo="t.biblioteca.obra.autor" obrigatorio />
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoTexto v-model="obraAssunto" :rotulo="t.biblioteca.obra.assunto" />
          <CampoTexto v-model="obraIsbn" :rotulo="t.biblioteca.obra.isbn" />
        </div>
        <CampoSelecao
          v-model="obraTipo"
          :rotulo="t.biblioteca.obra.tipo"
          obrigatorio
          :opcoes="[
            { valor: TipoObraBiblioteca.FISICA, rotulo: 'Física' },
            { valor: TipoObraBiblioteca.DIGITAL, rotulo: 'Digital' },
          ]"
        />
        <CampoAreaTexto v-model="obraDescricao" :rotulo="t.biblioteca.obra.descricao" :linhas="3" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalObraAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
