<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Award, Download, ExternalLink } from 'lucide-vue-next';
import type { CertificadoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { formatarCargaHoraria } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import { baixarCertificadoPdf, listarCertificados } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarData } from '@/utils/formatacao';

const t = useMensagens();
const carregando = ref(true);
const erro = ref<string | null>(null);
const certificados = ref<CertificadoDto[]>([]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    certificados.value = await listarCertificados();
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function baixar(cert: CertificadoDto): Promise<void> {
  const blob = await baixarCertificadoPdf(cert.id);
  baixarArquivo(blob, `certificado-${cert.id}.pdf`);
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.capacitacao.certificados"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: t.capacitacao.certificados },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="certificados.length === 0" :titulo="t.capacitacao.vazioCertificados" />

    <div v-else class="grid gap-4 sm:grid-cols-2">
      <article v-for="cert in certificados" :key="cert.id" class="flex flex-col justify-between rounded-xl border border-borda bg-superficie p-5 space-y-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2 text-primaria">
            <Award class="h-5 w-5" aria-hidden="true" />
            <h2 class="text-base font-semibold text-texto">{{ cert.curso }}</h2>
          </div>
          <p class="text-xs tabular-nums text-texto-secundario">
            Carga horária: {{ formatarCargaHoraria(cert.carga_horaria_segundos) }} · Concluído em {{ formatarData(cert.concluido_em) }}
          </p>
          <p class="text-xs font-mono text-texto-apagado">Código: {{ cert.codigo_verificacao }}</p>
        </div>

        <div class="flex flex-wrap gap-2">
          <BotaoBase variante="secundario" size="sm" :icone="Download" @click="baixar(cert)">
            {{ t.capacitacao.acoes.baixarCertificado }}
          </BotaoBase>
          <RouterLink
            :to="{ name: 'verificar-certificado', params: { codigo: cert.codigo_verificacao } }"
            class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-borda px-3 text-xs font-medium text-texto hover:border-primaria"
          >
            <ExternalLink class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ t.capacitacao.acoes.verificarCertificado }}</span>
          </RouterLink>
        </div>
      </article>
    </div>
  </LayoutModulo>
</template>
