<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { TipoObraBiblioteca } from '@master-intra/contratos';
import { BookOpen, Bookmark, Download } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useBiblioteca } from '@/composables/useBiblioteca';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

const route = useRoute();
const t = useMensagens();
const toast = useToastStore();

const {
  obraAtual,
  exemplares,
  avaliacoes,
  carregando,
  erro,
  naoEncontrado,
  carregarDetalheObra,
  pegarEmprestado,
  reservar,
  baixarDigital,
  enviarAvaliacao,
} = useBiblioteca();

const obraId = computed(() => Number(route.params['id']));
const nota = ref(5);
const comentario = ref('');

async function solicitarEmprestimo(exemplarId: number): Promise<void> {
  try {
    await pegarEmprestado(exemplarId);
    toast.sucesso('Empréstimo registrado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function entrarNaFila(): Promise<void> {
  if (!obraAtual.value) return;
  try {
    const res = await reservar(obraAtual.value.id);
    toast.sucesso(`Reserva confirmada. Posição na fila: ${res.posicao_fila}º`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function lerMaterialDigital(): Promise<void> {
  if (!obraAtual.value) return;
  try {
    const blob = await baixarDigital(obraAtual.value.id);
    baixarArquivo(blob, `${obraAtual.value.titulo}.pdf`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarAvaliacao(): Promise<void> {
  if (!obraAtual.value) return;
  try {
    await enviarAvaliacao(obraAtual.value.id, {
      nota: nota.value,
      comentario: comentario.value.trim() || null,
    });
    comentario.value = '';
    toast.sucesso('Avaliação publicada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  if (Number.isFinite(obraId.value) && obraId.value > 0) {
    void carregarDetalheObra(obraId.value);
  } else {
    naoEncontrado.value = true;
  }
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="obraAtual?.titulo ?? t.biblioteca.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.biblioteca.titulo, para: '/biblioteca' },
      { rotulo: obraAtual?.titulo ?? '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarDetalheObra(obraId)" />

    <div v-else-if="obraAtual" class="space-y-5">
      <section class="rounded-xl border border-borda bg-superficie p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-sm font-semibold text-texto-secundario">{{ obraAtual.autor }}</p>
            <p v-if="obraAtual.assunto || obraAtual.isbn" class="text-xs text-texto-apagado">
              {{ [obraAtual.assunto, obraAtual.isbn].filter(Boolean).join(' · ') }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <BotaoBase
              v-if="obraAtual.tipo === TipoObraBiblioteca.DIGITAL"
              :icone="Download"
              @click="lerMaterialDigital"
            >
              {{ t.biblioteca.obra.lerDigital }}
            </BotaoBase>
            <BotaoBase
              v-if="obraAtual.tipo === TipoObraBiblioteca.FISICA && obraAtual.exemplares_disponiveis === 0"
              variante="secundario"
              :icone="Bookmark"
              @click="entrarNaFila"
            >
              {{ t.biblioteca.obra.reservar }}
            </BotaoBase>
          </div>
        </div>
        <p v-if="obraAtual.descricao" class="text-sm text-texto">{{ obraAtual.descricao }}</p>
      </section>

      <section v-if="obraAtual.tipo === TipoObraBiblioteca.FISICA" class="rounded-xl border border-borda bg-superficie p-5 space-y-3">
        <h2 class="text-base font-bold text-texto">{{ t.biblioteca.obra.exemplares }}</h2>
        <ul class="space-y-2">
          <li
            v-for="ex in exemplares"
            :key="ex.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-4 py-3"
          >
            <span class="text-sm font-medium text-texto">Patrimônio {{ ex.codigo_patrimonio }}</span>
            <div class="flex items-center gap-2">
              <EtiquetaStatus :texto="ex.disponivel ? 'Disponível' : 'Emprestado'" :tom="ex.disponivel ? 'sucesso' : 'alerta'" />
              <BotaoBase v-if="ex.disponivel" tamanho="sm" :icone="BookOpen" @click="solicitarEmprestimo(ex.id)">
                {{ t.biblioteca.obra.emprestar }}
              </BotaoBase>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-xl border border-borda bg-superficie p-5 space-y-4">
        <h2 class="text-base font-bold text-texto">{{ t.biblioteca.obra.avaliar }}</h2>
        <form class="space-y-3" @submit.prevent="salvarAvaliacao">
          <CampoNumero v-model="nota" rotulo="Nota (1 a 5)" :min="1" :max="5" />
          <CampoAreaTexto v-model="comentario" rotulo="Comentário" :linhas="2" />
          <BotaoBase tipo="submit">{{ t.comum.enviar }}</BotaoBase>
        </form>
        <ul v-if="avaliacoes.length" class="space-y-2 border-t border-borda pt-3">
          <li v-for="av in avaliacoes" :key="av.id" class="rounded-lg bg-canvas p-3 text-sm">
            <p class="font-semibold text-texto">{{ av.usuario_nome }} · {{ av.nota }}/5</p>
            <p v-if="av.comentario" class="text-texto-secundario">{{ av.comentario }}</p>
          </li>
        </ul>
      </section>
    </div>
  </LayoutModulo>
</template>
