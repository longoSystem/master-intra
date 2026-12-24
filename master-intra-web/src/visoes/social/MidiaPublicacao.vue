<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Download, ImageOff } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';
import { baixarAnexo } from '@/servicos/social';
import { baixarArquivo } from '@/utils/arquivo';

/** Mídia protegida da publicação; cartões automáticos permitem baixar a imagem (RF-SOC-07). */
const props = defineProps<{ anexoId: number; indice: number; permitirDownload?: boolean }>();
const t = useMensagens();
const url = ref<string | null>(null);
const video = ref(false);
const falhou = ref(false);
let blob: Blob | null = null;

onMounted(async () => {
  try {
    blob = await baixarAnexo(props.anexoId);
    video.value = blob.type.startsWith('video/');
    url.value = URL.createObjectURL(blob);
  } catch {
    falhou.value = true;
  }
});

onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});

function baixar(): void {
  if (blob) baixarArquivo(blob, `cartao-${props.anexoId}.${blob.type.split('/')[1] ?? 'png'}`);
}
</script>

<template>
  <figure class="relative overflow-hidden rounded-lg border border-borda bg-canvas">
    <div v-if="falhou" class="flex min-h-[120px] items-center justify-center gap-2 text-sm text-texto-apagado">
      <ImageOff class="size-4" aria-hidden="true" /> {{ t.social.cartao.midiaIndisponivel }}
    </div>
    <div v-else-if="!url" class="min-h-[160px] animate-pulse bg-borda/40 motion-reduce:animate-none" aria-hidden="true" />
    <video v-else-if="video" :src="url" controls class="max-h-[420px] w-full" :aria-label="t.social.cartao.midia(indice)" />
    <img v-else :src="url" :alt="t.social.cartao.midia(indice)" class="max-h-[420px] w-full object-cover" loading="lazy" />
    <button
      v-if="permitirDownload && url"
      type="button"
      class="absolute bottom-2 right-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-superficie/95 px-3 text-xs font-semibold text-texto shadow-sm transition-colors duration-150 hover:bg-superficie focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      @click="baixar"
    >
      <Download class="size-4" aria-hidden="true" /> {{ t.social.cartao.baixarCartao }}
    </button>
  </figure>
</template>
