<script setup lang="ts">
import { onMounted } from 'vue';
import { Activity } from 'lucide-vue-next';
import type { AtividadeRecenteDto } from '@master-intra/contratos';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useRecurso } from '@/composables/useRecurso';
import { useMensagens } from '@/composables/useMensagens';
import { listarAtividades } from '@/servicos/inicio';
import { formatarRelativo } from '@/utils/formatacao';

/** RF-INI-09: atividades recentes dos colegas (já filtradas por visibilidade). */
const t = useMensagens();
const { dados, carregando, erro, carregar } = useRecurso<AtividadeRecenteDto[]>(() => listarAtividades(8), []);
onMounted(carregar);
</script>

<template>
  <PainelInicio :titulo="t.inicio.atividades" :icone="Activity" link-ver-todos="/linha-do-tempo">
    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro" compacto @tentar="carregar" />
    <EstadoVazio v-else-if="dados.length === 0" compacto :icone="Activity" :titulo="t.inicio.semAtividades" />
    <ol v-else class="space-y-3">
      <li v-for="item in dados" :key="item.publicacao_id" class="flex gap-3">
        <Avatar :nome="item.autor.nome" tamanho="sm" />
        <div class="min-w-0 text-sm">
          <p class="text-texto"><strong class="font-semibold">{{ item.autor.nome }}</strong></p>
          <p class="line-clamp-2 text-texto-secundario">{{ item.resumo }}</p>
          <time :datetime="item.quando" class="text-xs text-texto-apagado">{{ formatarRelativo(item.quando) }}</time>
        </div>
      </li>
    </ol>
  </PainelInicio>
</template>
