<script setup lang="ts">
import { ref, shallowRef, useId } from 'vue';
import { MessageSquare } from 'lucide-vue-next';
import type { ComentarioDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { comentarPublicacao, listarComentariosPublicacao } from '@/servicos/social';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';

/** RF-SOC-05: comentários da publicação, carregados sob demanda. */
const props = defineProps<{ conteudoId: number }>();
const t = useMensagens();
const tc = t.social.comentarios;
const toast = useToastStore();
const idCampo = useId();
const idSecao = useId();

const aberto = ref(false);
const comentarios = shallowRef<readonly ComentarioDto[]>([]);
const total = ref(0);
const carregando = ref(false);
const falhou = ref(false);
const texto = ref('');
const enviando = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    const pagina = await listarComentariosPublicacao(props.conteudoId);
    comentarios.value = pagina.itens;
    total.value = pagina.paginacao.total;
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

function alternar(): void {
  aberto.value = !aberto.value;
  if (aberto.value) void carregar();
}

async function enviar(): Promise<void> {
  const limpo = texto.value.trim();
  if (!limpo || enviando.value) return;
  enviando.value = true;
  try {
    const novo = await comentarPublicacao(props.conteudoId, limpo);
    comentarios.value = [...comentarios.value, novo];
    total.value += 1;
    texto.value = '';
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div>
    <button
      type="button"
      class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-texto-secundario transition-colors duration-150 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
      :aria-expanded="aberto"
      :aria-controls="idSecao"
      @click="alternar"
    >
      <MessageSquare class="size-4" aria-hidden="true" />
      {{ tc.abrir(total) }}
    </button>
    <section v-if="aberto" :id="idSecao" class="mt-3 border-t border-borda pt-3" :aria-label="tc.titulo">
      <EstadoCarregando v-if="carregando" :linhas="2" />
      <EstadoErro v-else-if="falhou" compacto @tentar="carregar" />
      <p v-else-if="!comentarios.length" class="text-sm text-texto-apagado">{{ tc.vazio }}</p>
      <ul v-else class="flex flex-col gap-3">
        <li v-for="c in comentarios" :key="c.id" class="flex gap-2.5">
          <Avatar :nome="c.autor_nome" tamanho="sm" />
          <div class="min-w-0 flex-1 rounded-lg bg-canvas px-3 py-2">
            <p class="text-sm">
              <span class="font-medium text-texto">{{ c.autor_nome }}</span>
              <span class="text-xs text-texto-apagado"> · <time :datetime="c.criado_em">{{ formatarRelativo(c.criado_em) }}</time></span>
            </p>
            <p class="mt-0.5 whitespace-pre-line break-words text-sm text-texto">{{ c.texto }}</p>
          </div>
        </li>
      </ul>
      <form class="mt-3 flex items-end gap-2" @submit.prevent="enviar">
        <label :for="idCampo" class="sr-only">{{ tc.rotulo }}</label>
        <textarea :id="idCampo" v-model="texto" rows="1" maxlength="2000" :placeholder="tc.rotulo" class="entrada-base min-h-[44px] flex-1 resize-y py-2.5" />
        <BotaoBase tipo="submit" tamanho="sm" :carregando="enviando" :desabilitado="!texto.trim()">{{ tc.enviar }}</BotaoBase>
      </form>
    </section>
  </div>
</template>
