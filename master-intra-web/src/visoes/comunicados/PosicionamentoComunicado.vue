<script setup lang="ts">
import { computed, ref } from 'vue';
import { CheckCheck, Send } from 'lucide-vue-next';
import type { ComunicadoDetalheDto, PosicionarEntrada } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { posicionar } from '@/servicos/comunicados';
import { useToastStore } from '@/stores/toast';

/** RF-COM-15/16: posicionamento por "lido", resposta rápida ou comentário (fora do prazo sinalizado). */
const props = defineProps<{ comunicado: ComunicadoDetalheDto }>();
const emit = defineEmits<{ registrado: [] }>();
const t = useMensagens();
const tp = t.comunicados.posicionar;
const toast = useToastStore();

const texto = ref('');
const enviando = ref(false);
const prazoVencido = computed(() => props.comunicado.limite_retorno !== null && new Date(props.comunicado.limite_retorno) < new Date());

async function enviar(entrada: PosicionarEntrada): Promise<void> {
  enviando.value = true;
  try {
    await posicionar(props.comunicado.id, entrada);
    texto.value = '';
    toast.sucesso(tp.registrado);
    emit('registrado');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

function comentar(): void {
  const limpo = texto.value.trim();
  if (limpo) void enviar({ tipo: 'COMENTARIO', texto: limpo });
}
</script>

<template>
  <section class="superficie p-5" aria-labelledby="titulo-posicionar">
    <h2 id="titulo-posicionar" class="text-base font-semibold text-texto">{{ tp.titulo }}</h2>
    <p v-if="prazoVencido" class="mt-2 rounded-lg bg-alerta-suave px-3 py-2 text-sm text-alerta" role="status">{{ tp.foraDoPrazoAviso }}</p>
    <p v-if="comunicado.concluir_so_com_comentario" class="mt-2 text-sm text-texto-secundario">{{ tp.exigeComentario }}</p>

    <div class="mt-4 flex flex-wrap gap-2">
      <BotaoBase v-if="!comunicado.concluir_so_com_comentario" variante="secundario" :icone="CheckCheck" :desabilitado="enviando" @click="enviar({ tipo: 'LIDO' })">
        {{ tp.marcarLido }}
      </BotaoBase>
    </div>

    <div v-if="comunicado.respostas_rapidas.length && !comunicado.concluir_so_com_comentario" class="mt-4">
      <h3 class="text-sm font-medium text-texto-secundario">{{ tp.respostasRapidas }}</h3>
      <div class="mt-2 flex flex-wrap gap-2">
        <BotaoBase
          v-for="r in comunicado.respostas_rapidas"
          :key="r"
          variante="secundario"
          tamanho="sm"
          :desabilitado="enviando"
          @click="enviar({ tipo: 'RESPOSTA_RAPIDA', resposta_rapida: r })"
        >
          {{ r }}
        </BotaoBase>
      </div>
    </div>

    <form v-if="!comunicado.bloquear_comentarios" class="mt-4 flex flex-col gap-2" @submit.prevent="comentar">
      <CampoAreaTexto v-model="texto" :rotulo="tp.comentario" :maxlength="5000" :linhas="3" :obrigatorio="comunicado.concluir_so_com_comentario" />
      <div class="flex justify-end">
        <BotaoBase tipo="submit" :icone="Send" :carregando="enviando" :desabilitado="!texto.trim()">{{ tp.enviarComentario }}</BotaoBase>
      </div>
    </form>
    <p v-else class="mt-4 text-sm text-texto-apagado">{{ tp.comentariosBloqueados }}</p>
  </section>
</template>
