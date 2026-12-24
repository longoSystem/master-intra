<script setup lang="ts">
import { ref } from 'vue';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import { useMensagens } from '@/composables/useMensagens';
import PainelAvisosObrigatorios from '@/visoes/admin/PainelAvisosObrigatorios.vue';
import PainelFeriados from '@/visoes/admin/PainelFeriados.vue';
import PainelModelosMensagem from '@/visoes/admin/PainelModelosMensagem.vue';
import PainelServidorEmail from '@/visoes/admin/PainelServidorEmail.vue';

type AbaComunicacao = 'servidor' | 'modelos' | 'feriados' | 'avisos';

/** RF-ADM-05/06/07 + RN-NOT-02. */
const t = useMensagens();
const tc = t.admin.comunicacao;
const aba = ref<AbaComunicacao>('servidor');
const abasRef = ref<{ idPainel: (valor: AbaComunicacao) => string } | null>(null);
const abas = (['servidor', 'modelos', 'feriados', 'avisos'] as const).map((valor) => ({ valor, rotulo: tc.abas[valor] }));
</script>

<template>
  <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="t.admin.secoes.comunicacao" />
  <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-5 focus:outline-none">
    <PainelServidorEmail v-if="aba === 'servidor'" />
    <PainelModelosMensagem v-else-if="aba === 'modelos'" />
    <PainelFeriados v-else-if="aba === 'feriados'" />
    <PainelAvisosObrigatorios v-else />
  </div>
</template>
