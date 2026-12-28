<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ExternalLink } from 'lucide-vue-next';
import { TipoBlocoHotsite, type HotsiteDto } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { detalharHotsitePorSlug } from '@/servicos/canais';
import { ehNaoEncontrado } from '@/servicos/erros';

/** RF-CAN-03: Página pública/interna do hotsite renderizada por blocos tipados. */
const rota = useRoute();
const roteador = useRouter();
const t = useMensagens();

const hotsite = ref<HotsiteDto | null>(null);
const carregando = ref(true);
const erro = ref(false);

async function carregar(): Promise<void> {
  const slug = String(rota.params['slug'] ?? '');
  if (!slug) {
    void roteador.replace({ name: 'sem-acesso' });
    return;
  }
  carregando.value = true;
  erro.value = false;
  try {
    hotsite.value = await detalharHotsitePorSlug(slug);
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      void roteador.replace({ name: 'sem-acesso' });
      return;
    }
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo
    :titulo="hotsite?.titulo ?? t.canais.abas.hotsites"
    :migalhas="[{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: t.canais.titulo, para: '/canais' }, { rotulo: hotsite?.titulo ?? '' }]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <div v-else-if="hotsite" class="space-y-6">
      <section
        v-for="bloco in [...hotsite.blocos].sort((a, b) => a.ordem - b.ordem)"
        :key="bloco.id"
        class="superficie p-6"
      >
        <template v-if="bloco.configuracao.tipo === TipoBlocoHotsite.TEXTO">
          <h2 v-if="bloco.configuracao.titulo" class="mb-2 text-xl font-bold text-texto">{{ bloco.configuracao.titulo }}</h2>
          <div class="prose max-w-none text-texto-secundario" v-html="bloco.configuracao.html" />
        </template>
        <template v-else-if="bloco.configuracao.tipo === TipoBlocoHotsite.IMAGEM">
          <img
            v-if="bloco.configuracao.url"
            :src="bloco.configuracao.url"
            :alt="bloco.configuracao.legenda ?? hotsite.titulo"
            class="max-h-96 w-full rounded-xl object-cover"
          />
          <p v-if="bloco.configuracao.legenda" class="mt-2 text-xs text-texto-apagado">{{ bloco.configuracao.legenda }}</p>
        </template>
        <template v-else-if="bloco.configuracao.tipo === TipoBlocoHotsite.VIDEO">
          <h2 v-if="bloco.configuracao.titulo" class="mb-2 text-lg font-bold text-texto">{{ bloco.configuracao.titulo }}</h2>
          <a :href="bloco.configuracao.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 text-sm font-semibold text-primaria hover:underline">
            <ExternalLink class="h-4 w-4" aria-hidden="true" />
            {{ bloco.configuracao.url }}
          </a>
        </template>
        <template v-else-if="bloco.configuracao.tipo === TipoBlocoHotsite.BOTAO">
          <a
            :href="bloco.configuracao.url"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primaria px-5 text-sm font-semibold text-white hover:bg-primaria-hover"
          >
            {{ bloco.configuracao.rotulo }}
            <ExternalLink class="h-4 w-4" aria-hidden="true" />
          </a>
        </template>
        <template v-else-if="bloco.configuracao.tipo === TipoBlocoHotsite.FORMULARIO">
          <h3 class="mb-3 text-base font-bold text-texto">{{ bloco.configuracao.titulo }}</h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <div v-for="campo in bloco.configuracao.campos" :key="campo.nome">
              <label class="mb-1 block text-sm font-medium text-texto">
                {{ campo.nome }} <span v-if="campo.obrigatorio" class="text-perigo">*</span>
              </label>
              <input type="text" class="min-h-[44px] w-full rounded-lg border border-borda bg-canvas px-3 text-sm" />
            </div>
          </div>
        </template>
      </section>
    </div>
  </LayoutModulo>
</template>
