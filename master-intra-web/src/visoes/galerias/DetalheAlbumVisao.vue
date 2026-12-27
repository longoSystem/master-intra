<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Camera, Eye, RefreshCw, Trash2 } from 'lucide-vue-next';
import type { AlbumDetalheDto, FotoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useUploadMultiplo } from '@/composables/useUploadMultiplo';
import {
  adicionarFotosAlbum,
  baixarFotoAlbum,
  buscarAlbum,
  excluirAlbum,
  excluirFotoAlbum,
  legendarFotoAlbum,
  listarFotosAlbum,
  reprocessarFotosAlbum,
} from '@/servicos/galerias';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';
import VisualizadorFotosModal from '@/visoes/galerias/VisualizadorFotosModal.vue';

const t = useMensagens();
const tg = t.galerias;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idAlbum = computed(() => Number(rota.params['id']));
const album = ref<AlbumDetalheDto | null>(null);
const fotos = shallowRef<readonly FotoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const confirmarExclusao = ref(false);
const excluindo = ref(false);
const fotoAbertaIndice = ref<number | null>(null);

const upload = useUploadMultiplo();

async function carregar(): Promise<void> {
  if (!Number.isInteger(idAlbum.value) || idAlbum.value <= 0) {
    await roteador.replace({ name: 'nao-encontrado' });
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    album.value = await buscarAlbum(idAlbum.value);
    fotos.value = (await listarFotosAlbum(idAlbum.value)).itens;
  } catch (e) {
    const det = extrairErro(e);
    if (det.status === 404) {
      await roteador.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = det.mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(idAlbum, () => void carregar(), { immediate: true });

async function enviarMais(evento: Event): Promise<void> {
  const input = evento.target as HTMLInputElement;
  const arquivos = Array.from(input.files ?? []);
  input.value = '';
  if (!album.value || arquivos.length === 0) return;
  const ids = await upload.adicionarArquivos(arquivos);
  if (ids.length > 0) {
    await adicionarFotosAlbum(album.value.id, ids);
    fotos.value = (await listarFotosAlbum(album.value.id)).itens;
    if (upload.falhas.value === 0) upload.limpar();
  }
}

async function reenviarFalhas(): Promise<void> {
  if (!album.value) return;
  const ids = await upload.reenviarFalhas();
  if (ids.length > 0) {
    await adicionarFotosAlbum(album.value.id, ids);
    fotos.value = (await listarFotosAlbum(album.value.id)).itens;
  }
}

async function salvarLegenda(fotoId: number, legenda: string | null): Promise<void> {
  if (!album.value) return;
  const atualizada = await legendarFotoAlbum(album.value.id, fotoId, legenda);
  fotos.value = fotos.value.map((f) => (f.id === fotoId ? atualizada : f));
  toast.mostrar(t.comum.salvo, 'sucesso');
}

async function removerFoto(fotoId: number): Promise<void> {
  if (!album.value) return;
  await excluirFotoAlbum(album.value.id, fotoId);
  fotos.value = fotos.value.filter((f) => f.id !== fotoId);
  fotoAbertaIndice.value = null;
}

async function confirmarRemoverAlbum(): Promise<void> {
  if (!album.value) return;
  excluindo.value = true;
  try {
    await excluirAlbum(album.value.id);
    await roteador.push({ name: 'galerias' });
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    excluindo.value = false;
    confirmarExclusao.value = false;
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="album?.titulo ?? tg.titulo"
    :migalhas="[{ rotulo: tg.titulo, para: '/galerias' }, { rotulo: album?.titulo ?? t.comum.detalhes }]"
  >
    <template v-if="album?.pode_gerenciar" #acoes>
      <BotaoBase
        v-if="fotos.some((f) => f.status_processamento === 'FALHOU')"
        variante="secundario"
        :icone="RefreshCw"
        @click="reprocessarFotosAlbum(album.id).then(() => carregar())"
      >
        {{ tg.reprocessar }}
      </BotaoBase>
      <label class="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-primaria px-4 text-sm font-semibold text-white hover:bg-primaria-forte">
        <Camera class="h-4 w-4" aria-hidden="true" />
        {{ tg.enviarFotos }}
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" class="sr-only" @change="enviarMais" />
      </label>
      <BotaoBase variante="perigo" :icone="Trash2" @click="confirmarExclusao = true">{{ t.comum.excluir }}</BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <div v-else-if="album" class="space-y-5">
      <div class="superficie flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-texto-secundario">
        <span>{{ album.categoria.nome }} · {{ formatarData(album.publicado_em) }}</span>
        <span class="numeros flex items-center gap-1"><Eye class="h-4 w-4" aria-hidden="true" />{{ tg.visualizacoes(album.visualizacoes) }}</span>
      </div>

      <div v-if="upload.total.value > 0" class="superficie p-4">
        <div class="flex items-center justify-between text-xs font-medium text-texto-secundario">
          <span class="numeros">{{ tg.progressoEnvio(upload.concluidas.value, upload.total.value) }} ({{ upload.percentual.value }}%)</span>
          <BotaoBase v-if="upload.falhas.value > 0" variante="secundario" tamanho="sm" @click="reenviarFalhas">{{ tg.reenviarFalhas }}</BotaoBase>
        </div>
        <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-borda">
          <div class="h-full bg-primaria transition-[width] duration-200" :style="{ width: `${upload.percentual.value}%` }" />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        <button
          v-for="(foto, idx) in fotos"
          :key="foto.id"
          type="button"
          class="flex aspect-square items-center justify-center rounded-xl border border-borda bg-superficie p-3 text-center text-xs text-texto-secundario hover:border-primaria"
          :aria-label="tg.abrirFoto(idx + 1)"
          @click="fotoAbertaIndice = idx"
        >
          {{ foto.legenda ?? tg.abrirFoto(idx + 1) }}
        </button>
      </div>
    </div>

    <VisualizadorFotosModal
      v-if="album && fotoAbertaIndice !== null"
      :fotos="fotos"
      :indice-inicial="fotoAbertaIndice"
      :baixar="(fid) => baixarFotoAlbum(album!.id, fid, false)"
      alvo-remocao="FOTO_ALBUM"
      :pode-gerenciar="album.pode_gerenciar"
      :pode-excluir="album.pode_gerenciar"
      @fechar="fotoAbertaIndice = null"
      @excluir="removerFoto"
      @legendar="salvarLegenda"
    />

    <ConfirmacaoExclusao :aberto="confirmarExclusao" :carregando="excluindo" @fechar="confirmarExclusao = false" @confirmar="confirmarRemoverAlbum" />
  </LayoutModulo>
</template>
