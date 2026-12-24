<script setup lang="ts">
import { ref, watch } from 'vue';
import type { CategoriaSoftwareDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarCategoriaSoftware } from '@/servicos/softwares';
import { useToastStore } from '@/stores/toast';

/** RF-SOF-06: cadastro curto de categoria (modal). */
const props = defineProps<{ aberto: boolean; categoria: CategoriaSoftwareDto | null; proximaOrdem: number }>();
const emit = defineEmits<{ fechar: []; salva: [] }>();
const t = useMensagens();
const tg = t.softwares.gestao;
const toast = useToastStore();
const nome = ref('');
const ordem = ref('0');
const erro = ref<string | undefined>(undefined);
const salvando = ref(false);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    nome.value = props.categoria?.nome ?? '';
    ordem.value = String(props.categoria?.ordem ?? props.proximaOrdem);
    erro.value = undefined;
  },
);

async function salvar(): Promise<void> {
  if (nome.value.trim().length < 2) {
    erro.value = tg.erros.nome;
    return;
  }
  salvando.value = true;
  try {
    const n = Number.parseInt(ordem.value, 10);
    await salvarCategoriaSoftware(props.categoria?.id ?? null, { nome: nome.value.trim(), icone: props.categoria?.icone ?? null, ordem: Number.isFinite(n) && n >= 0 ? n : 0 });
    toast.sucesso(tg.salvo);
    emit('salva');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="categoria ? tg.editar(categoria.nome) : tg.novaCategoria" largura="sm" @fechar="emit('fechar')">
    <form id="form-categoria-software" class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
      <CampoTexto v-model="nome" :rotulo="tg.nome" obrigatorio :maxlength="80" :erro="erro" />
      <CampoTexto v-model="ordem" :rotulo="tg.ordem" inputmode="numeric" :maxlength="4" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-categoria-software" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
