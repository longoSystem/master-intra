<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { CheckCircle2, Search, ShieldCheck } from 'lucide-vue-next';
import type { VerificacaoCertificadoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import { formatarCargaHoraria } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import { verificarCertificadoPublico } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { formatarData } from '@/utils/formatacao';

const t = useMensagens();
const route = useRoute();

const codigo = ref(String(route.params['codigo'] ?? ''));
const carregando = ref(false);
const erro = ref<string | null>(null);
const resultado = ref<VerificacaoCertificadoDto | null>(null);

async function consultar(): Promise<void> {
  const limpo = codigo.value.trim();
  if (limpo.length < 20) {
    erro.value = t.capacitacao.verificacaoPublica.naoEncontrado;
    resultado.value = null;
    return;
  }
  carregando.value = true;
  erro.value = null;
  resultado.value = null;
  try {
    resultado.value = await verificarCertificadoPublico(limpo);
  } catch (e) {
    const info = extrairErro(e);
    erro.value = info.status === 404 ? t.capacitacao.verificacaoPublica.naoEncontrado : info.mensagem;
  } finally {
    carregando.value = false;
  }
}

onMounted(() => {
  if (codigo.value.trim().length >= 20) {
    void consultar();
  }
});
</script>

<template>
  <div class="mx-auto w-full max-w-xl space-y-6 rounded-2xl border border-borda bg-superficie p-6 sm:p-8">
    <div class="flex items-center gap-3">
      <ShieldCheck class="h-7 w-7 text-primaria" aria-hidden="true" />
      <div>
        <h1 class="text-xl font-bold text-texto">{{ t.capacitacao.verificacaoPublica.titulo }}</h1>
        <p class="text-sm text-texto-secundario">{{ t.capacitacao.verificacaoPublica.subtitulo }}</p>
      </div>
    </div>

    <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="consultar">
      <div class="flex-1">
        <CampoTexto
          v-model="codigo"
          :rotulo="t.capacitacao.verificacaoPublica.codigoPlaceholder"
          rotulo-oculto
          :placeholder="t.capacitacao.verificacaoPublica.codigoPlaceholder"
          :maxlength="64"
        />
      </div>
      <BotaoBase type="submit" :icone="Search" :carregando="carregando">
        {{ t.capacitacao.verificacaoPublica.consultar }}
      </BotaoBase>
    </form>

    <EstadoCarregando v-if="carregando" :linhas="3" />

    <div v-else-if="erro" role="alert" class="rounded-xl border border-perigo/30 bg-perigo-suave p-4 text-sm text-perigo">
      {{ erro }}
    </div>

    <dl v-else-if="resultado" class="space-y-3 rounded-xl border border-sucesso/30 bg-sucesso-suave/40 p-5 text-sm">
      <div class="flex items-center gap-2 font-semibold text-sucesso">
        <CheckCircle2 class="h-5 w-5" aria-hidden="true" />
        <span>{{ t.capacitacao.verificacaoPublica.valido }}</span>
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <div>
          <dt class="text-xs text-texto-secundario">{{ t.capacitacao.verificacaoPublica.curso }}</dt>
          <dd class="font-semibold text-texto">{{ resultado.curso }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-secundario">{{ t.capacitacao.verificacaoPublica.titular }}</dt>
          <dd class="font-semibold text-texto">{{ resultado.titular_iniciais }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-secundario">{{ t.capacitacao.verificacaoPublica.cargaHoraria }}</dt>
          <dd class="font-medium tabular-nums text-texto">{{ formatarCargaHoraria(resultado.carga_horaria_segundos) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-secundario">{{ t.capacitacao.verificacaoPublica.concluidoEm }}</dt>
          <dd class="font-medium tabular-nums text-texto">{{ formatarData(resultado.concluido_em) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-secundario">{{ t.capacitacao.verificacaoPublica.emitidoEm }}</dt>
          <dd class="font-medium tabular-nums text-texto">{{ formatarData(resultado.emitido_em) }}</dd>
        </div>
      </div>
    </dl>
  </div>
</template>
