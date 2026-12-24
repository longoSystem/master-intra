<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { ComunicadoResumoDto } from '@master-intra/contratos';
import CabecalhoApp from '@/componentes/layout/CabecalhoApp.vue';
import MenuLateral from '@/componentes/layout/MenuLateral.vue';
import AvisoInatividade from '@/componentes/layout/AvisoInatividade.vue';
import JanelaComunicadosPendentes from '@/componentes/layout/JanelaComunicadosPendentes.vue';
import PainelLateral from '@/componentes/base/PainelLateral.vue';
import { useAuthStore } from '@/stores/auth';
import { useEmpresaStore } from '@/stores/empresa';
import { useLayoutStore } from '@/stores/layout';
import { useInatividade, LIMITE_INATIVIDADE_ADMIN_MS, LIMITE_INATIVIDADE_PADRAO_MS } from '@/composables/useInatividade';
import { useMensagens } from '@/composables/useMensagens';
import { buscarComunicadosPendentes } from '@/servicos/inicio';

const INTERVALO_CONTADORES_MS = 60_000;

const auth = useAuthStore();
const empresa = useEmpresaStore();
const layout = useLayoutStore();
const route = useRoute();
const router = useRouter();
const t = useMensagens();

const pendentes = ref<ComunicadoResumoDto[]>([]);
const janelaAberta = ref(false);
let temporizador: number | undefined;

const limite = computed(() => (auth.ehAdministrador ? LIMITE_INATIVIDADE_ADMIN_MS : LIMITE_INATIVIDADE_PADRAO_MS));

async function sair(expirada = false): Promise<void> {
  await auth.sair();
  layout.limpar();
  await router.replace({ name: 'login', query: expirada ? { expirada: '1' } : {} });
}

const inatividade = useInatividade(limite, () => void sair(true));

/** RN-INI-01: só abre se houver ao menos um comunicado sem resposta; uma vez por entrada. */
async function verificarPendentes(): Promise<void> {
  if (auth.janelaPendentesExibida) return;
  auth.janelaPendentesExibida = true;
  try {
    const resposta = await buscarComunicadosPendentes();
    pendentes.value = resposta.itens;
    janelaAberta.value = resposta.exibir_janela && resposta.itens.length > 0;
  } catch {
    // Falha silenciosa: a pendência também aparece no painel "Minhas pendências".
  }
}

function detalhar(id: number): void {
  janelaAberta.value = false;
  void router.push(`/comunicados/${id}`);
}

watch(
  () => route.fullPath,
  () => {
    layout.drawerAberto = false;
  },
);

onMounted(() => {
  if (!layout.menuCarregado) void layout.carregarMenu();
  void layout.atualizarContadores();
  void verificarPendentes();
  temporizador = window.setInterval(() => void layout.atualizarContadores(), INTERVALO_CONTADORES_MS);
});

onBeforeUnmount(() => window.clearInterval(temporizador));
</script>

<template>
  <div class="min-h-screen bg-canvas">
    <a href="#conteudo" class="sr-only-focavel">{{ t.layout.pularConteudo }}</a>
    <CabecalhoApp
      :nome-empresa="empresa.nomeExibicao"
      :grupos="layout.menu"
      :contadores="layout.contadores"
      :nome-usuario="auth.usuario?.nome ?? ''"
      :email-usuario="auth.usuario?.email ?? ''"
      :drawer-aberto="layout.drawerAberto"
      @abrir-menu="layout.drawerAberto = true"
      @sair="sair()"
    />

    <aside
      class="fixed bottom-0 left-0 top-cabecalho z-20 hidden border-r border-borda bg-superficie transition-[width] duration-200 lg:block"
      :class="layout.compacto ? 'w-menu-compacto' : 'w-menu'"
    >
      <MenuLateral
        :grupos="layout.menu"
        :carregado="layout.menuCarregado"
        :erro="layout.menuErro"
        :compacto="layout.compacto"
        @alternar="layout.alternarCompacto()"
        @tentar="layout.carregarMenu()"
      />
    </aside>

    <PainelLateral :aberto="layout.drawerAberto" :titulo="t.layout.menuPrincipal" lado="esquerda" @fechar="layout.drawerAberto = false">
      <div id="menu-movel" class="-mx-5 -my-4 h-full">
        <MenuLateral
          :grupos="layout.menu"
          :carregado="layout.menuCarregado"
          :erro="layout.menuErro"
          :exibir-alternador="false"
          @navegar="layout.drawerAberto = false"
          @tentar="layout.carregarMenu()"
        />
      </div>
    </PainelLateral>

    <main
      id="conteudo"
      tabindex="-1"
      class="min-h-screen pt-cabecalho transition-[padding] duration-200 focus:outline-none"
      :class="layout.compacto ? 'lg:pl-menu-compacto' : 'lg:pl-menu'"
    >
      <RouterView />
    </main>

    <AvisoInatividade :aberto="inatividade.avisoVisivel.value" :segundos="inatividade.segundosRestantes.value" @continuar="inatividade.continuar()" @sair="sair()" />
    <JanelaComunicadosPendentes :aberto="janelaAberta" :itens="pendentes" @fechar="janelaAberta = false" @detalhar="detalhar" />
  </div>
</template>
