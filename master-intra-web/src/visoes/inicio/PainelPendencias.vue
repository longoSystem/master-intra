<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue';
import {
  BookOpen,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  GraduationCap,
  Lightbulb,
  ListChecks,
  Mail,
  Megaphone,
} from 'lucide-vue-next';
import type { PendenciaDto, TipoPendencia } from '@master-intra/contratos';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useRecurso } from '@/composables/useRecurso';
import { useMensagens } from '@/composables/useMensagens';
import { listarPendencias } from '@/servicos/inicio';
import { formatarContador, formatarDataHora } from '@/utils/formatacao';
import { linkInterno } from '@/utils/modulos';

/** RF-INI-11: comunicados, avisos, requisições, tarefas, documentos e cursos que aguardam ação. */
const t = useMensagens();
const { dados, carregando, erro, carregar } = useRecurso<PendenciaDto[]>(listarPendencias, []);
const filtroTipo = ref<'TODOS' | TipoPendencia>('TODOS');

const ICONES: Readonly<Record<TipoPendencia, Component>> = {
  COMUNICADO: Mail,
  AVISO: Megaphone,
  EVENTO: Calendar,
  CONVITE_AGENDA: CalendarClock,
  IDEIA: Lightbulb,
  CONHECIMENTO: BookOpen,
  CURSO: GraduationCap,
  REQUISICAO: ClipboardList,
  RESERVA: CalendarClock,
  TAREFA: ListChecks,
  DOCUMENTO: FileSignature,
  COMUNIDADE: Mail,
  HOLERITE: ClipboardCheck,
  RECRUTAMENTO: ClipboardList,
  HELP_DESK: Megaphone,
  BIBLIOTECA: BookOpen,
  AUDITORIA_INTERNA: ClipboardCheck,
};

const TIPOS_CONTADORES: readonly TipoPendencia[] = ['REQUISICAO', 'TAREFA', 'DOCUMENTO', 'CURSO'];

const contadoresPorTipo = computed(() => {
  const mapa: Partial<Record<TipoPendencia, number>> = {};
  for (const item of dados.value) {
    mapa[item.tipo] = (mapa[item.tipo] ?? 0) + 1;
  }
  return mapa;
});

const filtradas = computed(() =>
  filtroTipo.value === 'TODOS' ? dados.value : dados.value.filter((item) => item.tipo === filtroTipo.value),
);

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
    <div v-else class="flex flex-col gap-3">
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Contadores por tipo de pendência">
        <button
          type="button"
          class="numeros rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
          :class="filtroTipo === 'TODOS' ? 'border-primaria bg-primaria-suave text-primaria' : 'border-borda bg-canvas text-texto-secundario hover:text-texto'"
          @click="filtroTipo = 'TODOS'"
        >
          {{ t.comum.todos }} ({{ formatarContador(dados.length) }})
        </button>
        <button
          v-for="tipo in TIPOS_CONTADORES"
          :key="tipo"
          type="button"
          class="numeros rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
          :class="filtroTipo === tipo ? 'border-primaria bg-primaria-suave text-primaria' : 'border-borda bg-canvas text-texto-secundario hover:text-texto'"
          @click="filtroTipo = tipo"
        >
          {{ t.inicio.tipoPendencia[tipo] }} ({{ formatarContador(contadoresPorTipo[tipo] ?? 0) }})
        </button>
      </div>

      <ul class="-mx-2 divide-y divide-borda">
        <li v-for="item in filtradas" :key="`${item.tipo}-${item.id}`">
          <component
            :is="linkInterno(item.link) ? 'RouterLink' : 'a'"
            v-bind="linkInterno(item.link) ? { to: item.link } : { href: item.link }"
            class="flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-canvas"
          >
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primaria-suave text-primaria">
              <component :is="ICONES[item.tipo]" class="h-4 w-4" aria-hidden="true" />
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
    </div>
  </PainelInicio>
</template>
