<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { BaseLegalLgpd, OrigemVideo, Visibilidade, type AnexoDto, type CategoriaGaleriaDto, type RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { salvarVideo } from '@/servicos/galerias';
import { extrairErro } from '@/servicos/erros';

const props = defineProps<{ aberto: boolean; categorias: readonly CategoriaGaleriaDto[] }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const tg = t.galerias;

const titulo = ref('');
const descricao = ref('');
const categoriaId = ref<number | null>(null);
const publicadoEm = ref<string | null>(new Date().toISOString());
const origem = ref<OrigemVideo>(OrigemVideo.LINK);
const url = ref('');
const anexos = ref<AnexoDto[]>([]);
const baseLegal = ref<BaseLegalLgpd>(BaseLegalLgpd.LEGITIMO_INTERESSE);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvando = ref(false);
const erro = ref<string | null>(null);

const opcoesCategoria = computed(() => props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })));
const opcoesBaseLegal = computed(() =>
  Object.values(BaseLegalLgpd).map((b) => ({ valor: b, rotulo: t.lgpd.basesLegais[b] ?? b })),
);
const opcoesOrigem = [
  { valor: OrigemVideo.LINK, rotulo: tg.origensVideo.LINK },
  { valor: OrigemVideo.ARQUIVO, rotulo: tg.origensVideo.ARQUIVO },
];

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      titulo.value = '';
      descricao.value = '';
      categoriaId.value = props.categorias[0]?.id ?? null;
      publicadoEm.value = new Date().toISOString();
      origem.value = OrigemVideo.LINK;
      url.value = '';
      anexos.value = [];
      regra.value = { visibilidade: Visibilidade.PUBLICO, criterios: [] };
      erro.value = null;
    }
  },
);

async function enviar(): Promise<void> {
  erro.value = null;
  if (!categoriaId.value) {
    erro.value = t.validacao.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    await salvarVideo(null, {
      titulo: titulo.value.trim(),
      descricao: descricao.value.trim() || null,
      categoria_id: categoriaId.value,
      publicado_em: publicadoEm.value,
      regra: regra.value,
      base_legal: baseLegal.value,
      origem: origem.value,
      url: origem.value === OrigemVideo.LINK ? url.value.trim() : undefined,
      anexo_id: origem.value === OrigemVideo.ARQUIVO ? anexos.value[0]?.id : undefined,
    });
    emit('salvo');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tg.novoVideo" largura="lg" @fechar="emit('fechar')">
    <form id="form-video" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="tg.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="categoriaId" :rotulo="tg.campos.categoria" :opcoes="opcoesCategoria" obrigatorio />
        <CampoData v-model="publicadoEm" :rotulo="tg.campos.publicadoEm" />
      </div>
      <ControleSegmentado v-model="origem" :opcoes="opcoesOrigem" :rotulo="tg.campos.origemVideo" />
      <CampoTexto v-if="origem === OrigemVideo.LINK" v-model="url" :rotulo="tg.campos.linkVideo" placeholder="https://www.youtube.com/watch?v=..." obrigatorio />
      <UploadAnexos v-else v-model="anexos" :maximo="1" aceitar="video/mp4,video/webm" :rotulo="tg.campos.arquivoVideo" />
      <CampoAreaTexto v-model="descricao" :rotulo="tg.campos.descricao" :linhas="2" />
      <CampoSelecao v-model="baseLegal" :rotulo="tg.campos.baseLegal" :opcoes="opcoesBaseLegal" obrigatorio />
      <SeletorVisibilidade v-model="regra" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-video" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
