<script setup lang="ts">
import { CalendarDays, Menu, Megaphone, Search } from 'lucide-vue-next';
import type { ContadoresInicioDto, GrupoMenuInicioDto } from '@master-intra/contratos';
import BuscaGlobal from '@/componentes/layout/BuscaGlobal.vue';
import CentralNotificacoes from '@/componentes/layout/CentralNotificacoes.vue';
import MenuUsuario from '@/componentes/layout/MenuUsuario.vue';
import MarcaEmpresa from '@/componentes/layout/MarcaEmpresa.vue';
import Contador from '@/componentes/base/Contador.vue';
import { useMensagens } from '@/composables/useMensagens';

/** Cabeçalho fixo: marca, busca global, 3 contadores (RF-INI-04) e menu do usuário. */
defineProps<{
  nomeEmpresa: string;
  grupos: readonly GrupoMenuInicioDto[];
  contadores: ContadoresInicioDto;
  nomeUsuario: string;
  emailUsuario: string;
  drawerAberto: boolean;
}>();
const emit = defineEmits<{ abrirMenu: []; sair: [] }>();
const t = useMensagens();
</script>

<template>
  <header class="fixed inset-x-0 top-0 z-30 flex h-cabecalho items-center gap-2 border-b border-borda bg-superficie/95 px-3 backdrop-blur sm:gap-4 sm:px-4">
    <button
      type="button"
      class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario hover:bg-canvas lg:hidden"
      :aria-label="t.layout.abrirMenu"
      :aria-expanded="drawerAberto"
      aria-controls="menu-movel"
      @click="emit('abrirMenu')"
    >
      <Menu class="h-5 w-5" aria-hidden="true" />
    </button>
    <RouterLink to="/" class="shrink-0 rounded-lg lg:w-[calc(var(--largura-menu)-1rem)]">
      <MarcaEmpresa :nome="nomeEmpresa" />
    </RouterLink>
    <div class="hidden flex-1 sm:flex"><BuscaGlobal :grupos="grupos" /></div>
    <div class="ml-auto flex items-center gap-0.5">
      <RouterLink to="/busca" class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario hover:bg-canvas sm:hidden" :aria-label="t.layout.buscar">
        <Search class="h-5 w-5" aria-hidden="true" />
      </RouterLink>
      <RouterLink to="/avisos" class="relative flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario hover:bg-canvas hover:text-texto" :aria-label="t.layout.avisos">
        <Megaphone class="h-5 w-5" aria-hidden="true" />
        <span class="absolute -right-0.5 -top-0.5"><Contador :valor="contadores.avisos" :rotulo="t.layout.avisos" /></span>
      </RouterLink>
      <RouterLink to="/agenda" class="relative flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario hover:bg-canvas hover:text-texto" :aria-label="t.layout.agenda">
        <CalendarDays class="h-5 w-5" aria-hidden="true" />
        <span class="absolute -right-0.5 -top-0.5"><Contador :valor="contadores.agenda" :rotulo="t.layout.agenda" /></span>
      </RouterLink>
      <CentralNotificacoes :total="contadores.notificacoes" />
      <MenuUsuario :nome="nomeUsuario" :email="emailUsuario" @sair="emit('sair')" />
    </div>
  </header>
</template>
