<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Download, FileText, Newspaper } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { usePortalExtranet } from '@/composables/useExtranet';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type AbaPortal = 'noticias' | 'arquivos';

const t = useMensagens();
const toast = useToastStore();
const { noticias, compartilhamentos, carregando, erro, baixandoId, carregar, baixarArquivo } = usePortalExtranet();

const aba = ref<AbaPortal>('noticias');
const abas = computed<readonly Aba<AbaPortal>[]>(() => [
  { valor: 'noticias', rotulo: t.extranet.abas.noticias, icone: Newspaper },
  { valor: 'arquivos', rotulo: t.extranet.abas.arquivos, icone: FileText },
]);

async function baixar(id: number): Promise<void> {
  const item = compartilhamentos.value.find((c) => c.id === id);
  if (!item) return;
  try {
    await baixarArquivo(item);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="font-titulo text-2xl font-bold tracking-tight text-texto sm:text-3xl">{{ t.extranet.tituloPortal }}</h1>
      <p class="mt-1 max-w-[65ch] text-sm text-texto-secundario">{{ t.extranet.subtituloPortal }}</p>
    </header>

    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.extranet.tituloPortal" />

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <section v-else-if="aba === 'noticias'" class="space-y-4">
      <EstadoVazio v-if="noticias.length === 0" :icone="Newspaper" :titulo="t.extranet.semNoticias" />
      <div v-else class="grid gap-4 md:grid-cols-2">
        <article
          v-for="noticia in noticias"
          :key="noticia.id"
          class="flex flex-col justify-between rounded-xl border border-borda bg-superficie p-5 transition-colors hover:border-primaria/40"
        >
          <div class="space-y-2">
            <h2 class="font-titulo text-lg font-semibold text-texto">{{ noticia.titulo }}</h2>
            <p v-if="noticia.resumo" class="line-clamp-3 text-sm text-texto-secundario">{{ noticia.resumo }}</p>
          </div>
          <p v-if="noticia.publicado_em" class="numeros mt-4 text-xs text-texto-apagado">
            {{ formatarData(noticia.publicado_em) }}
          </p>
        </article>
      </div>
    </section>

    <section v-else class="space-y-4">
      <EstadoVazio v-if="compartilhamentos.length === 0" :icone="FileText" :titulo="t.extranet.semArquivos" />
      <div v-else class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
        <div
          v-for="item in compartilhamentos"
          :key="item.id"
          class="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate font-titulo text-base font-semibold text-texto">{{ item.titulo }}</h2>
              <EtiquetaStatus
                :texto="item.max_downloads !== null && item.downloads >= item.max_downloads ? t.extranet.limiteAtingido : t.extranet.disponivel"
                :tom="item.max_downloads !== null && item.downloads >= item.max_downloads ? 'perigo' : 'sucesso'"
              />
            </div>
            <div class="numeros flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-secundario">
              <span>{{ t.extranet.downloadsContagem(item.downloads, item.max_downloads) }}</span>
              <span v-if="item.expira_em">{{ t.extranet.expiraEm(formatarData(item.expira_em)) }}</span>
            </div>
          </div>
          <BotaoBase
            variante="secundario"
            tamanho="sm"
            :icone="Download"
            :carregando="baixandoId === item.id"
            :disabled="!item.ativo || (item.max_downloads !== null && item.downloads >= item.max_downloads)"
            @click="baixar(item.id)"
          >
            {{ baixandoId === item.id ? t.extranet.baixando : t.extranet.baixarArquivo }}
          </BotaoBase>
        </div>
      </div>
    </section>
  </div>
</template>
