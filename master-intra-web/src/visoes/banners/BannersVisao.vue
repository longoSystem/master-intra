<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { CircleCheck, CircleOff, Clock, Pencil, Trash2 } from 'lucide-vue-next';
import type { BannerDto } from '@master-intra/contratos';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { excluirBanner, listarBannersGestao } from '@/servicos/banners';
import { extrairErro } from '@/servicos/erros';
import { baixarImagemBanner } from '@/servicos/inicio';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalFormularioBanner from '@/visoes/banners/ModalFormularioBanner.vue';
import ImagemInstitucional from '@/visoes/institucional/ImagemInstitucional.vue';

/** RF-CAN-01/02: gestão dos banners da página inicial e do login, com período e ordem. */
const t = useMensagens();
const tb = t.banners;
const toast = useToastStore();

const busca = ref('');
const lista = useListaPaginada<BannerDto>((pagina) => listarBannersGestao(pagina, busca.value));
const modalAberto = ref(false);
const editando = ref<BannerDto | null>(null);
const excluir = ref<BannerDto | null>(null);
const excluindo = ref(false);

const proximaOrdem = computed(() => lista.itens.value.reduce((m, b) => Math.max(m, b.ordem + 1), 0));

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void lista.reiniciar(), 350);
});

function situacao(b: BannerDto): { texto: string; tom: TomStatus; icone: typeof CircleCheck } {
  if (!b.ativo) return { texto: tb.inativo, tom: 'neutro', icone: CircleOff };
  if (b.vigente) return { texto: tb.vigente, tom: 'sucesso', icone: CircleCheck };
  return { texto: tb.foraPeriodo, tom: 'alerta', icone: Clock };
}

function periodo(b: BannerDto): string {
  if (!b.inicio_em && !b.fim_em) return tb.semPeriodo;
  return tb.periodo(b.inicio_em ? formatarDataHora(b.inicio_em) : '—', b.fim_em ? formatarDataHora(b.fim_em) : '—');
}

function abrir(b: BannerDto | null): void {
  editando.value = b;
  modalAberto.value = true;
}

async function aoSalvar(): Promise<void> {
  modalAberto.value = false;
  await lista.carregar();
}

async function confirmarExclusao(): Promise<void> {
  const b = excluir.value;
  if (!b) return;
  excluindo.value = true;
  try {
    await excluirBanner(b.id);
    toast.sucesso(tb.excluido);
    excluir.value = null;
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

onMounted(lista.carregar);
</script>

<template>
  <LayoutModulo :titulo="tb.titulo" :subtitulo="tb.subtitulo" :migalhas="[{ rotulo: tb.titulo }]" pode-adicionar :rotulo-adicionar="tb.adicionar" @adicionar="abrir(null)">
    <TabelaDados
      :itens="lista.itens.value"
      :colunas="[
        { chave: 'ordem', rotulo: tb.colunas.ordem, classe: 'w-16 tabular-nums' },
        { chave: 'titulo', rotulo: tb.colunas.titulo },
        { chave: 'periodo', rotulo: tb.colunas.periodo },
        { chave: 'local', rotulo: tb.colunas.local },
        { chave: 'situacao', rotulo: tb.colunas.situacao },
        { chave: 'acoes', rotulo: tb.colunas.acoes, classe: 'text-right' },
      ]"
      :legenda="tb.legenda"
      :paginacao="lista.paginacao.value ?? undefined"
      :carregando="lista.carregando.value"
      :erro="lista.erro.value"
      :texto-vazio="tb.vazio"
      @pagina="lista.irPara"
      @tentar="lista.carregar"
    >
      <template #ferramentas>
        <div class="w-full sm:w-72"><CampoTexto v-model="busca" :rotulo="tb.buscar" tipo="search" :placeholder="tb.buscar" rotulo-oculto /></div>
      </template>
      <template #celula-titulo="{ item }">
        <div class="flex items-center gap-3">
          <div class="w-20 shrink-0 overflow-hidden rounded-md border border-borda">
            <ImagemInstitucional :chave="item.id" :baixar="baixarImagemBanner" :alt="item.titulo" classe="aspect-[16/7]" />
          </div>
          <span class="font-medium text-texto">{{ item.titulo }}</span>
        </div>
      </template>
      <template #celula-periodo="{ item }">
        <span class="text-sm tabular-nums text-texto-secundario">{{ periodo(item) }}</span>
      </template>
      <template #celula-local="{ item }">
        <span class="text-sm text-texto-secundario">{{ item.exibir_no_login ? tb.inicioELogin : tb.inicio }}</span>
      </template>
      <template #celula-situacao="{ item }">
        <EtiquetaStatus v-bind="situacao(item)" />
      </template>
      <template #celula-acoes="{ item }">
        <div class="flex justify-end">
          <MenuAcoes
            :rotulo="tb.acoes(item.titulo)"
            :acoes="[
              { rotulo: tb.editar, icone: Pencil, executar: () => abrir(item) },
              { rotulo: tb.excluir, icone: Trash2, perigo: true, executar: () => (excluir = item) },
            ]"
          />
        </div>
      </template>
    </TabelaDados>

    <ModalFormularioBanner :aberto="modalAberto" :banner="editando" :proxima-ordem="proximaOrdem" @fechar="modalAberto = false" @salvo="aoSalvar" />
    <ConfirmacaoExclusao
      :aberto="excluir !== null"
      :titulo="tb.excluir"
      :texto="excluir?.titulo"
      :carregando="excluindo"
      @fechar="excluir = null"
      @confirmar="confirmarExclusao"
    />
  </LayoutModulo>
</template>
