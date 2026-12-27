<script setup lang="ts">
import { ref, watch } from 'vue';
import { Copy, Link2 } from 'lucide-vue-next';
import type { ArquivoDto, LinkDownloadDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { criarLinkDownload } from '@/servicos/arquivos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const props = defineProps<{
  aberto: boolean;
  arquivo: ArquivoDto | null;
}>();

const emit = defineEmits<{ 'update:aberto': [valor: boolean] }>();
const t = useMensagens();
const ta = t.arquivos;
const toast = useToastStore();

const validadeMinutos = ref<number | null>(15);
const gerando = ref(false);
const linkGerado = ref<LinkDownloadDto | null>(null);

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) {
      linkGerado.value = null;
      validadeMinutos.value = 15;
    }
  },
);

async function gerar(): Promise<void> {
  if (!props.arquivo) return;
  gerando.value = true;
  try {
    linkGerado.value = await criarLinkDownload(props.arquivo.id, {
      validade_minutos: Math.max(1, Math.min(1440, validadeMinutos.value ?? 15)),
    });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    gerando.value = false;
  }
}

async function copiar(): Promise<void> {
  if (!linkGerado.value) return;
  await navigator.clipboard.writeText(`${window.location.origin}/api/v1/arquivos/links/${linkGerado.value.token}`);
  toast.sucesso('Link copiado.');
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="ta.gerarLink" largura="md" @update:aberto="emit('update:aberto', $event)">
    <div v-if="arquivo" class="flex flex-col gap-4">
      <template v-if="!linkGerado">
        <CampoNumero v-model="validadeMinutos" rotulo="Validade (minutos, 1 a 1440)" :minimo="1" :maximo="1440" />
        <div class="flex justify-end gap-2">
          <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase :icone="Link2" :carregando="gerando" @click="gerar">{{ ta.gerarLink }}</BotaoBase>
        </div>
      </template>
      <template v-else>
        <p class="rounded-lg border border-alerta/30 bg-alerta-suave p-3 text-xs text-alerta">
          {{ ta.linkGeradoAviso }}
        </p>
        <div class="rounded-lg border border-borda bg-canvas p-3 font-mono text-xs break-all text-texto">
          /api/v1/arquivos/links/{{ linkGerado.token }}
        </div>
        <p class="numeros text-xs text-texto-secundario">Expira em: {{ formatarDataHora(linkGerado.expira_em) }}</p>
        <div class="flex justify-end gap-2">
          <BotaoBase variacao="secundario" :icone="Copy" @click="copiar">Copiar link</BotaoBase>
          <BotaoBase @click="emit('update:aberto', false)">{{ t.comum.fechar }}</BotaoBase>
        </div>
      </template>
    </div>
  </ModalBase>
</template>
