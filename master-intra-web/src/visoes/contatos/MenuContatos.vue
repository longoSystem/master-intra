<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { BookUser, Users } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';

/** Navegação lateral do módulo: guia de colaboradores e agenda externa. */
const t = useMensagens();
const rota = useRoute();
const itens = [
  { nome: 'contatos', rotulo: t.contatos.abas.colaboradores, icone: Users },
  { nome: 'contatos-agenda', rotulo: t.contatos.abas.agenda, icone: BookUser },
] as const;
</script>

<template>
  <ul class="flex gap-1 lg:flex-col">
    <li v-for="m in itens" :key="m.nome">
      <RouterLink
        :to="{ name: m.nome }"
        class="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
        :class="rota.name === m.nome ? 'bg-primaria-suave text-primaria' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
        :aria-current="rota.name === m.nome ? 'page' : undefined"
      >
        <component :is="m.icone" class="size-4" aria-hidden="true" />{{ m.rotulo }}
      </RouterLink>
    </li>
  </ul>
</template>
