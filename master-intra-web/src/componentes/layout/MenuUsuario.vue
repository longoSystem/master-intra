<script setup lang="ts">
import { ChevronDown, LogOut, MonitorSmartphone, SlidersHorizontal, UserRound } from 'lucide-vue-next';
import MenuSuspenso from '@/componentes/layout/MenuSuspenso.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import { useMensagens } from '@/composables/useMensagens';

defineProps<{ nome: string; email: string }>();
const emit = defineEmits<{ sair: [] }>();
const t = useMensagens();
const itens = [
  { para: '/perfil', rotulo: t.layout.meuPerfil, icone: UserRound },
  { para: '/conta/sessoes', rotulo: t.layout.sessoes, icone: MonitorSmartphone },
  { para: '/notificacoes?aba=preferencias', rotulo: t.layout.preferencias, icone: SlidersHorizontal },
] as const;
</script>

<template>
  <MenuSuspenso :rotulo="t.layout.menuUsuario">
    <template #gatilho>
      <Avatar :nome="nome" tamanho="sm" />
      <ChevronDown class="hidden h-4 w-4 sm:block" aria-hidden="true" />
    </template>
    <template #default="{ fechar }">
      <div class="border-b border-borda px-4 py-3">
        <p class="truncate text-sm font-semibold text-texto">{{ nome }}</p>
        <p class="truncate text-xs text-texto-apagado">{{ email }}</p>
      </div>
      <ul class="py-1">
        <li v-for="item in itens" :key="item.para">
          <RouterLink :to="item.para" class="flex min-h-[44px] items-center gap-3 px-4 text-sm text-texto-secundario hover:bg-canvas hover:text-texto" @click="fechar()">
            <component :is="item.icone" class="h-4 w-4" aria-hidden="true" />{{ item.rotulo }}
          </RouterLink>
        </li>
        <li class="border-t border-borda">
          <button type="button" class="flex min-h-[44px] w-full items-center gap-3 px-4 text-sm text-perigo hover:bg-perigo-suave" @click="emit('sair')">
            <LogOut class="h-4 w-4" aria-hidden="true" />{{ t.layout.sair }}
          </button>
        </li>
      </ul>
    </template>
  </MenuSuspenso>
</template>
