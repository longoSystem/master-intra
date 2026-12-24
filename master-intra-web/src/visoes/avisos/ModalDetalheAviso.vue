<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { Check } from 'lucide-vue-next';
import type { AvisoDetalheDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarAviso } from '@/servicos/avisos';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-AVI-03 / RN-AVI-02: abrir o detalhe NÃO marca como visto; só o botão "Vistar" (evento `vistar`). */
const props = defineProps<{ avisoId: number | null; vistando?: boolean }>();
const emit = defineEmits<{ fechar: []; vistar: [id: number] }>();
const t = useMensagens();
const ta = t.avisos;

const aviso = shallowRef<AvisoDetalheDto | null>(null);
const carregando = ref(false);
const falhou = ref(false);

async function carregar(): Promise<void> {
  if (props.avisoId === null) return;
  carregando.value = true;
  falhou.value = false;
  try {
    aviso.value = await buscarAviso(props.avisoId);
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

watch(
  () => props.avisoId,
  (id) => {
    aviso.value = null;
    if (id !== null) void carregar();
  },
  { immediate: true },
);

/** Após vistar, a tela-mãe recarrega; aqui só refletimos o novo estado. */
function marcarVisto(visto: string): void {
  if (aviso.value) aviso.value = { ...aviso.value, visto_em: visto };
}
defineExpose({ marcarVisto });
</script>

<template>
  <ModalBase :aberto="avisoId !== null" :titulo="aviso?.titulo ?? ta.titulo" largura="lg" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="falhou" compacto @tentar="carregar" />
    <div v-else-if="aviso" class="flex flex-col gap-4">
      <p class="text-sm text-texto-secundario">
        {{ ta.por(aviso.autor.nome) }} · <span class="tabular-nums">{{ formatarDataHora(aviso.publicado_em) }}</span>
        <span v-if="aviso.expira_em" class="tabular-nums"> · {{ ta.expiraEm(formatarDataHora(aviso.expira_em)) }}</span>
      </p>
      <!-- Conteúdo já sanitizado pela API (LAC-09). -->
      <div class="conteudo-rico text-texto" v-html="aviso.corpo_html" />
      <p v-if="aviso.visto_em" class="flex items-center gap-1.5 text-sm text-sucesso">
        <Check class="size-4" aria-hidden="true" />{{ ta.vistoEm(formatarDataHora(aviso.visto_em)) }}
      </p>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
      <BotaoBase v-if="aviso && !aviso.visto_em && !aviso.expirado" :icone="Check" :carregando="vistando" @click="emit('vistar', aviso.id)">{{ ta.vistar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
