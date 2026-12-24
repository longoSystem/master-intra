<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ShieldCheck } from 'lucide-vue-next';
import type { FichaMedicaDto } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import ResumoFichaMedica from '@/visoes/perfil/ResumoFichaMedica.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado } from '@/servicos/erros';
import { buscarFichaColega } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';

/** Ficha de um colega: só com concessão vigente; sem ela a API responde 404 e mostramos "não encontrado" (CA-04). */
const t = useMensagens();
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const usuarioId = computed(() => Number(rota.params['usuarioId']));
const ficha = ref<FichaMedicaDto | null>(null);
const carregando = ref(true);
const erro = ref(false);

const migalhas = computed(() => [
  { rotulo: t.comum.inicioMigalha, para: '/' },
  { rotulo: t.perfil.tituloColega, para: `/perfil/${usuarioId.value}` },
  { rotulo: t.perfil.ficha.tituloColega },
]);

async function carregar(): Promise<void> {
  if (!Number.isInteger(usuarioId.value) || usuarioId.value <= 0) {
    void roteador.replace({ name: 'sem-acesso' });
    return;
  }
  if (usuarioId.value === auth.usuario?.id) {
    void roteador.replace({ path: '/perfil', query: { aba: 'ficha' } });
    return;
  }
  carregando.value = true;
  erro.value = false;
  try {
    ficha.value = await buscarFichaColega(usuarioId.value);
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
  <LayoutModulo :titulo="t.perfil.ficha.tituloColega" :subtitulo="t.perfil.ficha.subtituloColega" :migalhas="migalhas">
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <template v-else-if="ficha">
      <p class="mb-4 flex items-center gap-2 text-sm text-texto-secundario">
        <ShieldCheck class="h-4 w-4 text-primaria" aria-hidden="true" />
        {{ ficha.escopo ? t.perfil.ficha.escopos[ficha.escopo] : '' }}
      </p>
      <ResumoFichaMedica :ficha="ficha" />
    </template>
  </LayoutModulo>
</template>
