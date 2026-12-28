<script setup lang="ts">
import { computed, ref } from 'vue';
import { Image } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import AbaBlogs from '@/visoes/canais/AbaBlogs.vue';
import AbaHotsites from '@/visoes/canais/AbaHotsites.vue';
import AbaNewsletters from '@/visoes/canais/AbaNewsletters.vue';
import AbaTvCorporativa from '@/visoes/canais/AbaTvCorporativa.vue';

type AbaCanais = 'blogs' | 'hotsites' | 'newsletters' | 'tv';

/** RF-CAN-01..08: Canais editoriais (Blogs, Hotsites, Newsletters, TV Corporativa e Banners). */
const t = useMensagens();
const tc = t.canais;
const auth = useAuthStore();

const podeGerenciar = computed(() => auth.pode('CAN', 'GERENCIAR'));
const aba = ref<AbaCanais>('blogs');

const abas = computed<Aba<AbaCanais>[]>(() => {
  const base: Aba<AbaCanais>[] = [
    { valor: 'blogs', rotulo: tc.abas.blogs },
    { valor: 'hotsites', rotulo: tc.abas.hotsites },
  ];
  if (podeGerenciar.value) {
    base.push(
      { valor: 'newsletters', rotulo: tc.abas.newsletters },
      { valor: 'tv', rotulo: tc.abas.tv },
    );
  }
  return base;
});
</script>

<template>
  <LayoutModulo
    :titulo="tc.titulo"
    :subtitulo="tc.subtitulo"
    :migalhas="[{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: tc.titulo }]"
  >
    <template #acoes>
      <RouterLink
        v-if="podeGerenciar"
        to="/banners"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-borda bg-superficie px-4 text-sm font-semibold text-texto hover:bg-canvas"
      >
        <Image class="h-4 w-4 text-primaria" aria-hidden="true" />
        {{ tc.gerenciarBanners }}
      </RouterLink>
    </template>

    <div class="space-y-5">
      <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="tc.titulo" />

      <AbaBlogs v-if="aba === 'blogs'" />
      <AbaHotsites v-else-if="aba === 'hotsites'" />
      <AbaNewsletters v-else-if="aba === 'newsletters' && podeGerenciar" />
      <AbaTvCorporativa v-else-if="aba === 'tv' && podeGerenciar" />
    </div>
  </LayoutModulo>
</template>
