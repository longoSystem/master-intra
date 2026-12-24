<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import { MessagesSquare, Pin } from 'lucide-vue-next';
import type { PublicacaoDto } from '@master-intra/contratos';
import PainelInicio from '@/visoes/inicio/PainelInicio.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarFeed, publicar } from '@/servicos/social';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';

const LIMITE_TEXTO = 5000;

/** RF-SOC-01/04 (placeholder funcional da Wave 08): compositor de texto + feed por cursor. */
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();
const idCompositor = useId();

const fixadas = ref<PublicacaoDto[]>([]);
const itens = ref<PublicacaoDto[]>([]);
const cursor = ref<string | null>(null);
const carregando = ref(false);
const carregandoMais = ref(false);
const erro = ref(false);
const texto = ref('');
const publicando = ref(false);

const podePublicar = computed(() => auth.pode('SOC', 'CRIAR'));
const textoValido = computed(() => texto.value.trim().length > 0 && texto.value.length <= LIMITE_TEXTO);
const vazio = computed(() => fixadas.value.length === 0 && itens.value.length === 0);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    const feed = await buscarFeed();
    fixadas.value = feed.fixadas;
    itens.value = feed.itens;
    cursor.value = feed.proximo_cursor;
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function carregarMais(): Promise<void> {
  if (!cursor.value) return;
  carregandoMais.value = true;
  try {
    const feed = await buscarFeed(cursor.value);
    itens.value = [...itens.value, ...feed.itens];
    cursor.value = feed.proximo_cursor;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregandoMais.value = false;
  }
}

async function enviar(): Promise<void> {
  if (!textoValido.value || publicando.value) return;
  publicando.value = true;
  try {
    const nova = await publicar({
      texto: texto.value.trim(),
      midia_anexo_ids: [],
      mencoes: [],
      regra: { visibilidade: 'PUBLICO', criterios: [] },
    });
    texto.value = '';
    if (nova.publicado_em !== null && !nova.agendada) itens.value = [nova, ...itens.value];
    toast.sucesso(t.inicio.publicado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    publicando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <PainelInicio :titulo="t.inicio.feed" :icone="MessagesSquare">
    <form v-if="podePublicar" class="mb-4 rounded-xl border border-borda bg-canvas p-3" @submit.prevent="enviar">
      <label :for="idCompositor" class="sr-only">{{ t.inicio.compositorRotulo }}</label>
      <div class="flex gap-3">
        <Avatar :nome="auth.usuario?.nome ?? '?'" tamanho="sm" />
        <textarea
          :id="idCompositor"
          v-model="texto"
          rows="2"
          :maxlength="LIMITE_TEXTO"
          :placeholder="t.inicio.compositorPlaceholder"
          class="entrada-base min-h-[64px] flex-1 resize-y"
        />
      </div>
      <div class="mt-2 flex items-center justify-end gap-3">
        <span class="numeros text-xs text-texto-apagado" aria-live="polite">{{ texto.length }}/{{ LIMITE_TEXTO }}</span>
        <BotaoBase tipo="submit" tamanho="sm" :carregando="publicando" :desabilitado="!textoValido">
          {{ publicando ? t.inicio.publicando : t.inicio.publicar }}
        </BotaoBase>
      </div>
    </form>

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" compacto @tentar="carregar" />
    <EstadoVazio v-else-if="vazio" compacto :icone="MessagesSquare" :titulo="t.inicio.feedVazio" />
    <template v-else>
      <ul class="space-y-3">
        <li v-for="pub in [...fixadas, ...itens]" :key="pub.id">
          <article class="rounded-xl border border-borda p-3 sm:p-4" :aria-labelledby="`pub-${pub.id}`">
            <header class="flex items-start gap-3">
              <Avatar :nome="pub.autor.nome" tamanho="sm" />
              <div class="min-w-0 flex-1">
                <p :id="`pub-${pub.id}`" class="text-sm font-semibold text-texto">{{ pub.autor.nome }}</p>
                <p class="text-xs text-texto-apagado">
                  <time v-if="pub.publicado_em" :datetime="pub.publicado_em">{{ formatarRelativo(pub.publicado_em) }}</time>
                  <span v-if="pub.editado_em"> · {{ t.inicio.editado }}</span>
                </p>
              </div>
              <EtiquetaStatus v-if="fixadas.includes(pub)" :texto="t.inicio.fixada" tom="info" :icone="Pin" />
            </header>
            <p class="mt-2 whitespace-pre-line break-words text-sm text-texto">{{ pub.texto }}</p>
          </article>
        </li>
      </ul>
      <div v-if="cursor" class="mt-4 flex justify-center">
        <BotaoBase variante="secundario" tamanho="sm" :carregando="carregandoMais" @click="carregarMais">{{ t.inicio.feedCarregarMais }}</BotaoBase>
      </div>
    </template>
  </PainelInicio>
</template>
