<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { BaseLegalLgpd, Visibilidade, type CategoriaGaleriaDto, type RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useUploadMultiplo } from '@/composables/useUploadMultiplo';
import { criarAlbum } from '@/servicos/galerias';
import { extrairErro } from '@/servicos/erros';

const props = defineProps<{ aberto: boolean; categorias: readonly CategoriaGaleriaDto[] }>();
const emit = defineEmits<{ fechar: []; salvo: [albumId: number] }>();
const t = useMensagens();
const tg = t.galerias;

const titulo = ref('');
const descricao = ref('');
const categoriaId = ref<number | null>(null);
const publicadoEm = ref<string | null>(new Date().toISOString());
const baseLegal = ref<BaseLegalLgpd>(BaseLegalLgpd.LEGITIMO_INTERESSE);
const finalidadeImagem = ref('');
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvando = ref(false);
const erro = ref<string | null>(null);

const upload = useUploadMultiplo();

const opcoesCategoria = computed(() => props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })));
const opcoesBaseLegal = computed(() =>
  Object.values(BaseLegalLgpd).map((b) => ({ valor: b, rotulo: t.lgpd.basesLegais[b] ?? b })),
);

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      titulo.value = '';
      descricao.value = '';
      categoriaId.value = props.categorias[0]?.id ?? null;
      publicadoEm.value = new Date().toISOString();
      finalidadeImagem.value = '';
      regra.value = { visibilidade: Visibilidade.PUBLICO, criterios: [] };
      erro.value = null;
      upload.limpar();
    }
  },
);

async function aoSelecionarFotos(evento: Event): Promise<void> {
  const input = evento.target as HTMLInputElement;
  const arquivos = Array.from(input.files ?? []);
  input.value = '';
  if (arquivos.length > 0) await upload.adicionarArquivos(arquivos);
}

async function enviar(): Promise<void> {
  erro.value = null;
  if (!categoriaId.value) {
    erro.value = t.validacao.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const album = await criarAlbum({
      titulo: titulo.value.trim(),
      descricao: descricao.value.trim() || null,
      categoria_id: categoriaId.value,
      publicado_em: publicadoEm.value,
      regra: regra.value,
      base_legal: baseLegal.value,
      finalidade_imagem: finalidadeImagem.value.trim() || null,
      fotos_anexo_ids: upload.anexoIdsConcluidos.value,
    });
    emit('salvo', album.id);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tg.novoAlbum" largura="lg" @fechar="emit('fechar')">
    <form id="form-album" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="tg.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="categoriaId" :rotulo="tg.campos.categoria" :opcoes="opcoesCategoria" obrigatorio />
        <CampoData v-model="publicadoEm" :rotulo="tg.campos.publicadoEm" />
      </div>
      <CampoAreaTexto v-model="descricao" :rotulo="tg.campos.descricao" :linhas="2" />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="baseLegal" :rotulo="tg.campos.baseLegal" :opcoes="opcoesBaseLegal" obrigatorio />
        <CampoTexto v-model="finalidadeImagem" :rotulo="tg.campos.finalidadeImagem" />
      </div>

      <div>
        <span class="rotulo-campo">{{ tg.enviarFotos }}</span>
        <label class="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-borda bg-canvas px-4 text-sm font-medium text-primaria hover:bg-primaria-suave">
          {{ tg.enviarFotos }}
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" class="sr-only" @change="aoSelecionarFotos" />
        </label>
        <div v-if="upload.total.value > 0" class="mt-2 space-y-2 rounded-lg border border-borda bg-canvas p-3">
          <div class="flex items-center justify-between text-xs font-medium text-texto-secundario">
            <span class="numeros">{{ tg.progressoEnvio(upload.concluidas.value, upload.total.value) }} ({{ upload.percentual.value }}%)</span>
            <BotaoBase v-if="upload.falhas.value > 0" variante="secundario" tamanho="sm" @click="upload.reenviarFalhas()">{{ tg.reenviarFalhas }}</BotaoBase>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-borda">
            <div class="h-full bg-primaria transition-[width] duration-200" :style="{ width: `${upload.percentual.value}%` }" />
          </div>
        </div>
      </div>

      <SeletorVisibilidade v-model="regra" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-album" :carregando="salvando || upload.processando.value">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
