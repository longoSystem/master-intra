<script setup lang="ts">
import { computed } from 'vue';
import { Newspaper } from 'lucide-vue-next';
import { useImagemProtegida } from '@/composables/useImagemProtegida';
import { useMensagens } from '@/composables/useMensagens';
import { baixarImagemNoticia } from '@/servicos/noticias';

/** Capa protegida (blob autenticado); sem imagem, um placeholder neutro sem texto decorativo. */
const props = withDefaults(defineProps<{ noticiaId: number; possuiImagem: boolean; alt?: string | null; classe?: string }>(), { alt: null, classe: 'aspect-video' });
const t = useMensagens();
const chave = computed(() => (props.possuiImagem ? props.noticiaId : null));
const { url, falhou } = useImagemProtegida(chave, baixarImagemNoticia);
</script>

<template>
  <div class="overflow-hidden bg-canvas" :class="classe">
    <img v-if="url && !falhou" :src="url" :alt="alt ?? ''" class="size-full object-cover" loading="lazy" />
    <div v-else class="grid size-full place-items-center text-texto-apagado" role="img" :aria-label="t.noticias.semImagem">
      <Newspaper class="size-8" aria-hidden="true" />
    </div>
  </div>
</template>
