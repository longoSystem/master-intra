<script setup lang="ts">
import { LogOut } from 'lucide-vue-next';
import { useRouter } from 'vue-router';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import MarcaEmpresa from '@/componentes/layout/MarcaEmpresa.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import { useEmpresaStore } from '@/stores/empresa';

/** Layout enxuto para usuário externo (RN-EXT-01: sem menu interno, busca, feed ou perfis). */
const t = useMensagens();
const auth = useAuthStore();
const empresa = useEmpresaStore();
const roteador = useRouter();

async function sair(): Promise<void> {
  await auth.sair();
  await roteador.replace({ name: 'login' });
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-texto">
    <header class="sticky top-0 z-20 border-b border-borda bg-superficie/95 backdrop-blur-sm">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div class="flex items-center gap-3">
          <MarcaEmpresa :nome="empresa.nomeExibicao" />
          <span class="hidden text-sm font-medium text-texto-secundario sm:inline">{{ t.extranet.tituloPortal }}</span>
        </div>
        <div class="flex items-center gap-3">
          <span v-if="auth.usuario" class="hidden text-sm text-texto-secundario sm:inline">{{ auth.usuario.nome }}</span>
          <BotaoBase variante="fantasma" tamanho="sm" :icone="LogOut" @click="sair">
            {{ t.extranet.sair }}
          </BotaoBase>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <RouterView />
    </main>
  </div>
</template>
