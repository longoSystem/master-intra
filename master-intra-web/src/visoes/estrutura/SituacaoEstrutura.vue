<script setup lang="ts">
import { CircleCheck, CircleSlash } from 'lucide-vue-next';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';

/** Situação ativo/inativo com ícone + texto (nunca só cor). */
defineProps<{ ativo: boolean }>();
const t = useMensagens();
</script>

<template>
  <EtiquetaStatus
    :texto="ativo ? t.estrutura.comum.ativo : t.estrutura.comum.inativo"
    :tom="ativo ? 'sucesso' : 'neutro'"
    :icone="ativo ? CircleCheck : CircleSlash"
  />
</template>
