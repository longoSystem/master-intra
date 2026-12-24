<script setup lang="ts">
import { useRouter } from 'vue-router';
import { Bell, CheckCheck } from 'lucide-vue-next';
import type { NotificacaoDto } from '@master-intra/contratos';
import MenuSuspenso from '@/componentes/layout/MenuSuspenso.vue';
import Contador from '@/componentes/base/Contador.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useNotificacoesStore } from '@/stores/notificacoes';
import { useToastStore } from '@/stores/toast';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { formatarRelativo } from '@/utils/formatacao';
import { linkInterno } from '@/utils/modulos';

/** RF-NOT-01..03: dropdown com as últimas notificações, marcar lida/todas. */
defineProps<{ total: number }>();
const store = useNotificacoesStore();
const toast = useToastStore();
const router = useRouter();
const t = useMensagens();

async function abrir(item: NotificacaoDto, fechar: (devolverFoco?: boolean) => void): Promise<void> {
  try {
    if (!item.lida) await store.marcarLida(item.id);
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  }
  fechar();
  if (item.link && linkInterno(item.link)) void router.push(item.link);
  else if (item.link) window.open(item.link, '_blank', 'noopener');
}

async function marcarTodas(): Promise<void> {
  try {
    toast.sucesso(t.notificacoes.todasMarcadas(await store.marcarTodas()));
  } catch (erro) {
    toast.erro(extrairErro(erro).mensagem);
  }
}
</script>

<template>
  <MenuSuspenso :rotulo="t.layout.notificacoes" @abrir="store.carregarRecentes()">
    <template #gatilho>
      <Bell class="h-5 w-5" aria-hidden="true" />
      <span class="absolute -right-0.5 -top-0.5"><Contador :valor="total" :rotulo="t.layout.notificacoes" /></span>
    </template>
    <template #default="{ fechar }">
      <div class="flex items-center justify-between border-b border-borda px-4 py-3">
        <h2 class="text-sm font-semibold">{{ t.notificacoes.titulo }}</h2>
        <button
          type="button"
          class="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 text-xs font-semibold text-primaria hover:bg-primaria-suave disabled:opacity-50"
          :disabled="store.naoLidas === 0"
          @click="marcarTodas"
        >
          <CheckCheck class="h-4 w-4" aria-hidden="true" />{{ t.notificacoes.marcarTodas }}
        </button>
      </div>
      <div class="max-h-[60vh] overflow-y-auto">
        <div v-if="store.carregando && store.recentes.length === 0" class="p-4"><EstadoCarregando /></div>
        <EstadoErro v-else-if="store.erro" compacto @tentar="store.carregarRecentes()" />
        <EstadoVazio v-else-if="store.recentes.length === 0" compacto :titulo="t.notificacoes.vazio" />
        <ul v-else class="divide-y divide-borda">
          <li v-for="item in store.recentes" :key="item.id">
            <button type="button" class="flex w-full gap-3 px-4 py-3 text-left hover:bg-canvas" @click="abrir(item, fechar)">
              <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" :class="item.lida ? 'bg-transparent' : 'bg-primaria'" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm" :class="item.lida ? 'text-texto-secundario' : 'font-semibold text-texto'">{{ item.titulo }}</span>
                <span v-if="item.texto" class="line-clamp-2 block text-xs text-texto-apagado">{{ item.texto }}</span>
                <span class="mt-0.5 block text-xs text-texto-apagado">
                  {{ formatarRelativo(item.atualizado_em) }}
                  <template v-if="item.quantidade > 1"> · {{ t.notificacoes.agrupadas(item.quantidade) }}</template>
                  <span class="sr-only"> · {{ item.lida ? t.notificacoes.lida : t.notificacoes.naoLida }}</span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </div>
      <RouterLink to="/notificacoes" class="block border-t border-borda px-4 py-3 text-center text-sm font-semibold text-primaria hover:bg-canvas" @click="fechar()">
        {{ t.notificacoes.verCentral }}
      </RouterLink>
    </template>
  </MenuSuspenso>
</template>
