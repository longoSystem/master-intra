<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue';
import { MessagesSquare } from 'lucide-vue-next';
import type { PublicacaoDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarFeed, publicar } from '@/servicos/social';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';

const LIMITE_TEXTO = 5000;

/** RF-PER-06: linha do tempo do colaborador; no perfil de um colega a publicação é direcionada a ele. */
const props = defineProps<{ usuarioId: number; nome: string; proprio: boolean }>();
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();
const idCompositor = useId();

const itens = ref<PublicacaoDto[]>([]);
const cursor = ref<string | null>(null);
const carregando = ref(false);
const carregandoMais = ref(false);
const erro = ref(false);
const texto = ref('');
const publicando = ref(false);

const podePublicar = computed(() => auth.pode('SOC', 'CRIAR'));
const textoValido = computed(() => texto.value.trim().length > 0 && texto.value.length <= LIMITE_TEXTO);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    const feed = await buscarFeed(undefined, 10, props.usuarioId);
    itens.value = [...feed.fixadas, ...feed.itens];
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
    const feed = await buscarFeed(cursor.value, 10, props.usuarioId);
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
      alvo_usuario_id: props.proprio ? null : props.usuarioId,
    });
    texto.value = '';
    if (nova.publicado_em !== null && !nova.agendada) itens.value = [nova, ...itens.value];
    toast.sucesso(t.perfil.linhaTempo.publicado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    publicando.value = false;
  }
}

watch(() => props.usuarioId, carregar);
onMounted(carregar);
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <form v-if="podePublicar" class="superficie mb-5 p-3 sm:p-4" @submit.prevent="enviar">
      <label :for="idCompositor" class="sr-only">{{ t.perfil.linhaTempo.rotuloCompositor }}</label>
      <div class="flex gap-3">
        <Avatar :nome="auth.usuario?.nome ?? '?'" tamanho="sm" />
        <textarea
          :id="idCompositor"
          v-model="texto"
          rows="2"
          :maxlength="LIMITE_TEXTO"
          :placeholder="proprio ? t.perfil.linhaTempo.compositorProprio : t.perfil.linhaTempo.compositorColega(nome)"
          class="entrada-base min-h-[64px] flex-1 resize-y"
        />
      </div>
      <div class="mt-2 flex items-center justify-end gap-3">
        <span class="numeros text-xs text-texto-apagado" aria-live="polite">{{ texto.length }}/{{ LIMITE_TEXTO }}</span>
        <BotaoBase tipo="submit" tamanho="sm" :carregando="publicando" :desabilitado="!textoValido">
          {{ publicando ? t.perfil.linhaTempo.publicando : t.perfil.linhaTempo.publicar }}
        </BotaoBase>
      </div>
    </form>

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="itens.length === 0" :icone="MessagesSquare" :titulo="t.perfil.linhaTempo.vazio" />
    <template v-else>
      <ul class="space-y-3">
        <li v-for="pub in itens" :key="pub.id">
          <article class="superficie p-3 sm:p-4" :aria-labelledby="`lt-${pub.id}`">
            <header class="flex items-start gap-3">
              <Avatar :nome="pub.autor.nome" tamanho="sm" />
              <div class="min-w-0 flex-1">
                <p :id="`lt-${pub.id}`" class="text-sm font-semibold text-texto">{{ pub.autor.nome }}</p>
                <p class="text-xs text-texto-apagado">
                  <time v-if="pub.publicado_em" :datetime="pub.publicado_em">{{ formatarRelativo(pub.publicado_em) }}</time>
                  <span v-if="pub.editado_em"> · {{ t.perfil.linhaTempo.editado }}</span>
                </p>
              </div>
            </header>
            <p class="mt-2 whitespace-pre-line break-words text-sm text-texto">{{ pub.texto }}</p>
          </article>
        </li>
      </ul>
      <div v-if="cursor" class="mt-4 flex justify-center">
        <BotaoBase variante="secundario" tamanho="sm" :carregando="carregandoMais" @click="carregarMais">{{ t.perfil.linhaTempo.carregarMais }}</BotaoBase>
      </div>
    </template>
  </div>
</template>
