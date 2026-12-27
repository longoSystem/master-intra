<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, Plus, Search, X } from 'lucide-vue-next';
import type { AssuntoConhecimentoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { usePerguntaConhecimento } from '@/composables/usePerguntaConhecimento';
import { criarConhecimento } from '@/servicos/conhecimento';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  assuntos: readonly AssuntoConhecimentoDto[];
  perguntaInicial?: string;
}>();

const emit = defineEmits<{ fechar: []; criado: [id: number] }>();

const t = useMensagens();
const router = useRouter();
const toast = useToastStore();
const fluxo = usePerguntaConhecimento();
const salvando = ref(false);

watch(
  () => props.aberto,
  (valor) => {
    if (valor) {
      fluxo.resetar();
      if (props.perguntaInicial) {
        fluxo.pergunta.value = props.perguntaInicial;
        void fluxo.atualizarSugestoes(props.perguntaInicial);
      }
    }
  },
);

function abrirSugestao(id: number): void {
  emit('fechar');
  void router.push({ name: 'conhecimento-detalhe', params: { id } });
}

async function publicar(): Promise<void> {
  const entrada = fluxo.montarEntrada();
  if (!entrada) return;
  salvando.value = true;
  try {
    const criado = await criarConhecimento(entrada);
    toast.sucesso('Pergunta publicada.');
    emit('criado', criado.id);
    emit('fechar');
  } catch (erro) {
    fluxo.erro.value = extrairErro(erro).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="t.conhecimento.perguntar.titulo" largura="lg" @fechar="emit('fechar')">
    <div class="space-y-4">
      <p class="text-sm font-medium text-texto-secundario">
        {{ fluxo.etapa.value === 1 ? t.conhecimento.perguntar.etapa1 : t.conhecimento.perguntar.etapa2 }}
      </p>

      <div v-if="fluxo.erro.value" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ fluxo.erro.value }}
      </div>

      <template v-if="fluxo.etapa.value === 1">
        <CampoAreaTexto
          v-model="fluxo.pergunta.value"
          :rotulo="t.conhecimento.campos.pergunta"
          :maxlength="500"
          :linhas="3"
          obrigatorio
          :ajuda="`${fluxo.caracteresRestantes.value} caracteres restantes`"
        />

        <section
          v-if="fluxo.buscandoSugestoes.value || fluxo.sugestoes.value.length > 0"
          aria-live="polite"
          class="rounded-xl border border-borda bg-canvas p-4"
        >
          <div class="flex items-center gap-2 text-sm font-semibold text-texto">
            <Search class="h-4 w-4 text-primaria" aria-hidden="true" />
            <span>{{ fluxo.buscandoSugestoes.value ? t.conhecimento.perguntar.buscandoSugestoes : t.conhecimento.perguntar.sugestoesTitulo }}</span>
          </div>

          <ul v-if="fluxo.sugestoes.value.length > 0" class="mt-3 space-y-2">
            <li v-for="item in fluxo.sugestoes.value" :key="item.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-start justify-between gap-3 rounded-lg border border-borda bg-superficie px-3 py-2 text-left transition-colors hover:border-primaria"
                @click="abrirSugestao(item.id)"
              >
                <span class="min-w-0">
                  <span class="block text-sm font-semibold text-texto">{{ item.titulo }}</span>
                  <span class="block text-xs text-texto-secundario">
                    {{ t.conhecimento.tipos[item.tipo] }}
                    <template v-if="item.assunto"> · {{ item.assunto.nome }}</template>
                  </span>
                </span>
                <span class="shrink-0 text-xs font-medium text-primaria">Abrir</span>
              </button>
            </li>
          </ul>

          <div v-if="fluxo.sugestoes.value.length > 0" class="mt-3 border-t border-borda pt-2">
            <CaixaSelecao
              v-model="fluxo.nenhumaSolucaoServiu.value"
              :rotulo="t.conhecimento.perguntar.confirmarNenhuma"
            />
          </div>
        </section>

        <EditorRico v-model="fluxo.detalhesHtml.value" :rotulo="t.conhecimento.campos.detalhes" />
      </template>

      <template v-else>
        <CampoSelecao
          v-model="fluxo.assuntoId.value"
          :rotulo="t.conhecimento.campos.assunto"
          :opcoes="assuntos.map((a) => ({ valor: a.id, rotulo: a.nome }))"
          placeholder="Opcional"
        />

        <div>
          <div class="flex items-end gap-2">
            <div class="flex-1">
              <CampoTexto
                v-model="fluxo.novaPalavra.value"
                :rotulo="t.conhecimento.perguntar.adicionarPalavra"
                :ajuda="t.conhecimento.perguntar.ajudaPalavras"
                :maxlength="60"
                @keydown.enter.prevent="fluxo.adicionarPalavra()"
              />
            </div>
            <BotaoBase variante="secundario" :icone="Plus" :desabilitado="fluxo.palavrasRelacionadas.value.length >= 3" @click="fluxo.adicionarPalavra()">
              Adicionar
            </BotaoBase>
          </div>
          <ul v-if="fluxo.palavrasRelacionadas.value.length > 0" class="mt-2 flex flex-wrap gap-2">
            <li
              v-for="(palavra, idx) in fluxo.palavrasRelacionadas.value"
              :key="palavra"
              class="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-canvas px-3 py-1 text-sm font-medium text-texto"
            >
              <span>{{ palavra }}</span>
              <button
                type="button"
                class="rounded p-0.5 text-texto-secundario hover:text-perigo"
                :aria-label="`Remover ${palavra}`"
                @click="fluxo.removerPalavra(idx)"
              >
                <X class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>

        <SeletorVisibilidade v-model="fluxo.regra.value" />
      </template>
    </div>

    <template #rodape>
      <BotaoBase v-if="fluxo.etapa.value === 2" variante="fantasma" :icone="ArrowLeft" @click="fluxo.voltarEtapa">
        {{ t.conhecimento.perguntar.voltar }}
      </BotaoBase>
      <BotaoBase variante="fantasma" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase
        v-if="fluxo.etapa.value === 1"
        :icone="ArrowRight"
        :desabilitado="!fluxo.podeAvancarEtapa2.value"
        @click="fluxo.avancarEtapa"
      >
        {{ t.conhecimento.perguntar.continuar }}
      </BotaoBase>
      <BotaoBase v-else :icone="CheckCircle2" :carregando="salvando" @click="publicar">
        <HelpCircle class="hidden" aria-hidden="true" />
        {{ t.conhecimento.perguntar.publicar }}
      </BotaoBase>
    </template>
  </ModalBase>
</template>
