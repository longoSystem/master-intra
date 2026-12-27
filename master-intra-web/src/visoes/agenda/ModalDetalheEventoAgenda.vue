<script setup lang="ts">
import { ref } from 'vue';
import { Calendar, Check, MapPin, Pencil, Trash2, X } from 'lucide-vue-next';
import { SituacaoConvite, type CompromissoDetalheDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { excluirCompromisso, responderConvite } from '@/servicos/agenda';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const props = defineProps<{ compromisso: CompromissoDetalheDto | null }>();
const emit = defineEmits<{ fechar: []; atualizado: []; editar: [compromisso: CompromissoDetalheDto] }>();
const t = useMensagens();
const ta = t.agenda;
const toast = useToastStore();
const processando = ref(false);

async function responder(situacao: typeof SituacaoConvite.ACEITO | typeof SituacaoConvite.RECUSADO): Promise<void> {
  if (!props.compromisso) return;
  processando.value = true;
  try {
    await responderConvite(props.compromisso.id, { situacao });
    emit('atualizado');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processando.value = false;
  }
}

async function remover(): Promise<void> {
  if (!props.compromisso) return;
  processando.value = true;
  try {
    await excluirCompromisso(props.compromisso.id);
    emit('atualizado');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="compromisso !== null" :titulo="compromisso?.titulo ?? ''" largura="md" @fechar="emit('fechar')">
    <div v-if="compromisso" class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <EtiquetaStatus :texto="ta.origem[compromisso.origem]" tom="neutro" />
        <EtiquetaStatus
          v-if="compromisso.minha_situacao"
          :texto="ta.situacaoConvite[compromisso.minha_situacao]"
          :tom="compromisso.minha_situacao === 'ACEITO' ? 'sucesso' : compromisso.minha_situacao === 'RECUSADO' ? 'perigo' : 'alerta'"
        />
      </div>
      <p class="numeros flex items-center gap-2 text-sm text-texto-secundario">
        <Calendar class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
        {{ formatarDataHora(compromisso.inicio_em) }} – {{ formatarDataHora(compromisso.termino_em) }}
      </p>
      <p v-if="compromisso.local" class="flex items-center gap-2 text-sm text-texto-secundario">
        <MapPin class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
        {{ compromisso.local }}
      </p>
      <div v-if="compromisso.descricao_html" class="conteudo-rico border-t border-borda pt-3" v-html="compromisso.descricao_html" />
      <div v-if="compromisso.convidados.length > 0" class="border-t border-borda pt-3">
        <h3 class="text-sm font-semibold text-texto">{{ ta.campos.convidados }}</h3>
        <ul class="mt-2 space-y-1">
          <li v-for="c in compromisso.convidados" :key="c.usuario.id" class="flex items-center justify-between text-xs">
            <span>{{ c.usuario.nome }}</span>
            <span class="text-texto-apagado">{{ ta.situacaoConvite[c.situacao] }}</span>
          </li>
        </ul>
      </div>
    </div>
    <template v-if="compromisso" #rodape>
      <div class="flex w-full flex-wrap justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <BotaoBase v-if="compromisso.minha_situacao !== null" :icone="Check" :carregando="processando" @click="responder(SituacaoConvite.ACEITO)">
            {{ ta.aceitar }}
          </BotaoBase>
          <BotaoBase v-if="compromisso.minha_situacao !== null" variante="secundario" :icone="X" :carregando="processando" @click="responder(SituacaoConvite.RECUSADO)">
            {{ ta.recusar }}
          </BotaoBase>
          <BotaoBase v-if="compromisso.pode_editar" variante="secundario" :icone="Pencil" @click="emit('editar', compromisso)">
            {{ t.comum.editar }}
          </BotaoBase>
          <BotaoBase v-if="compromisso.pode_editar" variante="perigo" :icone="Trash2" :carregando="processando" @click="remover">
            {{ t.comum.excluir }}
          </BotaoBase>
        </div>
        <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
      </div>
    </template>
  </ModalBase>
</template>
