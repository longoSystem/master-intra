<script setup lang="ts">
import { computed, ref } from 'vue';
import type { EnqueteDetalheDto, VotoRegistradoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { votarEnquete } from '@/servicos/enquetes';
import { useToastStore } from '@/stores/toast';
import { selecaoCompleta } from '@/visoes/enquetes/regrasEnquete';

/** RF-ENQ-03/09: voto único (ou respostas do quiz) enviado de uma vez. */
const props = defineProps<{ enquete: EnqueteDetalheDto }>();
const emit = defineEmits<{ votado: [voto: VotoRegistradoDto] }>();
const t = useMensagens();
const td = t.enquetes.detalhe;
const toast = useToastStore();
const selecao = ref<Record<number, number[]>>({});
const erro = ref<string | null>(null);
const enviando = ref(false);

const perguntaIds = computed(() => props.enquete.perguntas.map((p) => p.id));

function marcar(perguntaId: number, opcaoId: number, marcado: boolean): void {
  const atual = selecao.value[perguntaId] ?? [];
  const nova = props.enquete.multipla_escolha ? (marcado ? [...atual, opcaoId] : atual.filter((id) => id !== opcaoId)) : [opcaoId];
  selecao.value = { ...selecao.value, [perguntaId]: nova };
}

async function votar(): Promise<void> {
  if (!selecaoCompleta(perguntaIds.value, selecao.value)) {
    erro.value = td.erroSelecao;
    return;
  }
  erro.value = null;
  enviando.value = true;
  try {
    const voto = await votarEnquete(props.enquete.id, Object.values(selecao.value).flat());
    toast.sucesso(td.votoRegistrado);
    emit('votado', voto);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <form class="flex flex-col gap-5" novalidate @submit.prevent="votar">
    <fieldset v-for="(p, i) in enquete.perguntas" :key="p.id" class="flex flex-col gap-2">
      <legend class="mb-1 text-base font-semibold text-texto">
        <span v-if="enquete.perguntas.length > 1" class="numeros text-texto-secundario">{{ i + 1 }}. </span>{{ p.texto }}
      </legend>
      <p class="text-xs text-texto-apagado">{{ enquete.multipla_escolha ? td.multipla : td.unica }}</p>
      <label
        v-for="o in p.opcoes"
        :key="o.id"
        class="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors duration-150 hover:border-primaria/60 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primaria"
        :class="selecao[p.id]?.includes(o.id) ? 'border-primaria bg-primaria-suave text-texto' : 'border-borda text-texto'"
      >
        <input
          :type="enquete.multipla_escolha ? 'checkbox' : 'radio'"
          :name="`pergunta-${p.id}`"
          :value="o.id"
          :checked="selecao[p.id]?.includes(o.id) ?? false"
          class="size-4 accent-[rgb(var(--cor-primaria))]"
          @change="marcar(p.id, o.id, ($event.target as HTMLInputElement).checked)"
        />
        {{ o.texto }}
      </label>
    </fieldset>
    <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    <div>
      <BotaoBase tipo="submit" :carregando="enviando">{{ enquete.tipo === 'QUIZ' ? td.responder : td.votar }}</BotaoBase>
    </div>
  </form>
</template>
