<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { MessagesSquare } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useFeed } from '@/composables/useFeed';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import CartaoPublicacao from '@/visoes/social/CartaoPublicacao.vue';
import CompositorPublicacao from '@/visoes/social/CompositorPublicacao.vue';

/**
 * RF-SOC-04: feed cronológico com carregamento contínuo (sentinela) e botão acessível "carregar mais".
 * Reutilizado na página inicial, na linha do tempo do perfil (usuarioId) e no módulo Linha do tempo.
 */
const props = withDefaults(
  defineProps<{ usuarioId?: number; alvo?: { id: number; nome: string } | null; limite?: number; compacto?: boolean; continuo?: boolean }>(),
  { usuarioId: undefined, alvo: null, limite: 10, compacto: false, continuo: true },
);
const t = useMensagens();
const tf = t.social.feed;
const auth = useAuthStore();
const feed = useFeed({ limite: props.limite, usuarioId: () => props.usuarioId });
const { fixadas, itens, carregando, carregandoMais, erro, erroMais, vazio, temMais } = feed;
const sentinela = ref<HTMLElement | null>(null);
let observador: IntersectionObserver | null = null;

const podePublicar = computed(() => auth.pode('SOC', 'CRIAR'));

onMounted(() => {
  void feed.carregar();
  if (props.continuo && typeof IntersectionObserver !== 'undefined') {
    observador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting) && !erroMais.value) void feed.carregarMais();
    }, { rootMargin: '200px' });
  }
});
watch(sentinela, (el, anterior) => {
  if (anterior) observador?.unobserve(anterior);
  if (el) observador?.observe(el);
});
watch(() => props.usuarioId, () => void feed.carregar());
onBeforeUnmount(() => observador?.disconnect());
</script>

<template>
  <div class="flex flex-col gap-4">
    <CompositorPublicacao v-if="podePublicar" :alvo="alvo" @publicada="feed.inserir" />

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" :compacto="compacto" @tentar="feed.carregar" />
    <EstadoVazio v-else-if="vazio" :compacto="compacto" :icone="MessagesSquare" :titulo="tf.vazio" :texto="tf.vazioTexto" />
    <template v-else>
      <ul class="flex flex-col gap-3" :aria-label="tf.lista" aria-live="polite" :aria-busy="carregandoMais">
        <li v-for="pub in fixadas" :key="`f-${pub.id}`">
          <CartaoPublicacao :pub="pub" fixada @atualizada="feed.substituir" @removida="feed.remover" />
        </li>
        <li v-for="pub in itens" :key="pub.id">
          <CartaoPublicacao :pub="pub" @atualizada="feed.substituir" @removida="feed.remover" />
        </li>
      </ul>
      <div class="flex flex-col items-center gap-2">
        <template v-if="temMais">
          <div ref="sentinela" class="h-px w-full" aria-hidden="true" />
          <p v-if="erroMais" class="text-sm text-perigo" role="alert">{{ erroMais }}</p>
          <BotaoBase variante="secundario" tamanho="sm" :carregando="carregandoMais" @click="feed.carregarMais">{{ tf.carregarMais }}</BotaoBase>
        </template>
        <p v-else class="text-xs text-texto-apagado">{{ tf.fim }}</p>
      </div>
    </template>
  </div>
</template>
