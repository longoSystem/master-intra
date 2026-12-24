<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Monitor, Smartphone } from 'lucide-vue-next';
import type { SessaoResposta } from '@master-intra/contratos';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useToastStore } from '@/stores/toast';
import { encerrarSessao, listarSessoes } from '@/servicos/auth';
import { extrairErro } from '@/servicos/erros';
import { formatarDataHora, formatarRelativo } from '@/utils/formatacao';

/** RF-AUT-07/08: sessões/dispositivos ativos com encerramento remoto. */
const t = useMensagens();
const toast = useToastStore();
const sessoes = ref<SessaoResposta[]>([]);
const carregando = ref(true);
const erro = ref(false);
const encerrando = ref<number | null>(null);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    sessoes.value = (await listarSessoes()).sort((a, b) => Number(b.atual) - Number(a.atual));
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function encerrar(id: number): Promise<void> {
  encerrando.value = id;
  try {
    await encerrarSessao(id);
    sessoes.value = sessoes.value.filter((s) => s.id !== id);
    toast.sucesso(t.auth.sessaoEncerrada);
  } catch (falha) {
    toast.erro(extrairErro(falha).mensagem);
  } finally {
    encerrando.value = null;
  }
}

function movel(dispositivo: string | null): boolean {
  return /android|iphone|ipad|mobile/i.test(dispositivo ?? '');
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="t.auth.sessoesTitulo" :subtitulo="t.auth.sessoesSubtitulo" :migalhas="[{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: t.auth.sessoesTitulo }]">
    <section class="superficie">
      <div v-if="carregando" class="p-5"><EstadoCarregando :linhas="4" /></div>
      <EstadoErro v-else-if="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="sessoes.length === 0" :titulo="t.auth.semSessoes" />
      <ul v-else class="divide-y divide-borda">
        <li v-for="sessao in sessoes" :key="sessao.id" class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-canvas text-texto-secundario">
            <Smartphone v-if="movel(sessao.dispositivo)" class="h-5 w-5" aria-hidden="true" />
            <Monitor v-else class="h-5 w-5" aria-hidden="true" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-texto">
              <span class="truncate">{{ sessao.dispositivo ?? t.auth.dispositivoDesconhecido }}</span>
              <EtiquetaStatus v-if="sessao.atual" :texto="t.auth.sessaoAtual" tom="sucesso" />
            </p>
            <dl class="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-texto-apagado">
              <div class="flex gap-1"><dt>{{ t.auth.ultimoUso }}:</dt><dd class="numeros">{{ formatarRelativo(sessao.ultimo_uso_em) }}</dd></div>
              <div class="flex gap-1"><dt>{{ t.auth.iniciadaEm }}:</dt><dd class="numeros">{{ formatarDataHora(sessao.criado_em) }}</dd></div>
              <div class="flex gap-1"><dt>{{ t.auth.expiraEm }}:</dt><dd class="numeros">{{ formatarDataHora(sessao.expira_em) }}</dd></div>
            </dl>
          </div>
          <BotaoBase v-if="!sessao.atual" variante="secundario" tamanho="sm" :carregando="encerrando === sessao.id" @click="encerrar(sessao.id)">
            {{ t.auth.encerrar }}
          </BotaoBase>
        </li>
      </ul>
    </section>
  </LayoutModulo>
</template>
