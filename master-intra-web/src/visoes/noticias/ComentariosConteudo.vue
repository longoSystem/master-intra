<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { MessageSquare } from 'lucide-vue-next';
import type { ComentarioDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { comentar, listarComentarios } from '@/servicos/noticias';
import { useToastStore } from '@/stores/toast';
import { formatarRelativo } from '@/utils/formatacao';

/** RF-NTC-04 / RF-GER-10: comentários do conteúdo (rotas comuns /conteudos/:id/comentarios). */
const props = defineProps<{ conteudoId: number }>();
const emit = defineEmits<{ comentado: [] }>();
const t = useMensagens();
const tc = t.noticias.comentariosSecao;
const toast = useToastStore();

const comentarios = shallowRef<readonly ComentarioDto[]>([]);
const carregando = ref(true);
const falhou = ref(false);
const texto = ref('');
const enviando = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    comentarios.value = (await listarComentarios(props.conteudoId)).itens;
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function enviar(): Promise<void> {
  const limpo = texto.value.trim();
  if (!limpo) return;
  enviando.value = true;
  try {
    const novo = await comentar(props.conteudoId, limpo);
    comentarios.value = [...comentarios.value, novo];
    texto.value = '';
    toast.sucesso(tc.enviado);
    emit('comentado');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <section class="superficie p-5 print:hidden" aria-labelledby="titulo-comentarios">
    <h2 id="titulo-comentarios" class="text-base font-semibold text-texto">{{ tc.titulo }}</h2>
    <EstadoCarregando v-if="carregando" :linhas="2" />
    <EstadoErro v-else-if="falhou" compacto @tentar="carregar" />
    <EstadoVazio v-else-if="!comentarios.length" :titulo="tc.vazio" :icone="MessageSquare" compacto />
    <ul v-else class="mt-3 flex flex-col gap-4">
      <li v-for="c in comentarios" :key="c.id" class="flex gap-3">
        <Avatar :nome="c.autor_nome" tamanho="sm" />
        <div class="min-w-0 flex-1">
          <p class="text-sm">
            <span class="font-medium text-texto">{{ c.autor_nome }}</span>
            <span class="text-texto-apagado"> · {{ formatarRelativo(c.criado_em) }}</span>
          </p>
          <p class="mt-0.5 whitespace-pre-line break-words text-sm text-texto">{{ c.texto }}</p>
        </div>
      </li>
    </ul>
    <form class="mt-4 flex flex-col gap-2 border-t border-borda pt-4" @submit.prevent="enviar">
      <CampoAreaTexto v-model="texto" :rotulo="tc.novo" :maxlength="2000" :linhas="3" />
      <div class="flex justify-end">
        <BotaoBase tipo="submit" :carregando="enviando" :desabilitado="!texto.trim()">{{ tc.enviar }}</BotaoBase>
      </div>
    </form>
  </section>
</template>
