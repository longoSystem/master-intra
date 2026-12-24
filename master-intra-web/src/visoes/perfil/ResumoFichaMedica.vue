<script setup lang="ts">
import { computed } from 'vue';
import { HeartPulse, Phone } from 'lucide-vue-next';
import type { FichaMedicaDto } from '@master-intra/contratos';
import { useMensagens } from '@/composables/useMensagens';
import { formatarDataHora, mascarar } from '@/utils/formatacao';

/** Exibição da ficha médica respeitando o escopo da concessão (titular vê tudo). */
const props = defineProps<{ ficha: FichaMedicaDto }>();
const t = useMensagens();
const tf = t.perfil.ficha;

const verDados = computed(() => props.ficha.escopo === null || props.ficha.escopo !== 'CONTATOS');
const verContatos = computed(() => props.ficha.escopo === null || props.ficha.escopo !== 'FICHA');
const semDados = computed(() => props.ficha.peso_kg === null && props.ficha.altura_cm === null && props.ficha.grupo_sanguineo === null);
const peso = computed(() => (props.ficha.peso_kg === null ? null : props.ficha.peso_kg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })));
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <section v-if="verDados" class="superficie p-4 sm:p-5" aria-labelledby="ficha-dados">
      <header class="mb-3 flex items-center gap-2">
        <HeartPulse class="h-5 w-5 text-primaria" aria-hidden="true" />
        <h2 id="ficha-dados" class="text-base font-semibold text-texto">{{ tf.dados }}</h2>
        <div class="ml-auto"><slot name="acoes-dados" /></div>
      </header>
      <p v-if="semDados" class="text-sm text-texto-apagado">{{ tf.semDados }}</p>
      <dl v-else class="grid grid-cols-3 gap-3">
        <div>
          <dt class="text-xs text-texto-apagado">{{ tf.grupo }}</dt>
          <dd class="numeros text-lg font-semibold text-texto">{{ ficha.grupo_sanguineo ?? '-' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-apagado">{{ tf.peso }}</dt>
          <dd class="numeros text-lg font-semibold text-texto">{{ peso ?? '-' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-apagado">{{ tf.altura }}</dt>
          <dd class="numeros text-lg font-semibold text-texto">{{ ficha.altura_cm ?? '-' }}</dd>
        </div>
      </dl>
      <p v-if="ficha.atualizado_em" class="mt-3 text-xs text-texto-apagado">{{ tf.atualizadoEm(formatarDataHora(ficha.atualizado_em)) }}</p>
    </section>

    <section v-if="verContatos" class="superficie p-4 sm:p-5" aria-labelledby="ficha-contatos">
      <header class="mb-3 flex items-center gap-2">
        <Phone class="h-5 w-5 text-primaria" aria-hidden="true" />
        <h2 id="ficha-contatos" class="text-base font-semibold text-texto">{{ tf.contatos }}</h2>
        <div class="ml-auto"><slot name="acoes-contatos" /></div>
      </header>
      <p v-if="ficha.contatos.length === 0" class="text-sm text-texto-apagado">{{ tf.semContatos }}</p>
      <ul v-else class="divide-y divide-borda">
        <li v-for="(contato, i) in ficha.contatos" :key="i" class="py-2 first:pt-0 last:pb-0">
          <p class="text-sm font-medium text-texto">{{ contato.nome }}</p>
          <a :href="`tel:${contato.telefone}`" class="numeros text-sm text-primaria hover:underline">{{ mascarar(contato.telefone, 'TELEFONE') }}</a>
        </li>
      </ul>
    </section>
  </div>
</template>
