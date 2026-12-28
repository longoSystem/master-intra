<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { AlertCircle, Plus, Tag, Trash2 } from 'lucide-vue-next';
import {
  AVISO_NAO_INTERMEDIACAO_CLASSIFICADO,
  type ClassificadoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { enviarAnexo } from '@/servicos/comuns';
import { criarClassificado, excluirClassificado, listarClassificados } from '@/servicos/engajamento';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

/** RF-ENG-04, RN-ENG-03: Classificados com fotos, expiração em 30 dias e aviso de não intermediação. */
const t = useMensagens();
const tc = t.engajamento.classificados;
const auth = useAuthStore();
const toast = useToastStore();

const podeCriar = computed(() => auth.pode('ENG', 'CRIAR'));
const termo = ref('');
const categoriaFiltro = ref('');
const lista = useListaPaginada<ClassificadoDto>((p) =>
  listarClassificados({ pagina: p, termo: termo.value, categoria: categoriaFiltro.value }),
);

const modalAberto = ref(false);
const titulo = ref('');
const categoria = ref('');
const descricao = ref('');
const precoReais = ref('');
const contato = ref('');
const anexoId = ref<number | null>(null);
const nomeFoto = ref<string | null>(null);
const salvando = ref(false);

function formatarPreco(centavos: number | null): string {
  if (centavos === null) return tc.semPreco;
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

async function aoSelecionarFoto(ev: Event): Promise<void> {
  const alvo = ev.target as HTMLInputElement;
  const arq = alvo.files?.[0];
  alvo.value = '';
  if (!arq) return;
  try {
    const res = await enviarAnexo(arq);
    anexoId.value = res.id;
    nomeFoto.value = res.nome_original;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvar(): Promise<void> {
  if (!titulo.value.trim() || !categoria.value.trim() || !descricao.value.trim() || !contato.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  const valorNum = precoReais.value.trim() ? Math.round(Number(precoReais.value.replace(',', '.')) * 100) : null;
  salvando.value = true;
  try {
    await criarClassificado({
      titulo: titulo.value.trim(),
      categoria: categoria.value.trim(),
      descricao: descricao.value.trim(),
      preco_centavos: valorNum !== null && Number.isFinite(valorNum) ? valorNum : null,
      contato: contato.value.trim(),
      anexo_id: anexoId.value,
    });
    modalAberto.value = false;
    titulo.value = '';
    categoria.value = '';
    descricao.value = '';
    precoReais.value = '';
    contato.value = '';
    anexoId.value = null;
    nomeFoto.value = null;
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function remover(id: number): Promise<void> {
  try {
    await excluirClassificado(id);
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(lista.carregar);
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ t.engajamento.abas.classificados }}</h2>
      <BotaoBase v-if="podeCriar" :icone="Plus" @click="modalAberto = true">{{ tc.novo }}</BotaoBase>
    </div>

    <div class="flex items-start gap-2 rounded-xl border border-alerta/30 bg-amber-50 p-3 text-xs text-amber-900">
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-alerta" aria-hidden="true" />
      <span>{{ AVISO_NAO_INTERMEDIACAO_CLASSIFICADO }}</span>
    </div>

    <form class="flex flex-wrap gap-2" @submit.prevent="lista.reiniciar">
      <input
        v-model="termo"
        type="search"
        :placeholder="t.comum.buscar"
        class="min-h-[40px] flex-1 rounded-lg border border-borda bg-superficie px-3 text-sm"
      />
      <input
        v-model="categoriaFiltro"
        type="text"
        :placeholder="tc.categoria"
        class="min-h-[40px] w-44 rounded-lg border border-borda bg-superficie px-3 text-sm"
      />
      <BotaoBase type="submit" variante="secundario">{{ t.comum.buscar }}</BotaoBase>
    </form>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tc.vazio" />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article v-for="c in lista.itens.value" :key="c.id" class="superficie flex flex-col justify-between gap-3 p-5">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <span class="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-texto-secundario">
              <Tag class="h-3 w-3" aria-hidden="true" />
              {{ c.categoria }}
            </span>
            <span class="text-base font-bold tabular-nums text-primaria">{{ formatarPreco(c.preco_centavos) }}</span>
          </div>
          <h3 class="text-base font-bold text-texto">{{ c.titulo }}</h3>
          <p class="text-sm text-texto-secundario">{{ c.descricao }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-xs text-texto-apagado">
          <div>
            <p class="font-medium text-texto">{{ c.autor.nome }} · {{ c.contato }}</p>
            <p class="tabular-nums">{{ tc.expiraEm }} {{ formatarData(c.expira_em) }}</p>
          </div>
          <BotaoBase
            v-if="c.autor.id === auth.usuario?.id"
            variante="fantasma"
            tamanho="sm"
            :icone="Trash2"
            @click="remover(c.id)"
          >
            {{ t.comum.excluir }}
          </BotaoBase>
        </div>
      </article>
    </div>

    <ModalBase :aberto="modalAberto" :titulo="tc.novo" @fechar="modalAberto = false">
      <form class="space-y-4" @submit.prevent="salvar">
        <CampoTexto v-model="titulo" :rotulo="tc.titulo" obrigatorio />
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoTexto v-model="categoria" :rotulo="tc.categoria" obrigatorio />
          <CampoTexto v-model="precoReais" :rotulo="tc.preco" placeholder="0,00" />
        </div>
        <CampoTexto v-model="contato" :rotulo="tc.contato" obrigatorio />
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            {{ tc.descricao }} <span class="text-perigo">*</span>
          </label>
          <textarea
            v-model="descricao"
            rows="3"
            required
            class="w-full rounded-lg border border-borda bg-superficie p-3 text-sm text-texto focus:border-primaria focus:outline-none"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">{{ tc.foto }}</label>
          <input type="file" accept="image/*" @change="aoSelecionarFoto" />
          <p v-if="nomeFoto" class="mt-1 text-xs text-primaria">{{ nomeFoto }}</p>
        </div>
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
