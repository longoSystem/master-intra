<script setup lang="ts">
import { Home, PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next';
import type { GrupoMenuInicioDto } from '@master-intra/contratos';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { iconeModulo, ROTA_MODULO } from '@/utils/modulos';

/**
 * RF-INI-01..03: menu agrupado (Comunicação/Produtividade/Colaboração) montado
 * pelo backend conforme as permissões; recolhível no desktop.
 */
withDefaults(
  defineProps<{
    grupos: readonly GrupoMenuInicioDto[];
    carregado: boolean;
    erro?: boolean;
    compacto?: boolean;
    exibirAlternador?: boolean;
  }>(),
  { erro: false, compacto: false, exibirAlternador: true },
);
const emit = defineEmits<{ alternar: []; navegar: []; tentar: [] }>();
const t = useMensagens();
</script>

<template>
  <nav :aria-label="t.layout.menuPrincipal" class="flex h-full flex-col">
    <div class="flex-1 overflow-y-auto px-2 py-3">
      <RouterLink
        to="/"
        class="group flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
        exact-active-class="!bg-primaria-suave !text-primaria"
        :title="compacto ? t.layout.inicio : undefined"
        @click="emit('navegar')"
      >
        <Home class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span :class="compacto ? 'sr-only' : ''">{{ t.layout.inicio }}</span>
      </RouterLink>

      <div v-if="!carregado" class="px-3 py-2"><EstadoCarregando :linhas="6" /></div>
      <EstadoErro v-else-if="erro" compacto @tentar="emit('tentar')" />
      <template v-else>
        <section v-for="grupo in grupos" :key="grupo.grupo" class="mt-4" :aria-labelledby="`grupo-${grupo.grupo}`">
          <h2
            :id="`grupo-${grupo.grupo}`"
            class="mb-1 px-3 text-[0.6875rem] font-bold uppercase tracking-wider text-texto-apagado"
            :class="compacto ? 'sr-only' : ''"
          >
            {{ t.layout.grupos[grupo.grupo] }}
          </h2>
          <div v-if="compacto" class="mx-3 mb-1 border-t border-borda" aria-hidden="true" />
          <ul class="space-y-0.5">
            <li v-for="modulo in grupo.modulos" :key="modulo.codigo">
              <RouterLink
                :to="ROTA_MODULO[modulo.codigo]"
                class="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium text-texto-secundario hover:bg-canvas hover:text-texto"
                active-class="!bg-primaria-suave !text-texto"
                :title="compacto ? modulo.rotulo : undefined"
                @click="emit('navegar')"
              >
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                  :style="{ backgroundColor: `${modulo.cor}1A`, color: modulo.cor }"
                  aria-hidden="true"
                >
                  <component :is="iconeModulo(modulo.icone)" class="h-4 w-4" />
                </span>
                <span class="truncate" :class="compacto ? 'sr-only' : ''">{{ modulo.rotulo }}</span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </template>
    </div>
    <div v-if="exibirAlternador" class="border-t border-borda p-2">
      <button
        type="button"
        class="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm text-texto-secundario hover:bg-canvas hover:text-texto"
        :aria-label="compacto ? t.layout.expandirMenu : t.layout.recolherMenu"
        :aria-expanded="!compacto"
        @click="emit('alternar')"
      >
        <PanelLeftOpen v-if="compacto" class="h-5 w-5 shrink-0" aria-hidden="true" />
        <PanelLeftClose v-else class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span v-if="!compacto">{{ t.layout.recolherMenu }}</span>
      </button>
    </div>
  </nav>
</template>
