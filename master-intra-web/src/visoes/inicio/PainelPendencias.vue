<script setup lang="ts">
import { onMounted } from 'vue';
import { ClipboardCheck, Mail, Megaphone } from 'lucide-vue-next';
import type { PendenciaDto } from '@master-intra/contratos';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useRecurso } from '@/composables/useRecurso';
import { useMensagens } from '@/composables/useMensagens';
import { listarPendencias } from '@/servicos/inicio';
import { formatarDataHora } from '@/utils/formatacao';
import { linkInterno } from '@/utils/modulos';

/** RF-INI-11: comunicados e avisos que aguardam ação do usuário. */
const t = useMensagens();
const { dados, carregando, erro, carregar } = useRecurso<PendenciaDto[]>(listarPendencias, []);

function vencida(prazo: string | null): boolean {
  return prazo !== null && new Date(prazo).getTime() < Date.now();
}

onMounted(carregar);
</script>

<template>
  <PainelInicio :titulo="t.inicio.pendencias" :icone="ClipboardCheck">
    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro" compacto @tentar="carregar" />
    <EstadoVazio v-else-if="dados.length === 0" compacto :icone="ClipboardCheck" :titulo="t.inicio.semPendencias" />
    <ul v-else class="-mx-2 divide-y divide-borda">
      <li v-for="item in dados" :key="`${item.tipo}-${item.id}`">
        <component
          :is="linkInterno(item.link) ? 'RouterLink' : 'a'"
          v-bind="linkInterno(item.link) ? { to: item.link } : { href: item.link }"
          class="flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-canvas"
        >
          <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primaria-suave text-primaria">
            <Mail v-if="item.tipo === 'COMUNICADO'" class="h-4 w-4" aria-hidden="true" />
            <Megaphone v-else class="h-4 w-4" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium text-texto">{{ item.titulo }}</span>
            <span class="text-xs text-texto-apagado">{{ t.inicio.tipoPendencia[item.tipo] }}</span>
          </span>
          <EtiquetaStatus
            :texto="item.prazo ? formatarDataHora(item.prazo) : t.inicio.semPrazo"
            :tom="vencida(item.prazo) ? 'perigo' : item.prazo ? 'alerta' : 'neutro'"
          />
        </component>
      </li>
    </ul>
  </PainelInicio>
</template>
