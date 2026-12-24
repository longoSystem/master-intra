<script setup lang="ts">
import { MessagesSquare } from 'lucide-vue-next';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import { useMensagens } from '@/composables/useMensagens';
import LinhaTempo from '@/visoes/social/LinhaTempo.vue';

/** RF-SOC-01..12 / RF-INI-08: feed social completo da Wave 11 na página inicial (sem carga contínua automática). */
const t = useMensagens();
</script>

<template>
  <PainelInicio :titulo="t.inicio.feed" :icone="MessagesSquare">
    <LinhaTempo compacto :continuo="false" />
  </PainelInicio>
</template>
