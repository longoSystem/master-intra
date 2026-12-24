<script setup lang="ts">
import LinhaTempo from '@/visoes/social/LinhaTempo.vue';

/** RF-PER-06 / RF-SOC-08: linha do tempo do colaborador; no perfil de um colega a publicação é direcionada a ele. */
defineProps<{ usuarioId: number; nome: string; proprio: boolean }>();
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <LinhaTempo :key="usuarioId" :usuario-id="usuarioId" :alvo="proprio ? null : { id: usuarioId, nome }" />
  </div>
</template>
